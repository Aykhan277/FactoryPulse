export type MachineStatus = 'running' | 'warning' | 'critical' | 'maintenance' | 'offline';
export type RiskCategory = 'low' | 'moderate' | 'high' | 'critical';
export type Severity = 'warning' | 'critical' | 'normal';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';
export type MaintenancePriority = 'low' | 'medium' | 'high' | 'urgent';
export type MaintenanceStatus = 'open' | 'in_progress' | 'completed' | 'cancelled';

export interface SensorBaselineSpec {
  mean: number;
  std: number;
  unit: string;
  warn_z: number;
  crit_z: number;
}

export interface HealthFactor {
  key: string;
  label: string;
  penalty: number;
  max_penalty: number;
  detail: string;
}

export interface HealthBreakdown {
  score: number;
  risk_category: RiskCategory;
  total_penalty: number;
  factors: HealthFactor[];
}

export interface TelemetryReading {
  id: number;
  machine_id: number;
  timestamp: string;
  temperature: number;
  vibration: number;
  rpm: number;
  power_kw: number;
  pressure_bar: number;
  anomaly_score: number;
  is_anomaly: boolean;
  scenario_tag: string;
  is_simulated: boolean;
}

export interface Machine {
  id: number;
  code: string;
  name: string;
  machine_type: string;
  location: string;
  manufacturer: string;
  status: MachineStatus;
  health_score: number;
  risk_category: RiskCategory;
  health_factors: HealthBreakdown;
  baseline_profile: Record<string, SensorBaselineSpec>;
  active_scenario: string;
  scenario_intensity: number;
  is_simulated: boolean;
  updated_at: string;
  latest_reading: TelemetryReading | null;
}

export interface ContributingSensor {
  sensor: string;
  value: number;
  baseline_mean: number;
  unit: string;
  z_score: number;
  abs_z_score: number;
}

export interface AnomalyEvent {
  id: number;
  machine_id: number;
  machine_code?: string;
  machine_name?: string;
  telemetry_id: number | null;
  timestamp: string;
  statistical_score: number;
  isolation_forest_score: number;
  combined_score: number;
  severity: Severity;
  explanation: string;
  contributing_sensors: ContributingSensor[];
  detection_methods: {
    statistical?: { max_abs_z: number; rms_z: number; score_0_100: number };
    isolation_forest?: { decision_function: number; is_outlier: boolean; score_0_1: number };
  };
}

export interface AlertItem {
  id: number;
  machine_id: number;
  machine_code?: string;
  machine_name?: string;
  anomaly_event_id: number | null;
  severity: 'warning' | 'critical';
  title: string;
  message: string;
  status: AlertStatus;
  created_at: string;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
}

export interface MaintenanceTask {
  id: number;
  machine_id: number;
  machine_code?: string;
  machine_name?: string;
  alert_id: number | null;
  title: string;
  description: string;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  due_date: string;
  recommended_by_system: boolean;
  assigned_to: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface DashboardSummary {
  simulated_notice: string;
  simulation_running: boolean;
  kpis: {
    total_machines: number;
    running_machines: number;
    fleet_health_avg: number;
    active_alerts_count: number;
    acknowledged_alerts_count: number;
    open_maintenance_count: number;
    total_power_kw: number;
  };
  health_distribution: {
    optimal: number;
    elevated: number;
    high_risk: number;
    critical: number;
  };
  machines: Array<{
    id: number;
    code: string;
    name: string;
    machine_type: string;
    location: string;
    status: MachineStatus;
    health_score: number;
    risk_category: RiskCategory;
    active_scenario: string;
    latest_reading: {
      temperature: number;
      vibration: number;
      rpm: number;
      power_kw: number;
      pressure_bar: number;
      anomaly_score: number;
      timestamp: string;
    } | null;
  }>;
  active_alerts: Array<{
    id: number;
    machine_id: number;
    machine_code: string;
    machine_name: string;
    severity: 'warning' | 'critical';
    title: string;
    message: string;
    status: AlertStatus;
    created_at: string;
  }>;
  recent_anomalies: Array<{
    id: number;
    machine_id: number;
    machine_code: string;
    severity: string;
    combined_score: number;
    explanation: string;
    timestamp: string;
  }>;
  maintenance_priorities: Array<{
    id: number;
    machine_id: number;
    machine_code: string;
    title: string;
    priority: MaintenancePriority;
    status: MaintenanceStatus;
    due_date: string;
    recommended_by_system: boolean;
  }>;
}

export interface ScenarioDefinition {
  key: 'normal' | 'bearing_wear' | 'overheating' | 'cavitation' | 'overload' | 'pressure_drop';
  label: string;
  description: string;
}

export interface AnalyticsComparison {
  machines: Array<{
    machine_id: number;
    code: string;
    name: string;
    machine_type: string;
    health_score: number;
    status: MachineStatus;
    avg_temperature: number;
    avg_vibration: number;
    avg_power_kw: number;
    peak_power_kw: number;
    avg_pressure_bar: number;
    estimated_kwh: number;
    anomaly_count: number;
  }>;
  energy_timeline: Array<Record<string, number | string>>;
}
