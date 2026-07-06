import React, { useState, useEffect } from "react";
import { X, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { ProviderConfig, ProviderName } from "../types";
import { getProviders, saveProviders, fetchModels } from "../lib/api";

interface SettingsModalProps {
  onClose: () => void;
}

export default function SettingsModal({ onClose }: SettingsModalProps) {
  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const [loadingModels, setLoadingModels] = useState<ProviderName | null>(null);
  const [errorMap, setErrorMap] = useState<Record<string, string>>({});
  const [successMap, setSuccessMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setProviders(getProviders());
  }, []);

  const handleSaveProviders = (newProviders: ProviderConfig[]) => {
    setProviders(newProviders);
    saveProviders(newProviders);
  };

  const updateProvider = (name: ProviderName, updates: Partial<ProviderConfig>) => {
    const updated = providers.map(p => p.provider_name === name ? { ...p, ...updates } : p);
    handleSaveProviders(updated);
  };

  const handleValidateAndFetch = async (provider: ProviderConfig) => {
    if (!provider.api_key && !["ollama", "lmstudio", "gemini"].includes(provider.provider_name)) {
      setErrorMap({ ...errorMap, [provider.provider_name]: "API Key is required" });
      return;
    }

    setLoadingModels(provider.provider_name);
    setErrorMap({ ...errorMap, [provider.provider_name]: "" });
    setSuccessMap({ ...successMap, [provider.provider_name]: false });

    try {
      const models = await fetchModels(provider.provider_name, provider.api_key, provider.custom_url);
      const sortedModels = models.sort((a, b) => a.localeCompare(b));
      
      const updated = providers.map(p => {
        if (p.provider_name === provider.provider_name) {
          return { 
            ...p, 
            models: sortedModels, 
            selected_model: p.selected_model && sortedModels.includes(p.selected_model) ? p.selected_model : sortedModels[0] 
          };
        }
        return p;
      });
      handleSaveProviders(updated);
      setSuccessMap({ ...successMap, [provider.provider_name]: true });
    } catch (err: any) {
      setErrorMap({ ...errorMap, [provider.provider_name]: err.message || "Failed to validate" });
    } finally {
      setLoadingModels(null);
    }
  };

  const handleMakeActive = (name: ProviderName) => {
    const updated = providers.map(p => ({
      ...p,
      is_active: p.provider_name === name
    }));
    handleSaveProviders(updated);
  };

  const activeProvider = providers.find(p => p.is_active);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-900/50">
          <div>
            <h2 className="text-xl font-medium text-white tracking-tight">Provider & Model Configuration</h2>
            <p className="text-sm text-zinc-400 mt-1">Configure your AI providers and select active models.</p>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {providers.map((p) => {
            const isLocal = ["ollama", "lmstudio"].includes(p.provider_name);
            return (
              <div key={p.provider_name} className={`p-5 rounded-lg border ${p.is_active ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-zinc-800 bg-zinc-900'}`}>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-medium text-white capitalize">{p.provider_name}</h3>
                    {p.is_active && <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/20">Active</span>}
                  </div>
                  {!p.is_active && (
                    <button 
                      onClick={() => handleMakeActive(p.provider_name)}
                      className="text-xs px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
                    >
                      Set Active
                    </button>
                  )}
                </div>

                <div className="space-y-4">
                  {isLocal ? (
                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-1.5">Server URL</label>
                      <input 
                        type="text" 
                        value={p.custom_url || ""} 
                        onChange={(e) => updateProvider(p.provider_name, { custom_url: e.target.value })}
                        placeholder="http://localhost:11434"
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-600 transition-colors"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-1.5">API Key</label>
                      <input 
                        type="password" 
                        value={p.api_key} 
                        onChange={(e) => updateProvider(p.provider_name, { api_key: e.target.value })}
                        placeholder={`Enter ${p.provider_name} API Key`}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-600 transition-colors"
                      />
                    </div>
                  )}

                  <div className="flex items-end gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-zinc-400 mb-1.5">Model</label>
                      <select 
                        disabled={p.models.length === 0}
                        value={p.selected_model || ""}
                        onChange={(e) => updateProvider(p.provider_name, { selected_model: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-600 disabled:opacity-50 appearance-none"
                      >
                        {p.models.length === 0 ? (
                          <option value="">Fetch models first...</option>
                        ) : (
                          p.models.map(m => <option key={m} value={m}>{m}</option>)
                        )}
                      </select>
                    </div>
                    <button 
                      onClick={() => handleValidateAndFetch(p)}
                      disabled={loadingModels === p.provider_name}
                      className="px-4 py-2 bg-white text-black text-sm font-medium rounded-md hover:bg-zinc-200 transition-colors disabled:opacity-70 flex items-center gap-2"
                    >
                      {loadingModels === p.provider_name ? <Loader2 size={16} className="animate-spin" /> : "Fetch Models"}
                    </button>
                  </div>

                  {/* Status Messages */}
                  {errorMap[p.provider_name] && (
                    <div className="flex items-center gap-2 text-red-400 text-sm mt-2 p-2 bg-red-400/10 rounded-md border border-red-400/20">
                      <AlertCircle size={14} />
                      {errorMap[p.provider_name]}
                    </div>
                  )}
                  {successMap[p.provider_name] && (
                    <div className="flex items-center gap-2 text-emerald-400 text-sm mt-2 p-2 bg-emerald-400/10 rounded-md border border-emerald-400/20">
                      <CheckCircle size={14} />
                      Models fetched successfully
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
