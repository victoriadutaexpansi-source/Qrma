import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { RhythmPreset, RhythmPresetId } from '../types/medical';
import { RHYTHM_PRESETS, STATUS_META } from '../data/anatomyData';

interface EcgMonitorProps {
  preset: RhythmPreset;
  onSelectPreset: (id: RhythmPresetId) => void;
  compact?: boolean;
}

// Synthesize physiological P-Q-R-S-T wave amplitude (in mV) for normalized phase [0..1)
function gaussian(x: number, center: number, width: number, height: number): number {
  const d = (x - center) / width;
  return height * Math.exp(-0.5 * d * d);
}

function sampleEcgLeadII(phase: number, preset: RhythmPreset): number {
  const p = gaussian(phase, 0.17, 0.028, 0.16 * preset.pWaveScale);
  const q = gaussian(phase, 0.275, 0.011, -0.14);
  const r = gaussian(phase, 0.30, 0.012, 1.32);
  const s = gaussian(phase, 0.328, 0.013, -0.28);
  const st =
    phase > 0.345 && phase < 0.45 ? preset.stElevation * Math.sin(((phase - 0.345) / 0.105) * Math.PI) : 0;
  const t = gaussian(phase, 0.48, 0.044, 0.34 * preset.tWaveScale);
  const u = gaussian(phase, 0.59, 0.025, 0.04);
  return p + q + r + s + st + t + u;
}

// Synthesize arterial plethysmograph (SpO2 PPG) waveform with dicrotic notch
function samplePpg(phase: number): number {
  const delayed = (phase - 0.18 + 1) % 1;
  const systolic = gaussian(delayed, 0.22, 0.075, 0.85);
  const dicrotic = gaussian(delayed, 0.42, 0.095, 0.36);
  const baseline = 0.08 * Math.sin(delayed * Math.PI * 2);
  return systolic + dicrotic + baseline - 0.28;
}

