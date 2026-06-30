import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Upload, Play, Download, Loader2, CheckCircle2, XCircle,
  FileVideo, Clock, Gauge, Eye, BarChart3, Trash2,
  RefreshCw, Film, Zap, Target, ChevronDown, ChevronUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';
import {
  BarChart, Bar, LineChart, Line, AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';

// ─── Types ─────────────────────────────────────────────────────────────────

interface VideoMeta {
  detection_id: number;
  filename: string;
  original_name: string;
  file_size: number;
  width: number;
  height: number;
  fps: number;
  duration: number;
  frame_count: number;
  thumbnail_url: string;
  status: string;
}

interface ProgressData {
  detection_id: number;
  status: string;
  progress: number;
  current_stage: string;
  error_message: string | null;
}

interface VideoResult {
  detection_id: number;
  status: string;
  original_video_url: string;
  processed_video_url: string;
  thumbnail_url: string;
  total_frames: number;
  total_objects: number;
  avg_confidence: number;
  avg_fps: number;
  processing_time_ms: number;
  inference_time_ms: number;
  objects_by_class: Record<string, number>;
  objects_per_frame: number[];
  confidence_per_frame: number[];
  speed_per_frame: number[];
  width: number;
  height: number;
  fps: number;
  duration: number;
  original_name: string;
  created_at: string;
}

interface HistoryItem {
  id: number;
  media_type: string;
  status: string;
  progress: number;
  total_objects: number;
  avg_confidence: number | null;
  inference_time_ms: number | null;
  created_at: string;
  video_metadata: Record<string, any> | null;
  processed_file_path: string | null;
}

type WorkflowState = 'idle' | 'uploading' | 'uploaded' | 'processing' | 'completed' | 'error';

// ─── Constants ─────────────────────────────────────────────────────────────

const API_BASE = import.meta.env.VITE_API_URL?.replace('/api/v1', '') || 'http://localhost:8000';

const PIPELINE_STAGES = [
  'Uploading Video',
  'Extracting Frames',
  'Loading YOLO Model',
  'Running Detection',
  'Generating Output Video',
  'Saving Results',
  'Processing Complete',
];

const CHART_COLORS = [
  '#6366f1', '#8b5cf6', '#a78bfa', '#c4b5fd', '#818cf8',
  '#7c3aed', '#5b21b6', '#4f46e5', '#4338ca', '#3730a3',
];

// ─── Helpers ───────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

function formatDuration(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function formatMs(ms: number): string {
  if (ms < 1000) return `${ms.toFixed(0)} ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function stageIndex(stage: string): number {
  const idx = PIPELINE_STAGES.findIndex(
    (s) => stage.toLowerCase().includes(s.toLowerCase().split(' ')[0].toLowerCase()),
  );
  return idx >= 0 ? idx : 0;
}

// ─── Sub-components ────────────────────────────────────────────────────────

/** A single progress stage row */
function StageRow({
  label,
  stageIdx,
  activeIdx,
  progress,
}: {
  label: string;
  stageIdx: number;
  activeIdx: number;
  progress: number;
}) {
  const isComplete = stageIdx < activeIdx || (stageIdx === activeIdx && progress >= 100);
  const isActive = stageIdx === activeIdx && progress < 100;
  const isPending = stageIdx > activeIdx;

  let barWidth = 0;
  if (isComplete) barWidth = 100;
  else if (isActive) {
    // Map overall progress to a per-stage estimate
    const stageProgress = Math.min(100, Math.max(0, ((progress - stageIdx * 14) / 14) * 100));
    barWidth = Math.max(5, stageProgress);
  }

  return (
    <div className="flex items-center gap-3">
      <div className="w-5 flex-shrink-0">
        {isComplete && <CheckCircle2 className="w-5 h-5 text-emerald-500" />}
        {isActive && <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />}
        {isPending && <div className="w-3 h-3 mx-1 rounded-full bg-muted-foreground/30" />}
      </div>
      <div className="flex-1">
        <p className={`text-sm font-medium ${isComplete ? 'text-emerald-500' : isActive ? 'text-indigo-300' : 'text-muted-foreground/50'}`}>
          {label}
        </p>
        <div className="mt-1 h-2 w-full rounded-full bg-muted/50 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ease-out ${isComplete ? 'bg-emerald-500' : isActive ? 'bg-indigo-500' : 'bg-transparent'}`}
            style={{ width: `${barWidth}%` }}
          />
        </div>
      </div>
    </div>
  );
}

