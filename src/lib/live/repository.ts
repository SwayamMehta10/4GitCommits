import { createInitialConnectorStates } from "@/lib/live/constants";
import { createServerSupabaseClient, hasSupabaseEnv } from "@/lib/live/supabase";
import { slugify } from "@/lib/utils/text";
import type {
  ActionLogEntry,
  ConnectorState,
  NormalizedSourceEvent,
  SyncJob,
  WorkspaceSnapshot,
} from "@/types/domain";

export type OAuthAccountRecord = {
  id: string;
  workspaceId: string;
  provider: ConnectorState["provider"];
  authMode: ConnectorState["authMode"];
  externalUserId?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: string;
  scopes: string[];
  metadata: Record<string, unknown>;
};

export type LiveWorkspaceRecord = {
  workspaceId: string;
  workspaceName: string;
  story: string;
  ownerEmail?: string;
  createdAt: string;
  updatedAt: string;
  connectorStates: ConnectorState[];
  syncJobs: SyncJob[];
  sourceEvents: NormalizedSourceEvent[];
  snapshot: WorkspaceSnapshot | null;
  oauthAccounts: OAuthAccountRecord[];
  actionLog: ActionLogEntry[];
};

type Store = Map<string, LiveWorkspaceRecord>;

declare global {
  var __chiefOfStaffLiveStore: Store | undefined;
}

function getMemoryStore() {
  if (!globalThis.__chiefOfStaffLiveStore) {
    globalThis.__chiefOfStaffLiveStore = new Map<string, LiveWorkspaceRecord>();
  }

  return globalThis.__chiefOfStaffLiveStore;
}

function cloneRecord(record: LiveWorkspaceRecord): LiveWorkspaceRecord {
  return JSON.parse(JSON.stringify(record)) as LiveWorkspaceRecord;
}

function normalizeRecord(record: LiveWorkspaceRecord): LiveWorkspaceRecord {
  const nextRecord = cloneRecord(record);

  if (nextRecord.snapshot) {
    nextRecord.snapshot = {
      ...nextRecord.snapshot,
      connectorStates: nextRecord.connectorStates,
      syncJobs: nextRecord.syncJobs,
      sourceEvents: nextRecord.sourceEvents,
      actionLog: nextRecord.actionLog,
    };
  }

  return nextRecord;
}

