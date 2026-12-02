import React from 'react';
import type { AlertStatus, MachineStatus, MaintenancePriority, RiskCategory } from '../types/factory';

export const StatusBadge: React.FC<{ status: MachineStatus | AlertStatus | string }> = ({ status }) => {
  const styles: Record<string, string> = {
    running: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    optimal: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    resolved: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    completed: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    warning: 'bg-amber-500/10 text-amber-300 border-amber-500/35',
    active: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    critical: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    acknowledged: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/35',
    in_progress: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/35',
    open: 'bg-slate-700/40 text-slate-200 border-slate-600/60',
    maintenance: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
    offline: 'bg-slate-800 text-slate-400 border-slate-700',
  };

  const dotColors: Record<string, string> = {
    running: 'bg-emerald-400',
    warning: 'bg-amber-400',
    critical: 'bg-rose-400 animate-pulse',
    active: 'bg-rose-400 animate-pulse',
    acknowledged: 'bg-cyan-400',
    resolved: 'bg-emerald-400',
    in_progress: 'bg-cyan-400',
    completed: 'bg-emerald-400',
    open: 'bg-slate-400',
  };

  const style = styles[status] ?? 'bg-slate-800 text-slate-300 border-slate-700';
  const dot = dotColors[status] ?? 'bg-slate-400';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider ${style}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status.replace('_', ' ')}
    </span>
  );
};

export const RiskBadge: React.FC<{ risk: RiskCategory }> = ({ risk }) => {
  const map: Record<RiskCategory, { label: string; cls: string }> = {
    low: { label: 'Low Risk', cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' },
    moderate: { label: 'Moderate Risk', cls: 'bg-amber-500/10 text-amber-300 border-amber-500/30' },
    high: { label: 'High Risk', cls: 'bg-orange-500/15 text-orange-300 border-orange-500/40' },
    critical: { label: 'Critical Risk', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/40' },
  };
  const cfg = map[risk] ?? map.low;
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
};

export const PriorityBadge: React.FC<{ priority: MaintenancePriority }> = ({ priority }) => {
  const map: Record<MaintenancePriority, string> = {
    low: 'bg-slate-800 text-slate-300 border-slate-700',
    medium: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
    high: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    urgent: 'bg-rose-500/15 text-rose-300 border-rose-500/45',
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${map[priority]}`}
    >
      {priority}
    </span>
  );
};
