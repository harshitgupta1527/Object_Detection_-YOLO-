import argparse
import os
from ultralytics import YOLO

def main():
    parser = argparse.ArgumentParser(description="Export YOLO model")
    parser.add_argument("--model", type=str, default="runs/train/bdd100k_model/weights/best.pt", help="Model to export")
    parser.add_argument("--format", type=str, default="onnx", help="Format to export (onnx, engine, coreml, etc.)")
    
    args = parser.parse_args()

    if not os.path.exists(args.model):
        print(f"Error: Model {args.model} not found. Cannot export.")
        return

    # Load model
    model = YOLO(args.model)
    
    # Export model
    print(f"Exporting model to {args.format}...")
    success = model.export(format=args.format)
    
    if success:
        print(f"\nExport completed successfully! Exported path: {success}")
    else:
        print("\nExport failed.")

if __name__ == "__main__":
    main()
