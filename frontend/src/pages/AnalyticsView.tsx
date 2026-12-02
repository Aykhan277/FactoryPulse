import React, { useEffect, useState } from 'react';
import { Download, Zap } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import type { AnalyticsComparison, Machine } from '../types/factory';

interface AnalyticsViewProps {
  machines: Machine[];
  latestTickVersion: number;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ machines, latestTickVersion }) => {
  const [data, setData] = useState<AnalyticsComparison | null>(null);
  const [windowSize, setWindowSize] = useState<number>(60);
  const [exportMachineId, setExportMachineId] = useState<string>('all');

  useEffect(() => {
    api.getAnalyticsComparison(windowSize).then(setData);
  }, [windowSize, latestTickVersion]);

  const exportUrl = api.getExportCsvUrl(
    exportMachineId === 'all' ? undefined : Number(exportMachineId)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Fleet Analytics & Energy Comparison</h1>
          <p className="text-xs text-slate-400">
            Cross-asset thermal/vibration benchmarking, kW load curves, and raw CSV telemetry export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={windowSize}
            onChange={(e) => setWindowSize(Number(e.target.value))}
            className="rounded-lg border border-slate-700 bg-[#0B111E] px-3 py-1.5 text-xs text-slate-200"
          >
            <option value={30}>Last 30 Samples</option>
            <option value={60}>Last 60 Samples</option>
            <option value={120}>Last 120 Samples</option>
          </select>

          <select
            value={exportMachineId}
            onChange={(e) => setExportMachineId(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0B111E] px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="all">Export All Machines</option>
            {machines.map((m) => (
              <option key={m.id} value={m.id}>
                Export {m.code}
              </option>
            ))}
          </select>

          <a
            href={exportUrl}
            download
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
        </div>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Equipment Comparison Chart */}
            <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-5">
              <h3 className="mb-1 text-sm font-semibold text-slate-100">
                Equipment Power & Thermal Comparison
              </h3>
              <p className="mb-4 text-xs text-slate-400">Mean temperature (°C) vs average power draw (kW)</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.machines}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis dataKey="code" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#070B14',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="avg_temperature" name="Avg Temp (°C)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avg_power_kw" name="Avg Power (kW)" fill="#818cf8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Energy Timeline */}
            <div className="rounded-xl border border-slate-800 bg-[#0B111E] p-5">
              <div className="mb-1 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Aggregate Fleet Power Timeline</h3>
                <Zap className="h-4 w-4 text-cyan-400" />
              </div>
              <p className="mb-4 text-xs text-slate-400">Combined electrical demand (kW) over recent intervals</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.energy_timeline}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="bucket" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={18} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#070B14',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="total_kw"
                      name="Fleet Total (kW)"
                      stroke="#00e5ff"
                      strokeWidth={2.5}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Comparison Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0B111E]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#080D18] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Machine</th>
                  <th className="px-4 py-3">Health</th>
                  <th className="px-4 py-3">Avg Temp</th>
                  <th className="px-4 py-3">Avg Vib</th>
                  <th className="px-4 py-3">Avg Power</th>
                  <th className="px-4 py-3">Peak Power</th>
                  <th className="px-4 py-3">Est. Energy</th>
                  <th className="px-4 py-3">Anomalies</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums whitespace-nowrap">
                {data.machines.map((row) => (
                  <tr key={row.machine_id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-sans">
                      <div className="font-mono font-semibold text-cyan-400">{row.code}</div>
                      <div className="text-[11px] text-slate-400">{row.name}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-100">{row.health_score.toFixed(1)}</td>
                    <td className="px-4 py-3 text-slate-200">{row.avg_temperature} °C</td>
                    <td className="px-4 py-3 text-slate-200">{row.avg_vibration} mm/s</td>
                    <td className="px-4 py-3 text-slate-200">{row.avg_power_kw} kW</td>
                    <td className="px-4 py-3 text-slate-200">{row.peak_power_kw} kW</td>
                    <td className="px-4 py-3 text-cyan-300">{row.estimated_kwh} kWh</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] ${
                          row.anomaly_count > 0
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {row.anomaly_count}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
