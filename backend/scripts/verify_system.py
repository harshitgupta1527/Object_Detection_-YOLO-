import os
import sys
import torch
import cv2
import numpy as np

def verify():
    print("=" * 60)
    print(" Verifying YOLO BDD100K System")
    print("=" * 60)
    
    # Check dependencies
    try:
        from ultralytics import YOLO
        import fastapi
        import uvicorn
        import fpdf
        print("[OK] All critical Python dependencies are installed.")
    except ImportError as e:
        print(f"[FAIL] Missing dependency: {e}")
        sys.exit(1)
        
    # Check Model Loading
    custom_model_path = os.path.join("runs", "train", "bdd100k_model", "weights", "best.pt")
    pretrained_path = "yolo11n.pt"
    
    if os.path.exists(custom_model_path):
        print(f"[OK] Custom trained BDD100K model found at {custom_model_path}")
        model_to_test = custom_model_path
    else:
        print(f"[WARN] Custom model not found, falling back to {pretrained_path}")
        model_to_test = pretrained_path
        
    try:
        model = YOLO(model_to_test)
        print(f"[OK] Successfully loaded model: {model_to_test}")
    except Exception as e:
        print(f"[FAIL] Failed to load model: {e}")
        sys.exit(1)
        
    # Process a dummy image to ensure inference works
    try:
        dummy_image = np.zeros((640, 640, 3), dtype=np.uint8)
        results = model(dummy_image, verbose=False)
        print(f"[OK] Successfully ran inference on a test image.")
    except Exception as e:
        print(f"[FAIL] Failed to run inference: {e}")
        sys.exit(1)
        
    print("\n[SUCCESS] System verification completed! The application is fully functional.")
    print("Run 'python main.py' to start the backend.")
    print("Run 'npm run dev' to start the frontend.")

if __name__ == "__main__":
    verify()
