import React, { useEffect, useState } from 'react';
import { Activity, Cpu, RefreshCw } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../lib/api';
import type { AnomalyEvent, Machine } from '../types/factory';

interface AnomaliesViewProps {
  machines: Machine[];
  latestTickVersion: number;
}

export const AnomaliesView: React.FC<AnomaliesViewProps> = ({ machines, latestTickVersion }) => {
  const [events, setEvents] = useState<AnomalyEvent[]>([]);
  const [machineFilter, setMachineFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);

  const loadAnomalies = async () => {
    setLoading(true);
    try {
      const data = await api.getAnomalies({
        machine_id: machineFilter === 'all' ? undefined : Number(machineFilter),
        severity: severityFilter,
        limit: 80,
      });
      setEvents(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnomalies();
  }, [machineFilter, severityFilter, latestTickVersion]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Dual-Layer Anomaly Detection Engine</h1>
          <p className="text-xs text-slate-400">
            Combines rolling Statistical Z-Score deviation with Scikit-learn Isolation Forest outlier scoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={machineFilter}
            onChange={(e) => setMachineFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0B111E] px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Machines</option>
            {machines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name}
              </option>
            ))}
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0B111E] px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Severities</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>

          <button
            type="button"
            onClick={() => void loadAnomalies()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B111E] px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B111E] p-12 text-center">
          <Activity className="mx-auto h-8 w-8 text-slate-600" />
          <div className="mt-3 text-sm font-medium text-slate-300">No anomaly events recorded</div>
          <p className="mt-1 text-xs text-slate-500">
            Trigger a simulated fault scenario using the “Trigger Anomaly” button in the header to observe real-time detection.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="rounded-xl border border-slate-800 bg-[#0B111E] p-4 transition hover:border-slate-700"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 rounded bg-cyan-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-cyan-300">
                    <Cpu className="h-3 w-3" />
                    {ev.machine_code ?? `M-${ev.machine_id}`}
                  </span>
                  <span className="text-xs font-medium text-slate-200">{ev.machine_name}</span>
                  <StatusBadge status={ev.severity} />
                </div>
                <span className="font-mono text-xs text-slate-400">
                  {new Date(ev.timestamp).toLocaleString()}
                </span>
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-slate-200">{ev.explanation}</p>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
                <div className="flex flex-wrap gap-2">
                  {ev.contributing_sensors.map((cs) => (
                    <span
                      key={cs.sensor}
                      className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] text-amber-200"
                    >
                      {cs.sensor}: {cs.value}
                      {cs.unit} ({cs.z_score >= 0 ? '+' : ''}
                      {cs.z_score}σ)
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-4 font-mono text-[11px]">
                  <span className="text-slate-400">
                    Statistical: <strong className="text-slate-200">{ev.statistical_score.toFixed(1)}</strong>
                  </span>
                  <span className="text-slate-400">
                    Isolation Forest:{' '}
                    <strong className="text-cyan-300">{ev.isolation_forest_score.toFixed(3)}</strong>
                  </span>
                  <span className="text-slate-400">
                    Combined: <strong className="text-rose-300">{ev.combined_score.toFixed(1)}/100</strong>
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
