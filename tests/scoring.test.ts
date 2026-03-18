import assert from "node:assert/strict";
import test from "node:test";
import { getDemoWorkspace } from "@/lib/demo/load-demo";
import { normalizeWorkspace, extractWorkspaceInsights } from "@/lib/orchestrator/intake";
import { simulateAllDecisions } from "@/lib/scoring/decision-confidence";
import { scoreKnowledgeLeaks } from "@/lib/scoring/knowledge-leak";
import { scoreMeetingRisk } from "@/lib/scoring/meeting-risk";
import { scoreMeetingRedundancy } from "@/lib/scoring/meeting-redundancy";
import { buildTwinGraph } from "@/lib/twin/build-twin";

test("demo scoring surfaces the planned coordination issues", () => {
  const workspace = getDemoWorkspace();
  const normalizedSources = normalizeWorkspace(workspace);
  const { insights, tasks, decisions } = extractWorkspaceInsights(normalizedSources);
  const twin = buildTwinGraph({
    workspace,
    normalizedSources,
    tasks,
    decisions,
  });

  const meetingAlerts = scoreMeetingRedundancy(normalizedSources, insights);
  const simulations = simulateAllDecisions(decisions, twin, normalizedSources, tasks);
  const meetingRiskAlerts = scoreMeetingRisk(
    normalizedSources,
    tasks,
    twin.documents,
    simulations
  );
  const knowledgeLeaks = scoreKnowledgeLeaks(twin, normalizedSources, tasks, decisions);

  assert.ok(
    meetingAlerts.some(
      (alert) => alert.meetingId === "calendar-launch-sync-fri" && alert.verdict === "async"
    )
  );
  assert.ok(
    meetingRiskAlerts.some(
      (alert) =>
        alert.meetingId === "calendar-launch-sync-fri" &&
        alert.severity === "high" &&
        alert.missingStakeholders.includes("Priya Raman (Legal)")
    )
  );
  assert.ok(
    knowledgeLeaks.some((alert) => alert.topicId === "topic-pricing-exception")
  );
  assert.ok(
    simulations.some((simulation) => simulation.confidence < 0.65)
  );
});
