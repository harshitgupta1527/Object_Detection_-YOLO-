import os
import sys
import json
import zipfile
import argparse
from pathlib import Path

# BDD100K Classes to YOLO indices mapping
BDD100K_CLASSES = [
    "pedestrian",
    "rider",
    "car",
    "bus",
    "truck",
    "motorcycle",
    "bicycle",
    "traffic light",
    "traffic sign",
    "train"
]
CLASS_MAP = {name: i for i, name in enumerate(BDD100K_CLASSES)}
# Also handle variations if present
CLASS_MAP["person"] = 0 
CLASS_MAP["vehicle"] = 2 

def print_instructions():
    print("=" * 60)
    print(" BDD100K Dataset Setup for YOLO")
    print("=" * 60)
    print("1. Register at https://bdd-data.berkeley.edu/")
    print("2. Download the following files:")
    print("   - bdd100k_images_100k.zip (Images)")
    print("   - bdd100k_labels_release2065.zip (Labels)")
    print("3. Place the downloaded ZIP files in a designated directory.")
    print("4. Run this script pointing to that directory.")
    print("=" * 60)

def convert_to_yolo(json_path, output_dir, image_width=1280, image_height=720):
    print(f"Converting annotations from {json_path}...")
    if not os.path.exists(json_path):
        print(f"Error: Label file {json_path} not found.")
        return False
        
    os.makedirs(output_dir, exist_ok=True)
    with open(json_path, 'r') as f:
        data = json.load(f)
        
    for item in data:
        img_name = item['name']
        txt_name = os.path.splitext(img_name)[0] + '.txt'
        txt_path = os.path.join(output_dir, txt_name)
        
        with open(txt_path, 'w') as f:
            if 'labels' in item and item['labels'] is not None:
                for label in item['labels']:
                    category = label['category']
                    if category not in CLASS_MAP:
                        continue
                        
                    cls_id = CLASS_MAP[category]
                    
                    if 'box2d' not in label:
                        continue
                        
                    box2d = label['box2d']
                    x1 = box2d['x1']
                    y1 = box2d['y1']
                    x2 = box2d['x2']
                    y2 = box2d['y2']
                    
                    # YOLO format: cls x_center y_center width height (normalized)
                    x_center = (x1 + x2) / 2.0 / image_width
                    y_center = (y1 + y2) / 2.0 / image_height
                    width = (x2 - x1) / image_width
                    height = (y2 - y1) / image_height
                    
                    # Ensure values are strictly within [0, 1]
                    x_center = max(0.0, min(1.0, x_center))
                    y_center = max(0.0, min(1.0, y_center))
                    width = max(0.0, min(1.0, width))
                    height = max(0.0, min(1.0, height))
                    
                    f.write(f"{cls_id} {x_center:.6f} {y_center:.6f} {width:.6f} {height:.6f}\n")
    return True

def generate_yaml(base_dir):
    yaml_path = os.path.join(base_dir, "bdd100k.yaml")
    
    yaml_content = f"""# BDD100K Dataset Configuration for YOLO

path: {os.path.abspath(base_dir)}  # dataset root dir
train: images/train  # train images (relative to 'path')
val: images/val  # val images (relative to 'path')

# Classes
names:
  0: pedestrian
  1: rider
  2: car
  3: bus
  4: truck
  5: motorcycle
  6: bicycle
  7: traffic light
  8: traffic sign
  9: train
"""
    with open(yaml_path, 'w') as f:
        f.write(yaml_content)
    print(f"Generated YAML config at {yaml_path}")
    return yaml_path

