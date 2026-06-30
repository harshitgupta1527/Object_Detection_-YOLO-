import argparse
import os
import torch
from ultralytics import YOLO

def main():
    parser = argparse.ArgumentParser(description="Validate YOLO model on BDD100K")
    parser.add_argument("--data", type=str, default="datasets/bdd100k/bdd100k.yaml", help="Path to data YAML")
    parser.add_argument("--model", type=str, default="runs/train/bdd100k_model/weights/best.pt", help="Model to validate")
    parser.add_argument("--batch", type=int, default=16, help="Batch size")
    parser.add_argument("--imgsz", type=int, default=640, help="Image size")
    parser.add_argument("--device", type=str, default="", help="cuda device, i.e. 0 or 0,1,2,3 or cpu")
    parser.add_argument("--project", type=str, default="runs/val", help="Save to project/name")
    parser.add_argument("--name", type=str, default="bdd100k_val", help="Save to project/name")
    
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
            
    print(f"Using device: {device}")
    
    if not os.path.exists(args.model):
        print(f"Warning: Model {args.model} not found. Falling back to yolo11n.pt")
        args.model = "yolo11n.pt"

    # Load model
    model = YOLO(args.model)
    
    # Validate model
    metrics = model.val(
        data=args.data,
        batch=args.batch,
        imgsz=args.imgsz,
        device=device,
        project=args.project,
        name=args.name,
        plots=True, # Saves PR curves, confusion matrix
    )
    
    print("\nValidation completed!")
    print(f"Results saved to: {os.path.join(args.project, args.name)}")
    print(f"mAP50-95: {metrics.box.map}")
    print(f"mAP50: {metrics.box.map50}")

if __name__ == "__main__":
    main()
