import type { AgentRun } from "@/types/domain";

type StreamStore = Map<string, AgentRun[]>;

declare global {
  var __chiefOfStaffAgentStream: StreamStore | undefined;
}

function getStore() {
  if (!globalThis.__chiefOfStaffAgentStream) {
    globalThis.__chiefOfStaffAgentStream = new Map<string, AgentRun[]>();
  }

  return globalThis.__chiefOfStaffAgentStream;
}

export function saveAgentStream(runId: string, runs: AgentRun[]) {
  getStore().set(runId, runs);
}

export function getAgentStream(runId: string) {
  return getStore().get(runId) ?? [];
}
