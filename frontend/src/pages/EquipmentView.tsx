import React, { useEffect, useState } from 'react';
import { Activity, Flame, Gauge, RotateCcw, Thermometer, Wind, Zap } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HealthGauge } from '../components/HealthGauge';
import { RiskBadge, StatusBadge } from '../components/StatusBadge';
import { api } from '../lib/api';
import type { Machine, ScenarioDefinition, TelemetryReading } from '../types/factory';

interface EquipmentViewProps {
  machines: Machine[];
  selectedMachineId: number;
  onSelectMachine: (id: number) => void;
  scenarios: ScenarioDefinition[];
  onTriggerScenario: (
    machineId: number,
    scenario: ScenarioDefinition['key'],
    intensity: number
  ) => Promise<void>;
  latestTickVersion: number;
}

export const EquipmentView: React.FC<EquipmentViewProps> = ({
  machines,
  selectedMachineId,
  onSelectMachine,
  scenarios,
  onTriggerScenario,
  latestTickVersion,
}) => {
  const [telemetry, setTelemetry] = useState<TelemetryReading[]>([]);
  const [loading, setLoading] = useState(false);
  const [triggering, setTriggering] = useState<string | null>(null);

  const selected = machines.find((m) => m.id === selectedMachineId) ?? machines[0];

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setLoading(true);
    api
      .getMachineTelemetry(selected.id, 50)
      .then((rows) => {
        if (!cancelled) setTelemetry(rows);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected?.id, latestTickVersion]);

  if (!selected) {
    return <div className="text-sm text-slate-400">No machines available.</div>;
  }

  const latest = selected.latest_reading ?? telemetry[telemetry.length - 1] ?? null;

  const chartData = telemetry.map((r) => ({
    time: new Date(r.timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    temperature: r.temperature,
    vibration: r.vibration,
    rpm: r.rpm,
    power_kw: r.power_kw,
    pressure_bar: r.pressure_bar,
    anomaly_score: r.anomaly_score,
  }));

  const sensorCards = [
    {
      key: 'temperature',
      label: 'Temperature',
      value: latest?.temperature,
      unit: '°C',
      icon: Thermometer,
      baseline: selected.baseline_profile.temperature?.mean,
    },
    {
      key: 'vibration',
      label: 'Vibration',
      value: latest?.vibration,
      unit: 'mm/s',
      icon: Activity,
      baseline: selected.baseline_profile.vibration?.mean,
    },
    {
      key: 'rpm',
      label: 'Rotational Speed',
      value: latest?.rpm,
      unit: 'RPM',
      icon: Gauge,
      baseline: selected.baseline_profile.rpm?.mean,
    },
    {
      key: 'power_kw',
      label: 'Power Draw',
      value: latest?.power_kw,
      unit: 'kW',
      icon: Zap,
      baseline: selected.baseline_profile.power_kw?.mean,
    },
    {
      key: 'pressure_bar',
      label: 'Line Pressure',
      value: latest?.pressure_bar,
      unit: 'bar',
      icon: Wind,
      baseline: selected.baseline_profile.pressure_bar?.mean,
    },
  ];

  const handleQuickScenario = async (scenarioKey: ScenarioDefinition['key']) => {
    setTriggering(scenarioKey);
    try {
      await onTriggerScenario(selected.id, scenarioKey, scenarioKey === 'normal' ? 1.0 : 1.7);
    } finally {
      setTriggering(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Machine Selector Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {machines.map((m) => {
          const active = m.id === selected.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMachine(m.id)}
              className={`rounded-xl border p-3.5 text-left transition ${
                active
                  ? 'border-cyan-400 bg-cyan-500/10 shadow-lg shadow-cyan-500/10'
                  : 'border-slate-800 bg-[#0B111E] hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-cyan-400">{m.code}</span>
                <span className="font-mono text-xs font-semibold text-slate-200">
                  {Math.round(m.health_score)}/100
                </span>
              </div>
              <div className="mt-1 truncate text-xs font-semibold text-slate-100">{m.name}</div>
              <div className="mt-2 flex items-center justify-between gap-1.5 min-w-0">
                <StatusBadge status={m.status} />
                <span className="truncate text-[10px] font-mono text-slate-400" title={m.active_scenario}>
                  {m.active_scenario}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Asset Header + Transparent Health Breakdown */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 rounded-xl border border-slate-800 bg-[#0B111E] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300">
                  {selected.code}
                </span>
                <StatusBadge status={selected.status} />
                <RiskBadge risk={selected.risk_category} />
                <span className="rounded border border-slate-700 px-2 py-0.5 text-[10px] uppercase tracking-wider text-slate-400">
                  Simulated Stream
                </span>
              </div>
              <h2 className="mt-2 text-lg font-bold text-white">{selected.name}</h2>
              <p className="text-xs text-slate-400">
                {selected.manufacturer} · {selected.location} · Active scenario:{' '}
                <span className="font-mono text-cyan-300">{selected.active_scenario}</span>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <HealthGauge score={selected.health_score} size="lg" />
            </div>
          </div>

          {/* 5 Sensor KPIs */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {sensorCards.map((s) => {
              const Icon = s.icon;
              const delta =
                s.value !== undefined && s.baseline !== undefined
                  ? ((s.value - s.baseline) / Math.max(s.baseline, 0.1)) * 100
                  : 0;
              return (
                <div
                  key={s.key}
                  className="rounded-lg border border-slate-800/90 bg-[#070B14] p-3"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{s.label}</span>
                    <Icon className="h-3.5 w-3.5 text-cyan-400" />
                  </div>
                  <div className="mt-1.5 font-mono text-lg font-bold tabular-nums text-white">
                    {s.value !== undefined ? s.value.toFixed(s.key === 'rpm' ? 0 : 2) : '--'}
                    <span className="ml-1 text-[11px] font-normal text-slate-400">{s.unit}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-slate-500">
                    <span>Nom {s.baseline}</span>
                    <span className={Math.abs(delta) > 15 ? 'text-amber-300' : 'text-slate-400'}>
                      {delta >= 0 ? '+' : ''}
                      {delta.toFixed(1)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Transparent Health Score Factors */}
        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-5">
          <h3 className="text-sm font-semibold text-slate-100">Transparent Health Factors</h3>
          <p className="text-xs text-slate-400">
            0–100 score = 100 minus auditable deductions (total −
            {selected.health_factors?.total_penalty ?? 0} pts)
          </p>

          <div className="mt-4 space-y-3">
            {(selected.health_factors?.factors ?? []).map((f) => {
              const pct = f.max_penalty > 0 ? Math.min(100, (f.penalty / f.max_penalty) * 100) : 0;
              return (
                <div key={f.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">{f.label}</span>
                    <span className="font-mono text-rose-300">
                      −{f.penalty.toFixed(1)} / {f.max_penalty}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct > 60 ? 'bg-rose-500' : pct > 25 ? 'bg-amber-400' : 'bg-cyan-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500">{f.detail}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Inline Fault Simulator Controls */}
      <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Scenario Injection Controls ({selected.code})
            </h3>
            <p className="text-xs text-slate-400">
              Trigger an immediate synthetic fault to watch anomaly detection, health score, alerts & maintenance update live.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {scenarios.map((sc) => {
              const isActive = selected.active_scenario === sc.key;
              const isNormal = sc.key === 'normal';
              return (
                <button
                  key={sc.key}
                  type="button"
                  disabled={triggering !== null}
                  onClick={() => handleQuickScenario(sc.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? isNormal
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                      : 'border-slate-700 bg-[#070B14] text-slate-300 hover:border-cyan-500/50 hover:text-white'
                  }`}
                >
                  {isNormal ? (
                    <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Flame className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  {triggering === sc.key ? 'Running...' : sc.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Telemetry Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Temperature (°C) & Vibration (mm/s)</h3>
            {loading && <span className="text-[11px] text-slate-500">Syncing...</span>}
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={24} />
                <YAxis yAxisId="left" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fill: '#f59e0b', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070B14',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="temperature"
                  name="Temp (°C)"
                  stroke="#06b6d4"
                  fill="url(#tempGrad)"
                  strokeWidth={2}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="vibration"
                  name="Vibration (mm/s)"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Power (kW), Pressure (bar) & Anomaly Score</h3>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={24} />
                <YAxis yAxisId="left" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fill: '#f43f5e', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070B14',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="power_kw"
                  name="Power (kW)"
                  stroke="#818cf8"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="pressure_bar"
                  name="Pressure (bar)"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="anomaly_score"
                  name="Anomaly Score"
                  stroke="#f43f5e"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
