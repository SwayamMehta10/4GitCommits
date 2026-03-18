import { percentage, slugify } from "@/lib/utils/text";
import type {
  Decision,
  DecisionSimulation,
  NormalizedSource,
  Task,
  TwinGraph,
} from "@/types/domain";

type SimulateDecisionInput = {
  decision: Decision;
  twin: TwinGraph;
  sources: NormalizedSource[];
  tasks: Task[];
};

function relevantSources(
  decision: Decision,
  sources: NormalizedSource[],
  twin: TwinGraph
) {
  const topicSourceIds = new Set(
    twin.topics
      .filter((topic) => decision.topicIds.includes(topic.id))
      .flatMap((topic) => topic.sourceIds)
  );

  return sources.filter(
    (source) => decision.sourceIds.includes(source.id) || topicSourceIds.has(source.id)
  );
}

export function simulateDecisionConfidence({
  decision,
  twin,
  sources,
  tasks,
}: SimulateDecisionInput): DecisionSimulation {
  const relatedSources = relevantSources(decision, sources, twin);
  const relevantTasks = tasks.filter((task) =>
    task.topicIds.some((topicId) => decision.topicIds.includes(topicId))
  );
  const relatedDocs = twin.documents.filter((document) =>
    document.topicIds.some((topicId) => decision.topicIds.includes(topicId))
  );
  const blockers = relatedSources.flatMap((source) =>
    source.content
      .split("\n")
      .filter((line) => line.startsWith("Blocker:"))
      .map((line) => line.replace("Blocker:", "").trim())
  );

  const evidenceCoverage = Math.min(
    1,
    (relatedDocs.length * 0.25 + relatedSources.length * 0.12) /
      (decision.topicIds.length + 1)
  );
  const stakeholderCoverage = Math.min(
    1,
    new Set(relatedSources.flatMap((source) => source.participants)).size / 6
  );
  const blockerResolution =
    blockers.length === 0
      ? 1
      : relevantTasks.filter((task) => task.status === "done").length /
        (blockers.length + relevantTasks.length);
  const ownerClarity = relevantTasks.some((task) => task.owner) ? 0.75 : 0.3;
  const contradictionPenalty =
    decision.status === "tentative"
      ? 0.58
      : decision.status === "blocked"
        ? 0.85
        : blockers.length > 0
          ? 0.42
          : 0.18;

  const confidence =
    0.3 * evidenceCoverage +
    0.25 * stakeholderCoverage +
    0.2 * blockerResolution +
    0.15 * ownerClarity +
    0.1 * (1 - contradictionPenalty);

  const missingEvidence = [
    ...(decision.topicIds.includes("topic-load-testing") &&
    !relatedDocs.some((doc) => /rollout/i.test(doc.title))
      ? ["Fresh load-test attachment linked to the launch checklist"]
      : []),
    ...(decision.topicIds.includes("topic-pricing-exception")
      ? ["Signed pricing exception memo from Legal"]
      : []),
  ];

  const missingStakeholders = [
    ...(!relatedSources.some((source) => source.participants.includes("Priya Raman"))
      ? ["Priya Raman (Legal)"]
      : []),
    ...(!relatedSources.some((source) => source.participants.includes("Jordan Lee"))
      ? ["Jordan Lee (Support)"]
      : []),
  ];

  const explanation = [
    `Evidence coverage is ${percentage(evidenceCoverage)} because documentation is thin relative to how many launch topics this decision touches.`,
    `Stakeholder coverage is ${percentage(stakeholderCoverage)} across product, engineering, pricing, and support.`,
    `Blocker resolution is ${percentage(blockerResolution)} with unresolved launch and legal dependencies still open.`,
    `Owner clarity is ${percentage(ownerClarity)} because follow-up owners exist, but the final approver is not explicit.`,
    `Contradiction penalty is ${percentage(contradictionPenalty)} because the decision is still conditional rather than fully supported.`,
  ];

  return {
    decisionId: decision.id || `decision-${slugify(decision.text)}`,
    confidence,
    explanation,
    missingStakeholders,
    missingEvidence,
    blockers,
    recommendedAlternative:
      confidence < 0.65
        ? "Hold Friday as an internal readiness checkpoint and shift public launch to next Tuesday unless pricing approval and load-test evidence both clear."
        : undefined,
  };
}

export function simulateAllDecisions(
  decisions: Decision[],
  twin: TwinGraph,
  sources: NormalizedSource[],
  tasks: Task[]
) {
  return decisions.map((decision) =>
    simulateDecisionConfidence({ decision, twin, sources, tasks })
  );
}
