import React, { useEffect, useState } from 'react';
import { Calendar, Plus, Trash2, Wrench } from 'lucide-react';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { api } from '../lib/api';
import type { Machine, MaintenancePriority, MaintenanceStatus, MaintenanceTask } from '../types/factory';

interface MaintenanceViewProps {
  machines: Machine[];
  onTasksMutated: () => void;
  latestTickVersion: number;
}

export const MaintenanceView: React.FC<MaintenanceViewProps> = ({
  machines,
  onTasksMutated,
  latestTickVersion,
}) => {
  const [tasks, setTasks] = useState<MaintenanceTask[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);

  const [machineId, setMachineId] = useState<number>(machines[0]?.id ?? 1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<MaintenancePriority>('medium');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date(Date.now() + 86400000 * 2);
    return d.toISOString().slice(0, 10);
  });
  const [assignedTo, setAssignedTo] = useState('Reliability Team');

  const loadTasks = async () => {
    const data = await api.getMaintenanceTasks({ status: statusFilter });
    setTasks(data);
  };

  useEffect(() => {
    void loadTasks();
  }, [statusFilter, latestTickVersion]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await api.createMaintenanceTask({
      machine_id: machineId || machines[0]?.id || 1,
      title: title.trim(),
      description: description.trim() || 'Scheduled inspection work order',
      priority,
      due_date: new Date(`${dueDate}T12:00:00Z`).toISOString(),
      assigned_to: assignedTo,
    });
    setTitle('');
    setDescription('');
    setShowForm(false);
    await loadTasks();
    onTasksMutated();
  };

  const handleStatusChange = async (id: number, status: MaintenanceStatus) => {
    await api.updateMaintenanceTask(id, { status });
    await loadTasks();
    onTasksMutated();
  };

  const handleDelete = async (id: number) => {
    await api.deleteMaintenanceTask(id);
    await loadTasks();
    onTasksMutated();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Maintenance Operations & Work Orders</h1>
          <p className="text-xs text-slate-400">
            Track system-recommended predictive actions alongside manual preventive maintenance tasks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0B111E] px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>

          <button
            type="button"
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Plus className="h-3.5 w-3.5" />
            New Work Order
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-cyan-500/30 bg-[#0B111E] p-5 space-y-4"
        >
          <div className="text-sm font-semibold text-white">Create Maintenance Task</div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">
                Machine
              </label>
              <select
                value={machineId}
                onChange={(e) => setMachineId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-100"
              >
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as MaintenancePriority)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-100"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">
                Assignee
              </label>
              <input
                type="text"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">
                Task Title
              </label>
              <input
                type="text"
                required
                placeholder="e.g., Inspect spindle bearing & lubricate"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">
                Description
              </label>
              <input
                type="text"
                placeholder="Work instructions and inspection checklist"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Create Task
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {tasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B111E] p-12 text-center text-xs text-slate-500">
            <Wrench className="mx-auto mb-2 h-7 w-7 text-slate-600" />
            No maintenance tasks found for this filter.
          </div>
        ) : (
          tasks.map((task) => (
            <div
              key={task.id}
              className="rounded-xl border border-slate-800 bg-[#0B111E] p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-cyan-400">
                    {task.machine_code ?? `M-${task.machine_id}`}
                  </span>
                  <PriorityBadge priority={task.priority} />
                  <StatusBadge status={task.status} />
                  {task.recommended_by_system && (
                    <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-300">
                      Auto-Recommended
                    </span>
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-100">{task.title}</div>
                <p className="text-xs text-slate-400">{task.description}</p>
                <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    Due {new Date(task.due_date).toLocaleDateString()}
                  </span>
                  <span>Assignee: {task.assigned_to}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={task.status}
                  onChange={(e) => void handleStatusChange(task.id, e.target.value as MaintenanceStatus)}
                  aria-label={`Status for ${task.title}`}
                  className="rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>

                <button
                  type="button"
                  onClick={() => void handleDelete(task.id)}
                  className="rounded-lg border border-slate-800 p-1.5 text-slate-500 hover:border-rose-500/40 hover:text-rose-400"
                  title="Delete task"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
