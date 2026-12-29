export type BodyCategory = 'organ' | 'bone';

export type HealthStatus = 'normal' | 'pantauan' | 'evaluasi';

export type ScanLayerMode = 'combined' | 'organ' | 'bone';

export type AppView = 'monitor' | 'pemindai' | 'daftar' | 'riwayat';

export type RhythmPresetId = 'normal' | 'istirahat' | 'aktivitas' | 'aritmia' | 'takikardia';

export interface BodyMetric {
  label: string;
  value: string;
  unit: string;
  reference: string;
  inRange: boolean;
}

export interface RadarAxis {
  axis: string;
  value: number; // 0-100
  baseline: number; // 0-100 healthy reference
}

export interface BodyPartItem {
  id: string;
  code: string; // "01".."15"
  name: string;
  latinName: string;
  category: BodyCategory;
  system: string;
  // Percentage coordinates on the 3:4 anatomical image frame
  x: number;
  y: number;
  // Optional alternate coordinates when viewing single layer vs combined
  organX?: number;
  organY?: number;
  boneX?: number;
  boneY?: number;
  status: HealthStatus;
  primaryMetricLabel: string;
  primaryMetricValue: number;
  primaryMetricUnit: string;
  primaryMetricRange: string;
  metrics: BodyMetric[];
  radar: RadarAxis[];
  summary: string;
  recommendation: string;
  lastScannedAt?: string;
}

export interface RhythmPreset {
  id: RhythmPresetId;
  label: string;
  shortLabel: string;
  description: string;
  bpm: number;
  spo2: number;
  hrv: number; // ms RMSSD
  systolic: number;
  diastolic: number;
  respiration: number; // breaths/min
  prInterval: number; // ms
  qrsDuration: number; // ms
  qtcInterval: number; // ms
  irregularity: number; // 0 to 0.35 RR jitter
  stElevation: number; // mV shift
  tWaveScale: number;
  pWaveScale: number;
  status: HealthStatus;
  clinicalNote: string;
}

export interface ScanSnapshot {
  id: string;
  timestamp: string;
  rhythmId: RhythmPresetId;
  rhythmLabel: string;
  bpm: number;
  spo2: number;
  hrv: number;
  bloodPressure: string;
  normalCount: number;
  pantauanCount: number;
  evaluasiCount: number;
  partStatuses: Record<string, HealthStatus>;
  notesSummary: string;
}
