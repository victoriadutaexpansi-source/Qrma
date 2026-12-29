import { useEffect, useMemo, useRef, useState } from 'react';
import { ScanLine } from 'lucide-react';
import {
  INITIAL_BODY_PARTS,
  INITIAL_SCAN_HISTORY,
  RHYTHM_PRESETS,
  STATUS_META,
} from './data/anatomyData';
import {
  AppView,
  BodyPartItem,
  HealthStatus,
  RhythmPresetId,
  ScanLayerMode,
  ScanSnapshot,
} from './types/medical';
import { EcgMonitor } from './components/EcgMonitor';
import { BodyScannerViewport } from './components/BodyScannerViewport';
import { PartInspectorPanel } from './components/PartInspectorPanel';
import { CatalogTableView } from './components/CatalogTableView';
import { ScanHistoryView } from './components/ScanHistoryView';

const STORAGE_KEYS = {
  history: 'kardioscan_history_v1',
  notes: 'kardioscan_notes_v1',
  statuses: 'kardioscan_statuses_v1',
} as const;

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('monitor');
  const [rhythmId, setRhythmId] = useState<RhythmPresetId>('normal');
  const [layerMode, setLayerMode] = useState<ScanLayerMode>('combined');
  const [selectedPartId, setSelectedPartId] = useState<string>('jantung');

  const [statusOverrides, setStatusOverrides] = useState<Record<string, HealthStatus>>(() =>
    loadJson<Record<string, HealthStatus>>(STORAGE_KEYS.statuses, {})
  );
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    loadJson<Record<string, string>>(STORAGE_KEYS.notes, {})
  );
  const [history, setHistory] = useState<ScanSnapshot[]>(() =>
    loadJson<ScanSnapshot[]>(STORAGE_KEYS.history, INITIAL_SCAN_HISTORY)
  );

  // Full-body laser scan simulation state
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgressPct, setScanProgressPct] = useState(0);
  const [scannedIds, setScannedIds] = useState<string[]>([]);
  const [focusedRescanId, setFocusedRescanId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const parts: BodyPartItem[] = useMemo(
    () =>
      INITIAL_BODY_PARTS.map((p) => ({
        ...p,
        status: statusOverrides[p.id] ?? p.status,
      })),
    [statusOverrides]
  );

  const activePreset = useMemo(
    () => RHYTHM_PRESETS.find((r) => r.id === rhythmId) || RHYTHM_PRESETS[0],
    [rhythmId]
  );

  const selectedPart = useMemo(
    () => parts.find((p) => p.id === selectedPartId) || parts[0],
    [parts, selectedPartId]
  );

  // Persist user notes, status edits, and scan history in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(notes));
    } catch {
      // ignore storage quota errors
    }
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.statuses, JSON.stringify(statusOverrides));
    } catch {
      // ignore storage quota errors
    }
  }, [statusOverrides]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    } catch {
      // ignore storage quota errors
    }
  }, [history]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) {
        window.clearInterval(scanTimerRef.current);
      }
    };
  }, []);

  const summaryCounts = useMemo(() => {
    return parts.reduce(
      (acc, p) => {
        if (p.status === 'normal') acc.normal += 1;
        else if (p.status === 'pantauan') acc.pantauan += 1;
        else acc.evaluasi += 1;
        return acc;
      },
      { normal: 0, pantauan: 0, evaluasi: 0 }
    );
  }, [parts]);

  const handleStartFullScan = () => {
    if (isScanning) return;
    if (activeView === 'daftar' || activeView === 'riwayat') {
      setActiveView('pemindai');
    }
    setLayerMode('combined');
    setIsScanning(true);
    setScanProgressPct(0);
    setScannedIds([]);

    const orderedByY = [...parts].sort((a, b) => a.y - b.y);
    const totalMs = 3600;
    const tickMs = 45;
    let elapsed = 0;

    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
    }

    scanTimerRef.current = window.setInterval(() => {
      elapsed += tickMs;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      setScanProgressPct(pct);

      const passed = orderedByY.filter((p) => p.y <= pct + 2).map((p) => p.id);
      setScannedIds(passed);

      if (pct >= 100) {
        if (scanTimerRef.current !== null) {
          window.clearInterval(scanTimerRef.current);
          scanTimerRef.current = null;
        }
        setIsScanning(false);

        const flagged = parts
          .filter((p) => p.status !== 'normal')
          .map((p) => p.name.toLowerCase());
        const snapshot: ScanSnapshot = {
          id: `scan-${Date.now()}`,
          timestamp: new Date().toISOString(),
          rhythmId: activePreset.id,
          rhythmLabel: activePreset.label,
          bpm: activePreset.bpm,
          spo2: activePreset.spo2,
          hrv: activePreset.hrv,
          bloodPressure: `${activePreset.systolic}/${activePreset.diastolic}`,
          normalCount: summaryCounts.normal,
          pantauanCount: summaryCounts.pantauan,
          evaluasiCount: summaryCounts.evaluasi,
          partStatuses: parts.reduce<Record<string, HealthStatus>>((acc, p) => {
            acc[p.id] = p.status;
            return acc;
          }, {}),
          notesSummary:
            flagged.length > 0
              ? `Pemindaian 15 bagian selesai. Area perlu perhatian: ${flagged.join(', ')}.`
              : 'Pemindaian 15 bagian selesai. Seluruh organ vital dan tulang dalam batas normal.',
        };

        setHistory((prev) => [snapshot, ...prev].slice(0, 20));
        setToastMsg('Pemindaian 15 organ & tulang selesai dan tersimpan ke riwayat.');
      }
    }, tickMs);
  };

  const handleRescanSinglePart = (partId: string) => {
    setFocusedRescanId(partId);
    const target = parts.find((p) => p.id === partId);
    window.setTimeout(() => {
      setFocusedRescanId((cur) => (cur === partId ? null : cur));
      if (target) {
        setToastMsg(`Pemindaian ulang ${target.name} selesai (${STATUS_META[target.status].label}).`);
      }
    }, 900);
  };

  const handleChangeNote = (partId: string, value: string) => {
    setNotes((prev) => ({ ...prev, [partId]: value }));
  };

  const handleChangeStatus = (partId: string, status: HealthStatus) => {
    setStatusOverrides((prev) => ({ ...prev, [partId]: status }));
  };

  const handleInspectInScanner = (partId: string) => {
    setSelectedPartId(partId);
    const target = parts.find((p) => p.id === partId);
    if (target && layerMode !== 'combined') {
      setLayerMode(target.category === 'organ' ? 'organ' : 'bone');
    }
    setActiveView('pemindai');
  };

  const handleRestoreSnapshot = (snapshot: ScanSnapshot) => {
    setRhythmId(snapshot.rhythmId);
    setStatusOverrides(snapshot.partStatuses);
    setActiveView('monitor');
    setToastMsg(`Rekaman ${snapshot.rhythmLabel} (${snapshot.bpm} BPM) berhasil dimuat.`);
  };

  const handleDeleteSnapshot = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearHistory = () => {
    setHistory([]);
    setToastMsg('Seluruh riwayat pemindaian lokal telah dihapus.');
  };

  const navItems: { id: AppView; label: string }[] = [
    { id: 'monitor', label: 'Monitor' },
    { id: 'pemindai', label: 'Pemindai' },
    { id: 'daftar', label: 'Daftar 15' },
    { id: 'riwayat', label: 'Riwayat' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#070B11] text-slate-100">
      {/* Top Bar Contract: strictly 3 zones, single row, whitespace-nowrap */}
      <header className="sticky top-0 z-40 h-14 bg-[#070B11]/95 backdrop-blur border-b border-[#1D293B]">
        <div className="max-w-[1440px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('monitor')}
            className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            KardioScan
          </button>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav
            className="flex items-center gap-4 sm:gap-7 overflow-x-auto no-scrollbar"
            aria-label="Navigasi utama"
          >
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-1 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-cyan-300 border-cyan-400'
                      : 'text-slate-400 border-transparent hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action button */}
          <button
            type="button"
            onClick={handleStartFullScan}
            disabled={isScanning}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 rounded-md hover:bg-cyan-300 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span>{isScanning ? `Memindai ${Math.round(scanProgressPct)}%` : 'Mulai Pindai'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Live feedback notice (only when triggered) */}
        {toastMsg && (
          <div
            role="status"
            className="px-4 py-2.5 rounded-md bg-[#0D141F] border border-cyan-500/40 text-xs text-cyan-200 flex items-center justify-between gap-4"
          >
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              className="text-slate-400 hover:text-slate-100 text-[11px] cursor-pointer whitespace-nowrap"
            >
              Tutup
            </button>
          </div>
        )}

        {/* VIEW 1: MONITOR UTAMA (Asymmetric Split Diagnostic Console) */}
        {activeView === 'monitor' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
              {/* Left Main Column: Live Heartbeat Waveform + Clinical Note + 15-Part Matrix */}
              <div className="xl:col-span-8 flex flex-col gap-5">
                <EcgMonitor preset={activePreset} onSelectPreset={setRhythmId} />

                {/* Rhythm Analysis Line */}
                <div className="px-4 py-3 rounded-lg bg-[#0D141F] border border-[#1D293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-medium text-slate-200">
                      Analisis Irama · {activePreset.label}
                    </div>
                    <p className="text-slate-400 leading-relaxed">{activePreset.clinicalNote}</p>
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap shrink-0 flex items-center gap-3">
                    <span className="text-emerald-400">● {summaryCounts.normal} Normal</span>
                    <span className="text-amber-400">▲ {summaryCounts.pantauan} Pantauan</span>
                    <span className="text-rose-400">✖ {summaryCounts.evaluasi} Evaluasi</span>
                  </div>
                </div>

                {/* Quick 15-Item Selection Matrix */}
                <div className="bg-[#0D141F] border border-[#1D293B] rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#1D293B] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold text-slate-100">
                        Ringkasan 15 Organ & Tulang
                      </h2>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-xs text-slate-400">9 organ vital · 6 tulang</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView('daftar')}
                      className="text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
                    >
                      Lihat tabel lengkap
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 bg-[#1D293B] gap-[1px]">
                    {parts.map((part) => {
                      const active = part.id === selectedPart.id;
                      const meta = STATUS_META[part.status];
                      const scannedHit = isScanning && scannedIds.includes(part.id);
                      return (
                        <button
                          key={part.id}
                          type="button"
                          onClick={() => setSelectedPartId(part.id)}
                          className={`text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#152234]'
                              : scannedHit
                              ? 'bg-[#10212d]'
                              : 'bg-[#0D141F] hover:bg-[#121B29]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-100 truncate">
                              <span className="font-mono tabular-nums text-slate-500 mr-1.5">
                                {part.code}
                              </span>
                              {part.name}
                            </span>
                            <span className={`font-mono text-[11px] shrink-0 ${meta.textClass}`}>
                              {meta.glyph}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-slate-500 truncate">
                              {part.category === 'organ' ? 'Organ' : 'Tulang'} · {part.primaryMetricLabel}
                            </span>
                            <span className="font-mono tabular-nums text-slate-300 shrink-0">
                              {part.primaryMetricValue}{' '}
                              <span className="text-[10px] text-slate-500">
                                {part.primaryMetricUnit}
                              </span>
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Side Column: Interactive Body Scanner + Quick Inspector */}
              <div className="xl:col-span-4 flex flex-col gap-5">
                <BodyScannerViewport
                  parts={parts}
                  selectedId={selectedPart.id}
                  onSelectPart={setSelectedPartId}
                  layerMode={layerMode}
                  onChangeLayerMode={setLayerMode}
                  isScanning={isScanning}
                  scanProgressPct={scanProgressPct}
                  scannedIds={scannedIds}
                  focusedRescanId={focusedRescanId}
                  onStartScan={handleStartFullScan}
                  compact
                />

                <PartInspectorPanel
                  part={selectedPart}
                  note={notes[selectedPart.id] || ''}
                  onChangeNote={handleChangeNote}
                  onChangeStatus={handleChangeStatus}
                  onRescanPart={handleRescanSinglePart}
                  isRescanning={focusedRescanId === selectedPart.id}
                  compact
                />
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: PEMINDAI ANATOMI LENGKAP */}
        {activeView === 'pemindai' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left Checklist (15 items) */}
            <div className="lg:col-span-3 bg-[#0D141F] border border-[#1D293B] rounded-lg overflow-hidden flex flex-col max-h-[760px]">
              <div className="px-4 py-3 border-b border-[#1D293B] flex items-center justify-between">
                <h1 className="text-sm font-semibold text-slate-100">Titik Pindai (15)</h1>
                <span className="font-mono tabular-nums text-xs text-slate-400">
                  {summaryCounts.normal}/15 normal
                </span>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-[#1D293B]">
                {(['organ', 'bone'] as const).map((group) => (
                  <div key={group}>
                    <div className="px-4 py-1.5 bg-[#0A1019] text-[10px] font-mono text-slate-500">
                      {group === 'organ' ? 'Organ Vital (9)' : 'Struktur Tulang (6)'}
                    </div>
                    {parts
                      .filter((p) => p.category === group)
                      .map((part) => {
                        const active = part.id === selectedPart.id;
                        const meta = STATUS_META[part.status];
                        return (
                          <button
                            key={part.id}
                            type="button"
                            onClick={() => setSelectedPartId(part.id)}
                            className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              active ? 'bg-[#162235]' : 'hover:bg-[#121B29]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-100 truncate">
                                <span className="font-mono tabular-nums text-slate-500 mr-1.5">
                                  {part.code}
                                </span>
                                {part.name}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-500 truncate">
                                {part.primaryMetricValue} {part.primaryMetricUnit}
                              </div>
                            </div>
                            <span className={`text-[11px] font-medium shrink-0 ${meta.textClass}`}>
                              {meta.glyph} {meta.label}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                ))}
              </div>
            </div>

            {/* Center Full Anatomical Viewport */}
            <div className="lg:col-span-5">
              <BodyScannerViewport
                parts={parts}
                selectedId={selectedPart.id}
                onSelectPart={setSelectedPartId}
                layerMode={layerMode}
                onChangeLayerMode={setLayerMode}
                isScanning={isScanning}
                scanProgressPct={scanProgressPct}
                scannedIds={scannedIds}
                focusedRescanId={focusedRescanId}
                onStartScan={handleStartFullScan}
              />
            </div>

            {/* Right Deep Diagnostic Inspector with Radar Chart */}
            <div className="lg:col-span-4">
              <PartInspectorPanel
                part={selectedPart}
                note={notes[selectedPart.id] || ''}
                onChangeNote={handleChangeNote}
                onChangeStatus={handleChangeStatus}
                onRescanPart={handleRescanSinglePart}
                isRescanning={focusedRescanId === selectedPart.id}
              />
            </div>
          </div>
        )}

        {/* VIEW 3: DAFTAR 15 TABEL KLINIS */}
        {activeView === 'daftar' && (
          <CatalogTableView
            parts={parts}
            notes={notes}
            onInspectInScanner={handleInspectInScanner}
          />
        )}

        {/* VIEW 4: RIWAYAT PEMINDAIAN LOKAL */}
        {activeView === 'riwayat' && (
          <ScanHistoryView
            history={history}
            onRestoreSnapshot={handleRestoreSnapshot}
            onDeleteSnapshot={handleDeleteSnapshot}
            onClearHistory={handleClearHistory}
            onStartScan={handleStartFullScan}
          />
        )}
      </main>

      {/* Quiet Clinical Disclaimer Footer */}
      <footer className="border-t border-[#1D293B] bg-[#070B11] py-3 px-4 sm:px-6 mt-auto">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>KardioScan — Simulasi edukasi gelombang EKG dan pemetaan anatomi 15 bagian tubuh.</span>
          <span>Bukan pengganti diagnosis atau perangkat medis klinis resmi.</span>
        </div>
      </footer>
    </div>
  );
}
