import { getTopicLabel } from "@/lib/demo/load-demo";
import { clampPercentage, unique } from "@/lib/utils/text";
import type {
  Decision,
  KnowledgeLeakAlert,
  NormalizedSource,
  Task,
  TwinGraph,
} from "@/types/domain";

export function scoreKnowledgeLeaks(
  twin: TwinGraph,
  sources: NormalizedSource[],
  tasks: Task[],
  decisions: Decision[]
): KnowledgeLeakAlert[] {
  return twin.topics.reduce<KnowledgeLeakAlert[]>((alerts, topic) => {
      const topicSources = sources.filter((source) => source.topicIds.includes(topic.id));
      const sourceTypes = unique(topicSources.map((source) => source.kind));
      const documentCount = twin.documents.filter((doc) => doc.topicIds.includes(topic.id)).length;
      const topicTasks = tasks.filter((task) => task.topicIds.includes(topic.id));
      const topicDecisions = decisions.filter((decision) =>
        decision.topicIds.includes(topic.id)
      );
      const potentialOwners = unique(
        topicTasks.flatMap((task) => (task.owner ? [task.owner] : []))
      );

      const qualifies =
        topicSources.length >= 3 &&
        sourceTypes.length >= 2 &&
        documentCount === 0 &&
        (topicTasks.length > 0 || topicDecisions.length > 0);

      if (!qualifies) {
        return alerts;
      }

      let score = 35;
      score += Math.min(25, (topicSources.length - 3) * 10);
      score += sourceTypes.length >= 2 ? 15 : 0;
      score += topicTasks.length + topicDecisions.length > 1 ? 15 : 10;
      score += potentialOwners.length === 0 ? 10 : 0;

      alerts.push({
        topicId: topic.id,
        topic: getTopicLabel(topic.id),
        score: clampPercentage(score),
        sources: topicSources.map((source) => source.id),
        missingArtifacts:
          topic.id === "topic-pricing-exception"
            ? ["Pricing exception memo", "Approval owner", "Canonical policy link"]
            : ["Canonical memo", "Named owner"],
        recommendedOwner:
          potentialOwners[0] ??
          (topic.id === "topic-pricing-exception" ? "Maya Patel" : undefined),
        recommendedDocTitle:
          topic.id === "topic-pricing-exception"
            ? "Pricing exception decision memo"
            : `${getTopicLabel(topic.id)} decision memo`,
      });

      return alerts;
    }, []).sort((left, right) => right.score - left.score);
}