async function loadFromSupabase(workspaceId: string) {
  if (!hasSupabaseEnv()) {
    return null;
  }

  const client = createServerSupabaseClient();

  if (!client) {
    return null;
  }

  const [
    workspaceResponse,
    connectorResponse,
    syncJobResponse,
    sourceEventResponse,
    snapshotResponse,
    oauthResponse,
    actionExecutionResponse,
  ] = await Promise.all([
    client.from("workspaces").select("*").eq("id", workspaceId).maybeSingle(),
    client.from("connector_state").select("*").eq("workspace_id", workspaceId),
    client.from("sync_jobs").select("*").eq("workspace_id", workspaceId).order("created_at", { ascending: false }),
    client.from("source_events").select("*").eq("workspace_id", workspaceId).order("source_timestamp", { ascending: true }),
    client.from("workspace_snapshots").select("*").eq("workspace_id", workspaceId).maybeSingle(),
    client.from("oauth_accounts").select("*").eq("workspace_id", workspaceId),
    client.from("action_executions").select("*").eq("workspace_id", workspaceId).order("created_at", { ascending: false }),
  ]);

  if (workspaceResponse.error || !workspaceResponse.data) {
    return null;
  }

  return normalizeRecord({
    workspaceId: workspaceResponse.data.id,
    workspaceName: workspaceResponse.data.name,
    story: workspaceResponse.data.story,
    ownerEmail: workspaceResponse.data.owner_email ?? undefined,
    createdAt: workspaceResponse.data.created_at,
    updatedAt: workspaceResponse.data.updated_at ?? workspaceResponse.data.created_at,
    connectorStates:
      connectorResponse.data?.map((state) => ({
        workspaceId,
        provider: state.provider,
        status: state.status,
        authMode: state.auth_mode,
        connectedAt: state.connected_at ?? undefined,
        lastSyncedAt: state.last_synced_at ?? undefined,
        cursor: state.cursor ?? undefined,
        lastError: state.last_error ?? undefined,
        sourceCount: state.source_count ?? 0,
        label: state.label,
      })) ?? createInitialConnectorStates(workspaceId),
    syncJobs:
      syncJobResponse.data?.map((job) => ({
        id: job.id,
        workspaceId,
        provider: job.provider,
        kind: job.kind,
        status: job.status,
        createdAt: job.created_at,
        startedAt: job.started_at ?? undefined,
        completedAt: job.completed_at ?? undefined,
        message: job.message,
      })) ?? [],
    sourceEvents:
      sourceEventResponse.data?.map((event) => ({
        id: event.id,
        workspaceId,
        provider: event.provider,
        externalId: event.external_id,
        eventType: event.event_type,
        actorId: event.actor_id ?? undefined,
        sourceTimestamp: event.source_timestamp,
        rawRef: event.raw_ref ?? undefined,
        threadRef: event.thread_ref ?? undefined,
        entityRefs: event.entity_refs ?? undefined,
        checksum: event.checksum ?? undefined,
        payload: event.payload ?? {},
      })) ?? [],
    snapshot:
      (snapshotResponse.data?.snapshot as WorkspaceSnapshot | null | undefined) ?? null,
    oauthAccounts:
      oauthResponse.data?.map((account) => ({
        id: account.id,
        workspaceId,
        provider: account.provider,
        authMode: account.auth_mode,
        externalUserId: account.external_user_id ?? undefined,
        accessToken: account.access_token ?? undefined,
        refreshToken: account.refresh_token ?? undefined,
        expiresAt: account.expires_at ?? undefined,
        scopes: account.scopes ?? [],
        metadata: account.metadata ?? {},
      })) ?? [],
    actionLog:
      actionExecutionResponse.data?.map((entry) => ({
        id: entry.id,
        workspaceId,
        actionId: entry.action_id,
        provider: entry.provider,
        status: entry.status,
        createdAt: entry.created_at,
        message: entry.message,
        providerResponse: entry.provider_response ?? undefined,
      })) ?? [],
  });
}

async function saveToSupabase(record: LiveWorkspaceRecord) {
  if (!hasSupabaseEnv()) {
    return;
  }

  const client = createServerSupabaseClient();

  if (!client) {
    return;
  }

  await client.from("workspaces").upsert({
    id: record.workspaceId,
    mode: "live",
    name: record.workspaceName,
    story: record.story,
    owner_email: record.ownerEmail ?? null,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
  });

  if (record.connectorStates.length > 0) {
    await client.from("connector_state").upsert(
      record.connectorStates.map((state) => ({
        workspace_id: record.workspaceId,
        provider: state.provider,
        status: state.status,
        auth_mode: state.authMode,
        connected_at: state.connectedAt ?? null,
        last_synced_at: state.lastSyncedAt ?? null,
        cursor: state.cursor ?? null,
        last_error: state.lastError ?? null,
        source_count: state.sourceCount,
        label: state.label,
      }))
    );
  }

  if (record.syncJobs.length > 0) {
    await client.from("sync_jobs").upsert(
      record.syncJobs.map((job) => ({
        id: job.id,
        workspace_id: record.workspaceId,
        provider: job.provider,
        kind: job.kind,
        status: job.status,
        created_at: job.createdAt,
        started_at: job.startedAt ?? null,
        completed_at: job.completedAt ?? null,
        message: job.message,
      }))
    );
  }

  if (record.sourceEvents.length > 0) {
    await client.from("source_events").upsert(
      record.sourceEvents.map((event) => ({
        id: event.id,
        workspace_id: record.workspaceId,
        provider: event.provider,
        external_id: event.externalId,
        event_type: event.eventType,
        actor_id: event.actorId ?? null,
        source_timestamp: event.sourceTimestamp,
        raw_ref: event.rawRef ?? null,
        thread_ref: event.threadRef ?? null,
        entity_refs: event.entityRefs ?? null,
        checksum: event.checksum ?? null,
        payload: event.payload,
      }))
    );
  }

  await client.from("workspace_snapshots").upsert({
    workspace_id: record.workspaceId,
    snapshot: record.snapshot,
    updated_at: record.updatedAt,
  });

  if (record.oauthAccounts.length > 0) {
    await client.from("oauth_accounts").upsert(
      record.oauthAccounts.map((account) => ({
        id: account.id,
        workspace_id: record.workspaceId,
        provider: account.provider,
        auth_mode: account.authMode,
        external_user_id: account.externalUserId ?? null,
        access_token: account.accessToken ?? null,
        refresh_token: account.refreshToken ?? null,
        expires_at: account.expiresAt ?? null,
        scopes: account.scopes,
        metadata: account.metadata,
      }))
    );
  }

  if (record.snapshot?.agentRuns.length) {
    await client.from("agent_runs").upsert(
      record.snapshot.agentRuns.map((run) => ({
        id: run.id,
        workspace_id: record.workspaceId,
        role: run.role,
        provider: run.provider,
        status: run.status,
        started_at: run.startedAt,
        completed_at: run.completedAt,
        duration_ms: run.durationMs,
        headline: run.headline,
        summary: run.summary,
        notes: run.notes,
        artifacts: run.artifacts,
      }))
    );
  }

  if (record.snapshot?.actionProposals.length) {
    await client.from("action_proposals").upsert(
      record.snapshot.actionProposals.map((proposal) => ({
        id: proposal.id,
        workspace_id: record.workspaceId,
        provider: proposal.provider,
        type: proposal.type,
        title: proposal.title,
        rationale: proposal.rationale,
        preview_payload: proposal.previewPayload,
        execute_payload: proposal.executePayload,
        risk_level: proposal.riskLevel,
        requires_human_approval: proposal.requiresHumanApproval,
        target: proposal.target,
        status: proposal.status,
        source_refs: proposal.sourceRefs,
        provider_response: proposal.providerResponse ?? null,
        approved_by: proposal.approvedBy ?? null,
        approved_at: proposal.approvedAt ?? null,
        executed_at: proposal.executedAt ?? null,
      }))
    );
  }

  if (record.actionLog.length) {
    await client.from("action_executions").upsert(
      record.actionLog.map((entry) => ({
        id: entry.id,
        workspace_id: record.workspaceId,
        action_id: entry.actionId,
        provider: entry.provider,
        status: entry.status,
        created_at: entry.createdAt,
        message: entry.message,
        provider_response: entry.providerResponse ?? null,
      }))
    );
  }
}

