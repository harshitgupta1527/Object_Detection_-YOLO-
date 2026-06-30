import argparse
import os
import torch
from ultralytics import YOLO

def main():
    parser = argparse.ArgumentParser(description="Train YOLO model on BDD100K")
    parser.add_argument("--data", type=str, default="datasets/bdd100k/bdd100k.yaml", help="Path to data YAML")
    parser.add_argument("--model", type=str, default="yolo11n.pt", help="Base model to start with")
    parser.add_argument("--epochs", type=int, default=100, help="Number of training epochs")
    parser.add_argument("--batch", type=int, default=16, help="Batch size")
    parser.add_argument("--imgsz", type=int, default=640, help="Image size")
    parser.add_argument("--resume", action="store_true", help="Resume training from last checkpoint")
    parser.add_argument("--no-amp", action="store_true", help="Disable mixed precision training")
    parser.add_argument("--device", type=str, default="", help="cuda device, i.e. 0 or 0,1,2,3 or cpu")
    parser.add_argument("--project", type=str, default="runs/train", help="Save to project/name")
    parser.add_argument("--name", type=str, default="bdd100k_model", help="Save to project/name")
    
    args = parser.parse_args()

    # Determine device
    if args.device:
        device = args.device
    else:
        # Auto-detect
        if torch.cuda.is_available():
            num_gpus = torch.cuda.device_count()
            if num_gpus > 1:
                device = ",".join([str(i) for i in range(num_gpus)])
            else:
                device = "0"
        else:
            device = "cpu"
            
    print(f"Using device: {device}")
    
    model_path = args.model
    if args.resume:
        # Try to find last.pt in the project/name weights folder
        last_pt = os.path.join(args.project, args.name, "weights", "last.pt")
        if os.path.exists(last_pt):
            model_path = last_pt
            print(f"Resuming from {model_path}")
        else:
            print(f"Warning: {last_pt} not found. Starting from {args.model}")

    # Load model
    model = YOLO(model_path)
    
    # Train model
    results = model.train(
        data=args.data,
        epochs=args.epochs,
        batch=args.batch,
        imgsz=args.imgsz,
        resume=args.resume,
        amp=not args.no_amp, # Mixed precision is True by default
        device=device,
        project=args.project,
        name=args.name,
        save=True, # Saves best.pt and last.pt automatically
        plots=True, # Saves confusion matrix, loss curves, precision-recall curves
        val=True,
    )
    
    print("\nTraining completed!")
    print(f"Results saved to: {os.path.join(args.project, args.name)}")
    print("best.pt and last.pt are in the 'weights' subdirectory.")

if __name__ == "__main__":
    main()