/** Stat card used in detection summary */
function StatCard({ label, value, icon: Icon, color = 'text-primary' }: {
  label: string;
  value: string | number;
  icon: any;
  color?: string;
}) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 flex items-start gap-3 hover:border-primary/30 transition-colors">
      <div className={`p-2 rounded-lg bg-primary/10 ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-lg font-bold mt-0.5">{value}</p>
      </div>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────

const VideoDetection = () => {
  // Workflow state machine
  const [state, setState] = useState<WorkflowState>('idle');
  const [, setSelectedFile] = useState<File | null>(null);
  const [videoMeta, setVideoMeta] = useState<VideoMeta | null>(null);
  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [result, setResult] = useState<VideoResult | null>(null);
  const [error, setError] = useState<string>('');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [activeChart, setActiveChart] = useState(0);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ─── Load history on mount ───────────────────────────────────────────────
  const loadHistory = useCallback(async () => {
    try {
      const res = await api.get('/history');
      const videos = (res.data as HistoryItem[]).filter((h) => h.media_type === 'video');
      setHistory(videos);
    } catch {
      // History is non-critical
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // ─── Cleanup polling on unmount ──────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // ─── Step 1: File Selection → Upload → Metadata ─────────────────────────
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0]) return;
    const file = e.target.files[0];
    setSelectedFile(file);
    setError('');
    setResult(null);
    setProgress(null);
    setState('uploading');

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await api.post('/detect/video/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setVideoMeta(res.data);
      setState('uploaded');
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Failed to upload video.';
      setError(msg);
      setState('error');
    }
  };

  // ─── Step 2 & 3: Process → Poll Progress ────────────────────────────────
  const handleProcess = async () => {
    if (!videoMeta) return;
    setState('processing');
    setError('');

    try {
      await api.post(`/detect/video/process/${videoMeta.detection_id}`);

      // Start polling progress every second
      pollRef.current = setInterval(async () => {
        try {
          const res = await api.get(`/detect/video/progress/${videoMeta.detection_id}`);
          const data = res.data as ProgressData;
          setProgress(data);

          if (data.status === 'completed') {
            if (pollRef.current) clearInterval(pollRef.current);
            pollRef.current = null;
            // Fetch full results
            try {
              const resultRes = await api.get(`/detect/video/result/${videoMeta.detection_id}`);
              setResult(resultRes.data);
              setState('completed');
              loadHistory();
            } catch {
              setError('Processing completed but failed to load results.');
              setState('error');
            }
          } else if (data.status === 'failed') {
            if (pollRef.current) clearInterval(pollRef.current);
            pollRef.current = null;
            setError(data.error_message || 'Processing failed.');
            setState('error');
          }
        } catch {
          // Single poll failure is ok, keep trying
        }
      }, 1000);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Failed to start processing.';
      setError(msg);
      setState('error');
    }
  };

  // ─── Retry handler ──────────────────────────────────────────────────────
  const handleRetry = () => {
    if (videoMeta && (state === 'error')) {
      // If we have an uploaded video, retry processing
      handleProcess();
    } else {
      // Full reset
      resetAll();
    }
  };

  const resetAll = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    setState('idle');
    setSelectedFile(null);
    setVideoMeta(null);
    setProgress(null);
    setResult(null);
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // ─── Delete history item ────────────────────────────────────────────────
  const handleDeleteHistory = async (id: number) => {
    try {
      await api.delete(`/history/${id}`);
      setHistory((prev) => prev.filter((h) => h.id !== id));
    } catch {
      // Non-critical
    }
  };

  // ─── Chart data builders ────────────────────────────────────────────────
  const chartData = result
    ? {
        classCounts: Object.entries(result.objects_by_class)
          .sort((a, b) => b[1] - a[1])
          .map(([name, count]) => ({ name, count })),

        confidenceDist: (() => {
          const buckets = Array.from({ length: 10 }, (_, i) => ({
            range: `${i * 10}-${(i + 1) * 10}%`,
            count: 0,
          }));
          result.confidence_per_frame.forEach((c) => {
            if (c > 0) {
              const idx = Math.min(Math.floor(c * 10), 9);
              buckets[idx].count++;
            }
          });
          return buckets;
        })(),

        objectsPerFrame: result.objects_per_frame.map((v, i) => ({ frame: i + 1, objects: v })),

        timeline: result.objects_per_frame.map((v, i) => ({
          frame: i + 1,
          objects: v,
          confidence: +(result.confidence_per_frame[i] * 100).toFixed(1),
        })),

        speed: result.speed_per_frame.map((v, i) => ({ frame: i + 1, ms: +v.toFixed(1) })),
      }
    : null;

  const chartTabs = ['Object Count', 'Confidence Dist.', 'Objects / Frame', 'Detection Timeline', 'Frame Speed'];

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-6xl mx-auto pb-12">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Video Detection</h2>
          <p className="text-muted-foreground">
            Upload a video, run YOLO detection, and explore frame-by-frame results.
          </p>
        </div>
        {state !== 'idle' && (
          <Button variant="outline" size="sm" onClick={resetAll}>
            <RefreshCw className="w-4 h-4 mr-1" /> New Video
          </Button>
        )}
      </div>

      {/* ── Step 1 & 2: Upload Zone + Metadata ────────────────────────────── */}
      {(state === 'idle' || state === 'uploading' || state === 'uploaded') && (
        <div className="bg-card border border-border rounded-xl p-8 shadow-sm">
          {/* Drop zone */}
          <div className="border-2 border-dashed border-border rounded-xl p-12 text-center hover:bg-accent/50 transition-colors cursor-pointer relative mb-6">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/avi,video/mov,video/mkv,video/webm,video/*"
              onChange={handleFileChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              disabled={state === 'uploading'}
            />
            <div className="flex flex-col items-center">
              {state === 'uploading' ? (
                <>
                  <Loader2 className="w-14 h-14 text-indigo-400 mb-4 animate-spin" />
                  <p className="text-lg font-medium">Uploading & Analyzing Video...</p>
                </>
              ) : (
                <>
                  <Upload className="w-14 h-14 text-primary mb-4" />
                  <p className="text-lg font-medium">Select Video File</p>
                  <p className="text-sm text-muted-foreground mt-2">MP4, AVI, MOV, MKV, WebM — up to 500 MB</p>
                </>
              )}
            </div>
          </div>

          {/* Metadata preview */}
          {videoMeta && state === 'uploaded' && (
            <div className="space-y-6">
              <div className="flex items-center gap-2 text-emerald-500 font-medium">
                <CheckCircle2 className="w-5 h-5" />
                Video Selected — Ready for Processing
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Thumbnail */}
                <div className="rounded-xl overflow-hidden border border-border shadow-sm bg-black">
                  <img
                    src={`${API_BASE}${videoMeta.thumbnail_url}`}
                    alt="Video thumbnail"
                    className="w-full h-auto object-contain"
                  />
                </div>

                {/* Info grid */}
                <div className="grid grid-cols-2 gap-3">
                  <InfoRow icon={FileVideo} label="File Name" value={videoMeta.original_name} span />
                  <InfoRow icon={FileVideo} label="File Size" value={formatBytes(videoMeta.file_size)} />
                  <InfoRow icon={Eye} label="Resolution" value={`${videoMeta.width} × ${videoMeta.height}`} />
                  <InfoRow icon={Gauge} label="FPS" value={String(videoMeta.fps)} />
                  <InfoRow icon={Clock} label="Duration" value={formatDuration(videoMeta.duration)} />
                  <InfoRow icon={Film} label="Frames" value={videoMeta.frame_count.toLocaleString()} />
                </div>
              </div>

              {/* Process button */}
              <Button onClick={handleProcess} className="w-full h-12 text-lg bg-indigo-600 hover:bg-indigo-700">
                <Play className="mr-2 h-5 w-5" /> Process Video
              </Button>
            </div>
          )}
        </div>
      )}

      {/* ── Step 3: Progress Pipeline ─────────────────────────────────────── */}
      {state === 'processing' && progress && (
        <div className="bg-card border border-border rounded-xl p-8 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
              Processing Video...
            </h3>
            <span className="text-sm font-mono text-muted-foreground">
              {progress.progress.toFixed(0)}%
            </span>
          </div>

          {/* Overall progress bar */}
          <div className="h-3 w-full rounded-full bg-muted/50 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-700 ease-out"
              style={{ width: `${progress.progress}%` }}
            />
          </div>

          {/* Stage breakdown */}
          <div className="space-y-3 pt-2">
            {PIPELINE_STAGES.map((stage, i) => (
              <StageRow
                key={stage}
                label={stage}
                stageIdx={i}
                activeIdx={stageIndex(progress.current_stage)}
                progress={progress.progress}
              />
            ))}
          </div>

          {/* Thumbnail reminder */}
          {videoMeta && (
            <div className="flex items-center gap-4 pt-4 border-t border-border">
              <img
                src={`${API_BASE}${videoMeta.thumbnail_url}`}
                alt="thumb"
                className="w-24 h-14 rounded-lg object-cover border border-border"
              />
              <div>
                <p className="text-sm font-medium">{videoMeta.original_name}</p>
                <p className="text-xs text-muted-foreground">
                  {videoMeta.width}×{videoMeta.height} · {videoMeta.fps} FPS · {formatDuration(videoMeta.duration)}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Error state ───────────────────────────────────────────────────── */}
      {state === 'error' && (
        <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-8 text-center space-y-4">
          <XCircle className="w-12 h-12 text-destructive mx-auto" />
          <h3 className="text-lg font-semibold text-destructive">Processing Failed</h3>
          <p className="text-sm text-destructive/80 max-w-md mx-auto">{error}</p>
          <div className="flex justify-center gap-3">
            <Button variant="outline" onClick={handleRetry}>
              <RefreshCw className="w-4 h-4 mr-2" /> Retry
            </Button>
            <Button variant="outline" onClick={resetAll}>
              Start Over
            </Button>
          </div>
        </div>
      )}

      {/* ── Step 4: Video Comparison ──────────────────────────────────────── */}
      {state === 'completed' && result && (
        <>
          {/* Processing Complete banner */}
          <div className="flex items-center gap-2 text-emerald-500 font-semibold text-lg">
            <CheckCircle2 className="w-6 h-6" /> Processing Complete
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Original Video */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Original Video</h4>
              <div className="rounded-xl overflow-hidden border border-border shadow-sm bg-black">
                <video
                  src={`${API_BASE}${result.original_video_url}`}
                  controls
                  className="w-full h-auto"
                  preload="metadata"
                />
              </div>
            </div>

            {/* Processed Video */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Processed Video</h4>
              <div className="rounded-xl overflow-hidden border border-primary/40 shadow-lg bg-black relative">
                <div className="absolute top-3 left-3 z-10 bg-background/80 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-semibold">
                  {result.total_objects} Objects Tracked
                </div>
                <video
                  src={`${API_BASE}${result.processed_video_url}`}
                  controls
                  className="w-full h-auto"
                  preload="metadata"
                />
              </div>
            </div>
          </div>

          {/* Video stats bar */}
          <div className="flex flex-wrap gap-4 text-sm text-muted-foreground bg-card border border-border rounded-xl px-6 py-3">
            <span>🎞️ {result.total_frames.toLocaleString()} frames</span>
            <span>⏱️ {result.fps} FPS</span>
            <span>⚡ {result.inference_time_ms.toFixed(1)} ms/frame</span>
            <span>🕐 {formatMs(result.processing_time_ms)} total</span>
            <span>📐 {result.width}×{result.height}</span>
          </div>

          {/* ── Step 5: Detection Summary ─────────────────────────────────── */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Detection Summary</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              <StatCard label="Total Frames" value={result.total_frames.toLocaleString()} icon={Film} />
              <StatCard label="Objects Detected" value={result.total_objects.toLocaleString()} icon={Target} color="text-violet-500" />
              <StatCard label="Avg Confidence" value={`${(result.avg_confidence * 100).toFixed(1)}%`} icon={Gauge} color="text-emerald-500" />
              <StatCard label="Avg FPS" value={result.avg_fps.toFixed(1)} icon={Zap} color="text-amber-500" />
              <StatCard label="Processing Time" value={formatMs(result.processing_time_ms)} icon={Clock} color="text-sky-500" />
              <StatCard label="Inference / Frame" value={`${result.inference_time_ms.toFixed(1)} ms`} icon={Gauge} color="text-pink-500" />
              {/* Per-class breakdown */}
              {Object.entries(result.objects_by_class)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 6)
                .map(([cls, cnt]) => (
                  <StatCard key={cls} label={cls} value={cnt.toLocaleString()} icon={Eye} color="text-indigo-400" />
                ))}
            </div>
          </div>

          {/* ── Step 6: Interactive Charts ────────────────────────────────── */}
          {chartData && (
            <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
              {/* Tab bar */}
              <div className="flex overflow-x-auto border-b border-border">
                {chartTabs.map((tab, i) => (
                  <button
                    key={tab}
                    onClick={() => setActiveChart(i)}
                    className={`px-5 py-3 text-sm font-medium whitespace-nowrap transition-colors ${
                      activeChart === i
                        ? 'text-primary border-b-2 border-primary bg-primary/5'
                        : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="p-6 h-80">
                {/* Object Count */}
                {activeChart === 0 && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData.classCounts}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px',
                        }}
                      />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                        {chartData.classCounts.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}

                {/* Confidence Distribution */}
                {activeChart === 1 && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData.confidenceDist}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="range" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px',
                        }}
                      />
                      <Bar dataKey="count" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}

                {/* Objects Per Frame */}
                {activeChart === 2 && (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData.objectsPerFrame}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="frame" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px',
                        }}
                      />
                      <Line type="monotone" dataKey="objects" stroke="#6366f1" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                )}

                {/* Detection Timeline */}
                {activeChart === 3 && (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData.timeline}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="frame" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis yAxisId="left" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px',
                        }}
                      />
                      <Area yAxisId="left" type="monotone" dataKey="objects" stroke="#6366f1" fill="#6366f1" fillOpacity={0.15} strokeWidth={2} />
                      <Area yAxisId="right" type="monotone" dataKey="confidence" stroke="#10b981" fill="#10b981" fillOpacity={0.1} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}

                {/* Frame Processing Speed */}
                {activeChart === 4 && (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData.speed}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="frame" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" unit=" ms" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px',
                        }}
                      />
                      <Line type="monotone" dataKey="ms" stroke="#f59e0b" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}

          {/* ── Step 7: Download Section ──────────────────────────────────── */}
          <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Download className="w-5 h-5" /> Downloads
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <DownloadButton
                label="Processed Video"
                icon={FileVideo}
                onClick={() => window.open(`${API_BASE}${result.processed_video_url}`, '_blank')}
              />
              <DownloadButton
                label="Detection Report (PDF)"
                icon={BarChart3}
                onClick={() => window.open(`${API_BASE}/api/v1/detect/video/report/${result.detection_id}/pdf`, '_blank')}
              />
              <DownloadButton
                label="CSV Results"
                icon={BarChart3}
                onClick={() => window.open(`${API_BASE}/api/v1/detect/video/report/${result.detection_id}/csv`, '_blank')}
              />
              <DownloadButton
                label="JSON Results"
                icon={BarChart3}
                onClick={() => window.open(`${API_BASE}/api/v1/detect/video/report/${result.detection_id}/json`, '_blank')}
              />
            </div>
          </div>
        </>
      )}

      {/* ── Step 8: History ───────────────────────────────────────────────── */}
      {history.length > 0 && (
        <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-6 py-4 hover:bg-accent/50 transition-colors"
            onClick={() => setShowHistory(!showHistory)}
          >
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <Clock className="w-5 h-5" /> Video Processing History
              <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full ml-1">
                {history.length}
              </span>
            </h3>
            {showHistory ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </button>

          {showHistory && (
            <div className="overflow-x-auto border-t border-border">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-muted-foreground uppercase bg-muted/50 border-b border-border">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Video</th>
                    <th className="px-6 py-3 font-semibold">Date</th>
                    <th className="px-6 py-3 font-semibold">Processing Time</th>
                    <th className="px-6 py-3 font-semibold">Objects</th>
                    <th className="px-6 py-3 font-semibold">Status</th>
                    <th className="px-6 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((item) => (
                    <tr key={item.id} className="border-b border-border hover:bg-accent/50 transition-colors">
                      <td className="px-6 py-3 font-medium max-w-[200px] truncate">
                        {item.video_metadata?.original_name || `Video #${item.id}`}
                      </td>
                      <td className="px-6 py-3 text-muted-foreground">
                        {new Date(item.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-3 text-muted-foreground">
                        {item.video_metadata?.processing_time_ms
                          ? formatMs(item.video_metadata.processing_time_ms)
                          : '—'}
                      </td>
                      <td className="px-6 py-3 font-medium">{item.total_objects}</td>
                      <td className="px-6 py-3">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="px-6 py-3 text-right space-x-1">
                        {item.processed_file_path && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Download"
                            onClick={() =>
                              window.open(`${API_BASE}${item.processed_file_path}`, '_blank')
                            }
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleDeleteHistory(item.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ─── Small Helper Components ───────────────────────────────────────────────

function InfoRow({
  icon: Icon,
  label,
  value,
  span,
}: {
  icon: any;
  label: string;
  value: string;
  span?: boolean;
}) {
  return (
    <div className={`flex items-center gap-3 p-3 rounded-lg bg-accent/50 ${span ? 'col-span-2' : ''}`}>
      <Icon className="w-4 h-4 text-muted-foreground flex-shrink-0" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium truncate">{value}</p>
      </div>
    </div>
  );
}

function DownloadButton({
  label,
  icon: Icon,
  onClick,
}: {
  label: string;
  icon: any;
  onClick: () => void;
}) {
  return (
    <Button
      variant="outline"
      className="justify-start gap-2 h-auto py-3"
      onClick={onClick}
    >
      <Icon className="w-4 h-4 text-primary" />
      <span className="text-sm">{label}</span>
    </Button>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; text: string; label: string }> = {
    completed: { bg: 'bg-emerald-500/10', text: 'text-emerald-500', label: 'Completed' },
    processing: { bg: 'bg-amber-500/10', text: 'text-amber-500', label: 'Processing' },
    uploaded: { bg: 'bg-sky-500/10', text: 'text-sky-500', label: 'Uploaded' },
    failed: { bg: 'bg-destructive/10', text: 'text-destructive', label: 'Failed' },
  };
  const s = map[status] || map.uploaded;
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${s.bg} ${s.text}`}>
      {s.label}
    </span>
  );
}

export default VideoDetection;