export const EcgMonitor: React.FC<EcgMonitorProps> = ({ preset, onSelectPreset, compact = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [sweepSpeed, setSweepSpeed] = useState<25 | 50>(25);
  const [gain, setGain] = useState<5 | 10 | 20>(10);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [liveBpm, setLiveBpm] = useState(preset.bpm);
  const [hoverReadout, setHoverReadout] = useState<{ x: number; y: number; mv: string; timeMs: number } | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const stateRef = useRef({
    paused: isPaused,
    speed: sweepSpeed,
    gain,
    audio: audioEnabled,
    preset,
    writeX: 0,
    phase: 0,
    currentRr: 60 / preset.bpm,
    respPhase: 0,
    lastBeatCount: 0,
    lastTime: 0,
    lastRWaveAt: 0,
    ecgBuffer: new Float32Array(2048),
    ppgBuffer: new Float32Array(2048),
    respBuffer: new Float32Array(2048),
  });

  useEffect(() => {
    stateRef.current.paused = isPaused;
  }, [isPaused]);

  useEffect(() => {
    stateRef.current.speed = sweepSpeed;
  }, [sweepSpeed]);

  useEffect(() => {
    stateRef.current.gain = gain;
  }, [gain]);

  useEffect(() => {
    stateRef.current.audio = audioEnabled;
  }, [audioEnabled]);

  useEffect(() => {
    stateRef.current.preset = preset;
    stateRef.current.currentRr = 60 / preset.bpm;
    setLiveBpm(preset.bpm);
  }, [preset]);

  const playBeep = () => {
    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const freq = stateRef.current.preset.spo2 >= 96 ? 880 : stateRef.current.preset.spo2 >= 93 ? 740 : 620;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.055, ctx.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.095);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.11);
    } catch {
      // Audio playback blocked or unsupported
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 800;
    let height = compact ? 220 : 280;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(320, Math.floor(rect.width));
      height = compact ? 220 : 280;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Re-seed buffer across full width so graph is rich on frame 1
      const s = stateRef.current;
      const pxPerSec = s.speed * 4.4;
      const p = s.preset;
      const baseRr = 60 / p.bpm;
      let localPhase = 0;
      for (let i = 0; i < width; i++) {
        localPhase = ((i / pxPerSec) / baseRr) % 1;
        s.ecgBuffer[i] = sampleEcgLeadII(localPhase, p);
        s.ppgBuffer[i] = samplePpg(localPhase);
        s.respBuffer[i] = Math.sin(((i / pxPerSec) * p.respiration * Math.PI * 2) / 60);
      }
      s.writeX = Math.floor(width * 0.72);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const drawGrid = () => {
      ctx.fillStyle = '#070B11';
      ctx.fillRect(0, 0, width, height);

      // Fine clinical grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.04)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x < width; x += 16) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y < height; y += 16) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      // Major calibrated grid
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.09)';
      ctx.beginPath();
      for (let x = 0; x < width; x += 64) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y < height; y += 64) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      // Channel divider lines
      const ppgDividerY = Math.round(height * 0.58);
      const respDividerY = Math.round(height * 0.8);
      ctx.strokeStyle = 'rgba(29, 41, 59, 0.9)';
      ctx.beginPath();
      ctx.moveTo(0, ppgDividerY + 0.5);
      ctx.lineTo(width, ppgDividerY + 0.5);
      ctx.moveTo(0, respDividerY + 0.5);
      ctx.lineTo(width, respDividerY + 0.5);
      ctx.stroke();
    };

    const drawChannelLabel = (label: string, unit: string, y: number, color: string) => {
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.fillStyle = color;
      ctx.fillText(label, 12, y);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.fillText(unit, 12, y + 12);
    };

    const tick = (now: number) => {
      const s = stateRef.current;
      if (!s.lastTime) s.lastTime = now;
      const dt = Math.min(0.05, (now - s.lastTime) / 1000);
      s.lastTime = now;

      const pxPerSec = s.speed * 4.4;
      const p = s.preset;

      if (!s.paused) {
        const steps = Math.max(1, Math.round(dt * pxPerSec));
        const subDt = dt / steps;

        for (let i = 0; i < steps; i++) {
          const prevPhase = s.phase;
          s.phase += subDt / s.currentRr;
          s.respPhase += (subDt * p.respiration) / 60;

          // Trigger R-peak audio & subtle natural BPM jitter
          if (prevPhase < 0.3 && s.phase >= 0.3) {
            if (s.audio) playBeep();
            const instantBpm = Math.round(60 / s.currentRr);
            if (now - s.lastRWaveAt > 250) {
              s.lastRWaveAt = now;
              setLiveBpm(instantBpm);
            }
          }

          if (s.phase >= 1) {
            s.phase -= 1;
            const jitter = (Math.random() * 2 - 1) * p.irregularity;
            s.currentRr = Math.max(0.32, (60 / p.bpm) * (1 + jitter));
          }

          // Baseline respiratory wander + tiny realistic electrical noise
          const noise = (Math.random() - 0.5) * 0.015;
          const wander = Math.sin(s.respPhase * Math.PI * 2) * 0.02;
          const idx = s.writeX % width;
          s.ecgBuffer[idx] = sampleEcgLeadII(s.phase, p) + noise + wander;
          s.ppgBuffer[idx] = samplePpg(s.phase) + noise * 0.5;
          s.respBuffer[idx] = Math.sin(s.respPhase * Math.PI * 2) + noise * 0.3;
          s.writeX = (s.writeX + 1) % width;
        }
      }

      drawGrid();

      const ecgCenterY = height * 0.34;
      const ecgScaleY = (height * 0.165) * (s.gain / 10);
      const ppgCenterY = height * 0.70;
      const ppgScaleY = height * 0.095;
      const respCenterY = height * 0.90;
      const respScaleY = height * 0.055;
      const gap = 22;

      const drawTrace = (
        buffer: Float32Array,
        baseY: number,
        scaleY: number,
        color: string,
        glowColor: string,
        lineWidth: number
      ) => {
        ctx.save();
        ctx.lineWidth = lineWidth;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        // Draw older segment (left of sweep head) and newer segment with clean fade near gap
        const drawSpan = (start: number, end: number, alpha: number) => {
          if (end <= start) return;
          ctx.beginPath();
          ctx.strokeStyle = color;
          ctx.globalAlpha = alpha;
          for (let x = start; x < end; x++) {
            const y = baseY - buffer[x] * scaleY;
            if (x === start) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        };

        const head = s.writeX;
        const tailStart = (head + gap) % width;
        if (tailStart < head) {
          drawSpan(tailStart, head, 0.96);
        } else {
          drawSpan(tailStart, width, 0.78);
          drawSpan(0, head, 0.98);
        }

        // Sweep head point marker
        const headY = baseY - buffer[Math.max(0, head - 1)] * scaleY;
        ctx.globalAlpha = 1;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = 10;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(head, headY, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      const ecgColor =
        p.status === 'evaluasi' ? '#F43F5E' : p.status === 'pantauan' ? '#F59E0B' : '#10B981';

      drawTrace(s.ecgBuffer, ecgCenterY, ecgScaleY, ecgColor, ecgColor, 1.85);
      drawTrace(s.ppgBuffer, ppgCenterY, ppgScaleY, '#06B6D4', '#06B6D4', 1.6);
      drawTrace(s.respBuffer, respCenterY, respScaleY, '#94A3B8', '#94A3B8', 1.35);

      // Clean sweep cursor line
      ctx.save();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(s.writeX + 0.5, 0);
      ctx.lineTo(s.writeX + 0.5, height);
      ctx.stroke();
      ctx.restore();

      // Channel labels directly inside canvas edge
      drawChannelLabel('EKG · LEAD II', `${s.gain} mm/mV`, 18, ecgColor);
      drawChannelLabel('SpO₂ · PLETH', 'PPG %', Math.round(height * 0.58) + 16, '#06B6D4');
      drawChannelLabel('RESPIRASI', 'RPM', Math.round(height * 0.8) + 16, '#94A3B8');

      // Right-edge calibration pulse indicator (1mV square wave)
      const calX = width - 48;
      const calBase = ecgCenterY + 12;
      const calH = ecgScaleY * 0.85;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(calX, calBase);
      ctx.lineTo(calX + 6, calBase);
      ctx.lineTo(calX + 6, calBase - calH);
      ctx.lineTo(calX + 20, calBase - calH);
      ctx.lineTo(calX + 20, calBase);
      ctx.lineTo(calX + 26, calBase);
      ctx.stroke();

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [compact]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width - 1, Math.floor(e.clientX - rect.left)));
    const y = Math.floor(e.clientY - rect.top);
    const val = stateRef.current.ecgBuffer[x] || 0;
    const pxPerSec = stateRef.current.speed * 4.4;
    setHoverReadout({
      x,
      y,
      mv: (val >= 0 ? '+' : '') + val.toFixed(2),
      timeMs: Math.round((x / pxPerSec) * 1000),
    });
  };

  const statusMeta = STATUS_META[preset.status];

  return (
    <div className="bg-[#0D141F] border border-[#1D293B] rounded-lg overflow-hidden flex flex-col">
      {/* Compact Header & Controls */}
      <div className="px-4 py-3 border-b border-[#1D293B] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 whitespace-nowrap">
            Gelombang Detak Jantung
          </h2>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className={`text-xs font-medium whitespace-nowrap ${statusMeta.textClass}`}>
            {statusMeta.glyph} {preset.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSweepSpeed((v) => (v === 25 ? 50 : 25))}
            className="px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-300 bg-[#121B29] border border-[#1D293B] rounded hover:border-cyan-500/50 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Ubah kecepatan sapuan kertas EKG"
          >
            {sweepSpeed} mm/s
          </button>
          <button
            type="button"
            onClick={() => setGain((v) => (v === 5 ? 10 : v === 10 ? 20 : 5))}
            className="px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-300 bg-[#121B29] border border-[#1D293B] rounded hover:border-cyan-500/50 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Ubah penguatan amplitudo sinyal"
          >
            {gain} mm/mV
          </button>
          <button
            type="button"
            onClick={() => setAudioEnabled((a) => !a)}
            className={`p-1.5 rounded border transition-colors cursor-pointer shrink-0 ${
              audioEnabled
                ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-300'
                : 'bg-[#121B29] border-[#1D293B] text-slate-400 hover:text-slate-200'
            }`}
            aria-label={audioEnabled ? 'Matikan suara detak' : 'Aktifkan suara detak'}
            title={audioEnabled ? 'Matikan suara detak' : 'Aktifkan suara detak'}
          >
            {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#121B29] border border-[#1D293B] rounded hover:border-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            {isPaused ? 'Lanjut' : 'Jeda'}
          </button>
        </div>
      </div>

      {/* Live Multi-Channel Canvas */}
      <div ref={containerRef} className="relative w-full bg-[#070B11] select-none">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverReadout(null)}
          className="block w-full cursor-crosshair"
        />

        {/* Crosshair floating readout */}
        {hoverReadout && (
          <div
            className="pointer-events-none absolute top-2 right-3 px-2.5 py-1 rounded bg-[#0D141F]/95 border border-[#1D293B] font-mono tabular-nums text-[11px] text-slate-200"
          >
            t: <span className="text-cyan-300">{hoverReadout.timeMs} ms</span>
            <span className="text-slate-600 mx-1.5">·</span>
            EKG: <span className="text-emerald-300">{hoverReadout.mv} mV</span>
          </div>
        )}

        {isPaused && (
          <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 font-mono text-[11px] text-amber-300">
            Jeda · Inspeksi Gelombang
          </div>
        )}
      </div>

      {/* Scenario Rhythm Switcher */}
      <div className="px-4 py-2.5 border-t border-[#1D293B] bg-[#0A1019] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 p-0.5 bg-[#070B11] border border-[#1D293B] rounded-md">
          {RHYTHM_PRESETS.map((item) => {
            const active = item.id === preset.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectPreset(item.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#162235] text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="font-mono tabular-nums text-xs text-slate-400 flex items-center gap-3">
          <span>
            PR <strong className="text-slate-200 font-medium">{preset.prInterval}</strong> ms
          </span>
          <span aria-hidden="true" className="text-slate-700">·</span>
          <span>
            QRS <strong className="text-slate-200 font-medium">{preset.qrsDuration}</strong> ms
          </span>
          <span aria-hidden="true" className="text-slate-700">·</span>
          <span>
            QTc <strong className="text-slate-200 font-medium">{preset.qtcInterval}</strong> ms
          </span>
          <span aria-hidden="true" className="text-slate-700 hidden sm:inline">·</span>
          <span className="hidden sm:inline">
            RR <strong className="text-slate-200 font-medium">{Math.round(60000 / Math.max(40, liveBpm))}</strong> ms
          </span>
        </div>
      </div>

      {/* Primary Vital Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#1D293B] border-t border-[#1D293B] bg-[#0D141F]">
        <VitalCell
          label="Detak Jantung"
          value={String(liveBpm)}
          unit="BPM"
          sub="60 – 100 normal"
          tone={preset.status === 'evaluasi' ? 'rose' : preset.status === 'pantauan' ? 'amber' : 'emerald'}
        />
        <VitalCell
          label="Saturasi Oksigen"
          value={String(preset.spo2)}
          unit="%"
          sub="95 – 100% normal"
          tone={preset.spo2 < 95 ? 'rose' : 'cyan'}
        />
        <VitalCell
          label="Variabilitas HRV"
          value={String(preset.hrv)}
          unit="ms"
          sub="Indeks RMSSD"
          tone={preset.hrv < 25 ? 'amber' : 'slate'}
        />
        <VitalCell
          label="Tekanan Darah"
          value={`${preset.systolic}/${preset.diastolic}`}
          unit="mmHg"
          sub="Sistolik / Diastolik"
          tone={preset.systolic >= 140 ? 'amber' : 'slate'}
        />
        <VitalCell
          label="Laju Napas"
          value={String(preset.respiration)}
          unit="/mnt"
          sub="12 – 20 normal"
          tone={preset.respiration > 22 ? 'amber' : 'slate'}
          className="col-span-2 sm:col-span-1"
        />
      </div>
    </div>
  );
};

interface VitalCellProps {
  label: string;
  value: string;
  unit: string;
  sub: string;
  tone: 'emerald' | 'cyan' | 'amber' | 'rose' | 'slate';
  className?: string;
}

const VitalCell: React.FC<VitalCellProps> = ({ label, value, unit, sub, tone, className = '' }) => {
  const toneColor =
    tone === 'emerald'
      ? 'text-emerald-400'
      : tone === 'cyan'
      ? 'text-cyan-400'
      : tone === 'amber'
      ? 'text-amber-400'
      : tone === 'rose'
      ? 'text-rose-400'
      : 'text-slate-100';

  return (
    <div className={`px-4 py-3 ${className}`}>
      <div className="text-[11px] font-medium text-slate-400">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className={`font-mono tabular-nums text-2xl font-semibold tracking-tight ${toneColor}`}>
          {value}
        </span>
        <span className="font-mono text-[11px] text-slate-500">{unit}</span>
      </div>
      <div className="mt-0.5 text-[11px] text-slate-500">{sub}</div>
    </div>
  );
};
