import React, { useState, useEffect } from "react";
import { Settings, Play, FileText, Download, Activity, FileJson, File, Database, LayoutGrid, Loader2 } from "lucide-react";
import SettingsModal from "./components/SettingsModal";
import PlanReview from "./components/PlanReview";
import SwarmLiveView from "./components/SwarmLiveView";
import ArtifactViewer from "./components/ArtifactViewer";
import { getProviders } from "./lib/api";
import { generatePlan } from "./lib/orchestrator";
import { synthesizeArtifact, SynthesisResult } from "./lib/synthesis";
import { ProviderConfig, Run, Plan, WorkerState } from "./types";

export default function App() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [outputFormat, setOutputFormat] = useState<Run['output_format']>("markdown");
  const [activeProvider, setActiveProvider] = useState<ProviderConfig | null>(null);
  const [recentRuns, setRecentRuns] = useState<Run[]>([]);
  
  const [currentPlan, setCurrentPlan] = useState<Plan | null>(null);
  const [isPlanning, setIsPlanning] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [isSwarmLive, setIsSwarmLive] = useState(false);
  const [completedWorkers, setCompletedWorkers] = useState<WorkerState[] | null>(null);
  const [synthesisResult, setSynthesisResult] = useState<SynthesisResult | null>(null);
  const [isSynthesizing, setIsSynthesizing] = useState(false);

  // Load active provider whenever settings might have changed
  useEffect(() => {
    const providers = getProviders();
    const active = providers.find(p => p.is_active);
    setActiveProvider(active || null);
  }, [isSettingsOpen]);

  const handlePlanSwarm = async () => {
    if (!prompt.trim()) return;
    if (!activeProvider || (!activeProvider.api_key && !["ollama", "lmstudio", "gemini"].includes(activeProvider.provider_name))) {
      alert("Please configure an active provider with a valid API key first.");
      setIsSettingsOpen(true);
      return;
    }
    
    setIsPlanning(true);
    setPlanError(null);
    setCurrentPlan(null);
    setIsSwarmLive(false);

    try {
      const plan = await generatePlan(prompt, activeProvider);
      setCurrentPlan(plan);
    } catch (err: any) {
      setPlanError(err.message);
    } finally {
      setIsPlanning(false);
    }
  };

  const handleLaunchSwarm = (finalPlan: Plan) => {
    setCurrentPlan(finalPlan);
    setIsSwarmLive(true);
  };

  const handleSwarmCancel = () => {
    // Keep it live to show cancelled state, user can navigate back manually
  };

  const handleSynthesize = async (workers: WorkerState[]) => {
    setCompletedWorkers(workers);
    if (!activeProvider) return;

    setIsSynthesizing(true);
    try {
      const result = await synthesizeArtifact(prompt, workers, activeProvider, outputFormat);
      setSynthesisResult(result);
      
      // Save run history
      if (currentPlan) {
        const newRun: Run = {
          id: currentPlan.run_id,
          input_prompt: prompt,
          created_at: Date.now(),
          output_format: outputFormat,
          active_provider: activeProvider.provider_name,
          active_model: activeProvider.selected_model || 'default',
          plan: currentPlan,
          workers,
          synthesis_result: result
        };
        const updatedRuns = [newRun, ...recentRuns];
        setRecentRuns(updatedRuns);
        localStorage.setItem('swarm_runs', JSON.stringify(updatedRuns));
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsSynthesizing(false);
    }
  };

  const resetToPrompt = () => {
    setCurrentPlan(null);
    setIsSwarmLive(false);
    setCompletedWorkers(null);
    setSynthesisResult(null);
  };

  return (
    <div className="min-h-screen bg-black text-white font-sans selection:bg-white/30">
      {/* Header */}
      <header className="border-b border-zinc-900 bg-black/50 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer" onClick={resetToPrompt}>
            <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center">
              <LayoutGrid size={18} className="text-black" />
            </div>
            <h1 className="text-xl font-medium tracking-tight">SwarmLattice</h1>
          </div>
          
          <div className="flex items-center gap-4">
            {activeProvider && (
              <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-400 bg-zinc-900/50 px-3 py-1.5 rounded-full border border-zinc-800">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></span>
                <span className="capitalize">{activeProvider.provider_name}</span>
                {activeProvider.selected_model && (
                  <>
                    <span className="text-zinc-600">/</span>
                    <span className="truncate max-w-[120px]">{activeProvider.selected_model}</span>
                  </>
                )}
              </div>
            )}
            <button 
              onClick={() => setIsSettingsOpen(true)}
              className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-900 rounded-full transition-colors"
              title="Provider & Model Config"
            >
              <Settings size={20} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-12 space-y-16 relative">
        {isSynthesizing && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm rounded-2xl">
            <div className="flex flex-col items-center">
              <Loader2 size={48} className="animate-spin text-emerald-400 mb-4" />
              <h2 className="text-xl font-medium tracking-tight">Synthesizing Artifact</h2>
              <p className="text-zinc-400 text-sm mt-2">Merging swarm outputs and resolving contradictions...</p>
            </div>
          </div>
        )}
        
        {synthesisResult ? (
          <ArtifactViewer 
            run={{ output_format: outputFormat, input_prompt: prompt }}
            synthesis={synthesisResult}
            config={activeProvider}
            onBack={() => setSynthesisResult(null)}
            onRetryFailed={() => {
              setSynthesisResult(null);
              // The SwarmLiveView will still be mounted if we just hide synthesis result,
              // but we need to ensure state is managed well. For now, it just drops back to the SwarmLiveView.
            }}
          />
        ) : isSwarmLive && currentPlan && activeProvider ? (
          <SwarmLiveView 
            plan={currentPlan}
            config={activeProvider}
            onCancel={handleSwarmCancel}
            onSynthesize={handleSynthesize}
          />
        ) : currentPlan ? (
          <PlanReview 
            plan={currentPlan} 
            onBack={() => setCurrentPlan(null)} 
            onLaunch={handleLaunchSwarm} 
          />
        ) : (
          <>
            {/* Prompt Console */}
            <section className="space-y-6">
              <div className="space-y-2">
                <h2 className="text-2xl font-medium tracking-tight">Initiate Swarm</h2>
                <p className="text-zinc-400 text-sm">Enter a free-form macro-prompt. The orchestrator will decompose it into parallel tasks.</p>
              </div>
              
              <div className={`bg-zinc-900/50 border ${planError ? 'border-red-500/50' : 'border-zinc-800'} rounded-2xl p-2 focus-within:border-zinc-600 focus-within:bg-zinc-900 transition-colors duration-300 relative`}>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. Gather the top 100 recent academic papers on LLM agent architectures, extract their key methodologies, and synthesize a comparative analysis..."
                  className="w-full bg-transparent border-none outline-none resize-none min-h-[160px] p-4 text-base placeholder:text-zinc-600 text-zinc-200"
                  disabled={isPlanning}
                />
                
                {isPlanning && (
                  <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] rounded-2xl flex flex-col items-center justify-center text-white z-10">
                    <Loader2 size={32} className="animate-spin text-zinc-400 mb-3" />
                    <p className="text-sm font-medium tracking-wide">Orchestrating Swarm Plan...</p>
                  </div>
                )}
                
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-2 border-t border-zinc-800/50 mt-2">
                  <div className="flex items-center gap-2 overflow-x-auto pb-2 sm:pb-0 hide-scrollbar">
                    {(['markdown', 'pdf', 'csv', 'json'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        onClick={() => setOutputFormat(fmt)}
                        disabled={isPlanning}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          outputFormat === fmt 
                            ? 'bg-white text-black' 
                            : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                        } disabled:opacity-50`}
                      >
                        {fmt === 'markdown' && <FileText size={14} />}
                        {fmt === 'pdf' && <File size={14} />}
                        {fmt === 'csv' && <Database size={14} />}
                        {fmt === 'json' && <FileJson size={14} />}
                        <span className="uppercase">{fmt}</span>
                      </button>
                    ))}
                  </div>
                  
                  <button
                    onClick={handlePlanSwarm}
                    disabled={!prompt.trim() || isPlanning}
                    className="flex items-center justify-center gap-2 px-6 py-2.5 bg-white text-black font-medium rounded-lg hover:bg-zinc-200 transition-all disabled:opacity-50 disabled:hover:bg-white"
                  >
                    <Play size={16} fill="currentColor" />
                    <span>Plan Swarm</span>
                  </button>
                </div>
              </div>

              {planError && (
                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
                  <strong>Parser Failure:</strong> {planError}
                </div>
              )}
            </section>

            {/* Recent Runs */}
            <section className="space-y-6">
              <h2 className="text-lg font-medium text-white tracking-tight">Recent Runs</h2>
              
              {recentRuns.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 border border-zinc-800/50 border-dashed rounded-xl bg-zinc-900/20 text-center">
                  <Activity size={32} className="text-zinc-700 mb-4" />
                  <p className="text-zinc-400 text-sm">No swarms executed yet.</p>
                  <p className="text-zinc-600 text-xs mt-1">Submit a prompt above to begin your first run.</p>
                </div>
              ) : (
                <div className="grid gap-4">
                  {recentRuns.map(run => (
                    <div key={run.id} className="p-5 border border-zinc-800 bg-zinc-900/40 rounded-xl hover:bg-zinc-900 transition-colors">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <p className="text-sm font-medium text-white line-clamp-1">{run.input_prompt}</p>
                          <div className="flex items-center gap-3 text-xs text-zinc-500 mt-2">
                            <span>{new Date(run.created_at).toLocaleString()}</span>
                            <span>•</span>
                            <span className="uppercase">{run.output_format}</span>
                            <span>•</span>
                            <span className="text-emerald-400/80">{run.workers?.length || 0} Workers</span>
                          </div>
                        </div>
                        {run.synthesis_result && (
                          <button
                            onClick={() => {
                              setCurrentPlan(run.plan || null);
                              setPrompt(run.input_prompt);
                              setOutputFormat(run.output_format);
                              setSynthesisResult(run.synthesis_result);
                            }}
                            className="px-4 py-2 bg-zinc-800 text-xs text-white rounded hover:bg-zinc-700"
                          >
                            View Artifact
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

      </main>

      {isSettingsOpen && <SettingsModal onClose={() => setIsSettingsOpen(false)} />}
    </div>
  );
}
