import { z } from "zod";
import type { AgentArtifactKind, AgentRole } from "@/types/domain";

export const agentArtifactSchema = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.enum([
    "summary",
    "risk",
    "decision",
    "meeting",
    "topic",
    "action",
  ] satisfies AgentArtifactKind[]),
  description: z.string(),
  href: z.string().optional(),
  relatedIds: z.array(z.string()),
});

export const agentNarrativeSchema = z.object({
  headline: z.string(),
  summary: z.string(),
  notes: z.array(z.string()).min(2).max(4),
  artifacts: z.array(agentArtifactSchema).min(2).max(4),
});

const ROLE_BRIEFS: Record<AgentRole, string> = {
  intake:
    "You are the Intake Agent. Focus on extracting commitments, blockers, open questions, and the strongest source evidence.",
  twin:
    "You are the Twin Agent. Explain the organizational map, hot topics, missing documentation, and the highest-risk relationships.",
  decision:
    "You are the Decision Agent. Explain redundancy, weak decisions, missing evidence, and safer paths.",
  action:
    "You are the Action Agent. Prioritize next actions that improve coordination with explicit approval and low execution risk.",
};

export function buildAgentMessages(role: AgentRole, payload: unknown) {
  return [
    {
      role: "system",
      content: `${ROLE_BRIEFS[role]} Return strict JSON with headline, summary, notes, and artifacts. Artifacts should reference related ids from the payload and keep descriptions concise.`,
    },
    {
      role: "user",
      content: JSON.stringify(payload),
    },
  ];
}
