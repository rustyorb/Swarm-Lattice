import { ProviderConfig, Plan, SubTask } from "../types";
import { generateContent } from "./api";

const ORCHESTRATOR_SYSTEM_PROMPT = `You are the SwarmLattice L0 Orchestrator. 
Your job is to take a user's macro-prompt and decompose it into a massively parallel swarm of up to 300 atomic, independent sub-tasks.
Each sub-task will be executed by an isolated worker agent with a dynamically assigned, specialized role and no shared state.

CRITICAL CONSTRAINTS:
1. MAX SUB-TASKS: 300.
2. INDEPENDENCE: If possible, make tasks 'parallel'. Only use 'sequential' if a task strictly depends on the output of another.
3. CONTEXT BUDGET: Assign a MASSIVE context budget in tokens (e.g., 8192, 16384, 32768) for each worker to ensure they have room to output dense, detailed, multi-page reports. Do not be frugal.
4. TOOLS: Workers have access to ['web_fetch', 'structured_retrieval', 'code_sandbox']. Specify which they need (or empty array if none).

OUTPUT FORMAT:
You must return a valid JSON object matching this schema exactly, and nothing else. Do not wrap in markdown blocks, just raw JSON.

{
  "strategy": "parallel_swarm" | "sequential_chain" | "hybrid",
  "sub_tasks": [
    {
      "id": "task_1",
      "worker_role": "Expert Data Analyst",
      "description": "Clear and exhaustive instruction for what this worker should do. Explicitly demand long, detailed, multi-page output.",
      "context_budget_tokens": 16384,
      "mode": "parallel",
      "depends_on": [],
      "tools_allowed": ["web_fetch"]
    }
  ]
}`;

export async function generatePlan(prompt: string, config: ProviderConfig): Promise<Plan> {
  const startTime = Date.now();
  
  try {
    const responseText = await generateContent(
      config.provider_name,
      config.api_key,
      config.selected_model || "",
      [
        { role: "system", content: ORCHESTRATOR_SYSTEM_PROMPT },
        { role: "user", content: `Decompose this macro-prompt into a swarm plan:\n\n${prompt}` }
      ],
      {
        temperature: 0.2,
        responseFormat: "json_object"
      },
      config.custom_url
    );

    let parsed: any;
    try {
      // Clean up potential markdown formatting if the model didn't respect raw JSON
      let cleanJson = responseText.trim();
      if (cleanJson.startsWith('```json')) cleanJson = cleanJson.slice(7);
      if (cleanJson.startsWith('```')) cleanJson = cleanJson.slice(3);
      if (cleanJson.endsWith('```')) cleanJson = cleanJson.slice(0, -3);
      
      parsed = JSON.parse(cleanJson.trim());
    } catch (e) {
      throw new Error(`Failed to parse orchestrator output as JSON. Output was: ${responseText.substring(0, 100)}...`);
    }

    if (!parsed.sub_tasks || !Array.isArray(parsed.sub_tasks)) {
      throw new Error("Invalid plan structure: missing sub_tasks array.");
    }

    // Assign run ID and latency
    const plan: Plan = {
      run_id: crypto.randomUUID(),
      strategy: parsed.strategy || (parsed.sub_tasks.some((t: any) => t.depends_on?.length > 0) ? 'hybrid' : 'parallel_swarm'),
      sub_tasks: parsed.sub_tasks.map((t: any, idx: number) => ({
        id: t.id || `task_${idx+1}`,
        worker_role: t.worker_role || "General Swarm Worker",
        description: t.description || "No description provided",
        context_budget_tokens: t.context_budget_tokens || 16384,
        mode: t.mode || (t.depends_on?.length > 0 ? 'sequential' : 'parallel'),
        depends_on: t.depends_on || [],
        tools_allowed: t.tools_allowed || []
      })),
      planning_latency_ms: Date.now() - startTime
    };

    return plan;
  } catch (err: any) {
    throw new Error(`Orchestrator Planning Failed: ${err.message}`);
  }
}
