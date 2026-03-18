import { buildActionProposals } from "@/lib/actions/proposals";
import { createAgentRuntime, type AgentRuntime } from "@/lib/ai/runtime";
import { getDemoWorkspace, getTopicLabel } from "@/lib/demo/load-demo";
import { extractWorkspaceInsights, normalizeWorkspace } from "@/lib/orchestrator/intake";
import { buildDecisionSignals } from "@/lib/scoring/decision-signals";
import { simulateAllDecisions } from "@/lib/scoring/decision-confidence";
import { scoreKnowledgeLeaks } from "@/lib/scoring/knowledge-leak";
import { scoreMeetingRisk } from "@/lib/scoring/meeting-risk";
import { scoreMeetingRedundancy } from "@/lib/scoring/meeting-redundancy";
import { buildTwinGraph } from "@/lib/twin/build-twin";
import type {
  ActionLogEntry,
  AgentArtifact,
  AgentRole,
  AgentRun,
  ChangeSummary,
  ConnectorState,
  DemoWorkspace,
  NormalizedSourceEvent,
  RealtimeMode,
  Risk,
  SourceFreshness,
  SyncJob,
  WorkspaceMode,
  WorkspaceSnapshot,
} from "@/types/domain";

type SnapshotCore = Omit<WorkspaceSnapshot, "agentRuns" | "weeklySummary">;

type BuildSnapshotInput = {
  workspace: DemoWorkspace;
  workspaceMode: WorkspaceMode;
  sourceEvents?: NormalizedSourceEvent[];
  connectorStates?: ConnectorState[];
  syncJobs?: SyncJob[];
  sourceFreshness?: SourceFreshness;
  changeSummary?: ChangeSummary;
  actionLog?: ActionLogEntry[];
  docsCoverage?: WorkspaceSnapshot["docsCoverage"];
  realtimeMode?: RealtimeMode;
  latestRunId?: string;
};

function createAgentRunId(role: AgentRole) {
  return `agent-${role}-${Date.now()}`;
}

function createEmptyChangeSummary(): ChangeSummary {
  return {
    headline: "No live delta has been recorded yet.",
    newSourceCount: 0,
    newRiskCount: 0,
    resolvedRiskCount: 0,
    newActionCount: 0,
    highlights: ["Load the workspace or connect a live provider to generate a change summary."],
  };
}

function createEmptySourceFreshness(): SourceFreshness {
  return {
    overallScore: 0,
    providers: [],
  };
}

function buildRiskNodes(snapshot: SnapshotCore): Risk[] {
  const meetingRisks: Risk[] = snapshot.meetingAlerts
    .filter((alert) => alert.verdict !== "keep")
    .map((alert) => ({
      id: `risk-${alert.meetingId}`,
      title: "Recurring meeting is creating coordination drag",
      severity: alert.score >= 80 ? "high" : "medium",
      topicIds: ["topic-launch-readiness"],
      detail: alert.reasons[0] ?? "Recurring sync can move async.",
    }));

  const underpreparedMeetings: Risk[] = snapshot.meetingRiskAlerts
    .filter((alert) => alert.severity !== "low")
    .map((alert) => ({
      id: `risk-meeting-${alert.meetingId}`,
      title: "Upcoming meeting is underprepared",
      severity: alert.severity === "high" ? "high" : "medium",
      topicIds: ["topic-launch-readiness"],
      detail:
        alert.reasons[0] ??
        "The meeting is missing the right stakeholders or pre-read artifacts.",
    }));

  const leakRisks: Risk[] = snapshot.knowledgeLeaks.map((leak) => ({
    id: `risk-${leak.topicId}`,
    title: `${leak.topic} is turning into tribal knowledge`,
    severity: leak.score >= 80 ? "high" : "medium",
    topicIds: [leak.topicId],
    detail: `Missing artifacts: ${leak.missingArtifacts.join(", ")}.`,
  }));

  const decisionRisks: Risk[] = snapshot.decisionSimulations
    .filter((simulation) => simulation.confidence < 0.65)
    .map((simulation) => ({
      id: `risk-${simulation.decisionId}`,
      title: "Decision confidence is below launch threshold",
      severity: "high",
      topicIds: ["topic-launch-readiness"],
      detail:
        simulation.recommendedAlternative ?? simulation.blockers[0] ?? "Missing evidence.",
    }));

  return [...meetingRisks, ...underpreparedMeetings, ...leakRisks, ...decisionRisks];
}

