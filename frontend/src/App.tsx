import { useCallback, useEffect, useState } from 'react';
import { Layout, type NavTab } from './components/Layout';
import { TriggerAnomalyModal } from './components/TriggerAnomalyModal';
import { api, createTelemetrySocket } from './lib/api';
import { AlertsView } from './pages/AlertsView';
import { AnalyticsView } from './pages/AnalyticsView';
import { AnomaliesView } from './pages/AnomaliesView';
import { EquipmentView } from './pages/EquipmentView';
import { ExecutiveDashboard } from './pages/ExecutiveDashboard';
import { MaintenanceView } from './pages/MaintenanceView';
import type { DashboardSummary, Machine, ScenarioDefinition } from './types/factory';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [scenarios, setScenarios] = useState<ScenarioDefinition[]>([]);
  const [selectedMachineId, setSelectedMachineId] = useState<number>(1);
  const [wsConnected, setWsConnected] = useState(false);
  const [simulationRunning, setSimulationRunning] = useState(true);
  const [triggerModalOpen, setTriggerModalOpen] = useState(false);
  const [tickVersion, setTickVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4500);
  };

  const refreshCore = useCallback(async () => {
    const [sumData, machinesData] = await Promise.all([
      api.getDashboardSummary(),
      api.getMachines(),
    ]);
    setSummary(sumData);
    setMachines(machinesData);
    setSimulationRunning(sumData.simulation_running);
    setSelectedMachineId((prev) =>
      machinesData.some((m) => m.id === prev) ? prev : machinesData[0]?.id ?? 1
    );
  }, []);

  useEffect(() => {
    void refreshCore();
    api.getScenarios().then((res) => setScenarios(res.scenarios));
  }, [refreshCore]);

  // Live WebSocket stream with automatic polling fallback
  useEffect(() => {
    let ws: WebSocket | null = null;
    try {
      ws = createTelemetrySocket(
        (msg: unknown) => {
          const payload = msg as { type?: string; items?: Array<{ alert?: { title?: string } }> };
          if (
            payload.type === 'telemetry_batch' ||
            payload.type === 'alert_updated' ||
            payload.type === 'maintenance_updated'
          ) {
            void refreshCore();
            setTickVersion((v) => v + 1);
            const firstAlert = payload.items?.find((i) => i.alert)?.alert;
            if (firstAlert?.title) {
              showToast(firstAlert.title);
            }
          }
        },
        setWsConnected
      );
    } catch {
      setWsConnected(false);
    }

    const fallbackInterval = setInterval(() => {
      void refreshCore();
      setTickVersion((v) => v + 1);
    }, 5000);

    return () => {
      clearInterval(fallbackInterval);
      ws?.close();
    };
  }, [refreshCore]);

  const handleToggleSimulation = async () => {
    const res = await api.toggleSimulation();
    setSimulationRunning(res.simulation_running);
  };

  const handleTriggerScenario = async (
    machineId: number,
    scenario: ScenarioDefinition['key'],
    intensity: number
  ) => {
    const res = await api.triggerAnomaly({
      machine_id: machineId,
      scenario,
      intensity,
      emit_immediate_reading: true,
    });
    await refreshCore();
    setTickVersion((v) => v + 1);
    showToast(
      scenario === 'normal'
        ? `${res.machine_code} restored to normal operation`
        : `Injected ${scenario.replace('_', ' ')} on ${res.machine_code} — pipeline executed`
    );
  };

  const handleAcknowledgeAlert = async (alertId: number) => {
    await api.acknowledgeAlert(alertId, 'Plant Operator');
    await refreshCore();
    setTickVersion((v) => v + 1);
  };

  const handleSelectMachineFromDashboard = (machineId: number) => {
    setSelectedMachineId(machineId);
    setActiveTab('equipment');
  };

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      wsConnected={wsConnected}
      simulationRunning={simulationRunning}
      onToggleSimulation={() => void handleToggleSimulation()}
      onOpenTriggerModal={() => setTriggerModalOpen(true)}
      activeAlertsCount={summary?.kpis.active_alerts_count ?? 0}
      openMaintenanceCount={summary?.kpis.open_maintenance_count ?? 0}
    >
      {toast && (
        <div className="mb-4 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-medium text-cyan-200 shadow-lg">
          {toast}
        </div>
      )}

      {activeTab === 'dashboard' && (
        <ExecutiveDashboard
          summary={summary}
          machines={machines}
          onSelectMachine={handleSelectMachineFromDashboard}
          onAcknowledgeAlert={handleAcknowledgeAlert}
          onNavigateTab={setActiveTab}
        />
      )}

      {activeTab === 'equipment' && (
        <EquipmentView
          machines={machines}
          selectedMachineId={selectedMachineId}
          onSelectMachine={setSelectedMachineId}
          scenarios={scenarios}
          onTriggerScenario={handleTriggerScenario}
          latestTickVersion={tickVersion}
        />
      )}

      {activeTab === 'anomalies' && (
        <AnomaliesView machines={machines} latestTickVersion={tickVersion} />
      )}

      {activeTab === 'alerts' && (
        <AlertsView
          onAlertsMutated={() => {
            void refreshCore();
            setTickVersion((v) => v + 1);
          }}
          latestTickVersion={tickVersion}
        />
      )}

      {activeTab === 'maintenance' && (
        <MaintenanceView
          machines={machines}
          onTasksMutated={() => {
            void refreshCore();
            setTickVersion((v) => v + 1);
          }}
          latestTickVersion={tickVersion}
        />
      )}

      {activeTab === 'analytics' && (
        <AnalyticsView machines={machines} latestTickVersion={tickVersion} />
      )}

      <TriggerAnomalyModal
        open={triggerModalOpen}
        onClose={() => setTriggerModalOpen(false)}
        machines={machines}
        scenarios={scenarios}
        defaultMachineId={selectedMachineId}
        onTrigger={handleTriggerScenario}
      />
    </Layout>
  );
}

export default App;
