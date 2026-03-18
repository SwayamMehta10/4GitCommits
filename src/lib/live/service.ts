import { z } from "zod";
import { buildChangeSummary, buildSourceFreshness } from "@/lib/live/analytics";
import { saveAgentStream } from "@/lib/live/agent-stream";
import { CONNECTORS } from "@/lib/live/connectors";
import {
  CONNECTOR_LABELS,
  LIVE_CONNECTOR_PROVIDERS,
} from "@/lib/live/constants";
import { seedSlackMockMessages } from "@/lib/live/slack";
import {
  createLiveWorkspace,
  getLiveWorkspaceRecord,
  mutateLiveWorkspace,
  saveLiveWorkspaceRecord,
  type LiveWorkspaceRecord,
} from "@/lib/live/repository";
import { rebuildWorkspaceFromEvents } from "@/lib/live/rebuild-workspace";
import { buildChiefOfStaffSnapshot } from "@/lib/orchestrator/swarm";
import type {
  ActionLogEntry,
  ActionProposal,
  SourceProvider,
  SyncJob,
  WorkspaceSnapshot,
} from "@/types/domain";

type LiveProvider = keyof typeof CONNECTORS;

const syncRequestSchema = z.object({
  workspaceId: z.string(),
  providers: z
    .array(z.enum(["gmail", "calendar", "slack", "jira"]))
    .optional(),
});

