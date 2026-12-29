import React from 'react';
import { RotateCcw, ScanLine, Trash2 } from 'lucide-react';
import { ScanSnapshot } from '../types/medical';

interface ScanHistoryViewProps {
  history: ScanSnapshot[];
  onRestoreSnapshot: (snapshot: ScanSnapshot) => void;
  onDeleteSnapshot: (id: string) => void;
  onClearHistory: () => void;
  onStartScan: () => void;
}

function formatDateId(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const ScanHistoryView: React.FC<ScanHistoryViewProps> = ({
  history,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onClearHistory,
  onStartScan,
}) => {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Riwayat Pemindaian</h1>
          <p className="mt-1 text-xs text-slate-400">
            Arsip rekaman lokal hasil pemindaian gelombang detak jantung dan 15 organ serta tulang.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="px-3 py-2 text-xs font-medium text-slate-400 border border-[#1D293B] bg-[#0D141F] rounded-md hover:text-rose-400 hover:border-rose-500/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Hapus Semua
            </button>
          )}
          <button
            type="button"
            onClick={onStartScan}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-950 bg-cyan-400 rounded-md hover:bg-cyan-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ScanLine className="w-3.5 h-3.5" />
            Pindai Sekarang
          </button>
        </div>
      </div>

      {history.length === 0 ? (
        <div className="bg-[#0D141F] border border-[#1D293B] rounded-lg px-6 py-16 text-center">
          <p className="text-sm font-medium text-slate-200">Belum ada riwayat pemindaian tersimpan</p>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            Jalankan pemindaian lengkap 15 bagian tubuh untuk menyimpan rekaman kondisi jantung, organ vital, dan struktur tulang ke peramban ini.
          </p>
          <button
            type="button"
            onClick={onStartScan}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-950 bg-cyan-400 rounded-md hover:bg-cyan-300 transition-colors cursor-pointer"
          >
            <ScanLine className="w-3.5 h-3.5" />
            Mulai Pindai Pertama
          </button>
        </div>
      ) : (
        <div className="bg-[#0D141F] border border-[#1D293B] rounded-lg overflow-hidden divide-y divide-[#1D293B]">
          {history.map((snap) => (
            <div
              key={snap.id}
              className="px-4 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#121B29]/50 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono tabular-nums font-medium text-slate-100">
                    {formatDateId(snap.timestamp)}
                  </span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-cyan-300 font-medium">{snap.rhythmLabel}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{snap.notesSummary}</p>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums">
                  <span className="text-emerald-400">● {snap.normalCount} Normal</span>
                  <span className="text-amber-400">▲ {snap.pantauanCount} Pantauan</span>
                  <span className="text-rose-400">✖ {snap.evaluasiCount} Evaluasi</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between lg:justify-end gap-5 shrink-0">
                <div className="flex items-center gap-4 font-mono tabular-nums text-xs">
                  <div>
                    <div className="text-[10px] text-slate-500">BPM</div>
                    <div className="text-slate-100 font-semibold">{snap.bpm}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">SpO₂</div>
                    <div className="text-cyan-300 font-semibold">{snap.spo2}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">HRV</div>
                    <div className="text-slate-200 font-medium">{snap.hrv} ms</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">TD</div>
                    <div className="text-slate-200 font-medium">{snap.bloodPressure}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRestoreSnapshot(snap)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#121B29] border border-[#1D293B] rounded hover:border-cyan-500/40 hover:text-cyan-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Muat
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSnapshot(snap.id)}
                    className="p-1.5 text-slate-500 hover:text-rose-400 rounded border border-transparent hover:border-rose-500/30 transition-colors cursor-pointer"
                    aria-label="Hapus riwayat pemindaian"
                    title="Hapus"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
