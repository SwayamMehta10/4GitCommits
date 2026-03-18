import { slugify } from "@/lib/utils/text";
import type {
  ActionProposal,
  DecisionSimulation,
  KnowledgeLeakAlert,
  MeetingAlert,
  MeetingRiskAlert,
} from "@/types/domain";

type BuildActionInput = {
  workspaceId: string;
  meetingAlerts: MeetingAlert[];
  meetingRiskAlerts: MeetingRiskAlert[];
  knowledgeLeaks: KnowledgeLeakAlert[];
  decisionSimulations: DecisionSimulation[];
};

export function buildActionProposals({
  workspaceId,
  meetingAlerts,
  meetingRiskAlerts,
  knowledgeLeaks,
  decisionSimulations,
}: BuildActionInput): ActionProposal[] {
  const actions: ActionProposal[] = [];
  const redundantMeeting = meetingAlerts.find((alert) => alert.verdict !== "keep");
  const riskyMeeting = meetingRiskAlerts.find((alert) => alert.severity !== "low");
  const topLeak = knowledgeLeaks[0];
  const riskyDecision = [...decisionSimulations].sort(
    (left, right) => left.confidence - right.confidence
  )[0];

  if (redundantMeeting) {
    actions.push({
      id: "action-slack-launch-sync",
      workspaceId,
      provider: "slack",
      type: "slack_draft",
      title: "Draft async launch update to replace Friday sync",
      previewPayload: {
        channel: "#launch-ops",
        message:
          redundantMeeting.suggestedAsyncMessage ??
          "Async launch update: pricing exception and load testing are still pending. Reply only if blockers changed.",
      },
      executePayload: {
        channel: "#launch-ops",
        text:
          redundantMeeting.suggestedAsyncMessage ??
          "Async launch update: pricing exception and load testing are still pending. Reply only if blockers changed.",
      },
      rationale: redundantMeeting.reasons,
      riskLevel: "low",
      requiresHumanApproval: true,
      target: "#launch-ops",
      status: "proposed",
      sourceRefs: [redundantMeeting.meetingId],
    });

    actions.push({
      id: "action-calendar-launch-sync",
      workspaceId,
      provider: "calendar",
      type: "calendar_change",
      title: "Suggest shortening or cancelling Friday Launch Sync",
      previewPayload: {
        meetingId: redundantMeeting.meetingId,
        verdict: redundantMeeting.verdict,
      },
      executePayload: {
        meetingId: redundantMeeting.meetingId,
        action: redundantMeeting.verdict,
      },
      rationale: redundantMeeting.reasons,
      riskLevel: "medium",
      requiresHumanApproval: true,
      target: redundantMeeting.meetingId,
      status: "proposed",
      sourceRefs: [redundantMeeting.meetingId],
    });
  }

  if (riskyMeeting) {
    actions.push({
      id: "action-calendar-meeting-risk",
      workspaceId,
      provider: "calendar",
      type: "calendar_change",
      title: "Mitigate meeting risk before launch review",
      previewPayload: {
        meetingId: riskyMeeting.meetingId,
        suggestedAction: riskyMeeting.suggestedAction,
        addStakeholders: riskyMeeting.missingStakeholders,
        attachArtifacts: riskyMeeting.missingArtifacts,
      },
      executePayload: {
        meetingId: riskyMeeting.meetingId,
        suggestedAction: riskyMeeting.suggestedAction,
        addStakeholders: riskyMeeting.missingStakeholders,
        attachArtifacts: riskyMeeting.missingArtifacts,
      },
      rationale: [
        ...riskyMeeting.reasons,
        ...riskyMeeting.mitigation,
      ].slice(0, 4),
      riskLevel: "medium",
      requiresHumanApproval: true,
      target: riskyMeeting.meetingId,
      status: "proposed",
      sourceRefs: [riskyMeeting.meetingId],
    });
  }

  if (topLeak) {
    actions.push({
      id: "action-jira-pricing-memo",
      workspaceId,
      provider: "jira",
      type: "jira_task",
      title: "Create Jira task for pricing exception memo",
      previewPayload: {
        issueType: "Task",
        summary: topLeak.recommendedDocTitle,
        owner: topLeak.recommendedOwner,
        description:
          "Document the pricing exception policy, decision owner, legal approval path, and launch impact.",
      },
      executePayload: {
        issueType: "Task",
        summary: topLeak.recommendedDocTitle,
        owner: topLeak.recommendedOwner,
        description:
          "Document the pricing exception policy, decision owner, legal approval path, and launch impact.",
      },
      rationale: [
        `${topLeak.topic} is showing up in multiple sources without a canonical document.`,
        ...topLeak.missingArtifacts.map((artifact) => `Missing artifact: ${artifact}.`),
      ],
      riskLevel: "low",
      requiresHumanApproval: true,
      target: "Jira Task",
      status: "proposed",
      sourceRefs: topLeak.sources,
    });
  }

  if (riskyDecision) {
    actions.push({
      id: `action-decision-memo-${slugify(riskyDecision.decisionId)}`,
      workspaceId,
      provider: "docs",
      type: "decision_memo",
      title: "Generate launch decision memo",
      previewPayload: {
        markdown: [
          "# Launch decision memo",
          "",
          `Decision: ${riskyDecision.decisionId}`,
          "",
          "## Confidence",
          `${Math.round(riskyDecision.confidence * 100)}%`,
          "",
          "## Missing evidence",
          ...riskyDecision.missingEvidence.map((item) => `- ${item}`),
          "",
          "## Blockers",
          ...riskyDecision.blockers.map((item) => `- ${item}`),
        ].join("\n"),
      },
      executePayload: {
        markdown: [
          "# Launch decision memo",
          "",
          `Decision: ${riskyDecision.decisionId}`,
          "",
          "## Confidence",
          `${Math.round(riskyDecision.confidence * 100)}%`,
        ].join("\n"),
      },
      rationale: [
        "The primary launch decision is still low-to-medium confidence.",
        ...(riskyDecision.recommendedAlternative
          ? [riskyDecision.recommendedAlternative]
          : []),
      ],
      riskLevel: "medium",
      requiresHumanApproval: true,
      target: "Decision memo",
      status: "proposed",
      sourceRefs: [riskyDecision.decisionId],
    });
  }

  return actions;
}
