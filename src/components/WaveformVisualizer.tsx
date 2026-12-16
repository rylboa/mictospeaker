import React, { useEffect, useRef } from 'react';
import type { AudioLiveMetrics } from '../hooks/useRealtimeAudioRelay';

interface WaveformVisualizerProps {
  isStreaming: boolean;
  isMuted: boolean;
  metrics: AudioLiveMetrics;
  analyserRef: React.RefObject<AnalyserNode | null>;
}

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({
  isStreaming,
  isMuted,
  metrics,
  analyserRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number | null = null;
    const buffer = new Float32Array(new ArrayBuffer(1024 * 4));

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
      }

      const width = canvas.width;
      const height = canvas.height;
      const midY = height / 2;

      ctx.clearRect(0, 0, width, height);

      // Grid horizontal halus
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = Math.max(1, dpr);
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.moveTo(0, height * 0.25);
      ctx.lineTo(width, height * 0.25);
      ctx.moveTo(0, height * 0.75);
      ctx.lineTo(width, height * 0.75);
      ctx.stroke();

      if (isStreaming && analyserRef.current && !isMuted) {
        const analyser = analyserRef.current;
        analyser.getFloatTimeDomainData(buffer);
        const len = Math.min(analyser.fftSize, buffer.length);

        ctx.strokeStyle = metrics.isClipping ? '#ef4444' : '#3b82f6';
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        for (let i = 0; i < len; i++) {
          const x = (i / (len - 1)) * width;
          const y = midY + buffer[i] * (height * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(width, midY);
        ctx.stroke();
      }

      if (isStreaming) {
        animId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (animId !== null) cancelAnimationFrame(animId);
    };
  }, [analyserRef, isMuted, isStreaming, metrics.isClipping]);

  const meterPercent = Math.round(metrics.peakNormalized * 100);

  return (
    <div className="rounded-xl bg-slate-900 p-4 text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <span
            className={`inline-block h-2.5 w-2.5 rounded-full ${
              isStreaming
                ? isMuted
                  ? 'bg-amber-500'
                  : 'bg-green-500'
                : 'bg-slate-500'
            }`}
          />
          <span>
            {isStreaming
              ? isMuted
                ? 'Mikrofon Dibisukan'
                : 'Streaming Aktif'
              : 'Siap Menerima Sinyal'}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-300">
          <span>{metrics.levelDb} dBFS</span>
          <span aria-hidden="true">·</span>
          <span>{metrics.sampleRate} Hz</span>
          {isStreaming && (
            <>
              <span aria-hidden="true">·</span>
              <span>{metrics.latencyMs} ms</span>
            </>
          )}
        </div>
      </div>

      <div className="mt-3 h-28 w-full">
        <canvas
          ref={canvasRef}
          aria-label="Visualisasi gelombang suara real-time"
          className="h-full w-full block"
        />
      </div>

      <div className="mt-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Level Puncak Sinyal</span>
          <span className="font-mono tabular-nums text-slate-200">
            {meterPercent}%{metrics.isClipping ? ' · Clipping' : ''}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full transition-all duration-100 ${
              metrics.isClipping
                ? 'bg-red-500'
                : meterPercent > 75
                  ? 'bg-amber-500'
                  : 'bg-blue-500'
            }`}
            style={{ width: `${meterPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
};
