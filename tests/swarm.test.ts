import assert from "node:assert/strict";
import test from "node:test";
import type { AgentRuntime } from "@/lib/ai/runtime";
import { runChiefOfStaffSwarm } from "@/lib/orchestrator/swarm";

const mockOpenRouterRuntime: AgentRuntime = {
  provider: "openrouter",
  isConfigured: () => true,
  async runAgent({ role, fallback }) {
    const narrative = fallback();
    return {
      provider: "openrouter",
      model: "mock-openrouter-model",
      narrative: {
        ...narrative,
        headline: `${role} live run`,
      },
      runtimeNotes: ["Mock OpenRouter response accepted."],
    };
  },
};

test("swarm snapshot contains visible agent runs and executable proposals", async () => {
  const snapshot = await runChiefOfStaffSwarm(mockOpenRouterRuntime);

  assert.equal(snapshot.agentRuns.length, 4);
  assert.equal(snapshot.workspaceMode, "demo");
  assert.ok(snapshot.agentRuns.every((agentRun) => agentRun.provider === "openrouter"));
  assert.ok(snapshot.actionProposals.some((proposal) => proposal.type === "slack_draft"));
  assert.ok(snapshot.actionProposals.some((proposal) => proposal.type === "jira_task"));
  assert.ok(
    snapshot.actionProposals.some((proposal) => proposal.id === "action-calendar-meeting-risk")
  );
  assert.ok(
    snapshot.actionProposals.every((proposal) => typeof proposal.previewPayload === "object")
  );
  assert.ok(snapshot.meetingRiskAlerts.some((alert) => alert.severity === "high"));
  assert.ok(snapshot.twin.risks.length > 0);
});