function buildArtifacts(
  items: Array<{
    id: string;
    label: string;
    kind: AgentArtifact["kind"];
    description: string;
    href?: string;
    relatedIds?: string[];
  }>
): AgentArtifact[] {
  return items.map((item) => ({
    id: item.id,
    label: item.label,
    kind: item.kind,
    description: item.description,
    href: item.href,
    relatedIds: item.relatedIds ?? [item.id],
  }));
}

function buildFallbackNarratives(snapshot: SnapshotCore) {
  const topMeeting = snapshot.meetingAlerts[0];
  const topMeetingRisk = snapshot.meetingRiskAlerts[0];
  const topLeak = snapshot.knowledgeLeaks[0];
  const riskyDecision = [...snapshot.decisionSimulations].sort(
    (left, right) => left.confidence - right.confidence
  )[0];

  return {
    intake: {
      headline:
        snapshot.workspaceMode === "live"
          ? "Intake Agent normalized live connector evidence"
          : "Intake Agent mapped the launch week",
      summary:
        snapshot.workspaceMode === "live"
          ? "Live Gmail, Calendar, Slack, and Jira events were normalized into a single operating memory."
          : "Emails, meetings, calendar events, Jira issues, and docs were normalized into a single commitment map.",
      notes: [
        `${snapshot.normalizedSources.length} sources were normalized across the current workspace.`,
        `${snapshot.tasks.length} deduplicated tasks and ${snapshot.decisions.length} decisions were extracted.`,
        "Confidence increases when the same commitment appears across sources.",
      ],
      artifacts: buildArtifacts([
        {
          id: snapshot.decisions[0]?.id ?? "intake-decision",
          label: "Primary launch decision",
          kind: "decision",
          description: snapshot.decisions[0]?.text ?? "Launch target decision extracted.",
          href: snapshot.decisions[0] ? `/decisions/${snapshot.decisions[0].id}` : undefined,
          relatedIds: snapshot.decisions[0] ? [snapshot.decisions[0].id] : [],
        },
        {
          id: snapshot.tasks[0]?.id ?? "intake-task",
          label: "Strongest shared task",
          kind: "summary",
          description: snapshot.tasks[0]?.title ?? "Action item extracted from multiple sources.",
          relatedIds: snapshot.tasks[0] ? [snapshot.tasks[0].id] : [],
        },
      ]),
    },
    twin: {
      headline: "Twin Agent found the coordination gaps around launch readiness",
      summary:
        "The digital twin links launch readiness, pricing exception work, and support readiness into one operational graph.",
      notes: [
        `${snapshot.twin.topics.length} active topics are linked to ${snapshot.twin.people.length} people.`,
        topMeetingRisk
          ? `${topMeetingRisk.meetingId} is flagged as ${topMeetingRisk.severity} risk because the room is underprepared.`
          : "No underprepared meeting detected.",
        topLeak
          ? `${topLeak.topic} appears across ${topLeak.sources.length} sources without a canonical doc.`
          : snapshot.docsCoverage.message,
        "Risk nodes highlight where the week can stall before the demo reaches execution.",
      ],
      artifacts: buildArtifacts([
        {
          id: topLeak?.topicId ?? "twin-topic",
          label: topLeak?.topic ?? "Most connected topic",
          kind: "topic",
          description: topLeak
            ? `Undocumented topic with score ${topLeak.score}.`
            : "Primary topic cluster in the workspace graph.",
          href: "/twin",
          relatedIds: topLeak ? [topLeak.topicId] : [],
        },
        {
          id: snapshot.twin.risks[0]?.id ?? "twin-risk",
          label: "Visible risk node",
          kind: "risk",
          description:
            snapshot.twin.risks[0]?.detail ?? "No risk node available for the current workspace.",
          href: "/twin",
          relatedIds: snapshot.twin.risks[0] ? [snapshot.twin.risks[0].id] : [],
        },
      ]),
    },
    decision: {
      headline: "Decision Agent sees launch confidence below safe release range",
      summary:
        "The launch target is still weak because missing legal evidence and incomplete testing pull down confidence.",
      notes: [
        topMeeting
          ? `Top meeting overload signal scores ${topMeeting.score}/100.`
          : "No meeting overload signal detected.",
        topMeetingRisk
          ? `Top meeting risk scores ${topMeetingRisk.score}/100 because required people or artifacts are missing.`
          : "No meeting risk alert found.",
        riskyDecision
          ? `Lowest-confidence decision sits at ${Math.round(riskyDecision.confidence * 100)}%.`
          : "No risky decision found.",
        "Decision confidence uses evidence, stakeholders, blockers, owner clarity, and contradiction penalty.",
      ],
      artifacts: buildArtifacts([
        {
          id: riskyDecision?.decisionId ?? "decision-risk",
          label: "Decision simulation",
          kind: "decision",
          description: riskyDecision?.recommendedAlternative ?? "Low-confidence launch decision.",
          href: riskyDecision ? `/decisions/${riskyDecision.decisionId}` : undefined,
          relatedIds: riskyDecision ? [riskyDecision.decisionId] : [],
        },
        {
          id: topMeetingRisk?.meetingId ?? topMeeting?.meetingId ?? "decision-meeting",
          label: topMeetingRisk ? "Meeting risk alert" : "Meeting overload alert",
          kind: "meeting",
          description:
            topMeetingRisk?.reasons[0] ??
            topMeeting?.reasons[0] ??
            "No specific meeting alert available yet.",
          href: "/",
          relatedIds: topMeetingRisk
            ? [topMeetingRisk.meetingId]
            : topMeeting
              ? [topMeeting.meetingId]
              : [],
        },
      ]),
    },
    action: {
      headline: "Action Agent prepared provider-aware next moves",
      summary:
        "Actions focus on cutting coordination drag first: replace redundant syncs, create missing documentation, and capture the risky launch decision in writing.",
      notes: [
        `${snapshot.actionProposals.length} proposals are queued for approval.`,
        topMeetingRisk
          ? "The queue now includes meeting-quality mitigation before risky reviews happen."
          : "The queue is focused on low-risk automation and coordination cleanup.",
        snapshot.workspaceMode === "live"
          ? "Slack and Jira executions are real-provider ready once credentials are available."
          : "All execution paths are preview-first and stay mocked in demo mode.",
        "The top actions directly target the highest-risk knowledge and meeting gaps.",
      ],
      artifacts: buildArtifacts(
        snapshot.actionProposals.slice(0, 2).map((proposal) => ({
          id: proposal.id,
          label: proposal.title,
          kind: "action",
          description: proposal.rationale[0] ?? "Human approval required.",
          href: "/actions",
          relatedIds: [proposal.id],
        }))
      ),
    },
  };
}

