import os
import json
import csv
from datetime import datetime
from typing import Any
from fastapi import APIRouter, Depends, BackgroundTasks
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.orm import Session
from fpdf import FPDF

from api import deps
from core.config import settings
from database.session import get_db
from database.models import User, DetectionLog

router = APIRouter()

# Ensure reports directory exists
REPORTS_DIR = os.path.join(settings.UPLOAD_DIR, "..", "reports")
os.makedirs(REPORTS_DIR, exist_ok=True)

def fetch_report_data(db: Session, user_id: int):
    logs = db.query(DetectionLog).filter(DetectionLog.user_id == user_id).all()
    
    total_images = sum(1 for log in logs if log.media_type == "image")
    total_videos = sum(1 for log in logs if log.media_type == "video")
    total_objects = sum(log.total_objects for log in logs if log.total_objects)
    
    valid_confs = [log.avg_confidence for log in logs if log.avg_confidence is not None]
    avg_conf = sum(valid_confs) / len(valid_confs) if valid_confs else 0.0
    
    valid_times = [log.inference_time_ms for log in logs if log.inference_time_ms is not None]
    avg_time = sum(valid_times) / len(valid_times) if valid_times else 0.0
    
    return {
        "timestamp": datetime.utcnow().isoformat(),
        "total_images_processed": total_images,
        "total_videos_processed": total_videos,
        "total_objects_detected": total_objects,
        "average_confidence": round(avg_conf, 4),
        "average_inference_time_ms": round(avg_time, 2),
        "recent_logs": [
            {
                "id": log.id,
                "media_type": log.media_type,
                "created_at": log.created_at.isoformat(),
                "total_objects": log.total_objects,
                "avg_confidence": round(log.avg_confidence, 4) if log.avg_confidence else None
            } for log in logs[-100:]  # Limit to 100 recent
        ]
    }

@router.get("/json")
def get_json_report(
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user)
) -> Any:
    data = fetch_report_data(db, current_user.id)
    return JSONResponse(content=data)

@router.get("/csv")
def get_csv_report(
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user)
) -> Any:
    data = fetch_report_data(db, current_user.id)
    
    filename = f"report_{current_user.id}_{datetime.utcnow().strftime('%Y%m%d%H%M%S')}.csv"
    filepath = os.path.join(REPORTS_DIR, filename)
    
    with open(filepath, 'w', newline='') as csvfile:
        fieldnames = ['id', 'media_type', 'created_at', 'total_objects', 'avg_confidence']
        writer = csv.DictWriter(csvfile, fieldnames=fieldnames)
        
        writer.writeheader()
        for log in data["recent_logs"]:
            writer.writerow(log)
            
    return FileResponse(filepath, media_type="text/csv", filename=filename)

@router.get("/pdf")
def get_pdf_report(
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user)
) -> Any:
    data = fetch_report_data(db, current_user.id)
    
    filename = f"report_{current_user.id}_{datetime.utcnow().strftime('%Y%m%d%H%M%S')}.pdf"
    filepath = os.path.join(REPORTS_DIR, filename)
    
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Arial", 'B', 16)
    pdf.cell(200, 10, "AI Object Detection Report", ln=True, align='C')
    
    pdf.set_font("Arial", size=12)
    pdf.ln(10)
    pdf.cell(200, 10, f"Report Generated: {data['timestamp']}", ln=True)
    pdf.ln(5)
    
    pdf.set_font("Arial", 'B', 14)
    pdf.cell(200, 10, "Summary Statistics", ln=True)
    pdf.set_font("Arial", size=12)
    pdf.cell(200, 10, f"Total Images Processed: {data['total_images_processed']}", ln=True)
    pdf.cell(200, 10, f"Total Videos Processed: {data['total_videos_processed']}", ln=True)
    pdf.cell(200, 10, f"Total Objects Detected: {data['total_objects_detected']}", ln=True)
    pdf.cell(200, 10, f"Average Confidence: {data['average_confidence']:.4f}", ln=True)
    pdf.cell(200, 10, f"Average Inference Time (ms): {data['average_inference_time_ms']:.2f}", ln=True)
    
    pdf.ln(10)
    pdf.set_font("Arial", 'B', 14)
    pdf.cell(200, 10, "Recent Activity (Top 20)", ln=True)
    pdf.set_font("Arial", size=10)
    
    pdf.cell(40, 10, "Media Type", border=1)
    pdf.cell(60, 10, "Date", border=1)
    pdf.cell(40, 10, "Objects", border=1)
    pdf.cell(40, 10, "Avg Conf", border=1)
    pdf.ln()
    
    for log in data["recent_logs"][:20]:
        pdf.cell(40, 10, str(log['media_type']), border=1)
        pdf.cell(60, 10, str(log['created_at'])[:16], border=1)
        pdf.cell(40, 10, str(log['total_objects']), border=1)
        pdf.cell(40, 10, str(log['avg_confidence']) if log['avg_confidence'] else "N/A", border=1)
        pdf.ln()
        
    pdf.output(filepath)
    
    return FileResponse(filepath, media_type="application/pdf", filename=filename)
