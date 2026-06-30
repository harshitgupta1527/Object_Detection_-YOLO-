from typing import Any, List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from api import deps
from database.session import get_db
from database.models import User, DetectionLog
from schemas.detection import DetectionLogResponse

router = APIRouter()

@router.get("/", response_model=List[DetectionLogResponse])
def get_history(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user)
) -> Any:
    logs = db.query(DetectionLog).filter(DetectionLog.user_id == current_user.id)\
             .order_by(DetectionLog.created_at.desc())\
             .offset(skip).limit(limit).all()
    return logs

@router.delete("/{log_id}")
def delete_history_item(
    log_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user)
) -> Any:
    log = db.query(DetectionLog).filter(
        DetectionLog.id == log_id, 
        DetectionLog.user_id == current_user.id
    ).first()
    
    if not log:
        raise HTTPException(status_code=404, detail="Detection log not found")
        
    db.delete(log)
    db.commit()
    return {"message": "Detection log deleted successfully"}
