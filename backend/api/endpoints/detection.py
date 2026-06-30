import os
import cv2
import uuid
import threading
from typing import Any
from fastapi import APIRouter, Depends, File, UploadFile, BackgroundTasks, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from api import deps
from core.config import settings
from database.session import get_db, SessionLocal
from database.models import User, DetectionLog
from schemas.detection import (
    DetectionLogResponse,
    VideoUploadResponse,
    VideoProgressResponse,
    VideoResultResponse,
)
from services.yolo_service import yolo_service

router = APIRouter()

# Ensure thumbnails directory exists
THUMBNAILS_DIR = os.path.join(os.path.dirname(settings.UPLOAD_DIR), "thumbnails")
os.makedirs(THUMBNAILS_DIR, exist_ok=True)


def save_upload_file(upload_file: UploadFile, destination: str) -> None:
    with open(destination, "wb") as buffer:
        import shutil
        shutil.copyfileobj(upload_file.file, buffer)


# ─── Image Detection (unchanged) ───────────────────────────────────────────

@router.post("/image", response_model=DetectionLogResponse)
async def upload_image(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user)
) -> Any:
    # Read file
    contents = await file.read()
    
    # Generate unique filenames
    ext = file.filename.split(".")[-1]
    unique_filename = f"{uuid.uuid4()}.{ext}"
    orig_path = os.path.join(settings.UPLOAD_DIR, unique_filename)
    proc_path = os.path.join(settings.PROCESSED_DIR, f"proc_{unique_filename}")
    
    # Save original
    with open(orig_path, "wb") as f:
        f.write(contents)
        
    # Process
    annotated_img, detections, inference_time = yolo_service.process_image(contents)
    
    # Save processed
    cv2.imwrite(proc_path, annotated_img)
    
    # Calculate stats
    total_objects = len(detections)
    avg_conf = sum(d["confidence"] for d in detections) / total_objects if total_objects > 0 else 0
    
    # Save to DB
    db_log = DetectionLog(
        user_id=current_user.id,
        media_type="image",
        original_file_path=f"/uploads/{unique_filename}",
        processed_file_path=f"/processed/proc_{unique_filename}",
        detection_results=detections,
        inference_time_ms=inference_time,
        total_objects=total_objects,
        avg_confidence=avg_conf
    )
    db.add(db_log)
    db.commit()
    db.refresh(db_log)
    
    return db_log


# ─── Video Detection — Multi-Stage Workflow ─────────────────────────────────

