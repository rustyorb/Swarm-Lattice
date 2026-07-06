import React, { useState } from 'react';
import { ArrowLeft, Play, Plus, Trash2, Edit2, Zap, Clock, ShieldAlert } from 'lucide-react';
import { Plan, SubTask } from '../types';

interface PlanReviewProps {
  plan: Plan;
  onLaunch: (plan: Plan) => void;
  onBack: () => void;
}

export default function PlanReview({ plan: initialPlan, onLaunch, onBack }: PlanReviewProps) {
  const [plan, setPlan] = useState<Plan>(initialPlan);
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleDelete = (id: string) => {
    setPlan({
      ...plan,
      sub_tasks: plan.sub_tasks.filter(t => t.id !== id)
    });
  };

  const handleUpdateTask = (id: string, updates: Partial<SubTask>) => {
    setPlan({
      ...plan,
      sub_tasks: plan.sub_tasks.map(t => t.id === id ? { ...t, ...updates } : t)
    });
  };

  const handleAddTask = () => {
    const newTask: SubTask = {
      id: `task_${Date.now()}`,
      worker_role: "General Swarm Worker",
      description: "New Sub-Task",
      context_budget_tokens: 1000,
      mode: 'parallel',
      depends_on: [],
      tools_allowed: []
    };
    setPlan({
      ...plan,
      sub_tasks: [...plan.sub_tasks, newTask]
    });
    setEditingId(newTask.id);
  };

  const isOverLimit = plan.sub_tasks.length > 300;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
        <div className="flex items-center gap-4">
          <button 
            onClick={onBack}
            className="p-2 bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h2 className="text-xl font-medium tracking-tight">Review Swarm Plan</h2>
            <div className="flex items-center gap-4 text-xs text-zinc-400 mt-1">
              <span className="flex items-center gap-1">
                <Clock size={12} />
                Planned in {(plan.planning_latency_ms / 1000).toFixed(2)}s
              </span>
              <span className="flex items-center gap-1">
                <Zap size={12} className={plan.strategy === 'sequential_chain' ? 'text-amber-400' : 'text-emerald-400'} />
                {plan.strategy.replace('_', ' ').toUpperCase()}
              </span>
              <span className="flex items-center gap-1">
                Total Workers: {plan.sub_tasks.length} / 300
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button 
            onClick={handleAddTask}
            className="px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-lg text-sm text-zinc-300 hover:text-white transition-colors flex items-center gap-2"
          >
            <Plus size={16} />
            Add Task
          </button>
          <button 
            onClick={() => onLaunch(plan)}
            disabled={isOverLimit || plan.sub_tasks.length === 0}
            className="px-6 py-2 bg-white text-black font-medium rounded-lg hover:bg-zinc-200 transition-all disabled:opacity-50 flex items-center gap-2"
          >
            <Play size={16} fill="currentColor" />
            Launch Swarm
          </button>
        </div>
      </div>

      {isOverLimit && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-lg flex items-start gap-3 text-red-400">
          <ShieldAlert size={18} className="mt-0.5 shrink-0" />
          <p className="text-sm">The plan exceeds the maximum limit of 300 concurrent workers. Please remove some tasks before launching.</p>
        </div>
      )}

      <div className="grid gap-3">
        {plan.sub_tasks.map((task) => (
          <div key={task.id} className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/50 hover:bg-zinc-900 transition-colors group">
            {editingId === task.id ? (
              <div className="space-y-4">
                <input 
                  type="text"
                  value={task.worker_role}
                  onChange={(e) => handleUpdateTask(task.id, { worker_role: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-md p-3 mb-2 text-sm text-white focus:outline-none focus:border-zinc-600 font-medium"
                  placeholder="Worker Role (e.g. Data Analyst)"
                />
                <textarea 
                  value={task.description}
                  onChange={(e) => handleUpdateTask(task.id, { description: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-md p-3 text-sm text-white focus:outline-none focus:border-zinc-600 min-h-[80px]"
                  placeholder="Task Description"
                />
                <div className="flex items-center gap-4">
                  <div>
                    <label className="text-xs text-zinc-500 block mb-1">Context Budget (Tokens)</label>
                    <input 
                      type="number" 
                      value={task.context_budget_tokens}
                      onChange={(e) => handleUpdateTask(task.id, { context_budget_tokens: parseInt(e.target.value) || 1000 })}
                      className="bg-zinc-950 border border-zinc-800 rounded-md px-2 py-1 text-sm text-white focus:outline-none w-24"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-500 block mb-1">Mode</label>
                    <select 
                      value={task.mode}
                      onChange={(e) => handleUpdateTask(task.id, { mode: e.target.value as 'parallel' | 'sequential' })}
                      className="bg-zinc-950 border border-zinc-800 rounded-md px-2 py-1 text-sm text-white focus:outline-none appearance-none"
                    >
                      <option value="parallel">Parallel</option>
                      <option value="sequential">Sequential</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button 
                    onClick={() => setEditingId(null)}
                    className="px-4 py-1.5 bg-zinc-800 text-sm text-white rounded hover:bg-zinc-700"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-zinc-500">{task.id}</span>
                    <span className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border ${task.mode === 'parallel' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-amber-500/10 border-amber-500/20 text-amber-400'}`}>
                      {task.mode}
                    </span>
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">
                      {task.context_budget_tokens} TKN
                    </span>
                  </div>
                  <div className="font-medium text-emerald-400 text-sm mt-1 mb-0.5">
                    {task.worker_role}
                  </div>
                  <p className="text-sm text-zinc-300 leading-relaxed">
                    {task.description}
                  </p>
                  {task.tools_allowed.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {task.tools_allowed.map(tool => (
                        <span key={tool} className="text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-1.5 py-0.5 rounded">
                          {tool}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button 
                    onClick={() => setEditingId(task.id)}
                    className="p-1.5 text-zinc-400 hover:text-white rounded bg-zinc-800/50 hover:bg-zinc-700"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button 
                    onClick={() => handleDelete(task.id)}
                    className="p-1.5 text-red-400/70 hover:text-red-400 rounded bg-red-500/10 hover:bg-red-500/20"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