function createSyncJob(
  workspaceId: string,
  provider: SourceProvider | "system",
  kind: SyncJob["kind"],
  status: SyncJob["status"],
  message: string
): SyncJob {
  return {
    id: `${provider}-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    provider,
    kind,
    status,
    createdAt: new Date().toISOString(),
    completedAt: status === "completed" ? new Date().toISOString() : undefined,
    message,
  };
}

function mergeEvents(record: LiveWorkspaceRecord, incomingEvents: LiveWorkspaceRecord["sourceEvents"]) {
  const merged = new Map(
    record.sourceEvents.map((event) => [
      `${event.provider}:${event.externalId}:${event.eventType}`,
      event,
    ])
  );

  for (const event of incomingEvents) {
    merged.set(`${event.provider}:${event.externalId}:${event.eventType}`, event);
  }

  return [...merged.values()].sort(
    (left, right) =>
      new Date(left.sourceTimestamp).getTime() - new Date(right.sourceTimestamp).getTime()
  );
}

function createRunId(workspaceId: string) {
  return `run-${workspaceId}-${Date.now()}`;
}

async function rebuildSnapshot(record: LiveWorkspaceRecord) {
  const workspace = rebuildWorkspaceFromEvents({
    workspaceId: record.workspaceId,
    workspaceName: record.workspaceName,
    story: record.story,
    sourceEvents: record.sourceEvents,
  });
  const provisional = await buildChiefOfStaffSnapshot({
    workspace,
    workspaceMode: "live",
    sourceEvents: record.sourceEvents,
    connectorStates: record.connectorStates,
    syncJobs: record.syncJobs,
    sourceFreshness: buildSourceFreshness(record.connectorStates),
    actionLog: record.actionLog,
    docsCoverage: {
      mode: "limited",
      message:
        "Docs connector is not connected yet, so documentation coverage is limited to live source mentions.",
    },
    realtimeMode: "sse",
  });

  const changeSummary = buildChangeSummary(record.snapshot, provisional);
  const runId = createRunId(record.workspaceId);
  const snapshot: WorkspaceSnapshot = {
    ...provisional,
    changeSummary,
    latestRunId: runId,
  };

  saveAgentStream(runId, snapshot.agentRuns);

  return snapshot;
}

function updateConnectorState(
  record: LiveWorkspaceRecord,
  provider: SourceProvider,
  patch: Partial<LiveWorkspaceRecord["connectorStates"][number]>
) {
  return record.connectorStates.map((state) =>
    state.provider === provider ? { ...state, ...patch } : state
  );
}

export async function createSeededLiveWorkspace(options: {
  name?: string;
  story?: string;
  ownerEmail?: string;
}) {
  let record = await createLiveWorkspace(options);

  record = await saveLiveWorkspaceRecord({
    ...record,
    connectorStates: record.connectorStates.map((state) => ({
      ...state,
      status: "connected",
      authMode: "mock",
      connectedAt: new Date().toISOString(),
    })),
  });

  return syncLiveWorkspace({
    workspaceId: record.workspaceId,
    providers: [...LIVE_CONNECTOR_PROVIDERS],
  });
}

export async function getLiveSnapshot(workspaceId: string) {
  const record = await getLiveWorkspaceRecord(workspaceId);

  if (!record) {
    return null;
  }

  if (record.snapshot) {
    return record.snapshot;
  }

  const snapshot = await rebuildSnapshot(record);
  await saveLiveWorkspaceRecord({
    ...record,
    snapshot,
  });
  return snapshot;
}

export async function syncLiveWorkspace(input: unknown) {
  const { workspaceId, providers = [...LIVE_CONNECTOR_PROVIDERS] } =
    syncRequestSchema.parse(input);
  let record = await getLiveWorkspaceRecord(workspaceId);

  if (!record) {
    throw new Error(`Workspace ${workspaceId} was not found.`);
  }

  const incomingJobs: SyncJob[] = [];
  const incomingEvents: LiveWorkspaceRecord["sourceEvents"] = [];

  for (const provider of providers) {
    const connector = CONNECTORS[provider];
    const oauthAccount = record.oauthAccounts.find((account) => account.provider === provider);
    const result = await connector.initialSync({
      workspaceId,
      accessToken: oauthAccount?.accessToken,
      metadata: oauthAccount?.metadata,
    });
    incomingEvents.push(...result.events);
    incomingJobs.push(
      createSyncJob(
        workspaceId,
        provider,
        "initial",
        "completed",
        `${CONNECTOR_LABELS[provider]} synced ${result.events.length} source events.`
      )
    );
    record = {
      ...record,
      connectorStates: updateConnectorState(record, provider, {
        status: "connected",
        authMode: result.authMode,
        connectedAt: new Date().toISOString(),
        lastSyncedAt: new Date().toISOString(),
        cursor: result.cursor,
        sourceCount: result.events.length,
        lastError: undefined,
      }),
    };
  }

  record = {
    ...record,
    sourceEvents: mergeEvents(record, incomingEvents),
    syncJobs: [...incomingJobs, ...record.syncJobs].slice(0, 12),
  };

  const snapshot = await rebuildSnapshot(record);
  const nextRecord = await saveLiveWorkspaceRecord({
    ...record,
    snapshot,
    actionLog: snapshot.actionLog,
  });

  return {
    snapshot: nextRecord.snapshot as WorkspaceSnapshot,
    runId: nextRecord.snapshot?.latestRunId,
  };
}

export async function rerunLiveWorkspace(workspaceId: string) {
  const record = await getLiveWorkspaceRecord(workspaceId);

  if (!record) {
    throw new Error(`Workspace ${workspaceId} was not found.`);
  }

  const rerunRecord: LiveWorkspaceRecord = {
    ...record,
    syncJobs: [
      createSyncJob(
        workspaceId,
        "system",
        "rerun",
        "completed",
        "Agent pipeline reran against the current live workspace state."
      ),
      ...record.syncJobs,
    ].slice(0, 12),
  };

  const snapshot = await rebuildSnapshot(rerunRecord);
  const saved = await saveLiveWorkspaceRecord({
    ...rerunRecord,
    snapshot,
  });

  return {
    snapshot: saved.snapshot as WorkspaceSnapshot,
    runId: saved.snapshot?.latestRunId,
  };
}

export async function updateActionApproval(options: {
  workspaceId: string;
  actionId: string;
  status: "approved" | "rejected";
  actor?: string;
}) {
  const saved = await mutateLiveWorkspace(options.workspaceId, (record) => {
    if (!record.snapshot) {
      return record;
    }

    return {
      ...record,
      snapshot: {
        ...record.snapshot,
        actionProposals: record.snapshot.actionProposals.map((proposal) =>
          proposal.id === options.actionId
            ? {
                ...proposal,
                status: options.status,
                approvedBy:
                  options.status === "approved" ? options.actor ?? "Operator" : proposal.approvedBy,
                approvedAt:
                  options.status === "approved"
                    ? new Date().toISOString()
                    : proposal.approvedAt,
              }
            : proposal
        ),
      },
    };
  });

  return saved.snapshot?.actionProposals.find(
    (proposal) => proposal.id === options.actionId
  );
}

async function executeSlackAction(
  record: LiveWorkspaceRecord,
  proposal: ActionProposal
) {
  const account = record.oauthAccounts.find((item) => item.provider === "slack");

  if (!account?.accessToken) {
    return {
      ok: true,
      response: {
        mode: "mock",
        channel: proposal.executePayload.channel,
        ts: new Date().toISOString(),
      },
    };
  }

  const response = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${account.accessToken}`,
    },
    body: JSON.stringify({
      channel: proposal.executePayload.channel,
      text: proposal.executePayload.text,
    }),
  });
  const json = (await response.json()) as Record<string, unknown>;

  return {
    ok: response.ok && json.ok === true,
    response: json,
  };
}