@router.post("/video/upload", response_model=VideoUploadResponse)
async def upload_video(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """
    Step 1: Upload a video, extract metadata, generate thumbnail.
    Does NOT start processing.
    """
    ext = file.filename.split(".")[-1].lower()
    if ext not in ("mp4", "avi", "mov", "mkv", "webm"):
        raise HTTPException(status_code=400, detail=f"Unsupported video format: .{ext}")

    unique_filename = f"{uuid.uuid4()}.{ext}"
    orig_path = os.path.join(settings.UPLOAD_DIR, unique_filename)

    # Save uploaded file
    save_upload_file(file, orig_path)
    file_size = os.path.getsize(orig_path)

    # Extract video metadata with OpenCV
    cap = cv2.VideoCapture(orig_path)
    if not cap.isOpened():
        os.remove(orig_path)
        raise HTTPException(status_code=400, detail="Could not read video file. It may be corrupted.")

    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    duration = frame_count / fps if fps > 0 else 0.0

    # Generate thumbnail from first frame
    thumb_filename = f"thumb_{unique_filename}.jpg"
    thumb_path = os.path.join(THUMBNAILS_DIR, thumb_filename)
    ret, first_frame = cap.read()
    if ret:
        cv2.imwrite(thumb_path, first_frame)
    cap.release()

    # Save to DB with status="uploaded"
    video_meta = {
        "width": width,
        "height": height,
        "fps": round(fps, 2),
        "duration": round(duration, 2),
        "frame_count": frame_count,
        "original_name": file.filename,
        "file_size": file_size,
        "thumbnail": f"/thumbnails/{thumb_filename}",
    }

    db_log = DetectionLog(
        user_id=current_user.id,
        media_type="video",
        original_file_path=f"/uploads/{unique_filename}",
        processed_file_path=None,
        detection_results=[],
        status="uploaded",
        progress=0.0,
        video_metadata=video_meta,
        inference_time_ms=0,
        total_objects=0,
        avg_confidence=0,
    )
    db.add(db_log)
    db.commit()
    db.refresh(db_log)

    return VideoUploadResponse(
        detection_id=db_log.id,
        filename=unique_filename,
        original_name=file.filename,
        file_size=file_size,
        width=width,
        height=height,
        fps=round(fps, 2),
        duration=round(duration, 2),
        frame_count=frame_count,
        thumbnail_url=f"/thumbnails/{thumb_filename}",
        status="uploaded",
    )


def _run_video_processing(detection_id: int, input_path: str, output_path: str):
    """
    Background thread that processes a video and updates the DB with progress.
    Uses its own DB session to avoid cross-thread issues.
    """
    db = SessionLocal()
    try:
        log = db.query(DetectionLog).filter(DetectionLog.id == detection_id).first()
        if not log:
            return

        log.status = "processing"
        log.progress = 5.0
        db.commit()

        def progress_cb(frames_done: int, total_frames: int, stage: str, pct: float):
            """Persist progress to DB so the frontend can poll it."""
            try:
                log.progress = round(pct, 1)
                log.video_metadata = {
                    **log.video_metadata,
                    "current_stage": stage,
                    "frames_processed": frames_done,
                }
                db.commit()
            except Exception:
                db.rollback()

        result = yolo_service.process_video(input_path, output_path, progress_callback=progress_cb)

        detections = result["detections"]
        total_objects = len(
            set(d.get("track_id") for d in detections if d.get("track_id") is not None)
        )
        avg_conf = (
            sum(d["confidence"] for d in detections) / len(detections)
            if detections
            else 0
        )

        # Store per-frame chart data inside video_metadata
        meta = log.video_metadata or {}
        meta["objects_per_frame"] = result["objects_per_frame"]
        meta["confidence_per_frame"] = [round(c, 4) for c in result["confidence_per_frame"]]
        meta["speed_per_frame"] = [round(s, 2) for s in result["speed_per_frame"]]
        meta["objects_by_class"] = result["objects_by_class"]
        meta["processing_time_ms"] = round(result["processing_time_ms"], 2)
        meta["current_stage"] = "Processing Complete"
        meta["frames_processed"] = result["total_frames"]

        log.detection_results = detections[:2000]  # cap stored detections
        log.processed_file_path = f"/processed/{os.path.basename(output_path)}"
        log.inference_time_ms = round(result["avg_inference_time"], 2)
        log.total_objects = total_objects
        log.avg_confidence = round(avg_conf, 4)
        log.status = "completed"
        log.progress = 100.0
        log.video_metadata = dict(meta)
        
        from sqlalchemy.orm.attributes import flag_modified
        flag_modified(log, "video_metadata")
        flag_modified(log, "detection_results")
        
        db.commit()

    except Exception as e:
        print(f"Error processing video (detection_id={detection_id}): {e}")
        import traceback
        traceback.print_exc()
        try:
            log = db.query(DetectionLog).filter(DetectionLog.id == detection_id).first()
            if log:
                log.status = "failed"
                log.error_message = str(e)[:500]
                log.progress = 0
                if log.video_metadata:
                    log.video_metadata = {**log.video_metadata, "current_stage": "Failed"}
                db.commit()
        except Exception:
            db.rollback()
    finally:
        db.close()


@router.post("/video/process/{detection_id}")
async def process_video(
    detection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """
    Step 2: Start processing an already-uploaded video.
    """
    log = (
        db.query(DetectionLog)
        .filter(DetectionLog.id == detection_id, DetectionLog.user_id == current_user.id)
        .first()
    )
    if not log:
        raise HTTPException(status_code=404, detail="Detection log not found")
    if log.status not in ("uploaded", "failed"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot start processing: current status is '{log.status}'",
        )

    # Resolve paths
    filename = os.path.basename(log.original_file_path)
    input_path = os.path.join(settings.UPLOAD_DIR, filename)
    output_path = os.path.join(settings.PROCESSED_DIR, f"proc_{filename}")

    if not os.path.exists(input_path):
        raise HTTPException(status_code=404, detail="Uploaded video file not found on disk")

    # Reset state for retries
    log.status = "processing"
    log.progress = 0.0
    log.error_message = None
    db.commit()

    # Launch in a background thread (not BackgroundTasks) so we can use our own session
    thread = threading.Thread(
        target=_run_video_processing,
        args=(detection_id, input_path, output_path),
        daemon=True,
    )
    thread.start()

    return {"message": "Processing started", "detection_id": detection_id}


@router.get("/video/progress/{detection_id}", response_model=VideoProgressResponse)
async def get_video_progress(
    detection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """
    Step 3: Poll progress of a video being processed.
    """
    log = (
        db.query(DetectionLog)
        .filter(DetectionLog.id == detection_id, DetectionLog.user_id == current_user.id)
        .first()
    )
    if not log:
        raise HTTPException(status_code=404, detail="Detection log not found")

    meta = log.video_metadata or {}
    return VideoProgressResponse(
        detection_id=log.id,
        status=log.status or "unknown",
        progress=log.progress or 0.0,
        current_stage=meta.get("current_stage", "Waiting"),
        error_message=log.error_message,
    )


@router.get("/video/result/{detection_id}", response_model=VideoResultResponse)
async def get_video_result(
    detection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """
    Step 4: Retrieve full results after processing is complete.
    """
    log = (
        db.query(DetectionLog)
        .filter(DetectionLog.id == detection_id, DetectionLog.user_id == current_user.id)
        .first()
    )
    if not log:
        raise HTTPException(status_code=404, detail="Detection log not found")
    if log.status != "completed":
        raise HTTPException(
            status_code=400,
            detail=f"Video processing not completed (status: {log.status})",
        )

    meta = log.video_metadata or {}

    return VideoResultResponse(
        detection_id=log.id,
        status=log.status,
        original_video_url=log.original_file_path or "",
        processed_video_url=log.processed_file_path or "",
        thumbnail_url=meta.get("thumbnail", ""),
        total_frames=meta.get("frame_count", 0),
        total_objects=log.total_objects or 0,
        avg_confidence=log.avg_confidence or 0.0,
        avg_fps=round(1000.0 / log.inference_time_ms, 1) if log.inference_time_ms and log.inference_time_ms > 0 else 0.0,
        processing_time_ms=meta.get("processing_time_ms", 0.0),
        inference_time_ms=log.inference_time_ms or 0.0,
        objects_by_class=meta.get("objects_by_class", {}),
        objects_per_frame=meta.get("objects_per_frame", []),
        confidence_per_frame=meta.get("confidence_per_frame", []),
        speed_per_frame=meta.get("speed_per_frame", []),
        width=meta.get("width", 0),
        height=meta.get("height", 0),
        fps=meta.get("fps", 0.0),
        duration=meta.get("duration", 0.0),
        original_name=meta.get("original_name", ""),
        created_at=log.created_at,
    )


@router.get("/video/report/{detection_id}/{fmt}")
async def get_video_report(
    detection_id: int,
    fmt: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """
    Download a report for a specific video detection in PDF, CSV, or JSON format.
    """
    log = (
        db.query(DetectionLog)
        .filter(DetectionLog.id == detection_id, DetectionLog.user_id == current_user.id)
        .first()
    )
    if not log:
        raise HTTPException(status_code=404, detail="Detection log not found")
    if log.status != "completed":
        raise HTTPException(status_code=400, detail="Processing not completed yet")

    meta = log.video_metadata or {}
    REPORTS_DIR = os.path.join(os.path.dirname(settings.UPLOAD_DIR), "reports")
    os.makedirs(REPORTS_DIR, exist_ok=True)

    if fmt == "json":
        import json as jsonlib
        report_data = {
            "detection_id": log.id,
            "original_name": meta.get("original_name", ""),
            "created_at": log.created_at.isoformat() if log.created_at else "",
            "total_frames": meta.get("frame_count", 0),
            "total_objects": log.total_objects,
            "avg_confidence": log.avg_confidence,
            "inference_time_ms": log.inference_time_ms,
            "processing_time_ms": meta.get("processing_time_ms", 0),
            "objects_by_class": meta.get("objects_by_class", {}),
            "detections": log.detection_results[:500],
        }
        filename = f"video_report_{detection_id}.json"
        filepath = os.path.join(REPORTS_DIR, filename)
        with open(filepath, "w") as f:
            jsonlib.dump(report_data, f, indent=2)
        return FileResponse(filepath, media_type="application/json", filename=filename)

    elif fmt == "csv":
        import csv
        filename = f"video_report_{detection_id}.csv"
        filepath = os.path.join(REPORTS_DIR, filename)
        with open(filepath, "w", newline="") as csvfile:
            writer = csv.writer(csvfile)
            writer.writerow(["class_name", "confidence", "track_id", "x1", "y1", "x2", "y2"])
            for det in log.detection_results[:2000]:
                bbox = det.get("bbox", [0, 0, 0, 0])
                writer.writerow([
                    det.get("class_name", ""),
                    round(det.get("confidence", 0), 4),
                    det.get("track_id", ""),
                    *[round(b, 1) for b in bbox],
                ])
        return FileResponse(filepath, media_type="text/csv", filename=filename)

    elif fmt == "pdf":
        from fpdf import FPDF
        filename = f"video_report_{detection_id}.pdf"
        filepath = os.path.join(REPORTS_DIR, filename)
        pdf = FPDF()
        pdf.add_page()
        pdf.set_font("Arial", "B", 16)
        pdf.cell(200, 10, "Video Detection Report", ln=True, align="C")
        pdf.set_font("Arial", size=11)
        pdf.ln(8)
        pdf.cell(200, 8, f"Video: {meta.get('original_name', 'N/A')}", ln=True)
        pdf.cell(200, 8, f"Resolution: {meta.get('width', 0)}x{meta.get('height', 0)}", ln=True)
        pdf.cell(200, 8, f"FPS: {meta.get('fps', 0)}", ln=True)
        pdf.cell(200, 8, f"Duration: {meta.get('duration', 0):.1f}s", ln=True)
        pdf.cell(200, 8, f"Total Frames: {meta.get('frame_count', 0)}", ln=True)
        pdf.cell(200, 8, f"Total Objects Tracked: {log.total_objects}", ln=True)
        pdf.cell(200, 8, f"Avg Confidence: {(log.avg_confidence or 0) * 100:.1f}%", ln=True)
        pdf.cell(200, 8, f"Avg Inference Time: {log.inference_time_ms or 0:.1f} ms", ln=True)
        pdf.cell(200, 8, f"Total Processing Time: {meta.get('processing_time_ms', 0):.0f} ms", ln=True)
        pdf.ln(6)
        pdf.set_font("Arial", "B", 13)
        pdf.cell(200, 8, "Objects by Class", ln=True)
        pdf.set_font("Arial", size=11)
        for cls_name, count in meta.get("objects_by_class", {}).items():
            pdf.cell(200, 7, f"  {cls_name}: {count}", ln=True)
        pdf.output(filepath)
        return FileResponse(filepath, media_type="application/pdf", filename=filename)

    else:
        raise HTTPException(status_code=400, detail=f"Unsupported format: {fmt}. Use json, csv, or pdf.")


# ─── Legacy video endpoint (keep for backwards compatibility) ───────────────

@router.post("/video")
async def upload_video_legacy(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user)
) -> Any:
    """Legacy endpoint — redirects callers to use /video/upload + /video/process."""
    ext = file.filename.split(".")[-1]
    unique_filename = f"{uuid.uuid4()}.{ext}"
    orig_path = os.path.join(settings.UPLOAD_DIR, unique_filename)
    proc_path = os.path.join(settings.PROCESSED_DIR, f"proc_{unique_filename}")
    
    # Save uploaded video
    save_upload_file(file, orig_path)
    
    # Process in background
    def _bg(ip, op, uid, dbs, fn):
        try:
            result = yolo_service.process_video(ip, op)
            detections = result["detections"]
            total_objects = len(set(d.get("track_id") for d in detections if d.get("track_id") is not None))
            avg_conf = sum(d["confidence"] for d in detections) / len(detections) if detections else 0
            db_log = DetectionLog(
                user_id=uid, media_type="video",
                original_file_path=f"/uploads/{fn}",
                processed_file_path=f"/processed/proc_{fn}",
                detection_results=detections[:1000],
                inference_time_ms=result["avg_inference_time"],
                total_objects=total_objects, avg_confidence=avg_conf,
            )
            dbs.add(db_log)
            dbs.commit()
        except Exception as e:
            print(f"Error processing video: {e}")
    
    background_tasks.add_task(_bg, orig_path, proc_path, current_user.id, db, unique_filename)
    
    return {"message": "Video uploaded successfully and is being processed in the background", "filename": unique_filename}


# ─── Webcam WebSocket (unchanged) ──────────────────────────────────────────

@router.websocket("/webcam")
async def webcam_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            # Receive frame as bytes
            data = await websocket.receive_bytes()
            
            # Process frame
            annotated_img, detections, inference_time = yolo_service.process_image(data)
            
            # Encode back to bytes
            _, buffer = cv2.imencode('.jpg', annotated_img)
            
            # Send back annotated frame and data
            await websocket.send_bytes(buffer.tobytes())
            
    except WebSocketDisconnect:
        print("Webcam client disconnected")