export async function createLiveWorkspace(options: {
  name?: string;
  story?: string;
  ownerEmail?: string;
}) {
  const createdAt = new Date().toISOString();
  const workspaceName = options.name ?? "Connected live workspace";
  const workspaceId = `workspace-live-${slugify(workspaceName)}-${Date.now()}`;
  const record: LiveWorkspaceRecord = {
    workspaceId,
    workspaceName,
    story:
      options.story ??
      "A live workspace connected across Gmail, Calendar, Slack, and Jira.",
    ownerEmail: options.ownerEmail,
    createdAt,
    updatedAt: createdAt,
    connectorStates: createInitialConnectorStates(workspaceId),
    syncJobs: [],
    sourceEvents: [],
    snapshot: null,
    oauthAccounts: [],
    actionLog: [],
  };

  getMemoryStore().set(workspaceId, normalizeRecord(record));
  await saveToSupabase(record);

  return normalizeRecord(record);
}

export async function getLiveWorkspaceRecord(workspaceId: string) {
  const memoryRecord = getMemoryStore().get(workspaceId);
  if (memoryRecord) {
    return normalizeRecord(memoryRecord);
  }

  const supabaseRecord = await loadFromSupabase(workspaceId);
  if (supabaseRecord) {
    getMemoryStore().set(workspaceId, supabaseRecord);
    return normalizeRecord(supabaseRecord);
  }

  return null;
}

export async function saveLiveWorkspaceRecord(record: LiveWorkspaceRecord) {
  const normalized = normalizeRecord(record);
  getMemoryStore().set(record.workspaceId, normalized);
  await saveToSupabase(normalized);
  return normalized;
}

export async function mutateLiveWorkspace(
  workspaceId: string,
  updater: (record: LiveWorkspaceRecord) => LiveWorkspaceRecord
) {
  const current = await getLiveWorkspaceRecord(workspaceId);

  if (!current) {
    throw new Error(`Workspace ${workspaceId} was not found.`);
  }

  return saveLiveWorkspaceRecord(
    updater({
      ...current,
      updatedAt: new Date().toISOString(),
    })
  );
}
