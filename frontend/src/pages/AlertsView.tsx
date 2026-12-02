import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../lib/api';
import type { AlertItem } from '../types/factory';

interface AlertsViewProps {
  onAlertsMutated: () => void;
  latestTickVersion: number;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ onAlertsMutated, latestTickVersion }) => {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadAlerts = async () => {
    const data = await api.getAlerts({ status: statusFilter, severity: severityFilter });
    setAlerts(data);
  };

  useEffect(() => {
    void loadAlerts();
  }, [statusFilter, severityFilter, latestTickVersion]);

  const handleAcknowledge = async (id: number) => {
    setBusyId(id);
    try {
      await api.acknowledgeAlert(id, 'Plant Reliability Lead');
      await loadAlerts();
      onAlertsMutated();
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (id: number) => {
    setBusyId(id);
    try {
      await api.resolveAlert(id, 'Mitigated and machine restored to nominal profile', true);
      await loadAlerts();
      onAlertsMutated();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Alert Triage & Resolution History</h1>
          <p className="text-xs text-slate-400">
            Acknowledge active warnings/critical events or resolve alerts to restore nominal scenario monitoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'active', 'acknowledged', 'resolved'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition ${
                statusFilter === st
                  ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
                  : 'border-slate-800 bg-[#0B111E] text-slate-400 hover:text-slate-200'
              }`}
            >
              {st}
            </button>
          ))}

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0B111E] px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Severities</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>
        </div>
      </div>

      {alerts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B111E] p-12 text-center">
          <ShieldCheck className="mx-auto h-8 w-8 text-emerald-500/70" />
          <div className="mt-3 text-sm font-medium text-slate-200">No alerts match this filter</div>
          <p className="mt-1 text-xs text-slate-500">
            Trigger a simulated fault scenario to test automated alert generation.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((al) => (
            <div
              key={al.id}
              className={`rounded-xl border bg-[#0B111E] p-4 ${
                al.status === 'active' && al.severity === 'critical'
                  ? 'border-rose-500/50'
                  : 'border-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangle
                      className={`h-4 w-4 ${
                        al.severity === 'critical' ? 'text-rose-400' : 'text-amber-400'
                      }`}
                    />
                    <span className="font-mono text-xs font-semibold text-cyan-400">
                      {al.machine_code ?? `M-${al.machine_id}`}
                    </span>
                    <StatusBadge status={al.severity} />
                    <StatusBadge status={al.status} />
                  </div>
                  <div className="text-sm font-semibold text-white">{al.title}</div>
                  <p className="text-xs text-slate-300">{al.message}</p>
                  <div className="flex flex-wrap gap-4 pt-1 font-mono text-[11px] text-slate-500">
                    <span>Created: {new Date(al.created_at).toLocaleString()}</span>
                    {al.acknowledged_at && (
                      <span>
                        Ack: {new Date(al.acknowledged_at).toLocaleTimeString()} ({al.acknowledged_by})
                      </span>
                    )}
                    {al.resolved_at && (
                      <span className="text-emerald-400">
                        Resolved: {new Date(al.resolved_at).toLocaleTimeString()} — {al.resolution_note}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {al.status === 'active' && (
                    <button
                      type="button"
                      disabled={busyId === al.id}
                      onClick={() => void handleAcknowledge(al.id)}
                      className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50"
                    >
                      Acknowledge
                    </button>
                  )}
                  {al.status !== 'resolved' && (
                    <button
                      type="button"
                      disabled={busyId === al.id}
                      onClick={() => void handleResolve(al.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Resolve & Restore
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
