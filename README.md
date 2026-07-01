# Enterprise AI Object Detection Platform

A full-stack, production-ready AI Object Detection platform built with YOLO, FastAPI, and React.

## Project Overview
This application provides a comprehensive interface for AI object detection. It allows users to:
- Upload images and instantly detect objects using YOLO.
- Batch process videos asynchronously in the background with robust thread-safe YOLO tracking.
- Universal H.264 video conversion for seamless browser playback.
- Connect a webcam for real-time inference via WebSockets.
- Track detections over time with interactive analytics and history.
- Secure their data with JWT-based authentication.

## Screenshots

<div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px;">
  <img src="./assets/landing_page.png" alt="Landing Page" width="100%">
  <img src="./assets/dashboard_page.png" alt="Dashboard" width="100%">
  <img src="./assets/video_detection_page.png" alt="Video Detection" width="100%">
  <img src="./assets/reports_page.png" alt="Reports Page" width="100%">
</div>

## Folder Structure
```text
object-detection-platform/
├── assets/        # Screenshots and static assets
├── backend/
│   ├── api/
│   ├── core/
│   ├── database/
│   ├── schemas/
│   ├── services/
│   ├── main.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── lib/
│   │   ├── pages/
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── tailwind.config.ts
│   └── vite.config.ts
├── uploads/       # Created automatically
├── processed/     # Created automatically
└── README.md
```

## Installation

### Prerequisites
- Python 3.9+
- Node.js 18+
- npm

### 1. Backend Setup

Open a terminal and navigate to the `backend` directory:
```bash
cd backend
python -m venv venv

# Windows
venv\Scripts\activate

# Linux/macOS
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Environment Variables

The backend uses SQLite by default for development. To run it immediately, you don't need to change anything. 

If you want to customize settings or use PostgreSQL in the future, copy the `.env.example` file to `.env`:
```bash
cp .env.example .env
```
*(In the `.env` file, you can modify `DATABASE_URL` to point to a PostgreSQL instance instead of the default `sqlite:///./sql_app.db`)*

### 3. Frontend Setup

Open a second terminal and navigate to the `frontend` directory:
```bash
cd frontend

# Install dependencies
npm install
```

## Running the Application

**Step 1: Start the Backend Server**
Ensure your virtual environment is activated in the backend folder, then run:
```bash
cd backend
uvicorn main:app --reload
```
The API will be available at `http://localhost:8000`
Swagger UI Documentation: `http://localhost:8000/docs`

**Step 2: Start the Frontend Application**
In your second terminal in the frontend folder, run:
```bash
cd frontend
npm run dev
```
The application will be available at `http://localhost:5173`

## Troubleshooting

- **Database Errors**: By default, SQLite is used and the database file (`sql_app.db`) is generated automatically. If you encounter schema errors, delete `sql_app.db` and restart the backend.
- **Port Conflicts**: Ensure ports `8000` and `5173` are not being used by other applications.
- **YOLO Model Downloads**: The first time you run a detection, the YOLO model (`yolov8n.pt` or `yolo11n.pt`) will automatically download. This might take a moment depending on your internet connection.


**Intern ID:CMPPJXZLO0**
