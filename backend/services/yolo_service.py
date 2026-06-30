import cv2
import numpy as np
from ultralytics import YOLO
import time
import os
from typing import List, Dict, Any, Tuple, Optional, Callable
from core.config import settings

# BDD100K class names (if custom model is used, it should have these classes)
BDD100K_CLASSES = [
    "pedestrian", "rider", "car", "bus", "truck", 
    "motorcycle", "bicycle", "traffic light", "traffic sign", "train"
]

class YOLOService:
    def __init__(self):
        # Thread lock for YOLO model tracking
        import threading
        self.lock = threading.Lock()
        
        # Priority 1: Custom trained model
        custom_model_path = os.path.join("runs", "train", "bdd100k_model", "weights", "best.pt")
        # Priority 2: Pre-trained YOLO model (e.g. yolo11n.pt or yolov8n.pt)
        pretrained_path = "yolo11n.pt" 
        
        self.is_custom = False
        self.model = None
        
        if os.path.exists(custom_model_path):
            try:
                print(f"Loading custom trained BDD100K model from {custom_model_path}...")
                self.model = YOLO(custom_model_path)
                self.is_custom = True
            except Exception as e:
                print(f"Failed to load custom model: {e}")
                
        if self.model is None:
            try:
                print(f"Loading pretrained model {pretrained_path}...")
                self.model = YOLO(pretrained_path)
            except Exception as e:
                print(f"Failed to load pretrained model: {e}")
                # We do not crash, but detection will fail gracefully when called

    def process_image(self, image_bytes: bytes) -> Tuple[np.ndarray, List[Dict[str, Any]], float]:
        """
        Process an image, return annotated image array, detection results, and inference time.
        """
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if self.model is None:
            return img, [], 0.0
            
        start_time = time.time()
        with self.lock:
            results = self.model(img)
        inference_time_ms = (time.time() - start_time) * 1000
        
        detections = []
        for r in results:
            boxes = r.boxes
            for box in boxes:
                b = box.xyxy[0].tolist()  # (left, top, right, bottom)
                c = box.cls
                conf = box.conf[0].item()
                
                # Check class names
                if self.is_custom and int(c) < len(BDD100K_CLASSES):
                    class_name = BDD100K_CLASSES[int(c)]
                else:
                    class_name = self.model.names[int(c)]
                
                detections.append({
                    "class_name": class_name,
                    "confidence": conf,
                    "bbox": b,
                    "track_id": None
                })
        
        annotated_img = results[0].plot()
        
        return annotated_img, detections, inference_time_ms

    def process_video(
        self,
        input_path: str,
        output_path: str,
        progress_callback: Optional[Callable[[int, int, str, float], None]] = None
    ) -> Dict[str, Any]:
        """
        Process a video with progress tracking.
        
        Args:
            input_path: Path to the input video
            output_path: Path to save the annotated video
            progress_callback: Optional callback(frames_processed, total_frames, stage, progress_pct)
        
        Returns:
            dict with keys: detections, avg_inference_time, total_frames,
                            objects_by_class, objects_per_frame, confidence_per_frame,
                            speed_per_frame, processing_time_ms
        """
        overall_start = time.time()
        
        # Stage 1: Open video and extract metadata
        if progress_callback:
            progress_callback(0, 0, "Extracting Frames", 5.0)
        
        cap = cv2.VideoCapture(input_path)
        if not cap.isOpened():
            raise Exception("Error opening video file")
            
        width  = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps = int(cap.get(cv2.CAP_PROP_FPS))
        total_frames_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        
        # Stage 2: Setup writer
        if progress_callback:
            progress_callback(0, total_frames_count, "Loading YOLO Model", 10.0)
        
        # Use avc1 for H.264 browser compatibility, fallback is handled if unsupported
        fourcc = cv2.VideoWriter_fourcc(*'avc1') 
        out = cv2.VideoWriter(output_path, fourcc, fps, (width, height))
        
        all_detections = []
        total_inference_time = 0
        frames_processed = 0
        
        # Per-frame statistics
        objects_per_frame: List[int] = []
        confidence_per_frame: List[float] = []
        speed_per_frame: List[float] = []
        objects_by_class: Dict[str, int] = {}
        
        if self.model is None:
            # Just copy video directly if model failed to load
            while cap.isOpened():
                success, frame = cap.read()
                if success:
                    out.write(frame)
                    frames_processed += 1
                    objects_per_frame.append(0)
                    confidence_per_frame.append(0.0)
                    speed_per_frame.append(0.0)
                else:
                    break
            cap.release()
            out.release()
            return {
                "detections": [],
                "avg_inference_time": 0.0,
                "total_frames": frames_processed,
                "objects_by_class": {},
                "objects_per_frame": objects_per_frame,
                "confidence_per_frame": confidence_per_frame,
                "speed_per_frame": speed_per_frame,
                "processing_time_ms": (time.time() - overall_start) * 1000,
            }
        
        # Stage 3: Run detection frame by frame
        if progress_callback:
            progress_callback(0, total_frames_count, "Running Detection", 15.0)
        
        while cap.isOpened():
            success, frame = cap.read()
            if success:
                start_time = time.time()
                # Run YOLO tracking with ByteTrack thread-safely
                with self.lock:
                    results = self.model.track(frame, persist=True, tracker="bytetrack.yaml")
                inference_time_ms = (time.time() - start_time) * 1000
                total_inference_time += inference_time_ms
                
                frame_detections = []
                frame_confidences = []
                
                if results[0].boxes.id is not None:
                    boxes = results[0].boxes.xyxy.cpu()
                    track_ids = results[0].boxes.id.int().cpu().tolist()
                    clss = results[0].boxes.cls.cpu().tolist()
                    confs = results[0].boxes.conf.cpu().tolist()
                    
                    for box, track_id, cls, conf in zip(boxes, track_ids, clss, confs):
                        if self.is_custom and int(cls) < len(BDD100K_CLASSES):
                            class_name = BDD100K_CLASSES[int(cls)]
                        else:
                            class_name = self.model.names[int(cls)]
                            
                        frame_detections.append({
                            "class_name": class_name,
                            "confidence": conf,
                            "bbox": box.tolist(),
                            "track_id": track_id
                        })
                        frame_confidences.append(conf)
                        
                        # Aggregate class counts
                        objects_by_class[class_name] = objects_by_class.get(class_name, 0) + 1
                
                # Per-frame stats
                objects_per_frame.append(len(frame_detections))
                confidence_per_frame.append(
                    sum(frame_confidences) / len(frame_confidences) if frame_confidences else 0.0
                )
                speed_per_frame.append(inference_time_ms)
                
                # We store a sample of detections to avoid huge lists
                all_detections.extend(frame_detections)
                
                annotated_frame = results[0].plot()
                out.write(annotated_frame)
                frames_processed += 1
                
                # Report progress every 5 frames
                if progress_callback and (frames_processed % 5 == 0 or frames_processed == total_frames_count):
                    # Detection runs from 15% to 85% of total progress
                    detection_progress = 15.0 + (frames_processed / max(total_frames_count, 1)) * 70.0
                    progress_callback(
                        frames_processed, total_frames_count,
                        "Running Detection", min(detection_progress, 85.0)
                    )
            else:
                break
                
        cap.release()
        out.release()
        
        # Stage 4: Generating output
        if progress_callback:
            progress_callback(frames_processed, total_frames_count, "Generating Output Video", 90.0)
        
        # Stage 5: Saving results
        if progress_callback:
            progress_callback(frames_processed, total_frames_count, "Saving Results", 95.0)
        
        processing_time_ms = (time.time() - overall_start) * 1000
        avg_inference_time = total_inference_time / frames_processed if frames_processed > 0 else 0
        
        return {
            "detections": all_detections,
            "avg_inference_time": avg_inference_time,
            "total_frames": frames_processed,
            "objects_by_class": objects_by_class,
            "objects_per_frame": objects_per_frame,
            "confidence_per_frame": confidence_per_frame,
            "speed_per_frame": speed_per_frame,
            "processing_time_ms": processing_time_ms,
        }

yolo_service = YOLOService()
