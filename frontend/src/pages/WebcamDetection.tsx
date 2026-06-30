import { useRef, useState, useEffect } from 'react';
import { Camera, StopCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

const WebcamDetection = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setIsStreaming(true);
        connectWebSocket();
      }
    } catch (err) {
      console.error("Error accessing webcam:", err);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      const tracks = stream.getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
    }
    setIsStreaming(false);
  };

  const connectWebSocket = () => {
    const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:8000/api/v1/detect/webcam';
    wsRef.current = new WebSocket(wsUrl);
    
    wsRef.current.onopen = () => {
      console.log('WebSocket connected');
      requestAnimationFrame(sendFrame);
    };

    wsRef.current.onmessage = async (event) => {
      // Receive annotated frame
      const blob = event.data;
      const img = new Image();
      img.onload = () => {
        if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d');
          canvasRef.current.width = img.width;
          canvasRef.current.height = img.height;
          ctx?.drawImage(img, 0, 0);
        }
        if (isStreaming) {
          requestAnimationFrame(sendFrame);
        }
      };
      img.src = URL.createObjectURL(blob);
    };
  };

  const sendFrame = () => {
    if (videoRef.current && wsRef.current?.readyState === WebSocket.OPEN && isStreaming) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      
      canvas.toBlob(blob => {
        if (blob) {
          wsRef.current?.send(blob);
        }
      }, 'image/jpeg', 0.8);
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Real-Time Webcam Detection</h2>
          <p className="text-muted-foreground">Live object detection and tracking using YOLOv11</p>
        </div>
        <Button 
          variant={isStreaming ? "destructive" : "default"}
          onClick={isStreaming ? stopCamera : startCamera}
        >
          {isStreaming ? <><StopCircle className="mr-2 h-4 w-4"/> Stop Camera</> : <><Camera className="mr-2 h-4 w-4"/> Start Camera</>}
        </Button>
      </div>

      <div className="bg-card border border-border rounded-xl p-4 overflow-hidden relative shadow-lg min-h-[500px] flex items-center justify-center">
        {/* Hidden video element for capturing raw frames */}
        <video ref={videoRef} autoPlay playsInline muted className="hidden" />
        
        {/* Canvas to display annotated frames from backend */}
        <canvas ref={canvasRef} className={`w-full h-auto max-h-[70vh] object-contain rounded-lg ${!isStreaming && 'hidden'}`} />
        
        {!isStreaming && (
          <div className="text-center text-muted-foreground">
            <Camera className="w-16 h-16 mx-auto mb-4 opacity-20" />
            <p>Click "Start Camera" to begin real-time detection.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default WebcamDetection;
