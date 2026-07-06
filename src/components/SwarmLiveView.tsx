import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, Square, AlertCircle, CheckCircle, Clock, Search, ChevronRight, X, RefreshCw, LayoutGrid, Network } from 'lucide-react';
import { Plan, SubTask, WorkerState, ProviderConfig } from '../types';
import { generateContent } from '../lib/api';
import SwarmNodeGraph from './SwarmNodeGraph';

interface SwarmLiveViewProps {
  plan: Plan;
  config: ProviderConfig;
  onCancel: () => void;
  onSynthesize: (workers: WorkerState[]) => void;
}

export default function SwarmLiveView({ plan, config, onCancel, onSynthesize }: SwarmLiveViewProps) {
  const [workers, setWorkers] = useState<WorkerState[]>(
    plan.sub_tasks.map(t => ({
      id: t.id,
      status: 'pending',
      tokens_used: 0
    }))
  );
  
  const [isPaused, setIsPaused] = useState(false);
  const [isCancelled, setIsCancelled] = useState(false);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'graph'>('graph');
  
  // Ref to track if we should continue launching
  const isPausedRef = useRef(isPaused);
  const isCancelledRef = useRef(isCancelled);
  const launchedWorkersRef = useRef<Set<string>>(new Set());
  
  useEffect(() => {
    isPausedRef.current = isPaused;
    isCancelledRef.current = isCancelled;
  }, [isPaused, isCancelled]);

  const updateWorker = (id: string, updates: Partial<WorkerState>) => {
    setWorkers(prev => prev.map(w => w.id === id ? { ...w, ...updates } : w));
  };

  const executeWorker = async (task: SubTask) => {
    if (isCancelledRef.current) return;
    if (launchedWorkersRef.current.has(task.id)) return;
    launchedWorkersRef.current.add(task.id);
    
    updateWorker(task.id, { status: 'running', started_at: Date.now() });

    const addLog = (msg: string) => {
      setWorkers(prev => prev.map(w => {
        if (w.id === task.id) {
          return { ...w, logs: [...(w.logs || []), { timestamp: Date.now(), message: msg }] };
        }
        return w;
      }));
    };
    
    addLog(`Worker initialized. Role: ${task.worker_role || 'General'}`);
    
    try {
      const systemPrompt = `You are an isolated SwarmLattice worker.
Your assigned role for this task is: ${task.worker_role || 'General AI Worker'}.
You have no knowledge of the broader swarm or other workers.
Focus entirely on fulfilling your specific role and task description.

You have access to the following tools:
1. "web_search": { "query": "string" } - Search the web for recent information.
2. "web_fetch": { "url": "string" } - Fetch text content from a specific URL.
3. "run_code": { "code": "string" } - Execute Javascript code to process data or perform calculations. Return a string.

You MUST respond in ONE of the following two JSON formats:

Format 1: Use a tool
{
  "action": "web_search" | "web_fetch" | "run_code",
  "action_input": { ... }
}

Format 2: Final Answer (When you have gathered enough information)
{
  "final_answer": { ... }
}`;

      const userPrompt = `TASK DESCRIPTION:
${task.description}

CRITICAL: You MUST provide a highly detailed, comprehensive, and exhaustive final answer. Do not summarize or provide brief overviews. Generate a large amount of high-density, valuable information relevant to your role. Provide deep analysis. Make sure it is strictly valid JSON.`;

      let messages: any[] = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ];
      
      let payload = null;
      let totalTokens = 0;
      let iterations = 0;
      const MAX_ITERATIONS = 5;

      while (iterations < MAX_ITERATIONS && !isCancelledRef.current) {
        addLog(`[Iteration ${iterations + 1}] Querying model...`);
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout per iteration
        let response;
        try {
          response = await generateContent(
            config.provider_name,
            config.api_key,
            config.selected_model || "",
            messages,
            { temperature: 0.4, responseFormat: "json_object", signal: controller.signal },
            config.custom_url
          );
        } catch (e: any) {
          if (e.name === 'AbortError') {
            addLog(`Timeout: Model did not respond within 30 seconds.`);
            updateWorker(task.id, { status: 'failed', ended_at: Date.now() });
            return;
          }
          addLog(`Error querying model: ${e.message}`);
          updateWorker(task.id, { status: 'failed', ended_at: Date.now() });
          return;
        } finally {
          clearTimeout(timeoutId);
        }
        
        let parsed;
        try {
          let clean = response.trim();
          if (clean.startsWith('\`\`\`json')) clean = clean.slice(7);
          if (clean.startsWith('\`\`\`')) clean = clean.slice(3);
          if (clean.endsWith('\`\`\`')) clean = clean.slice(0, -3);
          parsed = JSON.parse(clean.trim());
        } catch (e) {
          parsed = { raw_output: response };
        }

        totalTokens += Math.floor(JSON.stringify(messages).length / 4) + Math.floor(response.length / 4);

        if (parsed.final_answer) {
          addLog(`Successfully generated final answer.`);
          payload = parsed.final_answer;
          break;
        } else if (parsed.action && parsed.action_input) {
          // Execute tool
          addLog(`Tool call requested: ${parsed.action}`);
          messages.push({ role: "assistant", content: response });
          try {
            const endpoint = parsed.action === 'web_search' ? 'search' : parsed.action === 'web_fetch' ? 'fetch' : 'run_code';
            const toolController = new AbortController();
            const toolTimeoutId = setTimeout(() => toolController.abort(), 20000); // 20 second timeout for tools
            let res;
            try {
              res = await fetch(`/api/tools/${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(parsed.action_input),
                signal: toolController.signal
              });
            } finally {
              clearTimeout(toolTimeoutId);
            }
            const toolResult = await res.text();
            addLog(`Tool '${parsed.action}' completed (${toolResult.length} bytes).`);
            messages.push({ role: "user", content: `Tool Result:\n${toolResult.substring(0, 15000)}\n\nNow, either use another tool or provide the final_answer.` });
          } catch (e: any) {
            addLog(`Tool '${parsed.action}' failed: ${e.message}`);
            messages.push({ role: "user", content: `Tool Error: ${e.message}\n\nPlease try again or provide final_answer.` });
          }
        } else {
          // Fallback if model fails to use proper format
          addLog(`Warning: Model did not use requested tool format. Falling back to raw payload.`);
          payload = parsed;
          break;
        }
        iterations++;
      }
      
      if (!payload) {
         payload = { error: "Max tool iterations reached without final answer." };
      }

      if (totalTokens > task.context_budget_tokens) {
        updateWorker(task.id, { 
          status: 'budget_exceeded', 
          ended_at: Date.now(), 
          tokens_used: totalTokens,
          failure_reason: `Exceeded budget of ${task.context_budget_tokens} tokens.`
        });
      } else {
        updateWorker(task.id, { 
          status: 'resolved', 
          ended_at: Date.now(), 
          tokens_used: totalTokens,
          payload 
        });
      }
    } catch (err: any) {
      updateWorker(task.id, { 
        status: 'failed', 
        ended_at: Date.now(),
        failure_reason: err.message || "Unknown error"
      });
    }
  };

  // Launch and manage swarm loop
  useEffect(() => {
    if (isCancelled || isPaused) return;
    
    const pendingTasks = plan.sub_tasks.filter(t => {
      const state = workers.find(w => w.id === t.id);
      return state?.status === 'pending';
    });

    const runningCount = workers.filter(w => w.status === 'running').length;

    let anyTaskStarted = false;

    pendingTasks.forEach(task => {
      if (!task.depends_on || task.depends_on.length === 0 || task.mode === 'parallel') {
         executeWorker(task);
         anyTaskStarted = true;
      } else {
         const canRun = task.depends_on.every(depId => {
            const depState = workers.find(w => w.id === depId);
            return depState?.status === 'resolved';
         });
         
         if (canRun) {
            executeWorker(task);
            anyTaskStarted = true;
         } else {
           const hasFailedDep = task.depends_on.some(depId => {
              const depState = workers.find(w => w.id === depId);
              return !depState || depState.status === 'failed' || depState.status === 'budget_exceeded' || depState.status === 'cancelled';
           });
           
           if (hasFailedDep) {
               updateWorker(task.id, { 
                 status: 'failed', 
                 ended_at: Date.now(),
                 failure_reason: "A dependent task failed"
               });
           }
         }
      }
    });

    // Deadlock detection: If nothing is running, there are pending tasks, and we didn't just start any
    if (runningCount === 0 && pendingTasks.length > 0 && !anyTaskStarted) {
      pendingTasks.forEach(task => {
        const hasPendingDeps = task.depends_on && task.depends_on.some(depId => {
          const depState = workers.find(w => w.id === depId);
          return depState?.status === 'pending';
        });
        
        if (hasPendingDeps) {
          updateWorker(task.id, {
            status: 'failed',
            ended_at: Date.now(),
            failure_reason: "Deadlocked: Circular or unresolved dependencies"
          });
        }
      });
    }

  }, [workers, isCancelled, isPaused]); // Re-run when workers state changes

  const stats = {
    total: workers.length,
    pending: workers.filter(w => w.status === 'pending').length,
    running: workers.filter(w => w.status === 'running').length,
    resolved: workers.filter(w => w.status === 'resolved').length,
    failed: workers.filter(w => w.status === 'failed' || w.status === 'budget_exceeded').length,
    cancelled: workers.filter(w => w.status === 'cancelled').length,
  };

  const isComplete = stats.resolved + stats.failed + stats.cancelled === stats.total;
  
  useEffect(() => {
    if (isComplete && !isCancelled) {
       // Auto transition to synthesize when done? Or leave it to a button.
    }
  }, [isComplete]);

  const handleCancel = () => {
    setIsCancelled(true);
    setWorkers(prev => prev.map(w => w.status === 'pending' || w.status === 'running' ? { ...w, status: 'cancelled' } : w));
    onCancel();
  };

  const selectedWorkerState = workers.find(w => w.id === selectedWorkerId);
  const selectedTask = plan.sub_tasks.find(t => t.id === selectedWorkerId);

  return (
    <div className="space-y-6 flex flex-col h-[calc(100vh-140px)]">
      
      {/* Control Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-zinc-900 border border-zinc-800 rounded-xl">
        <div className="flex items-center gap-6">
          <div>
            <div className="text-sm text-zinc-400 mb-1">Swarm Progress</div>
            <div className="flex items-center gap-3">
              <div className="text-2xl font-medium">{stats.resolved} <span className="text-zinc-500 text-lg">/ {stats.total}</span></div>
              <div className="h-2 w-32 bg-zinc-950 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-emerald-500 transition-all duration-500" 
                  style={{ width: `${(stats.resolved / stats.total) * 100}%` }}
                />
              </div>
            </div>
          </div>
          
          <div className="flex gap-4">
            <div className="flex flex-col">
              <span className="text-xs text-zinc-500">Running</span>
              <span className="text-sm font-medium text-blue-400">{stats.running}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-zinc-500">Failed</span>
              <span className="text-sm font-medium text-red-400">{stats.failed}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-zinc-950 border border-zinc-800 rounded-lg p-1 mr-4">
            <button 
              onClick={() => setViewMode('graph')}
              className={`p-1.5 rounded-md transition-colors ${viewMode === 'graph' ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
              title="Graph View"
            >
              <Network size={16} />
            </button>
            <button 
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md transition-colors ${viewMode === 'grid' ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
              title="Grid View"
            >
              <LayoutGrid size={16} />
            </button>
          </div>
          {!isComplete && (
            <button 
              onClick={() => setIsPaused(!isPaused)}
              className="p-2 bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white rounded-lg transition-colors"
              title={isPaused ? "Resume" : "Pause New Launches"}
            >
              {isPaused ? <Play size={18} /> : <Pause size={18} />}
            </button>
          )}
          {!isComplete && (
            <button 
              onClick={handleCancel}
              className="px-4 py-2 bg-red-500/10 text-red-400 hover:bg-red-500/20 text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
            >
              <Square size={14} fill="currentColor" />
              Cancel Swarm
            </button>
          )}
          {isComplete && (
            <button 
              onClick={() => onSynthesize(workers)}
              className="px-6 py-2 bg-white text-black font-medium rounded-lg hover:bg-zinc-200 transition-all"
            >
              Synthesize Artifact
            </button>
          )}
        </div>
      </div>

      {/* Visualization */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {viewMode === 'grid' ? (
          <div className="flex-1 overflow-y-auto bg-zinc-900/30 border border-zinc-800/50 rounded-xl p-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
              {workers.map(w => {
                const task = plan.sub_tasks.find(t => t.id === w.id);
                return (
                  <button
                    key={w.id}
                    onClick={() => setSelectedWorkerId(w.id)}
                    className={`relative flex flex-col p-3 rounded-lg border text-left transition-all hover:scale-[1.02] ${
                      w.status === 'resolved' ? 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/50' :
                      w.status === 'failed' || w.status === 'budget_exceeded' ? 'border-red-500/30 bg-red-500/5 hover:border-red-500/50' :
                      w.status === 'running' ? 'border-blue-500/50 bg-blue-500/10 hover:border-blue-400' :
                      w.status === 'cancelled' ? 'border-zinc-700 bg-zinc-800/50' :
                      'border-zinc-800 bg-zinc-900 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-2">
                      <span className="text-[10px] font-mono text-zinc-500 truncate">{w.id.split('_')[1]}</span>
                      {w.status === 'running' && <div className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />}
                      {w.status === 'resolved' && <CheckCircle size={12} className="text-emerald-400" />}
                      {(w.status === 'failed' || w.status === 'budget_exceeded') && <AlertCircle size={12} className="text-red-400" />}
                    </div>
                    <p className="text-xs text-zinc-300 line-clamp-2 leading-snug mb-3">
                      {task?.description}
                    </p>
                    <div className="mt-auto pt-2 border-t border-zinc-800/50 w-full flex items-center justify-between text-[10px] text-zinc-500">
                      <span>{w.tokens_used > 0 ? `${w.tokens_used}tk` : '--'}</span>
                      <span>
                        {w.started_at && w.ended_at 
                          ? `${((w.ended_at - w.started_at)/1000).toFixed(1)}s` 
                          : w.status === 'running' ? '...' : '--'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-hidden">
            <SwarmNodeGraph plan={plan} workers={workers} onNodeClick={setSelectedWorkerId} />
          </div>
        )}
      </div>

      {/* Drawer */}
      {selectedWorkerId && selectedWorkerState && selectedTask && (
        <div className="fixed inset-y-0 right-0 w-full max-w-md bg-zinc-950 border-l border-zinc-800 shadow-2xl z-50 flex flex-col animate-in slide-in-from-right duration-200">
          <div className="flex items-center justify-between p-4 border-b border-zinc-800">
            <div>
              <h3 className="font-medium text-white">Worker Details</h3>
              <p className="text-xs font-mono text-zinc-500 mt-0.5">{selectedWorkerId}</p>
            </div>
            <button 
              onClick={() => setSelectedWorkerId(null)}
              className="p-2 text-zinc-400 hover:text-white rounded-md transition-colors"
            >
              <X size={18} />
            </button>
          </div>
          
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div>
              <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">Status</div>
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-full text-xs uppercase tracking-wider font-medium ${
                  selectedWorkerState.status === 'resolved' ? 'bg-emerald-500/20 text-emerald-400' :
                  selectedWorkerState.status === 'failed' || selectedWorkerState.status === 'budget_exceeded' ? 'bg-red-500/20 text-red-400' :
                  selectedWorkerState.status === 'running' ? 'bg-blue-500/20 text-blue-400' :
                  'bg-zinc-800 text-zinc-400'
                }`}>
                  {selectedWorkerState.status.replace('_', ' ')}
                </span>
                
                {(selectedWorkerState.status === 'failed' || selectedWorkerState.status === 'budget_exceeded') && (
                  <button 
                    onClick={() => executeWorker(selectedTask)}
                    className="flex items-center gap-1.5 px-3 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs rounded-md transition-colors ml-auto"
                  >
                    <RefreshCw size={12} />
                    Retry
                  </button>
                )}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">Worker Identity</div>
              <div className="p-3 bg-zinc-900 rounded-lg border border-zinc-800/50 mb-4 space-y-2">
                <div className="text-sm font-medium text-emerald-400">{selectedTask.worker_role}</div>
                <div className="text-sm text-zinc-300 leading-relaxed">{selectedTask.description}</div>
              </div>
            </div>
            
            {selectedWorkerState.failure_reason && (
              <div>
                <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">Error</div>
                <p className="text-sm text-red-400 p-3 bg-red-500/10 rounded-lg border border-red-500/20">
                  {selectedWorkerState.failure_reason}
                </p>
              </div>
            )}

            {selectedWorkerState.payload && (
              <div>
                <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">Payload (JSON)</div>
                <div className="p-3 bg-zinc-900 rounded-lg border border-zinc-800/50 overflow-x-auto max-h-[400px] overflow-y-auto">
                  <pre className="text-xs text-emerald-300/90 font-mono">
                    {JSON.stringify(selectedWorkerState.payload, null, 2)}
                  </pre>
                </div>
              </div>
            )}
            
            <div>
              <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">Execution Logs</div>
              <div className="p-3 bg-black rounded-lg border border-zinc-800/50 overflow-y-auto max-h-[250px] space-y-1 font-mono text-[10px]">
                {selectedWorkerState.logs?.map((log, i) => (
                  <div key={i} className="flex gap-2">
                    <span className="text-zinc-600">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                    <span className="text-zinc-300">{log.message}</span>
                  </div>
                ))}
                {!selectedWorkerState.logs?.length && <div className="text-zinc-600">No logs yet...</div>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
               <div className="p-3 bg-zinc-900 rounded-lg border border-zinc-800/50">
                 <div className="text-[10px] text-zinc-500 uppercase mb-1">Tokens Used</div>
                 <div className="text-lg font-medium">{selectedWorkerState.tokens_used} <span className="text-xs text-zinc-500">/ {selectedTask.context_budget_tokens}</span></div>
               </div>
               <div className="p-3 bg-zinc-900 rounded-lg border border-zinc-800/50">
                 <div className="text-[10px] text-zinc-500 uppercase mb-1">Duration</div>
                 <div className="text-lg font-medium">
                   {selectedWorkerState.started_at && selectedWorkerState.ended_at 
                    ? `${((selectedWorkerState.ended_at - selectedWorkerState.started_at)/1000).toFixed(2)}s` 
                    : '--'}
                 </div>
               </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