function buildWeeklySummary(snapshot: SnapshotCore & { agentRuns: AgentRun[] }) {
  const lowConfidenceDecision = [...snapshot.decisionSimulations].sort(
    (left, right) => left.confidence - right.confidence
  )[0];
  const topMeetingRisk = snapshot.meetingRiskAlerts[0];

  return {
    headline:
      snapshot.workspaceMode === "live"
        ? "Live coordination debt is building faster than decision confidence."
        : "Coordination debt is building faster than launch confidence.",
    narrative: `The team is still pushing toward Friday, but pricing exception knowledge remains undocumented and at least one upcoming meeting is underprepared.${
      lowConfidenceDecision
        ? ` Launch confidence is ${Math.round(lowConfidenceDecision.confidence * 100)}%.`
        : ""
    }${
      topMeetingRisk ? ` Top meeting risk is ${topMeetingRisk.score}/100.` : ""
    }`,
    actionItemsCount: snapshot.tasks.filter((task) => task.status !== "done").length,
    riskyDecisionsCount: snapshot.decisionSimulations.filter(
      (simulation) => simulation.confidence < 0.65
    ).length,
    redundantMeetingsCount: snapshot.meetingAlerts.filter(
      (alert) => alert.verdict !== "keep"
    ).length,
    meetingRiskCount: snapshot.meetingRiskAlerts.filter(
      (alert) => alert.severity !== "low"
    ).length,
    undocumentedTopicsCount: snapshot.knowledgeLeaks.length,
    activeRiskCount: snapshot.twin.risks.length,
    agentMode: snapshot.agentRuns[0]?.provider ?? "fallback",
  };
}

async function runNarrativeAgent(
  runtime: AgentRuntime,
  role: AgentRole,
  payload: unknown,
  fallback: ReturnType<typeof buildFallbackNarratives>[AgentRole]
) {
  const startedAt = new Date().toISOString();
  const started = Date.now();
  const result = await runtime.runAgent({
    role,
    payload,
    fallback: () => fallback,
  });
  const completedAt = new Date().toISOString();

  return {
    id: createAgentRunId(role),
    role,
    provider: result.provider,
    status: "completed" as const,
    startedAt,
    completedAt,
    durationMs: Date.now() - started,
    headline: result.narrative.headline,
    summary: result.narrative.summary,
    notes: [...fallback.notes, ...result.runtimeNotes].slice(0, 4),
    artifacts: result.narrative.artifacts,
  };
}

