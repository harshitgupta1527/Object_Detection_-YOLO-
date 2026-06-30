from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, JSON, Boolean
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database.session import Base

class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    full_name = Column(String, nullable=True)
    is_active = Column(Boolean, default=True)
    is_superuser = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    detections = relationship("DetectionLog", back_populates="user", cascade="all, delete-orphan")

class DetectionLog(Base):
    __tablename__ = "detection_logs"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    media_type = Column(String) # 'image', 'video', 'webcam'
    original_file_path = Column(String, nullable=True)
    processed_file_path = Column(String, nullable=True)
    
    # JSON array of objects detected with classes and confidences
    detection_results = Column(JSON, default=list) 
    
    status = Column(String, default="completed") # 'processing', 'completed', 'failed'
    progress = Column(Float, default=100.0)
    error_message = Column(String, nullable=True)
    video_metadata = Column(JSON, nullable=True) # stores fps, duration, etc.
    
    inference_time_ms = Column(Float, nullable=True)
    total_objects = Column(Integer, default=0)
    avg_confidence = Column(Float, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    user = relationship("User", back_populates="detections")