def main():
    parser = argparse.ArgumentParser(description="BDD100K Dataset Setup Utility")
    parser.add_argument("--source-dir", type=str, help="Directory containing the downloaded ZIP files")
    parser.add_argument("--output-dir", type=str, default="datasets/bdd100k", help="Directory to set up the dataset")
    parser.add_argument("--skip-extract", action="store_true", help="Skip extracting ZIP files if already extracted")
    parser.add_argument("--instructions", action="store_true", help="Show download instructions")
    
    args = parser.parse_args()
    
    if args.instructions or not args.source_dir:
        print_instructions()
        if not args.source_dir:
            sys.exit(0)
            
    source_dir = Path(args.source_dir)
    output_dir = Path(args.output_dir)
    
    images_zip = source_dir / "bdd100k_images_100k.zip"
    labels_zip = source_dir / "bdd100k_labels_release2065.zip"
    
    if not args.skip_extract:
        if not images_zip.exists() or not labels_zip.exists():
            print(f"Error: Missing ZIP files in {source_dir}")
            print(f"Ensure both {images_zip.name} and {labels_zip.name} are present.")
            sys.exit(1)
            
        print("Extracting images...")
        with zipfile.ZipFile(images_zip, 'r') as zip_ref:
            for member in zip_ref.namelist():
                if member.startswith('bdd100k/images/100k/train/') and member.endswith('.jpg'):
                    basename = os.path.basename(member)
                    target_path = output_dir / 'images' / 'train' / basename
                    os.makedirs(target_path.parent, exist_ok=True)
                    with zip_ref.open(member) as source, open(target_path, "wb") as target:
                        target.write(source.read())
                elif member.startswith('bdd100k/images/100k/val/') and member.endswith('.jpg'):
                    basename = os.path.basename(member)
                    target_path = output_dir / 'images' / 'val' / basename
                    os.makedirs(target_path.parent, exist_ok=True)
                    with zip_ref.open(member) as source, open(target_path, "wb") as target:
                        target.write(source.read())
                        
        print("Extracting labels...")
        with zipfile.ZipFile(labels_zip, 'r') as zip_ref:
            zip_ref.extractall(output_dir / "temp_labels")
            
    else:
        print("Skipping extraction as requested.")

    temp_labels_dir = output_dir / "temp_labels" / "bdd100k" / "labels" / "100k"
    
    if args.skip_extract and not temp_labels_dir.exists():
        print(f"Warning: Expected label dir {temp_labels_dir} does not exist. Update paths if manually extracted.")
    
    if temp_labels_dir.exists():
        # Convert train labels
        train_json = temp_labels_dir / "train" / "bdd100k_labels_images_train.json"
        if train_json.exists():
            convert_to_yolo(str(train_json), str(output_dir / "labels" / "train"))
        else:
            train_json_alt = temp_labels_dir / "bdd100k_labels_images_train.json"
            if train_json_alt.exists():
                convert_to_yolo(str(train_json_alt), str(output_dir / "labels" / "train"))
                
        # Convert val labels
        val_json = temp_labels_dir / "val" / "bdd100k_labels_images_val.json"
        if val_json.exists():
            convert_to_yolo(str(val_json), str(output_dir / "labels" / "val"))
        else:
            val_json_alt = temp_labels_dir / "bdd100k_labels_images_val.json"
            if val_json_alt.exists():
                convert_to_yolo(str(val_json_alt), str(output_dir / "labels" / "val"))
    
    # Generate YAML
    generate_yaml(str(output_dir))
    
    # Validate
    train_imgs = len(list((output_dir / "images" / "train").glob("*.jpg"))) if (output_dir / "images" / "train").exists() else 0
    val_imgs = len(list((output_dir / "images" / "val").glob("*.jpg"))) if (output_dir / "images" / "val").exists() else 0
    train_lbls = len(list((output_dir / "labels" / "train").glob("*.txt"))) if (output_dir / "labels" / "train").exists() else 0
    val_lbls = len(list((output_dir / "labels" / "val").glob("*.txt"))) if (output_dir / "labels" / "val").exists() else 0
    
    print("\nDataset Validation:")
    print(f"Train Images: {train_imgs} | Train Labels: {train_lbls}")
    print(f"Val Images:   {val_imgs} | Val Labels:   {val_lbls}")
    
    if train_imgs > 0 and train_imgs >= train_lbls:
        print("\nSetup complete! You can now use bdd100k.yaml for training.")
    else:
        print("\nWarning: Dataset validation failed or found 0 images. Check extraction.")

if __name__ == "__main__":
    main()
