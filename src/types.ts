export type ProviderName = "gemini" | "openrouter" | "openai" | "anthropic" | "veniceai" | "ollama" | "lmstudio";

export interface ProviderConfig {
  provider_name: ProviderName;
  api_key: string;
  is_active: boolean;
  models: string[];
  selected_model?: string;
  custom_url?: string; // For Ollama / LM Studio
}

export interface SubTask {
  id: string;
  worker_role: string;
  description: string;
  context_budget_tokens: number;
  mode: 'parallel' | 'sequential';
  depends_on: string[];
  tools_allowed: string[];
}

export interface Plan {
  run_id: string;
  strategy: 'parallel_swarm' | 'sequential_chain' | 'hybrid';
  sub_tasks: SubTask[];
  planning_latency_ms: number;
}

export interface WorkerState {
  id: string; // matches SubTask id
  status: 'pending' | 'running' | 'resolved' | 'failed' | 'budget_exceeded' | 'cancelled';
  started_at?: number;
  ended_at?: number;
  tokens_used: number;
  payload?: any;
  failure_reason?: string;
}

export interface Run {
  id: string;
  input_prompt: string;
  created_at: number;
  status: 'planning' | 'awaiting_approval' | 'executing' | 'synthesizing' | 'complete' | 'cancelled' | 'failed';
  output_format: 'markdown' | 'pdf' | 'csv' | 'json';
  active_provider: ProviderName;
  active_model: string;
  plan?: Plan;
  workers?: WorkerState[];
  artifact_ref?: string;
}
