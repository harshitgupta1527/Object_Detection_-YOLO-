from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from api.router import api_router
from core.config import settings
from database.session import engine, Base
import os
import traceback

# Create database tables
Base.metadata.create_all(bind=engine)

# Create upload directories
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
os.makedirs(settings.PROCESSED_DIR, exist_ok=True)
THUMBNAILS_DIR = os.path.join(os.path.dirname(settings.UPLOAD_DIR), "thumbnails")
os.makedirs(THUMBNAILS_DIR, exist_ok=True)

app = FastAPI(
    title="AI Object Detection Platform",
    description="Enterprise-Grade AI Object Detection API",
    version="1.0.0",
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve static files for uploaded and processed images/videos
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")
app.mount("/processed", StaticFiles(directory=settings.PROCESSED_DIR), name="processed")
app.mount("/thumbnails", StaticFiles(directory=THUMBNAILS_DIR), name="thumbnails")

app.include_router(api_router, prefix="/api/v1")

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    print(f"Global exception: {exc}")
    traceback.print_exc()
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error", "error": str(exc)},
    )

@app.get("/")
def read_root():
    return {"message": "Welcome to the AI Object Detection Platform API"}

@app.get("/health")
def health_check():
    return {"status": "healthy"}
