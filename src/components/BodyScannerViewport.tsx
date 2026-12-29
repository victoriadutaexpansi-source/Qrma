import React, { useState } from 'react';
import { ScanLine, ZoomIn, ZoomOut } from 'lucide-react';
import { BodyPartItem, ScanLayerMode } from '../types/medical';
import { BODY_IMAGES, STATUS_META } from '../data/anatomyData';

interface BodyScannerViewportProps {
  parts: BodyPartItem[];
  selectedId: string;
  onSelectPart: (id: string) => void;
  layerMode: ScanLayerMode;
  onChangeLayerMode: (mode: ScanLayerMode) => void;
  isScanning: boolean;
  scanProgressPct: number; // 0..100 vertical sweep
  scannedIds: string[];
  focusedRescanId: string | null;
  onStartScan: () => void;
  compact?: boolean;
}

export const BodyScannerViewport: React.FC<BodyScannerViewportProps> = ({
  parts,
  selectedId,
  onSelectPart,
  layerMode,
  onChangeLayerMode,
  isScanning,
  scanProgressPct,
  scannedIds,
  focusedRescanId,
  onStartScan,
  compact = false,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [organImgErr, setOrganImgErr] = useState(false);
  const [boneImgErr, setBoneImgErr] = useState(false);

  const visibleParts = parts.filter((part) => {
    if (layerMode === 'organ') return part.category === 'organ';
    if (layerMode === 'bone') return part.category === 'bone';
    return true;
  });

  const getCoords = (part: BodyPartItem) => {
    if (layerMode === 'organ' && part.organX !== undefined && part.organY !== undefined) {
      return { x: part.organX, y: part.organY };
    }
    if (layerMode === 'bone' && part.boneX !== undefined && part.boneY !== undefined) {
      return { x: part.boneX, y: part.boneY };
    }
    return { x: part.x, y: part.y };
  };

  const selectedPart = parts.find((p) => p.id === selectedId) || parts[0];
  const selectedCoords = getCoords(selectedPart);
  const hoveredPart = hoveredId ? parts.find((p) => p.id === hoveredId) : null;
  const hoveredCoords = hoveredPart ? getCoords(hoveredPart) : null;

  return (
    <div className="bg-[#0D141F] border border-[#1D293B] rounded-lg overflow-hidden flex flex-col h-full">
      {/* Scanner Header Toolbar */}
      <div className="px-4 py-3 border-b border-[#1D293B] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-100 whitespace-nowrap">
            Pemindai Anatomi
          </h2>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-xs text-slate-400 whitespace-nowrap">
            {visibleParts.length} titik
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Layer Segmented Switch */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#070B11] border border-[#1D293B] rounded-md">
            {(
              [
                { id: 'combined', label: 'Gabungan' },
                { id: 'organ', label: 'Organ' },
                { id: 'bone', label: 'Tulang' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => onChangeLayerMode(mode.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  layerMode === mode.id
                    ? 'bg-[#162235] text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="p-1.5 rounded border border-[#1D293B] bg-[#121B29] text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors cursor-pointer shrink-0"
            title={zoomed ? 'Perkecil tampilan' : 'Perbesar area tubuh'}
            aria-label={zoomed ? 'Perkecil tampilan' : 'Perbesar area tubuh'}
          >
            {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Interactive Anatomical Stage */}
      <div
        className={`relative flex-1 bg-[#070B11] flex items-center justify-center overflow-hidden ${
          compact ? 'min-h-[420px] p-2' : 'min-h-[540px] lg:min-h-[620px] p-4'
        }`}
      >
        {/* Subtle vertical elevation ruler on left */}
        <div
          className="pointer-events-none hidden sm:flex flex-col justify-between items-end absolute left-2 top-6 bottom-6 w-8 font-mono tabular-nums text-[9px] text-slate-600 select-none z-10"
          aria-hidden="true"
        >
          <span>175</span>
          <span>140</span>
          <span>105</span>
          <span>70</span>
          <span>35</span>
        </div>

        {/* 3:4 Image + Calibrated Marker Container */}
        <div
          className={`relative aspect-[3/4] w-full ${
            compact ? 'max-w-[330px]' : 'max-w-[465px]'
          } transition-transform duration-300 ease-out`}
          style={{
            transform: zoomed ? 'scale(1.22)' : 'scale(1)',
            transformOrigin: `${selectedCoords.x}% ${selectedCoords.y}%`,
          }}
        >
          {/* Organ Layer Image */}
          {(layerMode === 'organ' || layerMode === 'combined') && !organImgErr && (
            <img
              src={BODY_IMAGES.organ}
              alt="Visualisasi anatomi 9 organ vital tubuh manusia"
              referrerPolicy="no-referrer"
              onError={() => setOrganImgErr(true)}
              className="absolute inset-0 w-full h-full object-contain select-none pointer-events-none transition-opacity duration-300"
              style={{ opacity: layerMode === 'combined' ? 0.88 : 1 }}
            />
          )}

          {/* Skeleton Layer Image */}
          {(layerMode === 'bone' || layerMode === 'combined') && !boneImgErr && (
            <img
              src={BODY_IMAGES.bone}
              alt="Visualisasi radiografi 6 struktur tulang tubuh manusia"
              referrerPolicy="no-referrer"
              onError={() => setBoneImgErr(true)}
              className={`absolute inset-0 w-full h-full object-contain select-none pointer-events-none transition-opacity duration-300 ${
                layerMode === 'combined' ? 'mix-blend-screen' : ''
              }`}
              style={{ opacity: layerMode === 'combined' ? 0.42 : 1 }}
            />
          )}

          {/* Fallback silhouette when images fail */}
          {((layerMode === 'organ' && organImgErr) ||
            (layerMode === 'bone' && boneImgErr) ||
            (layerMode === 'combined' && organImgErr && boneImgErr)) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B121D] border border-[#1D293B] rounded text-slate-500 text-xs gap-2">
              <ScanLine className="w-8 h-8 text-cyan-500/50" />
              <span>Model anatomi sedang dimuat</span>
            </div>
          )}

          {/* Active Selection Crosshair Guides */}
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-cyan-400/20"
            style={{ top: `${selectedCoords.y}%` }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-y-0 border-l border-cyan-400/20"
            style={{ left: `${selectedCoords.x}%` }}
            aria-hidden="true"
          />

          {/* Horizontal Laser Scan Beam */}
          {isScanning && (
            <div
              className="pointer-events-none absolute inset-x-2 z-20 transition-transform duration-75"
              style={{
                top: `${scanProgressPct}%`,
                transform: 'translateY(-50%)',
              }}
            >
              <div className="h-[2px] w-full bg-cyan-400 shadow-[0_0_14px_2px_rgba(6,182,212,0.8)]" />
              <div className="h-12 w-full bg-gradient-to-b from-cyan-400/20 to-transparent -mt-12 pointer-events-none" />
              <div className="absolute right-0 -top-5 font-mono tabular-nums text-[10px] text-cyan-300 bg-[#070B11]/90 px-1.5 py-0.5 rounded border border-cyan-500/40">
                {Math.round(scanProgressPct)}%
              </div>
            </div>
          )}

          {/* Subtle Corner Frame Brackets */}
          <div className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t border-l border-cyan-500/45" />
          <div className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t border-r border-cyan-500/45" />
          <div className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b border-l border-cyan-500/45" />
          <div className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b border-r border-cyan-500/45" />

          {/* Interactive 15 Organ & Bone Markers */}
          {visibleParts.map((part) => {
            const coords = getCoords(part);
            const isSelected = part.id === selectedId;
            const isHovered = part.id === hoveredId;
            const isRecentlyScanned = scannedIds.includes(part.id);
            const isFocusedRescan = focusedRescanId === part.id;
            const meta = STATUS_META[part.status];

            return (
              <button
                key={part.id}
                type="button"
                onClick={() => onSelectPart(part.id)}
                onMouseEnter={() => setHoveredId(part.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(part.id)}
                onBlur={() => setHoveredId(null)}
                style={{
                  left: `${coords.x}%`,
                  top: `${coords.y}%`,
                }}
                aria-label={`${part.code} ${part.name} — ${meta.label}`}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 z-30 flex items-center justify-center rounded-full font-mono tabular-nums text-[9px] font-semibold transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  isSelected
                    ? 'w-6 h-6 bg-[#070B11] text-white border-2 scale-110 shadow-[0_0_0_3px_rgba(6,182,212,0.28)]'
                    : isHovered || isFocusedRescan
                    ? 'w-5.5 h-5.5 bg-[#070B11]/95 text-slate-100 border-2 scale-110'
                    : part.category === 'bone'
                    ? 'w-[18px] h-[18px] bg-[#070B11]/90 text-slate-200 border border-dashed'
                    : 'w-[18px] h-[18px] bg-[#070B11]/90 text-slate-200 border'
                }`}
                // Color reflects clinical status explicitly
              >
                <span
                  className="absolute inset-0 rounded-full pointer-events-none"
                  style={{
                    border: `${isSelected || isFocusedRescan ? 2 : 1.5}px solid ${
                      isFocusedRescan ? '#06B6D4' : meta.dotColor
                    }`,
                  }}
                />
                {isRecentlyScanned && isScanning && (
                  <span
                    className="absolute -inset-1 rounded-full border border-cyan-400/70 pointer-events-none"
                  />
                )}
                <span className="relative leading-none">{part.code}</span>
              </button>
            );
          })}

          {/* Hover Tooltip anchored inside stage */}
          {hoveredPart && hoveredCoords && (
            <div
              className="pointer-events-none absolute z-40 px-2.5 py-1.5 rounded bg-[#0D141F]/95 border border-[#2B3B54] shadow-lg min-w-[155px]"
              style={{
                left: hoveredCoords.x > 55 ? 'auto' : `calc(${hoveredCoords.x}% + 14px)`,
                right: hoveredCoords.x > 55 ? `calc(${100 - hoveredCoords.x}% + 14px)` : 'auto',
                top: `${Math.min(82, Math.max(4, hoveredCoords.y - 4))}%`,
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-100 whitespace-nowrap">
                  {hoveredPart.code}. {hoveredPart.name}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-mono tabular-nums">
                <span className={STATUS_META[hoveredPart.status].textClass}>
                  {STATUS_META[hoveredPart.status].glyph} {STATUS_META[hoveredPart.status].label}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-300">
                  {hoveredPart.primaryMetricValue} {hoveredPart.primaryMetricUnit}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Scanner Footer Bar */}
      <div className="px-4 py-2.5 border-t border-[#1D293B] bg-[#0A1019] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-3 text-slate-400">
          <span className="whitespace-nowrap">
            <span className="text-emerald-400 mr-1">●</span>Normal
          </span>
          <span className="whitespace-nowrap">
            <span className="text-amber-400 mr-1">▲</span>Pantauan
          </span>
          <span className="whitespace-nowrap">
            <span className="text-rose-400 mr-1">✖</span>Evaluasi
          </span>
        </div>

        <button
          type="button"
          onClick={onStartScan}
          disabled={isScanning}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium text-cyan-300 bg-cyan-500/10 border border-cyan-500/35 hover:bg-cyan-500/20 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ScanLine className="w-3.5 h-3.5" />
          {isScanning ? `Memindai ${scannedIds.length}/15` : 'Pindai Ulang 15'}
        </button>
      </div>
    </div>
  );
};
