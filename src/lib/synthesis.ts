import { WorkerState, ProviderConfig } from "../types";
import { generateContent } from "./api";

export interface SynthesisResult {
  content: string;
  accepted_workers: string[];
  rejected_workers: string[];
  latency_ms: number;
}

export async function synthesizeArtifact(
  prompt: string,
  workers: WorkerState[], 
  config: ProviderConfig,
  format: string
): Promise<SynthesisResult> {
  const startTime = Date.now();
  
  // Filter successful workers
  const successfulWorkers = workers.filter(w => w.status === 'resolved' && w.payload);
  const failedWorkers = workers.filter(w => w.status !== 'resolved');
  
  // Combine payloads
  const combinedData = successfulWorkers.map((w, i) => `Worker ${w.id} Output:\n${JSON.stringify(w.payload)}`).join('\n\n---\n\n');
  
  const systemPrompt = `You are the SwarmLattice Synthesis Engine.
Your task is to take the raw, independent outputs of multiple parallel workers, de-duplicate them, resolve contradictions, and generate a final cohesive artifact based on the user's original macro-prompt.

ORIGINAL PROMPT:
${prompt}

OUTPUT FORMAT: ${format.toUpperCase()}
Ensure the final output is properly formatted as ${format.toUpperCase()}. If JSON, return valid JSON. If CSV, return raw CSV text. If Markdown, use clean semantic markdown.

CRITICAL INSTRUCTIONS:
- Synthesize all findings into a MASSIVE, MULTI-PAGE, highly dense, and exhaustively detailed final deliverable.
- Do NOT briefly summarize. You must retain the immense depth of the workers' data. Expand on sections, provide deep analysis, and ensure the final artifact is extremely comprehensive.
- Structure the report elegantly with deep hierarchies and exhaustive data representation.
- Do not mention the workers in the final output, act as a unified intelligence.
- Remove redundant information but keep all unique insights and deep details.
- Resolve contradictions by favoring majority consensus or most detailed data.`;

  try {
    const responseText = await generateContent(
      config.provider_name,
      config.api_key,
      config.selected_model || "",
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Here is the combined output from the swarm workers:\n\n${combinedData}\n\nPlease synthesize this into the final MASSIVE, MULTI-PAGE ${format.toUpperCase()} artifact.` }
      ],
      {
        temperature: 0.4,
      },
      config.custom_url
    );
    
    // Clean up markdown wrapping if present
    let cleanContent = responseText.trim();
    if (format === 'json') {
      if (cleanContent.startsWith('```json')) cleanContent = cleanContent.slice(7);
      if (cleanContent.startsWith('```')) cleanContent = cleanContent.slice(3);
      if (cleanContent.endsWith('```')) cleanContent = cleanContent.slice(0, -3);
      cleanContent = cleanContent.trim();
    } else if (format === 'csv') {
      if (cleanContent.startsWith('```csv')) cleanContent = cleanContent.slice(6);
      if (cleanContent.startsWith('```')) cleanContent = cleanContent.slice(3);
      if (cleanContent.endsWith('```')) cleanContent = cleanContent.slice(0, -3);
      cleanContent = cleanContent.trim();
    }
    
    return {
      content: cleanContent,
      accepted_workers: successfulWorkers.map(w => w.id),
      rejected_workers: failedWorkers.map(w => w.id),
      latency_ms: Date.now() - startTime
    };
  } catch (err: any) {
    throw new Error(`Synthesis Failed: ${err.message}`);
  }
}
