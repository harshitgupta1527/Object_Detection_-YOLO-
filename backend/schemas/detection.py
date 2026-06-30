from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import datetime

class DetectionResult(BaseModel):
    class_name: str
    confidence: float
    bbox: List[float] # [x1, y1, x2, y2]
    track_id: Optional[int] = None

class DetectionLogResponse(BaseModel):
    id: int
    user_id: int
    media_type: str
    original_file_path: Optional[str] = None
    processed_file_path: Optional[str] = None
    detection_results: List[Dict[str, Any]]
    inference_time_ms: Optional[float] = None
    total_objects: int
    avg_confidence: Optional[float] = None
    created_at: datetime
    status: Optional[str] = "completed"
    progress: Optional[float] = 100.0
    error_message: Optional[str] = None
    video_metadata: Optional[Dict[str, Any]] = None
    
    class Config:
        from_attributes = True

class AnalyticsResponse(BaseModel):
    total_images: int
    total_videos: int
    total_objects_detected: int
    objects_detected: int
    average_confidence: float
    average_inference_time_ms: float
    average_processing_time: float
    detections_by_class: Dict[str, int]
    daily_activity: List[Dict[str, Any]]
    recent_detections: List[Dict[str, Any]]
    model_status: str

# --- Video Detection Workflow Schemas ---

class VideoUploadResponse(BaseModel):
    detection_id: int
    filename: str
    original_name: str
    file_size: int
    width: int
    height: int
    fps: float
    duration: float
    frame_count: int
    thumbnail_url: str
    status: str

class VideoProgressResponse(BaseModel):
    detection_id: int
    status: str  # 'uploaded', 'processing', 'completed', 'failed'
    progress: float  # 0-100
    current_stage: str  # human-readable stage label
    error_message: Optional[str] = None

class VideoResultResponse(BaseModel):
    detection_id: int
    status: str
    original_video_url: str
    processed_video_url: str
    thumbnail_url: str
    # Summary stats
    total_frames: int
    total_objects: int
    avg_confidence: float
    avg_fps: float
    processing_time_ms: float
    inference_time_ms: float
    # Per-class breakdown
    objects_by_class: Dict[str, int]
    # Per-frame data for charts
    objects_per_frame: List[int]
    confidence_per_frame: List[float]
    speed_per_frame: List[float]
    # Video metadata
    width: int
    height: int
    fps: float
    duration: float
    original_name: str
    created_at: datetime

    class Config:
        from_attributes = True
