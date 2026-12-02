import { render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import App from './App';

const mockMachines = [
  {
    id: 1,
    code: 'CNC-01',
    name: 'Haas UMC-750 5-Axis CNC',
    machine_type: 'cnc_machine',
    location: 'Bay A · Precision Machining',
    manufacturer: 'Haas Automation',
    status: 'running',
    health_score: 96.5,
    risk_category: 'low',
    health_factors: { score: 96.5, risk_category: 'low', total_penalty: 3.5, factors: [] },
    baseline_profile: {},
    active_scenario: 'normal',
    scenario_intensity: 1.0,
    is_simulated: true,
    updated_at: new Date().toISOString(),
    latest_reading: {
      id: 1,
      machine_id: 1,
      timestamp: new Date().toISOString(),
      temperature: 54.1,
      vibration: 1.72,
      rpm: 8400,
      power_kw: 18.5,
      pressure_bar: 6.4,
      anomaly_score: 6.0,
      is_anomaly: false,
      scenario_tag: 'normal',
      is_simulated: true,
    },
  },
];

const mockSummary = {
  simulated_notice: 'All telemetry, fault scenarios, and predictions are simulated.',
  simulation_running: true,
  kpis: {
    total_machines: 5,
    running_machines: 5,
    fleet_health_avg: 96.2,
    active_alerts_count: 1,
    acknowledged_alerts_count: 0,
    open_maintenance_count: 1,
    total_power_kw: 147.2,
  },
  health_distribution: { optimal: 5, elevated: 0, high_risk: 0, critical: 0 },
  machines: [],
  active_alerts: [],
  recent_anomalies: [],
  maintenance_priorities: [],
};

describe('FactoryPulse App', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/dashboard/summary')) {
          return Promise.resolve(new Response(JSON.stringify(mockSummary), { status: 200 }));
        }
        if (url.includes('/simulator/scenarios')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                simulated: true,
                simulation_running: true,
                scenarios: [{ key: 'bearing_wear', label: 'Bearing Wear', description: 'Test' }],
              }),
              { status: 200 }
            )
          );
        }
        return Promise.resolve(new Response(JSON.stringify(mockMachines), { status: 200 }));
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders FactoryPulse branding and executive KPIs', async () => {
    render(<App />);
    expect(screen.getByText('FactoryPulse')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Executive Factory Overview')).toBeInTheDocument();
      expect(screen.getByText('CNC-01')).toBeInTheDocument();
    });
  });
});
