import { ProviderName, ProviderConfig } from "../types";

export const DEFAULT_PROVIDERS: ProviderConfig[] = [
  { provider_name: "gemini", api_key: "", is_active: true, models: [] },
  { provider_name: "openrouter", api_key: "", is_active: false, models: [] },
  { provider_name: "openai", api_key: "", is_active: false, models: [] },
  { provider_name: "anthropic", api_key: "", is_active: false, models: [] },
  { provider_name: "veniceai", api_key: "", is_active: false, models: [] },
  { provider_name: "ollama", api_key: "", is_active: false, models: [], custom_url: "http://localhost:11434" },
  { provider_name: "lmstudio", api_key: "", is_active: false, models: [], custom_url: "http://localhost:1234" },
];

export function getProviders(): ProviderConfig[] {
  const stored = localStorage.getItem("swarm_providers");
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      // Merge with defaults in case of new providers
      return DEFAULT_PROVIDERS.map(dp => {
        const found = parsed.find((p: ProviderConfig) => p.provider_name === dp.provider_name);
        return found ? { ...dp, ...found } : dp;
      });
    } catch (e) {
      console.error(e);
    }
  }
  return DEFAULT_PROVIDERS;
}

export function saveProviders(providers: ProviderConfig[]) {
  localStorage.setItem("swarm_providers", JSON.stringify(providers));
}

export async function fetchModels(provider: ProviderName, apiKey: string, customUrl?: string): Promise<string[]> {
  // Client-side fetch for local providers to avoid server-side CORS/localhost issues
  if (provider === "ollama") {
    const url = customUrl || "http://localhost:11434";
    const res = await fetch(`${url}/api/tags`);
    if (!res.ok) throw new Error("Ollama error");
    const data = await res.json();
    return data.models.map((m: any) => m.name);
  }
  
  if (provider === "lmstudio") {
    const url = customUrl || "http://localhost:1234";
    const res = await fetch(`${url}/v1/models`);
    if (!res.ok) throw new Error("LM Studio error");
    const data = await res.json();
    return data.data.map((m: any) => m.id);
  }

  // Use backend proxy for cloud providers
  const res = await fetch("/api/models", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider, apiKey })
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to fetch models for ${provider}`);
  }

  const data = await res.json();
  return data.models;
}

export async function generateContent(
  provider: ProviderName, 
  apiKey: string, 
  model: string, 
  messages: {role: string, content: string}[],
  options?: { temperature?: number; responseFormat?: "json_object" | "text", signal?: AbortSignal },
  customUrl?: string
): Promise<string> {
  const temperature = options?.temperature ?? 0.2;
  const responseFormat = options?.responseFormat;
  const signal = options?.signal;

  if (provider === "ollama" || provider === "lmstudio") {
    const url = (customUrl || (provider === "ollama" ? "http://localhost:11434" : "http://localhost:1234")) + "/v1/chat/completions";
    
    const body: any = { model, messages, temperature };
    if (responseFormat === "json_object" && provider !== "lmstudio") {
        // Some local models might not support this, let's keep it safe
        body.response_format = { type: "json_object" };
    }

    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        ...(signal && { signal })
    });

    if (!res.ok) {
        const err = await res.text();
        throw new Error(`Local provider error: ${err}`);
    }
    const data = await res.json();
    return data.choices[0].message.content;
  }

  // Proxy for cloud providers
  const res = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider, apiKey, model, messages, temperature, responseFormat }),
    ...(signal && { signal })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Generation failed");
  }

  const data = await res.json();
  return data.content;
}
