import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Search } from 'lucide-react';
import { BodyCategory, BodyPartItem, HealthStatus } from '../types/medical';
import { STATUS_META } from '../data/anatomyData';

interface CatalogTableViewProps {
  parts: BodyPartItem[];
  notes: Record<string, string>;
  onInspectInScanner: (partId: string) => void;
}

type FilterCategory = 'semua' | BodyCategory;
type FilterStatus = 'semua' | HealthStatus;
type SortKey = 'code' | 'name' | 'category' | 'status';

const STATUS_WEIGHT: Record<HealthStatus, number> = {
  evaluasi: 0,
  pantauan: 1,
  normal: 2,
};

export const CatalogTableView: React.FC<CatalogTableViewProps> = ({
  parts,
  notes,
  onInspectInScanner,
}) => {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FilterCategory>('semua');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('semua');
  const [sortKey, setSortKey] = useState<SortKey>('code');
  const [sortAsc, setSortAsc] = useState(true);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = parts.filter((part) => {
      if (categoryFilter !== 'semua' && part.category !== categoryFilter) return false;
      if (statusFilter !== 'semua' && part.status !== statusFilter) return false;
      if (q) {
        const hay = `${part.code} ${part.name} ${part.latinName} ${part.system} ${part.primaryMetricLabel}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'code') cmp = a.code.localeCompare(b.code);
      else if (sortKey === 'name') cmp = a.name.localeCompare(b.name, 'id');
      else if (sortKey === 'category') cmp = a.category.localeCompare(b.category);
      else if (sortKey === 'status') cmp = STATUS_WEIGHT[a.status] - STATUS_WEIGHT[b.status];
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [parts, query, categoryFilter, statusFilter, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Kode',
      'Nama',
      'Nama Latin',
      'Kategori',
      'Sistem',
      'Status',
      'Parameter Utama',
      'Nilai',
      'Satuan',
      'Rentang Normal',
      'Catatan',
    ];
    const rows = filtered.map((p) => [
      p.code,
      p.name,
      p.latinName,
      p.category === 'organ' ? 'Organ Tubuh' : 'Struktur Tulang',
      p.system,
      STATUS_META[p.status].label,
      p.primaryMetricLabel,
      String(p.primaryMetricValue),
      p.primaryMetricUnit,
      p.primaryMetricRange,
      (notes[p.id] || '').replace(/"/g, '""'),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${cell}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kardioscan-15-bagian-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const counts = {
    total: parts.length,
    organ: parts.filter((p) => p.category === 'organ').length,
    bone: parts.filter((p) => p.category === 'bone').length,
    normal: parts.filter((p) => p.status === 'normal').length,
    pantauan: parts.filter((p) => p.status === 'pantauan').length,
    evaluasi: parts.filter((p) => p.status === 'evaluasi').length,
  };

  return (
    <div className="space-y-4">
      {/* Compact Header Summary */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">
            Daftar Lengkap 15 Organ Tubuh & Tulang
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {counts.organ} organ vital · {counts.bone} struktur tulang · {counts.normal} normal · {counts.pantauan} pantauan · {counts.evaluasi} evaluasi
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-100 bg-[#121B29] border border-[#1D293B] rounded-md hover:border-cyan-500/50 hover:text-cyan-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Unduh CSV
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-[#0D141F] border border-[#1D293B] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1D293B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Category filter */}
            <div className="flex items-center gap-0.5 p-0.5 bg-[#070B11] border border-[#1D293B] rounded-md">
              {(
                [
                  { id: 'semua', label: `Semua (${counts.total})` },
                  { id: 'organ', label: `Organ (${counts.organ})` },
                  { id: 'bone', label: `Tulang (${counts.bone})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === tab.id
                      ? 'bg-[#162235] text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Status filter */}
            <div className="flex items-center gap-0.5 p-0.5 bg-[#070B11] border border-[#1D293B] rounded-md">
              {(
                [
                  { id: 'semua', label: 'Semua Status' },
                  { id: 'normal', label: 'Normal' },
                  { id: 'pantauan', label: 'Pantauan' },
                  { id: 'evaluasi', label: 'Evaluasi' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === st.id
                      ? 'bg-[#162235] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari organ, tulang, atau parameter..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#070B11] border border-[#1D293B] rounded-md text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60"
            />
          </div>
        </div>

        {/* High-Density Clinical Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1D293B] bg-[#0A1019] text-[11px] font-mono text-slate-400">
                <th className="py-2.5 px-4 font-medium w-16">
                  <button
                    type="button"
                    onClick={() => toggleSort('code')}
                    className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                  >
                    Kode <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                  >
                    Bagian Tubuh <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('category')}
                    className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                  >
                    Kategori <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium hidden md:table-cell">Sistem</th>
                <th className="py-2.5 px-3 font-medium text-right">Indikator Utama</th>
                <th className="py-2.5 px-3 font-medium text-right hidden sm:table-cell">Rujukan</th>
                <th className="py-2.5 px-3 font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                  >
                    Status <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D293B] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-slate-400">
                    Tidak ada organ atau tulang yang cocok dengan filter pencarian saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((part) => {
                  const meta = STATUS_META[part.status];
                  return (
                    <tr
                      key={part.id}
                      onClick={() => onInspectInScanner(part.id)}
                      className="hover:bg-[#121B29]/70 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-400">
                        {part.code}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-100">{part.name}</div>
                        <div className="text-[11px] italic text-slate-500">{part.latinName}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                        {part.category === 'organ' ? 'Organ' : 'Tulang'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400 hidden md:table-cell">
                        {part.system}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-slate-100 font-medium">{part.primaryMetricValue}</span>{' '}
                        <span className="text-[10px] text-slate-500">{part.primaryMetricUnit}</span>
                        <div className="text-[10px] text-slate-500 font-sans">
                          {part.primaryMetricLabel}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400 hidden sm:table-cell whitespace-nowrap">
                        {part.primaryMetricRange}
                      </td>
                      <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${meta.textClass}`}>
                        {meta.glyph} {meta.label}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectInScanner(part.id);
                          }}
                          className="text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer"
                        >
                          Periksa
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
