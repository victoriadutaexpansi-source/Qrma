import React from 'react';
import { HealthStatus, RadarAxis } from '../types/medical';
import { STATUS_META } from '../data/anatomyData';

interface RadarProfileChartProps {
  data: RadarAxis[];
  status: HealthStatus;
}

export const RadarProfileChart: React.FC<RadarProfileChartProps> = ({ data, status }) => {
  const size = 230;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 76;
  const count = data.length;

  const getPoint = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, value)) / 100) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const rings = [25, 50, 75, 100];
  const color = STATUS_META[status].dotColor;

  const valuePath = data
    .map((d, i) => {
      const pt = getPoint(i, d.value);
      return `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    })
    .join(' ') + ' Z';

  const baselinePath = data
    .map((d, i) => {
      const pt = getPoint(i, d.baseline);
      return `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    })
    .join(' ') + ' Z';

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[230px] h-auto"
        role="img"
        aria-label="Profil parameter fisiologis dibandingkan batas normal"
      >
        {/* Concentric polygons */}
        {rings.map((ring) => {
          const path =
            data
              .map((_, i) => {
                const pt = getPoint(i, ring);
                return `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
              })
              .join(' ') + ' Z';
          return (
            <path
              key={ring}
              d={path}
              fill="none"
              stroke="rgba(148, 163, 184, 0.14)"
              strokeWidth="1"
            />
          );
        })}

        {/* Radial spokes */}
        {data.map((d, i) => {
          const outer = getPoint(i, 100);
          const labelPt = getPoint(i, 126);
          return (
            <g key={d.axis}>
              <line
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke="rgba(148, 163, 184, 0.12)"
                strokeWidth="1"
              />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-slate-400 text-[10px] font-mono"
              >
                {d.axis}
              </text>
            </g>
          );
        })}

        {/* Reference baseline dashed polygon */}
        <path
          d={baselinePath}
          fill="rgba(148, 163, 184, 0.05)"
          stroke="rgba(148, 163, 184, 0.45)"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />

        {/* Active measurement polygon */}
        <path
          d={valuePath}
          fill={`${color}26`}
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {data.map((d, i) => {
          const pt = getPoint(i, d.value);
          return <circle key={d.axis} cx={pt.x} cy={pt.y} r="2.6" fill={color} />;
        })}
      </svg>

      <div className="mt-1 flex items-center gap-4 text-[11px] text-slate-400 font-mono">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: color }} />
          Terukur
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 border-t border-dashed border-slate-400 inline-block" />
          Batas Rujukan
        </span>
      </div>
    </div>
  );
};
