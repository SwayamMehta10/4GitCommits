"use client";

import {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useState,
} from "react";
import { createBrowserSupabaseClient } from "@/lib/live/supabase";
import type {
  ActionLogEntry,
  ActionProposal,
  AgentRun,
  DecisionSimulation,
  WorkspaceSnapshot,
} from "@/types/domain";

const STORAGE_KEY = "chief-of-staff-workspace-state-v2";

type StoredWorkspaceRef =
  | {
      mode: "demo";
      snapshot: WorkspaceSnapshot;
    }
  | {
      mode: "live";
      workspaceId: string;
    };

type WorkspaceContextValue = {
  snapshot: WorkspaceSnapshot | null;
  agentTrace: AgentRun[];
  hydrated: boolean;
  isBusy: boolean;
  error: string | null;
  loadDemo: () => Promise<void>;
  connectWorkspace: () => Promise<void>;
  rerunAgents: () => Promise<void>;
  syncLiveProviders: (
    providers?: Array<"gmail" | "calendar" | "slack" | "jira">
  ) => Promise<void>;
  connectProvider: (provider: "gmail" | "calendar" | "slack" | "jira") => void;
  seedSlackChannel: (channelId: string) => Promise<void>;
  simulateDecision: (decisionId: string) => Promise<void>;
  refreshActions: () => Promise<void>;
  approveAction: (actionId: string) => Promise<void>;
  rejectAction: (actionId: string) => Promise<void>;
  executeAction: (actionId: string) => Promise<void>;
  requestMagicLink: (email: string) => Promise<void>;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

async function readJson<T>(input: RequestInfo, init?: RequestInit) {
  const response = await fetch(input, init);

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}

function normalizeSnapshot(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
  return {
    ...snapshot,
    workspaceMode: snapshot.workspaceMode ?? "demo",
    sourceEvents: snapshot.sourceEvents ?? [],
    connectorStates: snapshot.connectorStates ?? [],
    syncJobs: snapshot.syncJobs ?? [],
    sourceFreshness: snapshot.sourceFreshness ?? {
      overallScore: 0,
      providers: [],
    },
    changeSummary: snapshot.changeSummary ?? {
      headline: "Workspace loaded.",
      newSourceCount: 0,
      newRiskCount: 0,
      resolvedRiskCount: 0,
      newActionCount: 0,
      highlights: [],
    },
    decisionSignals: snapshot.decisionSignals ?? [],
    docsCoverage: snapshot.docsCoverage ?? {
      mode: snapshot.workspaceMode === "live" ? "limited" : "full",
      message:
        snapshot.workspaceMode === "live"
          ? "Docs connector is not connected yet."
          : "Seeded demo docs are available.",
    },
    realtimeMode: snapshot.realtimeMode ?? "offline",
    meetingRiskAlerts: snapshot.meetingRiskAlerts ?? [],
    weeklySummary: {
      ...snapshot.weeklySummary,
      meetingRiskCount:
        snapshot.weeklySummary.meetingRiskCount ??
        snapshot.meetingRiskAlerts?.filter((alert) => alert.severity !== "low").length ??
        0,
    },
  };
}

function mergeActionStatuses(
  current: ActionProposal[],
  incoming: ActionProposal[]
): ActionProposal[] {
  return incoming.map((proposal) => {
    const existing = current.find((item) => item.id === proposal.id);
    return existing
      ? {
          ...proposal,
          status: existing.status,
          approvedAt: existing.approvedAt ?? proposal.approvedAt,
          approvedBy: existing.approvedBy ?? proposal.approvedBy,
          executedAt: existing.executedAt ?? proposal.executedAt,
          providerResponse: existing.providerResponse ?? proposal.providerResponse,
        }
      : proposal;
  });
}

function updateActionProposal(
  snapshot: WorkspaceSnapshot,
  actionId: string,
  updater: (proposal: ActionProposal) => ActionProposal
) {
  return {
    ...snapshot,
    actionProposals: snapshot.actionProposals.map((proposal) =>
      proposal.id === actionId ? updater(proposal) : proposal
    ),
  };
}

export function WorkspaceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [agentTrace, setAgentTrace] = useState<AgentRun[]>([]);
  const [workspaceRef, setWorkspaceRef] = useState<StoredWorkspaceRef | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const liveWorkspaceId =
    snapshot?.workspaceMode === "live" ? snapshot.workspaceId : null;

  useEffect(() => {
    async function hydrate() {
      const params = new URLSearchParams(window.location.search);
      const mode = params.get("mode");
      const liveWorkspaceId = params.get("workspaceId");

      if (mode === "live" && liveWorkspaceId) {
        setWorkspaceRef({ mode: "live", workspaceId: liveWorkspaceId });
        try {
          await loadLiveWorkspace(liveWorkspaceId);
        } catch {
          setError("Failed to hydrate the live workspace.");
        } finally {
          window.history.replaceState({}, "", window.location.pathname);
          setHydrated(true);
        }
        return;
      }

      const saved = window.localStorage.getItem(STORAGE_KEY);

      if (saved) {
        try {
          const parsed = JSON.parse(saved) as StoredWorkspaceRef;
          setWorkspaceRef(parsed);

          if (parsed.mode === "demo") {
            setSnapshot(normalizeSnapshot(parsed.snapshot));
            setAgentTrace(parsed.snapshot.agentRuns ?? []);
          }

          if (parsed.mode === "live") {
            await loadLiveWorkspace(parsed.workspaceId);
          }
        } catch {
          window.localStorage.removeItem(STORAGE_KEY);
        }
      }

      setHydrated(true);
    }

    void hydrate();
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    if (!workspaceRef) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }

    if (workspaceRef.mode === "demo" && snapshot) {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          mode: "demo",
          snapshot,
        } satisfies StoredWorkspaceRef)
      );
      return;
    }

    if (workspaceRef.mode === "live") {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspaceRef));
    }
  }, [hydrated, snapshot, workspaceRef]);

  useEffect(() => {
    if (!liveWorkspaceId) {
      return;
    }

    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      return;
    }

    const channel = supabase
      .channel(`workspace-${liveWorkspaceId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "workspace_snapshots",
          filter: `workspace_id=eq.${liveWorkspaceId}`,
        },
        () => {
          void readJson<{ snapshot: WorkspaceSnapshot }>(
            `/api/workspace/current?workspaceId=${liveWorkspaceId}`
          ).then((data) => {
            startTransition(() => {
              setSnapshot(normalizeSnapshot(data.snapshot));
            });
          });
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [liveWorkspaceId]);

  async function streamRun(runId?: string | null) {
    if (!runId) {
      return;
    }

    setAgentTrace([]);
    const source = new EventSource(`/api/agents/stream?runId=${runId}`);

    source.addEventListener("agent", (event) => {
      const run = JSON.parse((event as MessageEvent).data) as AgentRun;
      startTransition(() => {
        setAgentTrace((current) => [...current, run]);
      });
    });

    source.addEventListener("done", () => {
      source.close();
    });

    source.onerror = () => {
      source.close();
    };
  }

  async function loadLiveWorkspace(workspaceId: string) {
    const data = await readJson<{ snapshot: WorkspaceSnapshot }>(
      `/api/workspace/current?workspaceId=${workspaceId}`
    );
    const nextSnapshot = normalizeSnapshot(data.snapshot);
    startTransition(() => {
      setSnapshot(nextSnapshot);
      setAgentTrace(nextSnapshot.agentRuns);
      setWorkspaceRef({ mode: "live", workspaceId });
    });
  }

  async function loadDemo() {
    setIsBusy(true);
    setError(null);
    try {
      const data = await readJson<{ snapshot: WorkspaceSnapshot }>(
        "/api/workspace/load-demo",
        {
          method: "POST",
        }
      );
      startTransition(() => {
        setSnapshot(normalizeSnapshot(data.snapshot));
        setAgentTrace(data.snapshot.agentRuns ?? []);
        setWorkspaceRef({ mode: "demo", snapshot: normalizeSnapshot(data.snapshot) });
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Failed to load demo."
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function connectWorkspace() {
    setIsBusy(true);
    setError(null);

    try {
      const data = await readJson<{ snapshot: WorkspaceSnapshot; runId?: string }>(
        "/api/workspace/connect",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );

      const nextSnapshot = normalizeSnapshot(data.snapshot);
      startTransition(() => {
        setSnapshot(nextSnapshot);
        setWorkspaceRef({
          mode: "live",
          workspaceId: nextSnapshot.workspaceId,
        });
      });
      await streamRun(data.runId);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to connect the live workspace."
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function rerunAgents() {
    setIsBusy(true);
    setError(null);

    try {
      const data = await readJson<{ snapshot: WorkspaceSnapshot; runId?: string }>(
        "/api/agents/run",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            snapshot?.workspaceMode === "live"
              ? { workspaceId: snapshot.workspaceId }
              : {}
          ),
        }
      );

      const nextSnapshot = normalizeSnapshot(data.snapshot);
      startTransition(() => {
        setSnapshot((current) =>
          current
            ? {
                ...nextSnapshot,
                actionLog: current.workspaceMode === "live" ? nextSnapshot.actionLog : current.actionLog,
                actionProposals: mergeActionStatuses(
                  current.actionProposals,
                  nextSnapshot.actionProposals
                ),
              }
            : nextSnapshot
        );
      });
      await streamRun(data.runId);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Failed to rerun agents."
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function syncLiveProviders(
    providers?: Array<"gmail" | "calendar" | "slack" | "jira">
  ) {
    if (!snapshot || snapshot.workspaceMode !== "live") {
      return;
    }

    setIsBusy(true);
    setError(null);

    try {
      const data = await readJson<{ snapshot: WorkspaceSnapshot; runId?: string }>(
        "/api/sync/initial",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId: snapshot.workspaceId,
            providers,
          }),
        }
      );

      startTransition(() => {
        setSnapshot(normalizeSnapshot(data.snapshot));
      });
      await streamRun(data.runId);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Failed to sync providers."
      );
    } finally {
      setIsBusy(false);
    }
  }

  function connectProvider(provider: "gmail" | "calendar" | "slack" | "jira") {
    if (!snapshot || snapshot.workspaceMode !== "live") {
      return;
    }

    window.location.assign(
      `/api/connect/${provider}/start?workspaceId=${snapshot.workspaceId}`
    );
  }

  async function seedSlackChannel(channelId: string) {
    if (!snapshot || snapshot.workspaceMode !== "live") {
      return;
    }

    const nextChannelId = channelId.trim();
    if (!nextChannelId) {
      setError("Slack channel ID is required to seed real data.");
      return;
    }

    setIsBusy(true);
    setError(null);

    try {
      const data = await readJson<{ snapshot: WorkspaceSnapshot; runId?: string }>(
        "/api/providers/slack/seed",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId: snapshot.workspaceId,
            channelId: nextChannelId,
          }),
        }
      );

      startTransition(() => {
        setSnapshot(normalizeSnapshot(data.snapshot));
      });
      await streamRun(data.runId);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to seed Slack data."
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function simulateDecision(decisionId: string) {
    if (!snapshot) {
      return;
    }

    setIsBusy(true);
    setError(null);
    try {
      const data = await readJson<{ simulation: DecisionSimulation }>(
        "/api/decisions/simulate",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decisionId,
            workspaceId:
              snapshot.workspaceMode === "live" ? snapshot.workspaceId : undefined,
          }),
        }
      );

      startTransition(() => {
        setSnapshot((current) => {
          if (!current) {
            return current;
          }

          const existing = current.decisionSimulations.filter(
            (simulation) => simulation.decisionId !== data.simulation.decisionId
          );
          return {
            ...current,
            decisionSimulations: [...existing, data.simulation],
          };
        });
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to simulate decision."
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function refreshActions() {
    if (!snapshot) {
      return;
    }

    setIsBusy(true);
    setError(null);
    try {
      const data = await readJson<{ actionProposals: ActionProposal[] }>(
        "/api/actions/propose",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            snapshot.workspaceMode === "live"
              ? { workspaceId: snapshot.workspaceId }
              : {}
          ),
        }
      );
      startTransition(() => {
        setSnapshot((current) =>
          current
            ? {
                ...current,
                actionProposals: mergeActionStatuses(
                  current.actionProposals,
                  data.actionProposals
                ),
              }
            : current
        );
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to refresh actions."
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function updateLiveApproval(
    actionId: string,
    status: "approved" | "rejected"
  ) {
    if (!snapshot || snapshot.workspaceMode !== "live") {
      return null;
    }

    const data = await readJson<{ proposal: ActionProposal }>("/api/actions/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: snapshot.workspaceId,
        actionId,
        status,
      }),
    });

    return data.proposal;
  }

  async function approveAction(actionId: string) {
    if (snapshot?.workspaceMode === "live") {
      const proposal = await updateLiveApproval(actionId, "approved");
      if (!proposal) {
        return;
      }

      setSnapshot((current) =>
        current
          ? updateActionProposal(current, actionId, () => proposal)
          : current
      );
      return;
    }

    setSnapshot((current) =>
      current
        ? updateActionProposal(current, actionId, (proposal) => ({
            ...proposal,
            status: proposal.status === "executed" ? proposal.status : "approved",
            approvedAt: new Date().toISOString(),
            approvedBy: "Operator",
          }))
        : current
    );
  }

  async function rejectAction(actionId: string) {
    if (snapshot?.workspaceMode === "live") {
      const proposal = await updateLiveApproval(actionId, "rejected");
      if (!proposal) {
        return;
      }

      setSnapshot((current) =>
        current
          ? updateActionProposal(current, actionId, () => proposal)
          : current
      );
      return;
    }

    setSnapshot((current) =>
      current
        ? updateActionProposal(current, actionId, (proposal) => ({
            ...proposal,
            status: proposal.status === "executed" ? proposal.status : "rejected",
          }))
        : current
    );
  }

  async function executeAction(actionId: string) {
    if (!snapshot) {
      return;
    }

    const proposal = snapshot.actionProposals.find((item) => item.id === actionId);
    if (!proposal) {
      return;
    }

    setIsBusy(true);
    setError(null);
    try {
      const data = await readJson<{
        proposal: ActionProposal;
        logEntry: ActionLogEntry;
      }>("/api/actions/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposal }),
      });

      startTransition(() => {
        setSnapshot((current) => {
          if (!current) {
            return current;
          }

          return {
            ...updateActionProposal(current, actionId, () => data.proposal),
            actionLog: [data.logEntry, ...current.actionLog],
          };
        });
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Failed to execute action."
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function requestMagicLink(email: string) {
    const supabase = createBrowserSupabaseClient();

    if (!supabase) {
      setError("Supabase auth is not configured in this environment.");
      return;
    }

    setError(null);
    const { error: authError } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: window.location.origin,
      },
    });

    if (authError) {
      setError(authError.message);
    }
  }

  const value = {
    snapshot,
    agentTrace,
    hydrated,
    isBusy,
    error,
    loadDemo,
    connectWorkspace,
    rerunAgents,
    syncLiveProviders,
    connectProvider,
    seedSlackChannel,
    simulateDecision,
    refreshActions,
    approveAction,
    rejectAction,
    executeAction,
    requestMagicLink,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);

  if (!context) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider.");
  }

  return context;
}
