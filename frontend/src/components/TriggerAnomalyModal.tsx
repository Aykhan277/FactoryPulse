import React, { useState } from 'react';
import { Flame, RotateCcw, X, Zap } from 'lucide-react';
import type { Machine, ScenarioDefinition } from '../types/factory';

interface TriggerAnomalyModalProps {
  open: boolean;
  onClose: () => void;
  machines: Machine[];
  scenarios: ScenarioDefinition[];
  defaultMachineId?: number;
  onTrigger: (machineId: number, scenario: ScenarioDefinition['key'], intensity: number) => Promise<void>;
}

export const TriggerAnomalyModal: React.FC<TriggerAnomalyModalProps> = ({
  open,
  onClose,
  machines,
  scenarios,
  defaultMachineId,
  onTrigger,
}) => {
  const [machineId, setMachineId] = useState<number>(defaultMachineId ?? machines[0]?.id ?? 1);
  const [scenario, setScenario] = useState<ScenarioDefinition['key']>('bearing_wear');
  const [intensity, setIntensity] = useState<number>(1.6);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const selectedId = machines.some((m) => m.id === machineId) ? machineId : (machines[0]?.id ?? 1);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onTrigger(selectedId, scenario, intensity);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-xl border border-slate-700/80 bg-[#0B111E] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Simulate Fault Scenario</h2>
              <p className="text-xs text-slate-400">
                Inject synthetic sensor anomaly into the live detection pipeline
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400">
              Target Equipment
            </label>
            <select
              value={selectedId}
              onChange={(e) => setMachineId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name} (Health: {Math.round(m.health_score)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400">
              Simulated Fault Profile
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {scenarios.map((sc) => {
                const active = scenario === sc.key;
                return (
                  <button
                    key={sc.key}
                    type="button"
                    onClick={() => setScenario(sc.key)}
                    className={`rounded-lg border p-2.5 text-left transition ${
                      active
                        ? 'border-cyan-400/70 bg-cyan-500/10 text-slate-100'
                        : 'border-slate-800 bg-[#070B14] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{sc.label}</span>
                      {sc.key === 'normal' ? (
                        <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Flame className="h-3.5 w-3.5 text-amber-400" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-400">{sc.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {scenario !== 'normal' && (
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium uppercase tracking-wider text-slate-400">
                  Fault Severity Multiplier
                </span>
                <span className="font-mono text-cyan-400">{intensity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.9"
                max="2.5"
                step="0.1"
                value={intensity}
                onChange={(e) => setIntensity(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              <Zap className="h-3.5 w-3.5" />
              {submitting ? 'Injecting...' : scenario === 'normal' ? 'Restore Nominal' : 'Trigger Anomaly Workflow'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
