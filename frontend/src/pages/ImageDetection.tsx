import { useState } from 'react';
import { Upload, Image as ImageIcon, Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';

const ImageDetection = () => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setPreview(URL.createObjectURL(file));
      setResult(null);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setLoading(true);
    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const res = await api.post('/detect/image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setResult(res.data);
    } catch (error) {
      console.error('Detection failed', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Image Detection</h2>
          <p className="text-muted-foreground">Upload an image to detect objects using YOLOv11</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-4">
          <div className="border-2 border-dashed border-border rounded-xl p-12 text-center bg-card hover:bg-accent/50 transition-colors cursor-pointer relative">
            <input type="file" accept="image/*" onChange={handleFileChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
            <div className="flex flex-col items-center">
              <Upload className="w-12 h-12 text-muted-foreground mb-4" />
              <p className="text-sm font-medium">Drag and drop or click to upload</p>
              <p className="text-xs text-muted-foreground mt-1">Supports JPG, PNG, JPEG</p>
            </div>
          </div>
          
          {preview && (
            <div className="space-y-4">
              <div className="rounded-xl overflow-hidden border border-border shadow-sm">
                <img src={preview} alt="Preview" className="w-full h-auto object-cover" />
              </div>
              <Button onClick={handleUpload} disabled={loading} className="w-full h-12 text-lg">
                {loading ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Processing...</> : 'Run Detection'}
              </Button>
            </div>
          )}
        </div>

        <div>
          {result ? (
            <div className="space-y-4">
              <div className="rounded-xl overflow-hidden border border-primary/50 shadow-lg relative group">
                <div className="absolute top-4 left-4 bg-background/80 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-semibold">
                  Detected {result.total_objects} Objects
                </div>
                {/* Constructing the full URL for the image */}
                <img src={`http://localhost:8000${result.processed_file_path}`} alt="Result" className="w-full h-auto object-cover" />
              </div>
              
              <div className="bg-card border border-border rounded-xl p-6">
                <h3 className="text-lg font-semibold mb-4">Detection Results</h3>
                <div className="grid grid-cols-2 gap-4 text-sm mb-6">
                  <div className="p-3 bg-accent rounded-lg">
                    <p className="text-muted-foreground mb-1">Inference Time</p>
                    <p className="font-semibold text-lg">{result.inference_time_ms.toFixed(1)} ms</p>
                  </div>
                  <div className="p-3 bg-accent rounded-lg">
                    <p className="text-muted-foreground mb-1">Avg Confidence</p>
                    <p className="font-semibold text-lg">{(result.avg_confidence * 100).toFixed(1)}%</p>
                  </div>
                </div>
                <Button variant="outline" className="w-full" onClick={() => window.open(`http://localhost:8000${result.processed_file_path}`, '_blank')}>
                  <Download className="mr-2 h-4 w-4" /> Download Annotated Image
                </Button>
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground border border-border border-dashed rounded-xl p-8 bg-card/50">
              <ImageIcon className="w-16 h-16 mb-4 opacity-20" />
              <p>Upload an image and run detection to see results here.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImageDetection;
