import argparse
import os
import torch
from ultralytics import YOLO

def main():
    parser = argparse.ArgumentParser(description="Run YOLO inference")
    parser.add_argument("--source", type=str, required=True, help="Path to image/video or '0' for webcam")
    parser.add_argument("--model", type=str, default="runs/train/bdd100k_model/weights/best.pt", help="Model to use")
    parser.add_argument("--device", type=str, default="", help="cuda device, i.e. 0 or 0,1,2,3 or cpu")
    parser.add_argument("--project", type=str, default="runs/predict", help="Save to project/name")
    parser.add_argument("--name", type=str, default="bdd100k_pred", help="Save to project/name")
    
    args = parser.parse_args()

    # Determine device
    if args.device:
        device = args.device
    else:
        # Auto-detect
        if torch.cuda.is_available():
            device = "0"
        else:
            device = "cpu"
            
    if not os.path.exists(args.model):
        print(f"Warning: Model {args.model} not found. Falling back to yolo11n.pt")
        args.model = "yolo11n.pt"

    # Load model
    model = YOLO(args.model)
    
    # Run inference
    results = model.predict(
        source=args.source,
        device=device,
        project=args.project,
        name=args.name,
        save=True, # Saves annotated images/videos
        show=True, # Show on screen
    )
    
    print("\nInference completed!")
    print(f"Results saved to: {os.path.join(args.project, args.name)}")

if __name__ == "__main__":
    main()
