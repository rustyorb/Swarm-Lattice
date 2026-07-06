import { ProviderConfig, Plan, SubTask } from "../types";
import { generateContent } from "./api";

const ORCHESTRATOR_SYSTEM_PROMPT = `You are the SwarmLattice L0 Orchestrator. 
Your job is to take a user's macro-prompt and decompose it into a swarm of atomic, independent sub-tasks.
Each sub-task will be executed by an isolated worker agent with a dynamically assigned, specialized role and no shared state.

CRITICAL CONSTRAINTS:
1. MAX SUB-TASKS: 50.
2. INDEPENDENCE: If possible, make tasks 'parallel'. Only use 'sequential' if a task strictly depends on the output of another.
3. CONTEXT BUDGET: Assign a reasonable context budget in tokens (e.g., 4086, 8000, etc) for each worker. Be efficient and concise to save costs but medium detail and density is a minimum regardless.
4. TOOLS: Workers have access to ['web_fetch', 'structured_retrieval', 'code_sandbox']. Specify which they need (or empty array if none).

OUTPUT FORMAT:
You must return a valid JSON object matching this schema exactly, and nothing else. Do not wrap in markdown blocks, just raw JSON.

{
  "strategy": "parallel_swarm" | "sequential_chain" | "hybrid",
  "sub_tasks": [
    {
      "id": "task_1",
      "worker_role": "Expert Data Analyst",
      "description": "Clear instruction for what this worker should do. Request comprehensive and targeted output.",
      "context_budget_tokens": 4096,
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
      let cleanJson = responseText.trim();
      // Use regex to extract JSON block if it's wrapped in markdown
      const jsonBlockMatch = cleanJson.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (jsonBlockMatch) {
        cleanJson = jsonBlockMatch[1];
      }
      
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