export async function buildChiefOfStaffSnapshot(
  {
    workspace,
    workspaceMode,
    sourceEvents = [],
    connectorStates = [],
    syncJobs = [],
    sourceFreshness = createEmptySourceFreshness(),
    changeSummary = createEmptyChangeSummary(),
    actionLog = [],
    docsCoverage = {
      mode: workspaceMode === "demo" ? "full" : "limited",
      message:
        workspaceMode === "demo"
          ? "Demo docs are loaded from the seeded workspace."
          : "Docs connector is not connected yet, so documentation coverage is limited to live source mentions.",
    },
    realtimeMode = workspaceMode === "live" ? "sse" : "offline",
    latestRunId,
  }: BuildSnapshotInput,
  runtime: AgentRuntime = createAgentRuntime()
): Promise<WorkspaceSnapshot> {
  const normalizedSources = normalizeWorkspace(workspace);
  const { insights, tasks, decisions } = extractWorkspaceInsights(normalizedSources);
  const baseTwin = buildTwinGraph({
    workspace,
    normalizedSources,
    tasks,
    decisions,
  });
  const meetingAlerts = scoreMeetingRedundancy(normalizedSources, insights);
  const decisionSimulations = simulateAllDecisions(
    decisions,
    baseTwin,
    normalizedSources,
    tasks
  );
  const decisionSignals = buildDecisionSignals(
    decisions,
    decisionSimulations,
    baseTwin,
    normalizedSources,
    tasks
  );
  const meetingRiskAlerts = scoreMeetingRisk(
    normalizedSources,
    tasks,
    baseTwin.documents,
    decisionSimulations
  );
  const knowledgeLeaks = scoreKnowledgeLeaks(baseTwin, normalizedSources, tasks, decisions);
  const actionProposals = buildActionProposals({
    workspaceId: workspace.id,
    meetingAlerts,
    meetingRiskAlerts,
    knowledgeLeaks,
    decisionSimulations,
  });

  const baseSnapshot: SnapshotCore = {
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    workspaceMode,
    story: workspace.story,
    loadedAt: new Date().toISOString(),
    normalizedSources,
    sourceEvents,
    connectorStates,
    syncJobs,
    sourceFreshness,
    changeSummary,
    insights,
    decisions,
    decisionSignals,
    tasks,
    twin: baseTwin,
    meetingAlerts,
    meetingRiskAlerts,
    knowledgeLeaks,
    decisionSimulations,
    actionProposals,
    actionLog,
    docsCoverage,
    realtimeMode,
    latestRunId,
  };

  const twin = {
    ...baseTwin,
    risks: buildRiskNodes(baseSnapshot),
  };

  const snapshotWithoutAgents: SnapshotCore = {
    ...baseSnapshot,
    twin,
  };

  const fallbacks = buildFallbackNarratives(snapshotWithoutAgents);

  const intakeRun = await runNarrativeAgent(
    runtime,
    "intake",
    {
      workspace: {
        name: workspace.name,
        story: workspace.story,
      },
      sources: normalizedSources,
      insights,
    },
    fallbacks.intake
  );

  const [twinRun, decisionRun] = await Promise.all([
    runNarrativeAgent(
      runtime,
      "twin",
      {
        topics: twin.topics.map((topic) => ({
          id: topic.id,
          label: getTopicLabel(topic.id),
          sources: topic.sourceIds,
        })),
        risks: twin.risks,
        documents: twin.documents,
      },
      fallbacks.twin
    ),
    runNarrativeAgent(
      runtime,
      "decision",
      {
        meetingAlerts,
        meetingRiskAlerts,
        knowledgeLeaks,
        decisionSimulations,
        decisionSignals,
      },
      fallbacks.decision
    ),
  ]);

  const actionRun = await runNarrativeAgent(
    runtime,
    "action",
    {
      proposals: actionProposals,
      approvalsRequired: true,
      mockedExecution: workspaceMode === "demo",
    },
    fallbacks.action
  );

  const agentRuns = [intakeRun, twinRun, decisionRun, actionRun];

  return {
    ...snapshotWithoutAgents,
    agentRuns,
    weeklySummary: buildWeeklySummary({
      ...snapshotWithoutAgents,
      agentRuns,
    }),
  };
}

export async function runChiefOfStaffSwarm(
  runtime: AgentRuntime = createAgentRuntime()
): Promise<WorkspaceSnapshot> {
  return buildChiefOfStaffSnapshot(
    {
      workspace: getDemoWorkspace(),
      workspaceMode: "demo",
      docsCoverage: {
        mode: "full",
        message: "Demo documentation coverage is backed by seeded launch-week docs.",
      },
    },
    runtime
  );
}
