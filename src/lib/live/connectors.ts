import { z } from "zod";
import { getMockEventsForProvider } from "@/lib/live/mock-source-events";
import { readSlackHistory } from "@/lib/live/slack";
import type { NormalizedSourceEvent, SourceProvider } from "@/types/domain";

const emailPayloadSchema = z.object({
  subject: z.string(),
  participants: z.array(z.string()),
  occurredAt: z.string(),
  tags: z.array(z.string()),
  body: z.string(),
});

const calendarPayloadSchema = z.object({
  title: z.string(),
  startAt: z.string(),
  endAt: z.string(),
  attendees: z.array(z.string()),
  recurringKey: z.string(),
  agenda: z.string(),
  notes: z.string().optional(),
});

const slackPayloadSchema = z.object({
  channel: z.string(),
  participants: z.array(z.string()),
  tags: z.array(z.string()),
  subject: z.string(),
  text: z.string(),
});

const jiraPayloadSchema = z.object({
  key: z.string(),
  title: z.string(),
  owner: z.string().optional(),
  dueDate: z.string().optional(),
  status: z.enum(["open", "in_progress", "done", "blocked"]),
  topicHints: z.array(z.string()),
  description: z.string(),
});

type ConnectorSyncResult = {
  events: NormalizedSourceEvent[];
  cursor: string;
  authMode: "mock" | "oauth";
};

type SyncParams = {
  workspaceId: string;
  cursor?: string;
  accessToken?: string;
  metadata?: Record<string, unknown>;
};

export interface SourceConnector {
  provider: SourceProvider;
  initialSync(params: SyncParams): Promise<ConnectorSyncResult>;
  deltaSync(params: SyncParams): Promise<ConnectorSyncResult>;
  handleWebhook(
    workspaceId: string,
    payload: unknown
  ): Promise<ConnectorSyncResult>;
}

function buildMockResult(
  workspaceId: string,
  provider: SourceProvider
): ConnectorSyncResult {
  return {
    events: getMockEventsForProvider(workspaceId, provider),
    cursor: `${provider}-${Date.now()}`,
    authMode: "mock",
  };
}

class GmailConnector implements SourceConnector {
  provider: SourceProvider = "gmail";

  async initialSync({ workspaceId }: SyncParams) {
    return buildMockResult(workspaceId, this.provider);
  }

  async deltaSync({ workspaceId }: SyncParams) {
    return buildMockResult(workspaceId, this.provider);
  }

  async handleWebhook(workspaceId: string, payload: unknown) {
    const event = emailPayloadSchema.parse(payload);
    return {
      events: [
        {
          id: `${this.provider}-${event.subject}-${event.occurredAt}`,
          workspaceId,
          provider: this.provider,
          externalId: `${event.subject}-${event.occurredAt}`,
          eventType: "email_thread",
          sourceTimestamp: event.occurredAt,
          threadRef: `${event.subject}-${event.occurredAt}`,
          payload: event,
        },
      ],
      cursor: `${this.provider}-${Date.now()}`,
      authMode: "mock" as const,
    };
  }
}

class CalendarConnector implements SourceConnector {
  provider: SourceProvider = "calendar";

  async initialSync({ workspaceId }: SyncParams) {
    return buildMockResult(workspaceId, this.provider);
  }

  async deltaSync({ workspaceId }: SyncParams) {
    return buildMockResult(workspaceId, this.provider);
  }

  async handleWebhook(workspaceId: string, payload: unknown) {
    const event = calendarPayloadSchema.parse(payload);
    return {
      events: [
        {
          id: `${this.provider}-${event.title}-${event.startAt}`,
          workspaceId,
          provider: this.provider,
          externalId: `${event.title}-${event.startAt}`,
          eventType: "calendar_event",
          sourceTimestamp: event.startAt,
          entityRefs: [event.recurringKey],
          payload: event,
        },
      ],
      cursor: `${this.provider}-${Date.now()}`,
      authMode: "mock" as const,
    };
  }
}

class SlackConnector implements SourceConnector {
  provider: SourceProvider = "slack";

  async initialSync({ workspaceId, accessToken, metadata }: SyncParams) {
    if (accessToken) {
      const channelIds = Array.isArray(metadata?.channelIds)
        ? metadata.channelIds.filter(
            (item): item is string => typeof item === "string" && item.length > 0
          )
        : undefined;
      const events = await readSlackHistory({
        workspaceId,
        accessToken,
        channelIds,
      });
      return {
        events,
        cursor: `${this.provider}-${Date.now()}`,
        authMode: "oauth" as const,
      };
    }

    return buildMockResult(workspaceId, this.provider);
  }

  async deltaSync(params: SyncParams) {
    return this.initialSync(params);
  }

  async handleWebhook(workspaceId: string, payload: unknown) {
    const event = slackPayloadSchema.parse(payload);
    return {
      events: [
        {
          id: `${this.provider}-${event.channel}-${Date.now()}`,
          workspaceId,
          provider: this.provider,
          externalId: `${event.channel}-${Date.now()}`,
          eventType: "slack_message",
          sourceTimestamp: new Date().toISOString(),
          threadRef: event.channel,
          payload: event,
        },
      ],
      cursor: `${this.provider}-${Date.now()}`,
      authMode: "mock" as const,
    };
  }
}

class JiraConnector implements SourceConnector {
  provider: SourceProvider = "jira";

  async initialSync({ workspaceId }: SyncParams) {
    return buildMockResult(workspaceId, this.provider);
  }

  async deltaSync({ workspaceId }: SyncParams) {
    return buildMockResult(workspaceId, this.provider);
  }

  async handleWebhook(workspaceId: string, payload: unknown) {
    const event = jiraPayloadSchema.parse(payload);
    return {
      events: [
        {
          id: `${this.provider}-${event.key}`,
          workspaceId,
          provider: this.provider,
          externalId: event.key,
          eventType: "jira_issue",
          sourceTimestamp: event.dueDate ?? new Date().toISOString(),
          payload: event,
        },
      ],
      cursor: `${this.provider}-${Date.now()}`,
      authMode: "mock" as const,
    };
  }
}

export const CONNECTORS: Record<Exclude<SourceProvider, "docs">, SourceConnector> = {
  gmail: new GmailConnector(),
  calendar: new CalendarConnector(),
  slack: new SlackConnector(),
  jira: new JiraConnector(),
};