async function executeJiraAction(
  record: LiveWorkspaceRecord,
  proposal: ActionProposal
) {
  const account = record.oauthAccounts.find((item) => item.provider === "jira");
  const siteUrl =
    typeof account?.metadata.siteUrl === "string" ? account.metadata.siteUrl : null;

  if (!account?.accessToken || !siteUrl) {
    return {
      ok: true,
      response: {
        mode: "mock",
        issueKey: "OPS-999",
        summary: proposal.executePayload.summary,
      },
    };
  }

  const response = await fetch(`${siteUrl}/rest/api/3/issue`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${account.accessToken}`,
    },
    body: JSON.stringify({
      fields: {
        project: { key: "OPS" },
        summary: proposal.executePayload.summary,
        description: proposal.executePayload.description,
        issuetype: { name: proposal.executePayload.issueType ?? "Task" },
      },
    }),
  });
  const json = (await response.json()) as Record<string, unknown>;

  return {
    ok: response.ok,
    response: json,
  };
}

function buildExecutionFailure(
  record: LiveWorkspaceRecord,
  proposal: ActionProposal,
  message: string
) {
  const createdAt = new Date().toISOString();
  const logEntry: ActionLogEntry = {
    id: `log-${proposal.id}-${createdAt}`,
    workspaceId: record.workspaceId,
    actionId: proposal.id,
    provider: proposal.provider,
    status: "failed",
    createdAt,
    message,
  };

  return {
    proposal: {
      ...proposal,
      status: "failed" as const,
    },
    logEntry,
  };
}

export async function executeLiveAction(options: {
  workspaceId: string;
  actionId: string;
}) {
  const record = await getLiveWorkspaceRecord(options.workspaceId);

  if (!record?.snapshot) {
    throw new Error("Workspace snapshot was not found.");
  }

  const proposal = record.snapshot.actionProposals.find(
    (item) => item.id === options.actionId
  );

  if (!proposal) {
    throw new Error(`Action ${options.actionId} was not found.`);
  }

  if (proposal.status !== "approved" && proposal.status !== "executed") {
    return buildExecutionFailure(
      record,
      proposal,
      `${proposal.title} could not execute because it is still waiting for human approval.`
    );
  }

  if (proposal.provider === "calendar" || proposal.provider === "gmail" || proposal.provider === "docs") {
    return buildExecutionFailure(
      record,
      proposal,
      `${proposal.title} is preview-only in v1. Only Slack and Jira actions execute against live providers.`
    );
  }

  const execution =
    proposal.provider === "slack"
      ? await executeSlackAction(record, proposal)
      : await executeJiraAction(record, proposal);
  const executedAt = new Date().toISOString();
  const nextStatus = execution.ok ? "executed" : "failed";
  const logEntry: ActionLogEntry = {
    id: `log-${proposal.id}-${executedAt}`,
    workspaceId: record.workspaceId,
    actionId: proposal.id,
    provider: proposal.provider,
    status: nextStatus,
    createdAt: executedAt,
    message:
      nextStatus === "executed"
        ? `${proposal.title} executed through the ${proposal.provider} adapter after explicit approval.`
        : `${proposal.title} failed during ${proposal.provider} execution.`,
    providerResponse: execution.response,
  };

  const updatedProposal: ActionProposal = {
    ...proposal,
    status: nextStatus,
    executedAt,
    providerResponse: execution.response,
  };

  await saveLiveWorkspaceRecord({
    ...record,
    actionLog: [logEntry, ...record.actionLog],
    snapshot: {
      ...record.snapshot,
      actionLog: [logEntry, ...record.actionLog],
      actionProposals: record.snapshot.actionProposals.map((item) =>
        item.id === updatedProposal.id ? updatedProposal : item
      ),
    },
  });

  return {
    proposal: updatedProposal,
    logEntry,
  };
}

export async function connectProvider(
  workspaceId: string,
  provider: LiveProvider,
  authMode: "mock" | "oauth" = "mock"
) {
  const connected = await mutateLiveWorkspace(workspaceId, (record) => ({
    ...record,
    connectorStates: updateConnectorState(record, provider, {
      status: "connected",
      authMode,
      connectedAt: new Date().toISOString(),
      lastError: undefined,
    }),
  }));

  return connected.connectorStates.find((state) => state.provider === provider) ?? null;
}

export async function saveOAuthAccount(options: {
  workspaceId: string;
  provider: SourceProvider;
  authMode: "mock" | "oauth";
  accessToken?: string;
  refreshToken?: string;
  scopes?: string[];
  metadata?: Record<string, unknown>;
  externalUserId?: string;
}) {
  const saved = await mutateLiveWorkspace(options.workspaceId, (record) => ({
    ...record,
    oauthAccounts: [
      ...record.oauthAccounts.filter((account) => account.provider !== options.provider),
      {
        id: `${options.provider}-${options.workspaceId}`,
        workspaceId: options.workspaceId,
        provider: options.provider,
        authMode: options.authMode,
        accessToken: options.accessToken,
        refreshToken: options.refreshToken,
        scopes: options.scopes ?? [],
        metadata: options.metadata ?? {},
        externalUserId: options.externalUserId,
      },
    ],
    connectorStates: updateConnectorState(record, options.provider, {
      status: "connected",
      authMode: options.authMode,
      connectedAt: new Date().toISOString(),
      lastError: undefined,
    }),
  }));

  return saved.oauthAccounts.find((account) => account.provider === options.provider) ?? null;
}

export async function seedSlackWorkspace(options: {
  workspaceId: string;
  channelId: string;
}) {
  const trimmedChannelId = options.channelId.trim();
  const record = await getLiveWorkspaceRecord(options.workspaceId);

  if (!record) {
    throw new Error(`Workspace ${options.workspaceId} was not found.`);
  }

  const account = record.oauthAccounts.find((item) => item.provider === "slack");

  if (!account?.accessToken) {
    throw new Error("Slack OAuth account is not connected.");
  }

  const seededCount = await seedSlackMockMessages({
    workspaceId: options.workspaceId,
    accessToken: account.accessToken,
    channelId: trimmedChannelId,
  });

  await mutateLiveWorkspace(options.workspaceId, (current) => ({
    ...current,
    oauthAccounts: current.oauthAccounts.map((item) => {
      if (item.provider !== "slack") {
        return item;
      }

      const existingChannelIds = Array.isArray(item.metadata.channelIds)
        ? item.metadata.channelIds.filter(
            (channelId): channelId is string =>
              typeof channelId === "string" && channelId.length > 0
          )
        : [];

      return {
        ...item,
        metadata: {
          ...item.metadata,
          channelIds: [...new Set([...existingChannelIds, trimmedChannelId])],
        },
      };
    }),
  }));

  return {
    seededCount,
    channelId: trimmedChannelId,
  };
}

export async function handleWebhook(options: {
  workspaceId: string;
  provider: LiveProvider;
  payload: unknown;
}) {
  const record = await getLiveWorkspaceRecord(options.workspaceId);

  if (!record) {
    throw new Error(`Workspace ${options.workspaceId} was not found.`);
  }

  const connector = CONNECTORS[options.provider];
  const result = await connector.handleWebhook(options.workspaceId, options.payload);
  const nextRecord: LiveWorkspaceRecord = {
    ...record,
    sourceEvents: mergeEvents(record, result.events),
    connectorStates: updateConnectorState(record, options.provider, {
      status: "connected",
      authMode: result.authMode,
      lastSyncedAt: new Date().toISOString(),
      cursor: result.cursor,
      sourceCount: result.events.length,
    }),
    syncJobs: [
      createSyncJob(
        options.workspaceId,
        options.provider,
        "webhook",
        "completed",
        `${CONNECTOR_LABELS[options.provider]} webhook processed ${result.events.length} event(s).`
      ),
      ...record.syncJobs,
    ].slice(0, 12),
  };
  const snapshot = await rebuildSnapshot(nextRecord);
  const saved = await saveLiveWorkspaceRecord({
    ...nextRecord,
    snapshot,
  });

  return {
    snapshot: saved.snapshot as WorkspaceSnapshot,
    runId: saved.snapshot?.latestRunId,
  };
}
