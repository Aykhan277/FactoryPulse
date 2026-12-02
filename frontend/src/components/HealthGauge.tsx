import React from 'react';

interface HealthGaugeProps {
  score: number;
  size?: 'sm' | 'md' | 'lg';
}

export function healthColor(score: number): string {
  if (score >= 85) return '#10b981'; // emerald-500
  if (score >= 65) return '#f59e0b'; // amber-500
  if (score >= 40) return '#f97316'; // orange-500
  return '#f43f5e'; // rose-500
}

export const HealthGauge: React.FC<HealthGaugeProps> = ({ score, size = 'md' }) => {
  const clamped = Math.max(0, Math.min(100, score));
  const color = healthColor(clamped);

  const dims =
    size === 'lg'
      ? { box: 112, stroke: 9, text: 'text-2xl' }
      : size === 'sm'
      ? { box: 52, stroke: 5, text: 'text-xs' }
      : { box: 74, stroke: 6, text: 'text-base' };

  const r = (dims.box - dims.stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: dims.box, height: dims.box }}
    >
      <svg width={dims.box} height={dims.box} className="-rotate-90">
        <circle
          cx={dims.box / 2}
          cy={dims.box / 2}
          r={r}
          fill="transparent"
          stroke="rgba(30, 41, 59, 0.9)"
          strokeWidth={dims.stroke}
        />
        <circle
          cx={dims.box / 2}
          cy={dims.box / 2}
          r={r}
          fill="transparent"
          stroke={color}
          strokeWidth={dims.stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
      </svg>
      <span className={`absolute font-mono font-semibold tabular-nums text-slate-100 ${dims.text}`}>
        {Math.round(clamped)}
      </span>
    </div>
  );
};
