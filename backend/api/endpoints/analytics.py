from typing import Any
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta

from api import deps
from database.session import get_db
from database.models import User, DetectionLog
from schemas.detection import AnalyticsResponse

router = APIRouter()

@router.get("/dashboard", response_model=AnalyticsResponse)
def get_analytics_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user)
) -> Any:
    user_logs = db.query(DetectionLog).filter(DetectionLog.user_id == current_user.id)
    
    total_images = user_logs.filter(DetectionLog.media_type == 'image').count()
    total_videos = user_logs.filter(DetectionLog.media_type == 'video').count()
    
    # Calculate averages
    avg_conf = db.query(func.avg(DetectionLog.avg_confidence)).filter(
        DetectionLog.user_id == current_user.id,
        DetectionLog.avg_confidence.isnot(None)
    ).scalar() or 0.0
    
    avg_time = db.query(func.avg(DetectionLog.inference_time_ms)).filter(
        DetectionLog.user_id == current_user.id,
        DetectionLog.inference_time_ms.isnot(None)
    ).scalar() or 0.0
    
    total_objects = db.query(func.sum(DetectionLog.total_objects)).filter(
        DetectionLog.user_id == current_user.id
    ).scalar() or 0
    
    # Parse real detections from JSON
    detections_by_class = {}
    logs = user_logs.all()
    for log in logs:
        if log.detection_results:
            for det in log.detection_results:
                c_name = det.get("class_name", "unknown")
                detections_by_class[c_name] = detections_by_class.get(c_name, 0) + 1
    
    # Sort and take top 10 for dashboard display
    sorted_classes = dict(sorted(detections_by_class.items(), key=lambda item: item[1], reverse=True)[:10])
    
    # Last 7 days activity
    daily_activity = []
    today = datetime.utcnow().date()
    for i in range(7):
        day = today - timedelta(days=i)
        count = user_logs.filter(func.date(DetectionLog.created_at) == day).count()
        daily_activity.append({
            "date": day.strftime("%Y-%m-%d"),
            "count": count
        })
    daily_activity.reverse()

    return AnalyticsResponse(
        total_images=total_images,
        total_videos=total_videos,
        total_objects_detected=int(total_objects),
        objects_detected=int(total_objects),
        average_confidence=float(avg_conf),
        average_inference_time_ms=float(avg_time),
        average_processing_time=float(avg_time),
        detections_by_class=sorted_classes,
        daily_activity=daily_activity,
        recent_detections=[],
        model_status="Ready"
    )
