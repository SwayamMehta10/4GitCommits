import { buildAgentMessages, agentNarrativeSchema } from "@/lib/ai/prompts";
import { extractJsonObject } from "@/lib/utils/text";
import type { AgentProvider, AgentRole } from "@/types/domain";

export type AgentNarrative = {
  headline: string;
  summary: string;
  notes: string[];
  artifacts: Array<{
    id: string;
    label: string;
    kind: "summary" | "risk" | "decision" | "meeting" | "topic" | "action";
    description: string;
    href?: string;
    relatedIds: string[];
  }>;
};

type RunAgentParams = {
  role: AgentRole;
  payload: unknown;
  fallback: () => AgentNarrative;
};

type RuntimeResult = {
  provider: AgentProvider;
  model?: string;
  narrative: AgentNarrative;
  runtimeNotes: string[];
};

export interface AgentRuntime {
  provider: AgentProvider;
  isConfigured(): boolean;
  runAgent(params: RunAgentParams): Promise<RuntimeResult>;
}

class FallbackRuntime implements AgentRuntime {
  provider: AgentProvider = "fallback";

  isConfigured() {
    return true;
  }

  async runAgent({ fallback }: RunAgentParams): Promise<RuntimeResult> {
    return {
      provider: this.provider,
      narrative: fallback(),
      runtimeNotes: ["Using deterministic fallback analysis."],
    };
  }
}

class OpenRouterRuntime implements AgentRuntime {
  provider: AgentProvider = "openrouter";

  isConfigured() {
    return Boolean(process.env.OPENROUTER_API_KEY);
  }

  async runAgent({ role, payload, fallback }: RunAgentParams): Promise<RuntimeResult> {
    if (!this.isConfigured()) {
      return new FallbackRuntime().runAgent({ role, payload, fallback });
    }

    const model = process.env.OPENROUTER_MODEL ?? "openai/gpt-4.1-mini";
    const messages = buildAgentMessages(role, payload);

    try {
      const response = await fetch(
        process.env.OPENROUTER_BASE_URL ??
          "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
            ...(process.env.OPENROUTER_HTTP_REFERER
              ? { "HTTP-Referer": process.env.OPENROUTER_HTTP_REFERER }
              : {}),
            ...(process.env.OPENROUTER_X_TITLE
              ? { "X-Title": process.env.OPENROUTER_X_TITLE }
              : {}),
          },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            messages,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`OpenRouter returned ${response.status}`);
      }

      const json = (await response.json()) as {
        choices?: Array<{
          message?: {
            content?: string | Array<{ type: string; text?: string }>;
          };
        }>;
      };

      const content = json.choices?.[0]?.message?.content;
      const text =
        typeof content === "string"
          ? content
          : content?.map((item) => item.text ?? "").join("\n") ?? "";
      const narrative = agentNarrativeSchema.parse(
        JSON.parse(extractJsonObject(text))
      );

      return {
        provider: this.provider,
        model,
        narrative,
        runtimeNotes: [`OpenRouter model ${model} responded with valid JSON.`],
      };
    } catch (error) {
      return {
        provider: "fallback",
        model,
        narrative: fallback(),
        runtimeNotes: [
          `OpenRouter failed: ${error instanceof Error ? error.message : "unknown error"}.`,
          "Reverted to deterministic fallback analysis.",
        ],
      };
    }
  }
}

export function createAgentRuntime(): AgentRuntime {
  const runtime = new OpenRouterRuntime();
  return runtime.isConfigured() ? runtime : new FallbackRuntime();
}
