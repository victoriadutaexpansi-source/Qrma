import React from 'react';
import { RefreshCw } from 'lucide-react';
import { BodyPartItem, HealthStatus } from '../types/medical';
import { STATUS_META } from '../data/anatomyData';
import { RadarProfileChart } from './RadarProfileChart';

interface PartInspectorPanelProps {
  part: BodyPartItem;
  note: string;
  onChangeNote: (partId: string, note: string) => void;
  onChangeStatus: (partId: string, status: HealthStatus) => void;
  onRescanPart: (partId: string) => void;
  isRescanning: boolean;
  compact?: boolean;
}

export const PartInspectorPanel: React.FC<PartInspectorPanelProps> = ({
  part,
  note,
  onChangeNote,
  onChangeStatus,
  onRescanPart,
  isRescanning,
  compact = false,
}) => {
  const statusMeta = STATUS_META[part.status];

  return (
    <div className="bg-[#0D141F] border border-[#1D293B] rounded-lg overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#1D293B] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-mono tabular-nums text-slate-400">
            {part.code} · {part.category === 'organ' ? 'Organ Tubuh' : 'Struktur Tulang'} · {part.system}
          </div>
          <h3 className="mt-0.5 text-lg font-semibold text-slate-100 leading-snug flex flex-wrap items-baseline gap-2">
            <span>{part.name}</span>
            <span className="text-xs font-normal italic text-slate-500">{part.latinName}</span>
          </h3>
        </div>

        <button
          type="button"
          onClick={() => onRescanPart(part.id)}
          disabled={isRescanning}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#121B29] border border-[#1D293B] rounded hover:border-cyan-500/40 hover:text-cyan-300 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${isRescanning ? 'animate-spin text-cyan-400' : ''}`} />
          Pindai
        </button>
      </div>

      {/* Key Metric & Status Switch */}
      <div className="px-4 py-3 border-b border-[#1D293B] bg-[#0A1019] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] text-slate-400">{part.primaryMetricLabel}</div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className={`font-mono tabular-nums text-2xl font-semibold ${statusMeta.textClass}`}>
              {part.primaryMetricValue}
            </span>
            <span className="font-mono text-xs text-slate-400">{part.primaryMetricUnit}</span>
            <span className="text-[11px] font-mono text-slate-500 ml-1">
              (Normal {part.primaryMetricRange})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-0.5 p-0.5 bg-[#070B11] border border-[#1D293B] rounded-md">
          {(['normal', 'pantauan', 'evaluasi'] as HealthStatus[]).map((st) => {
            const active = part.status === st;
            const meta = STATUS_META[st];
            return (
              <button
                key={st}
                type="button"
                onClick={() => onChangeStatus(part.id, st)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? `bg-[#162235] ${meta.textClass}`
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {meta.glyph} {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Detailed Parameters Table */}
      <div className="divide-y divide-[#1D293B]">
        <div className="px-4 py-2 grid grid-cols-12 text-[10px] font-mono text-slate-500 bg-[#0D141F]">
          <span className="col-span-6">Parameter Terukur</span>
          <span className="col-span-3 text-right">Nilai</span>
          <span className="col-span-3 text-right">Rujukan</span>
        </div>
        {part.metrics.map((m) => (
          <div
            key={m.label}
            className="px-4 py-2.5 grid grid-cols-12 items-center text-xs hover:bg-[#121B29]/50 transition-colors"
          >
            <span className="col-span-6 text-slate-300 pr-2 truncate">{m.label}</span>
            <span
              className={`col-span-3 text-right font-mono tabular-nums font-medium ${
                m.inRange ? 'text-slate-100' : 'text-amber-400'
              }`}
            >
              {m.value} <span className="text-[10px] text-slate-500">{m.unit}</span>
            </span>
            <span className="col-span-3 text-right font-mono tabular-nums text-[11px] text-slate-500">
              {m.reference}
            </span>
          </div>
        ))}
      </div>

      {/* Radar Comparison + Clinical Prose */}
      {!compact && (
        <div className="p-4 border-t border-[#1D293B] grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          <div className="sm:col-span-5">
            <RadarProfileChart data={part.radar} status={part.status} />
          </div>
          <div className="sm:col-span-7 space-y-3 text-xs leading-relaxed">
            <div>
              <div className="font-medium text-slate-200 mb-1">Ringkasan Hasil Pindai</div>
              <p className="text-slate-400">{part.summary}</p>
            </div>
            <div>
              <div className="font-medium text-slate-200 mb-1">Rekomendasi Tindak Lanjut</div>
              <p className="text-slate-400">{part.recommendation}</p>
            </div>
          </div>
        </div>
      )}

      {compact && (
        <div className="px-4 py-3 border-t border-[#1D293B] space-y-2 text-xs leading-relaxed">
          <p className="text-slate-300">{part.summary}</p>
          <p className="text-slate-400">{part.recommendation}</p>
        </div>
      )}

      {/* Examiner Note (Persisted in localStorage) */}
      <div className="px-4 py-3 border-t border-[#1D293B] bg-[#0A1019]">
        <label
          htmlFor={`note-${part.id}`}
          className="block text-[11px] font-medium text-slate-400 mb-1.5"
        >
          Catatan Pemeriksa ({part.name})
        </label>
        <textarea
          id={`note-${part.id}`}
          rows={compact ? 2 : 3}
          value={note}
          onChange={(e) => onChangeNote(part.id, e.target.value)}
          placeholder="Tambahkan observasi atau jadwal evaluasi lanjutan..."
          className="w-full rounded border border-[#1D293B] bg-[#070B11] px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60 resize-none"
        />
      </div>
    </div>
  );
};
