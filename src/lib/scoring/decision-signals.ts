import { clamp } from "@/lib/utils/text";
import type {
  Decision,
  DecisionSignal,
  DecisionSimulation,
  NormalizedSource,
  Task,
  TwinGraph,
} from "@/types/domain";

function getRelatedSources(
  decision: Decision,
  twin: TwinGraph,
  sources: NormalizedSource[]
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

export function buildDecisionSignals(
  decisions: Decision[],
  simulations: DecisionSimulation[],
  twin: TwinGraph,
  sources: NormalizedSource[],
  tasks: Task[]
): DecisionSignal[] {
  return decisions.map((decision) => {
    const relatedSources = getRelatedSources(decision, twin, sources);
    const relatedTasks = tasks.filter((task) =>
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
    const latestSource = [...relatedSources].sort(
      (left, right) =>
        new Date(right.occurredAt).getTime() - new Date(left.occurredAt).getTime()
    )[0];
    const freshnessHours = latestSource
      ? Math.max(
          0,
          (Date.now() - new Date(latestSource.occurredAt).getTime()) / (1000 * 60 * 60)
        )
      : 96;
    const simulation = simulations.find((item) => item.decisionId === decision.id);

    const evidenceCoverage = clamp(
      (relatedSources.length * 0.18 + relatedDocs.length * 0.28) /
        Math.max(2, decision.topicIds.length + 1)
    );
    const stakeholderCoverage = clamp(
      new Set(relatedSources.flatMap((source) => source.participants)).size / 6
    );
    const documentationCoverage = clamp(
      relatedDocs.length / Math.max(1, decision.topicIds.length)
    );
    const blockerPressure = clamp(
      blockers.length === 0 ? 0.08 : blockers.length / Math.max(2, relatedTasks.length + 1)
    );
    const contradictionScore = clamp(
      decision.status === "confirmed"
        ? 0.18
        : decision.status === "tentative"
          ? 0.58
          : 0.84
    );
    const freshnessScore = clamp(1 - freshnessHours / 96);

    return {
      decisionId: decision.id,
      evidenceCoverage,
      stakeholderCoverage,
      blockerPressure,
      documentationCoverage,
      contradictionScore,
      freshnessScore,
      confidence: simulation?.confidence ?? clamp(
        evidenceCoverage * 0.3 +
          stakeholderCoverage * 0.25 +
          documentationCoverage * 0.15 +
          freshnessScore * 0.15 +
          (1 - contradictionScore) * 0.1 +
          (1 - blockerPressure) * 0.05
      ),
    } satisfies DecisionSignal;
  });
}
