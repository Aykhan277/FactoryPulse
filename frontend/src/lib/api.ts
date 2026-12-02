import type {
  AlertItem,
  AnalyticsComparison,
  AnomalyEvent,
  DashboardSummary,
  Machine,
  MaintenanceTask,
  ScenarioDefinition,
  TelemetryReading,
} from '../types/factory';

const API_BASE = '/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || `API request failed (${response.status})`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export const api = {
  getDashboardSummary: () => request<DashboardSummary>('/dashboard/summary'),
  getMachines: () => request<Machine[]>('/machines'),
  getMachine: (id: number) => request<Machine>(`/machines/${id}`),
  getMachineTelemetry: (id: number, limit = 60) =>
    request<TelemetryReading[]>(`/machines/${id}/telemetry?limit=${limit}`),

  getScenarios: () =>
    request<{ simulated: boolean; simulation_running: boolean; scenarios: ScenarioDefinition[] }>(
      '/simulator/scenarios'
    ),

  triggerAnomaly: (payload: {
    machine_id: number;
    scenario: ScenarioDefinition['key'];
    intensity?: number;
    emit_immediate_reading?: boolean;
  }) =>
    request<{
      machine_id: number;
      machine_code: string;
      active_scenario: string;
      pipeline_result: Record<string, unknown> | null;
    }>('/simulator/trigger-anomaly', {
      method: 'POST',
      body: JSON.stringify({
        emit_immediate_reading: true,
        intensity: 1.6,
        ...payload,
      }),
    }),

  toggleSimulation: (running?: boolean) =>
    request<{ simulation_running: boolean }>(
      `/simulator/toggle${running !== undefined ? `?running=${running}` : ''}`,
      { method: 'POST' }
    ),

  manualTick: () => request<{ ticked: number }>('/simulator/tick', { method: 'POST' }),

  getAnomalies: (params?: { machine_id?: number; severity?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.machine_id) q.set('machine_id', String(params.machine_id));
    if (params?.severity && params.severity !== 'all') q.set('severity', params.severity);
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return request<AnomalyEvent[]>(`/anomalies${qs ? `?${qs}` : ''}`);
  },

  getAlerts: (params?: { status?: string; severity?: string; machine_id?: number }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.severity) q.set('severity', params.severity);
    if (params?.machine_id) q.set('machine_id', String(params.machine_id));
    const qs = q.toString();
    return request<AlertItem[]>(`/alerts${qs ? `?${qs}` : ''}`);
  },

  acknowledgeAlert: (id: number, acknowledged_by = 'Plant Operator') =>
    request<AlertItem>(`/alerts/${id}/acknowledge`, {
      method: 'POST',
      body: JSON.stringify({ acknowledged_by }),
    }),

  resolveAlert: (id: number, resolution_note = 'Inspected and resolved', reset_scenario_to_normal = true) =>
    request<AlertItem>(`/alerts/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolution_note, reset_scenario_to_normal }),
    }),

  getMaintenanceTasks: (params?: { status?: string; priority?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.priority) q.set('priority', params.priority);
    const qs = q.toString();
    return request<MaintenanceTask[]>(`/maintenance${qs ? `?${qs}` : ''}`);
  },

  createMaintenanceTask: (payload: {
    machine_id: number;
    title: string;
    description: string;
    priority: string;
    due_date: string;
    assigned_to?: string;
  }) =>
    request<MaintenanceTask>('/maintenance', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMaintenanceTask: (
    id: number,
    payload: Partial<{ status: string; priority: string; assigned_to: string; description: string }>
  ) =>
    request<MaintenanceTask>(`/maintenance/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteMaintenanceTask: (id: number) =>
    request<void>(`/maintenance/${id}`, {
      method: 'DELETE',
    }),

  getAnalyticsComparison: (window = 60) =>
    request<AnalyticsComparison>(`/analytics/comparison?window=${window}`),

  getExportCsvUrl: (machineId?: number) =>
    `${API_BASE}/analytics/export.csv${machineId ? `?machine_id=${machineId}` : ''}`,
};

export function createTelemetrySocket(onMessage: (data: unknown) => void, onStatus: (connected: boolean) => void) {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/ws/telemetry`;
  const ws = new WebSocket(wsUrl);

  ws.onopen = () => onStatus(true);
  ws.onclose = () => onStatus(false);
  ws.onerror = () => onStatus(false);
  ws.onmessage = (event) => {
    try {
      const parsed = JSON.parse(event.data);
      onMessage(parsed);
    } catch {
      // Ignore malformed payload
    }
  };

  return ws;
}
