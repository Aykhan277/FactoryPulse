import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Cpu,
  Gauge,
  Thermometer,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HealthGauge } from '../components/HealthGauge';
import { PriorityBadge, RiskBadge, StatusBadge } from '../components/StatusBadge';
import type { DashboardSummary, Machine } from '../types/factory';

interface ExecutiveDashboardProps {
  summary: DashboardSummary | null;
  machines: Machine[];
  onSelectMachine: (machineId: number) => void;
  onAcknowledgeAlert: (alertId: number) => Promise<void>;
  onNavigateTab: (tab: 'equipment' | 'anomalies' | 'alerts' | 'maintenance' | 'analytics') => void;
}

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({
  summary,
  machines,
  onSelectMachine,
  onAcknowledgeAlert,
  onNavigateTab,
}) => {
  if (!summary) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-slate-800 bg-[#0B111E] text-sm text-slate-400">
        Loading factory telemetry summary...
      </div>
    );
  }

  const { kpis, health_distribution, active_alerts, maintenance_priorities, recent_anomalies } = summary;

  const distributionData = [
    { name: 'Optimal', count: health_distribution.optimal, color: '#10b981' },
    { name: 'Elevated', count: health_distribution.elevated, color: '#f59e0b' },
    { name: 'High Risk', count: health_distribution.high_risk, color: '#f97316' },
    { name: 'Critical', count: health_distribution.critical, color: '#f43f5e' },
  ];

  const fleetSensorData = machines.map((m) => ({
    code: m.code,
    health: m.health_score,
    temp: m.latest_reading?.temperature ?? 0,
    power: m.latest_reading?.power_kw ?? 0,
    vibration: m.latest_reading?.vibration ?? 0,
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Executive Factory Overview</h1>
          <p className="text-xs text-slate-400">
            Real-time health intelligence across 5 simulated production assets ·{' '}
            <span className="text-cyan-400">Isolation Forest + Statistical Z-Score Engine</span>
          </p>
        </div>
        <div className="text-[11px] font-mono text-slate-400">
          {summary.simulated_notice}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Fleet Avg Health</span>
            <Gauge className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-white">
              {kpis.fleet_health_avg.toFixed(1)}
            </span>
            <span className="text-xs text-slate-500">/ 100</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {kpis.running_machines} of {kpis.total_machines} running nominal
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Alerts</span>
            <AlertTriangle
              className={`h-4 w-4 ${kpis.active_alerts_count > 0 ? 'text-rose-400' : 'text-emerald-400'}`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-white">
              {kpis.active_alerts_count}
            </span>
            <span className="text-xs text-slate-500">
              +{kpis.acknowledged_alerts_count} ack
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Requires operator triage</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Fleet Power Load</span>
            <Zap className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-white">
              {kpis.total_power_kw.toFixed(1)}
            </span>
            <span className="text-xs text-slate-500">kW</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Live aggregate draw</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Open Maintenance</span>
            <Wrench className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-white">
              {kpis.open_maintenance_count}
            </span>
            <span className="text-xs text-slate-500">tasks</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Scheduled & recommended</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Monitored Assets</span>
            <Cpu className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-white">
              {kpis.total_machines}
            </span>
            <span className="text-xs text-cyan-400">Simulated</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">5 sensors per asset</div>
        </div>
      </div>

      {/* 5-Machine Fleet Status Strip */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-200">Production Equipment Matrix</h2>
          <button
            type="button"
            onClick={() => onNavigateTab('equipment')}
            className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300"
          >
            Inspect live telemetry <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {machines.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMachine(m.id)}
              className={`group rounded-xl border p-4 text-left transition hover:border-cyan-500/50 ${
                m.status === 'critical'
                  ? 'border-rose-500/45 bg-rose-950/15'
                  : m.status === 'warning'
                  ? 'border-amber-500/40 bg-amber-950/10'
                  : 'border-slate-800 bg-[#0B111E]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-xs font-semibold text-cyan-400">{m.code}</div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-100 line-clamp-1">
                    {m.name}
                  </div>
                  <div className="text-[11px] text-slate-500">{m.location}</div>
                </div>
                <HealthGauge score={m.health_score} size="sm" />
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <StatusBadge status={m.status} />
                <RiskBadge risk={m.risk_category} />
              </div>

              {m.latest_reading && (
                <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-slate-800/80 pt-3 font-mono text-[11px] tabular-nums">
                  <div>
                    <span className="block text-[10px] text-slate-500">TEMP</span>
                    <span className="text-slate-200">{m.latest_reading.temperature}°C</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">VIB</span>
                    <span className="text-slate-200">{m.latest_reading.vibration}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">PWR</span>
                    <span className="text-slate-200">{m.latest_reading.power_kw}kW</span>
                  </div>
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">Equipment Health Distribution</h3>
              <p className="text-xs text-slate-400">Asset count grouped by transparent 0–100 risk tier</p>
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distributionData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="name" interval={0} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070B14',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {distributionData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">Live Sensor Snapshot by Machine</h3>
              <p className="text-xs text-slate-400">Current thermal (°C) & power (kW) profile</p>
            </div>
            <Thermometer className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fleetSensorData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="code" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070B14',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="temp" name="Temp (°C)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="power" name="Power (kW)" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Operational Panels */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Active Alerts */}
        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Active Alerts</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('alerts')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              View all
            </button>
          </div>
          {active_alerts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">
              No active or unacknowledged alerts. Fleet operating cleanly.
            </div>
          ) : (
            <div className="space-y-2.5">
              {active_alerts.slice(0, 4).map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-lg border border-slate-800/90 bg-[#070B14] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-cyan-400">
                      {alert.machine_code}
                    </span>
                    <StatusBadge status={alert.severity} />
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-200">{alert.title}</div>
                  <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">{alert.message}</p>
                  {alert.status === 'active' && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onAcknowledgeAlert(alert.id)}
                        className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/20"
                      >
                        Acknowledge
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Maintenance Priorities */}
        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Maintenance Priorities</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('maintenance')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Manage tasks
            </button>
          </div>
          {maintenance_priorities.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">
              No open maintenance tasks.
            </div>
          ) : (
            <div className="space-y-2.5">
              {maintenance_priorities.slice(0, 4).map((task) => (
                <div
                  key={task.id}
                  className="rounded-lg border border-slate-800/90 bg-[#070B14] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-300">
                      {task.machine_code}
                    </span>
                    <PriorityBadge priority={task.priority} />
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-100">{task.title}</div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span>Due {new Date(task.due_date).toLocaleDateString()}</span>
                    {task.recommended_by_system && (
                      <span className="text-cyan-400">Auto-Recommended</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Anomaly Detections */}
        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Recent Anomaly Detections</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('anomalies')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Inspect log
            </button>
          </div>
          {recent_anomalies.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">
              No anomalies detected yet. Use “Trigger Anomaly” to test the pipeline.
            </div>
          ) : (
            <div className="space-y-2.5">
              {recent_anomalies.slice(0, 4).map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-slate-800/90 bg-[#070B14] p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-mono text-xs font-semibold text-cyan-400">
                      <Activity className="h-3.5 w-3.5" />
                      {ev.machine_code}
                    </span>
                    <span className="font-mono text-xs font-semibold text-rose-300">
                      Score {ev.combined_score.toFixed(0)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300 line-clamp-2">{ev.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
