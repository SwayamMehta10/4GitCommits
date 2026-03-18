export type SourceKind = "email" | "meeting" | "calendar" | "doc" | "jira";
export type WorkspaceMode = "demo" | "live";
export type SourceProvider = "gmail" | "calendar" | "slack" | "jira" | "docs";
export type ConnectorStatus =
  | "disconnected"
  | "auth_required"
  | "connected"
  | "syncing"
  | "error";
export type SyncJobKind = "initial" | "delta" | "webhook" | "rerun";
export type SyncJobStatus = "queued" | "running" | "completed" | "failed";
export type RealtimeMode = "offline" | "sse" | "supabase";

export type TaskStatus = "open" | "in_progress" | "done" | "blocked";
export type DecisionStatus = "tentative" | "confirmed" | "blocked";
export type DocumentStatus = "draft" | "final" | "missing";
export type AgentRole = "intake" | "twin" | "decision" | "action";
export type AgentProvider = "openrouter" | "fallback";
export type AgentRunStatus = "running" | "completed" | "failed";
export type ActionType =
  | "slack_draft"
  | "jira_task"
  | "decision_memo"
  | "calendar_change"
  | "gmail_draft";
export type ActionStatus =
  | "proposed"
  | "approved"
  | "rejected"
  | "executed"
  | "failed";

export type RawEmailThread = {
  id: string;
  subject: string;
  participants: string[];
  occurredAt: string;
  tags: string[];
  body: string;
};

export type RawMeetingTranscript = {
  id: string;
  title: string;
  occurredAt: string;
  participants: string[];
  recurringKey: string;
  transcript: string;
};

export type RawCalendarEvent = {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  attendees: string[];
  recurringKey: string;
  agenda: string;
  notes?: string;
};

export type RawJiraIssue = {
  id: string;
  key: string;
  title: string;
  owner?: string;
  dueDate?: string;
  status: TaskStatus;
  topicHints: string[];
  description: string;
};

export type RawDocument = {
  id: string;
  title: string;
  owner?: string;
  updatedAt: string;
  status: Exclude<DocumentStatus, "missing">;
  topicHints: string[];
  excerpt: string;
};

export type DemoWorkspace = {
  id: string;
  name: string;
  story: string;
  emails: RawEmailThread[];
  meetings: RawMeetingTranscript[];
  calendar: RawCalendarEvent[];
  jira: RawJiraIssue[];
  docs: RawDocument[];
};

export type Person = {
  id: string;
  name: string;
  role?: string;
};

export type Topic = {
  id: string;
  label: string;
  ownerId?: string;
  sourceIds: string[];
};

export type NormalizedSource = {
  id: string;
  kind: SourceKind;
  title: string;
  occurredAt: string;
  participants: string[];
  content: string;
  excerpt: string;
  topicIds: string[];
  metadata: Record<string, string | number | boolean | string[] | undefined>;
};

export type NormalizedSourceEvent = {
  id: string;
  workspaceId: string;
  provider: SourceProvider;
  externalId: string;
  eventType: string;
  actorId?: string;
  sourceTimestamp: string;
  rawRef?: string;
  threadRef?: string;
  entityRefs?: string[];
  checksum?: string;
  payload: Record<string, unknown>;
};

export type ConnectorState = {
  workspaceId: string;
  provider: SourceProvider;
  status: ConnectorStatus;
  authMode: "mock" | "oauth";
  connectedAt?: string;
  lastSyncedAt?: string;
  cursor?: string;
  lastError?: string;
  sourceCount: number;
  label: string;
};

export type SyncJob = {
  id: string;
  workspaceId: string;
  provider: SourceProvider | "system";
  kind: SyncJobKind;
  status: SyncJobStatus;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  message: string;
};

export type SourceFreshness = {
  overallScore: number;
  providers: Array<{
    provider: SourceProvider;
    label: string;
    ageMinutes: number | null;
    status: "fresh" | "stale" | "offline";
  }>;
};

export type ChangeSummary = {
  headline: string;
  comparedAt?: string;
  newSourceCount: number;
  newRiskCount: number;
  resolvedRiskCount: number;
  newActionCount: number;
  highlights: string[];
};

export type Decision = {
  id: string;
  text: string;
  status: DecisionStatus;
  confidence: number;
  topicIds: string[];
  sourceIds: string[];
};

export type Task = {
  id: string;
  title: string;
  owner?: string;
  dueDate?: string;
  status: TaskStatus;
  confidence: number;
  sourceIds: string[];
  topicIds: string[];
};

export type ExtractedInsight = {
  sourceId: string;
  summary: string;
  decisions: Decision[];
  tasks: Task[];
  blockers: string[];
  openQuestions: string[];
  topics: string[];
  confidence: number;
};

