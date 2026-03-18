import { clampPercentage, unique } from "@/lib/utils/text";
import type {
  DecisionSimulation,
  Document,
  MeetingRiskAlert,
  NormalizedSource,
  Task,
} from "@/types/domain";

const LAUNCH_DATE = new Date("2026-03-14T00:00:00.000Z").getTime();

function hoursUntilLaunch(occurredAt: string) {
  return (LAUNCH_DATE - new Date(occurredAt).getTime()) / (1000 * 60 * 60);
}

function getTopicDocuments(documents: Document[], topicIds: string[]) {
  return documents.filter((document) =>
    document.topicIds.some((topicId) => topicIds.includes(topicId))
  );
}

function getTopicTasks(tasks: Task[], topicIds: string[]) {
  return tasks.filter((task) => task.topicIds.some((topicId) => topicIds.includes(topicId)));
}

export function scoreMeetingRisk(
  sources: NormalizedSource[],
  tasks: Task[],
  documents: Document[],
  decisionSimulations: DecisionSimulation[]
): MeetingRiskAlert[] {
  const calendarSources = sources.filter((source) => source.kind === "calendar");

  return calendarSources
    .map((event) => {
      const relatedSources = sources.filter(
        (source) =>
          source.id === event.id ||
          source.topicIds.some((topicId) => event.topicIds.includes(topicId))
      );
      const relatedTasks = getTopicTasks(tasks, event.topicIds);
      const relatedDocuments = getTopicDocuments(documents, event.topicIds);
      const relatedDecision = decisionSimulations.find((simulation) =>
        /launch.*friday|friday.*launch/i.test(simulation.decisionId)
      );
      const hoursBeforeLaunch = hoursUntilLaunch(event.occurredAt);
      const blockers = unique(
        relatedSources.flatMap((source) =>
          source.content
            .split("\n")
            .filter((line) => line.startsWith("Blocker:"))
            .map((line) => line.replace("Blocker:", "").trim())
        )
      );

      const missingStakeholders: string[] = [];
      const missingArtifacts: string[] = [];
      const reasons: string[] = [];
      const mitigation: string[] = [];
      let score = 0;

      const needsLegal =
        event.topicIds.includes("topic-pricing-exception") ||
        event.topicIds.includes("topic-legal-signoff") ||
        (event.topicIds.includes("topic-launch-readiness") &&
          blockers.some((blocker) => /legal|pricing/i.test(blocker)));
      if (needsLegal && !event.participants.includes("Priya Raman")) {
        missingStakeholders.push("Priya Raman (Legal)");
        reasons.push("Legal is missing even though pricing and sign-off risk are still open.");
        mitigation.push("Add Priya Raman or collect legal sign-off asynchronously before the meeting.");
        score += 24;
      }

      const needsSupport =
        event.topicIds.includes("topic-support-coverage") ||
        (event.topicIds.includes("topic-launch-readiness") && /rollback|customer/i.test(event.content));
      if (needsSupport && !event.participants.includes("Jordan Lee")) {
        missingStakeholders.push("Jordan Lee (Support)");
        reasons.push("Support coverage is in scope, but the support lead is not in the room.");
        mitigation.push("Invite Jordan Lee before discussing rollout or rollback coverage.");
        score += 18;
      }

      const pricingDocMissing =
        event.topicIds.includes("topic-pricing-exception") &&
        !relatedDocuments.some((document) => /pricing/i.test(document.title));
      if (pricingDocMissing) {
        missingArtifacts.push("Pricing exception memo");
        reasons.push("The meeting references pricing exception work without a canonical memo.");
        mitigation.push("Attach the pricing exception memo as a pre-read before holding the meeting.");
        score += 22;
      }

      const loadTestDocMissing =
        event.topicIds.includes("topic-load-testing") &&
        !relatedDocuments.some((document) => /load|rollout/i.test(document.title));
      if (loadTestDocMissing) {
        missingArtifacts.push("Load-test readout");
        reasons.push("Load testing is on the agenda, but no fresh readout is linked.");
        mitigation.push("Require a load-test readout in the calendar description before the meeting starts.");
        score += 18;
      }

      if (hoursBeforeLaunch <= 48 && blockers.length > 0) {
        reasons.push("This meeting happens inside the final 48 hours while launch blockers remain open.");
        mitigation.push("Convert open blockers into named owners before the meeting starts.");
        score += 18;
      }

      if (relatedTasks.some((task) => task.status === "blocked")) {
        reasons.push("Blocked tasks tied to this agenda have not been resolved yet.");
        mitigation.push("Use the meeting only for decision-making once blocked tasks have explicit next steps.");
        score += 14;
      }

      if (relatedDecision && relatedDecision.confidence < 0.65) {
        reasons.push("The underlying launch decision is still below the confidence threshold.");
        mitigation.push("Attach the decision memo and safer fallback path as a required pre-read.");
        score += 12;
      }

      if (/status update|fyi|recap/i.test(event.content) && missingArtifacts.length > 0) {
        reasons.push("The agenda is still status-heavy despite missing decision material.");
        mitigation.push("Move status updates async and reserve the meeting for unresolved choices only.");
        score += 10;
      }

      const finalScore = clampPercentage(score);
      const severity =
        finalScore >= 75 ? "high" : finalScore >= 50 ? "medium" : "low";
      const suggestedAction =
        finalScore >= 85 && /status update|fyi|recap/i.test(event.content)
          ? "cancel"
          : missingStakeholders.length > 0
            ? "add_stakeholder"
            : missingArtifacts.length > 0
              ? "require_preread"
              : finalScore >= 55 && event.topicIds.length >= 3
                ? "split"
                : "keep";

      return {
        meetingId: event.id,
        score: finalScore,
        severity,
        reasons: unique(reasons),
        missingStakeholders: unique(missingStakeholders),
        missingArtifacts: unique(missingArtifacts),
        mitigation: unique(mitigation),
        suggestedAction,
      } satisfies MeetingRiskAlert;
    })
    .filter((alert) => alert.score >= 35)
    .sort((left, right) => right.score - left.score);
}
