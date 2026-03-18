import type { ConnectorState, SourceProvider } from "@/types/domain";

export const LIVE_CONNECTOR_PROVIDERS = [
  "gmail",
  "calendar",
  "slack",
  "jira",
] as const satisfies readonly SourceProvider[];

export const CONNECTOR_LABELS: Record<SourceProvider, string> = {
  gmail: "Gmail",
  calendar: "Google Calendar",
  slack: "Slack",
  jira: "Jira",
  docs: "Docs",
};

export function createInitialConnectorStates(
  workspaceId: string
): ConnectorState[] {
  return LIVE_CONNECTOR_PROVIDERS.map((provider) => ({
    workspaceId,
    provider,
    status: "auth_required",
    authMode: "mock",
    sourceCount: 0,
    label: CONNECTOR_LABELS[provider],
  }));
}