export type Document = {
  id: string;
  title: string;
  topicIds: string[];
  owner?: string;
  status: DocumentStatus;
};

export type Risk = {
  id: string;
  title: string;
  severity: "medium" | "high";
  topicIds: string[];
  detail: string;
};

export type TwinEdge = {
  id: string;
  from: string;
  to: string;
  label: string;
};

export type TwinGraph = {
  people: Person[];
  topics: Topic[];
  decisions: Decision[];
  tasks: Task[];
  documents: Document[];
  risks: Risk[];
  sources: NormalizedSource[];
  connections: TwinEdge[];
};

export type MeetingAlert = {
  meetingId: string;
  score: number;
  verdict: "keep" | "shorten" | "merge" | "async" | "cancel";
  reasons: string[];
  suggestedAsyncMessage?: string;
};

export type MeetingRiskAlert = {
  meetingId: string;
  score: number;
  severity: "low" | "medium" | "high";
  reasons: string[];
  missingStakeholders: string[];
  missingArtifacts: string[];
  mitigation: string[];
  suggestedAction:
    | "keep"
    | "require_preread"
    | "add_stakeholder"
    | "split"
    | "cancel";
};

export type KnowledgeLeakAlert = {
  topicId: string;
  topic: string;
  score: number;
  sources: string[];
  missingArtifacts: string[];
  recommendedOwner?: string;
  recommendedDocTitle: string;
};

export type DecisionSignal = {
  decisionId: string;
  evidenceCoverage: number;
  stakeholderCoverage: number;
  blockerPressure: number;
  documentationCoverage: number;
  contradictionScore: number;
  freshnessScore: number;
  confidence: number;
};

export type DecisionSimulation = {
  decisionId: string;
  confidence: number;
  explanation: string[];
  missingStakeholders: string[];
  missingEvidence: string[];
  blockers: string[];
  recommendedAlternative?: string;
};

export type ActionProposal = {
  id: string;
  workspaceId: string;
  provider: "slack" | "jira" | "calendar" | "docs" | "gmail";
  type: ActionType;
  title: string;
  rationale: string[];
  previewPayload: Record<string, unknown>;
  executePayload: Record<string, unknown>;
  riskLevel: "low" | "medium" | "high";
  requiresHumanApproval: boolean;
  target: string;
  status: ActionStatus;
  sourceRefs: string[];
  providerResponse?: Record<string, unknown>;
  approvedBy?: string;
  approvedAt?: string;
  executedAt?: string;
};

export type ActionLogEntry = {
  id: string;
  workspaceId: string;
  actionId: string;
  provider: ActionProposal["provider"];
  status: Exclude<ActionStatus, "proposed" | "approved">;
  createdAt: string;
  message: string;
  providerResponse?: Record<string, unknown>;
};

export type AgentArtifactKind =
  | "summary"
  | "risk"
  | "decision"
  | "meeting"
  | "topic"
  | "action";

export type AgentArtifact = {
  id: string;
  label: string;
  kind: AgentArtifactKind;
  description: string;
  href?: string;
  relatedIds: string[];
};

export type AgentRun = {
  id: string;
  role: AgentRole;
  provider: AgentProvider;
  status: AgentRunStatus;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  headline: string;
  summary: string;
  notes: string[];
  artifacts: AgentArtifact[];
};

export type WeeklySummary = {
  headline: string;
  narrative: string;
  actionItemsCount: number;
  riskyDecisionsCount: number;
  redundantMeetingsCount: number;
  meetingRiskCount: number;
  undocumentedTopicsCount: number;
  activeRiskCount: number;
  agentMode: AgentProvider;
};

export type WorkspaceSnapshot = {
  workspaceId: string;
  workspaceName: string;
  workspaceMode: WorkspaceMode;
  story: string;
  loadedAt: string;
  normalizedSources: NormalizedSource[];
  sourceEvents: NormalizedSourceEvent[];
  connectorStates: ConnectorState[];
  syncJobs: SyncJob[];
  sourceFreshness: SourceFreshness;
  changeSummary: ChangeSummary;
  insights: ExtractedInsight[];
  decisions: Decision[];
  decisionSignals: DecisionSignal[];
  tasks: Task[];
  twin: TwinGraph;
  meetingAlerts: MeetingAlert[];
  meetingRiskAlerts: MeetingRiskAlert[];
  knowledgeLeaks: KnowledgeLeakAlert[];
  decisionSimulations: DecisionSimulation[];
  actionProposals: ActionProposal[];
  actionLog: ActionLogEntry[];
  agentRuns: AgentRun[];
  weeklySummary: WeeklySummary;
  docsCoverage: {
    mode: "full" | "limited";
    message: string;
  };
  realtimeMode: RealtimeMode;
  latestRunId?: string;
};
