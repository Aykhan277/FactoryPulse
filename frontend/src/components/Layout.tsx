import React from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Cpu,
  LayoutDashboard,
  Pause,
  Play,
  Radio,
  ShieldAlert,
  Wrench,
  Zap,
} from 'lucide-react';

export type NavTab =
  | 'dashboard'
  | 'equipment'
  | 'anomalies'
  | 'alerts'
  | 'maintenance'
  | 'analytics';

interface LayoutProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  wsConnected: boolean;
  simulationRunning: boolean;
  onToggleSimulation: () => void;
  onOpenTriggerModal: () => void;
  activeAlertsCount: number;
  openMaintenanceCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Executive Overview', icon: LayoutDashboard },
  { id: 'equipment', label: 'Equipment & Live Telemetry', icon: Cpu },
  { id: 'anomalies', label: 'Anomaly Engine', icon: Activity },
  { id: 'alerts', label: 'Alerts Center', icon: AlertTriangle },
  { id: 'maintenance', label: 'Maintenance Ops', icon: Wrench },
  { id: 'analytics', label: 'Analytics & Export', icon: BarChart3 },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onTabChange,
  wsConnected,
  simulationRunning,
  onToggleSimulation,
  onOpenTriggerModal,
  activeAlertsCount,
  openMaintenanceCount,
  children,
}) => {
  return (
    <div className="min-h-screen bg-[#060911] text-slate-100 flex flex-col lg:flex-row">
      {/* Left Navigation Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-[#080D18] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 shadow-lg shadow-cyan-500/20">
              <Radio className="h-5 w-5 text-slate-950" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">FactoryPulse</div>
              <div className="text-[10px] font-medium tracking-wide text-cyan-400/90 uppercase">
                Industrial Intelligence
              </div>
            </div>
          </div>
        </div>

        <nav className="flex lg:flex-col gap-1 p-3 overflow-x-auto lg:overflow-visible">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge =
              item.id === 'alerts' && activeAlertsCount > 0
                ? activeAlertsCount
                : item.id === 'maintenance' && openMaintenanceCount > 0
                ? openMaintenanceCount
                : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex items-center justify-between gap-2.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-xs font-medium transition ${
                  active
                    ? 'bg-cyan-500/12 text-cyan-300 border border-cyan-500/30 shadow-sm shadow-cyan-500/10'
                    : 'text-slate-400 border border-transparent hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-cyan-400' : 'text-slate-500'}`} />
                  {item.label}
                </span>
                {badge !== null && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      item.id === 'alerts'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto hidden lg:block p-4 border-t border-slate-800/80 space-y-3">
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              SIMULATED DATA MVP
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Telemetry, fault profiles, and anomaly scores are synthetic simulations for demonstration—no live PLC link.
            </p>
          </div>
          <div className="text-[11px] text-slate-500 italic">
            “Know your machines. Predict the unexpected.”
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#060911]/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-[#0B111E] px-2.5 py-1 text-[11px] font-medium text-slate-300">
              <span
                className={`h-2 w-2 rounded-full ${
                  wsConnected ? 'bg-emerald-400 shadow-[0_0_8px_#10b981]' : 'bg-amber-400'
                }`}
              />
              {wsConnected ? 'WS Telemetry Live' : 'Polling Mode'}
            </span>
            <span className="hidden sm:inline-flex items-center rounded-full border border-cyan-500/25 bg-cyan-500/5 px-2.5 py-1 text-[11px] font-medium text-cyan-300">
              5 Simulated Assets Active
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleSimulation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0B111E] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              {simulationRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5 text-amber-400" />
                  Pause Stream
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-emerald-400" />
                  Resume Stream
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenTriggerModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-400"
            >
              <Zap className="h-3.5 w-3.5" />
              Trigger Anomaly
            </button>
          </div>
        </header>

        <main className="flex-1 industrial-grid-bg p-4 sm:p-6 overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
};
