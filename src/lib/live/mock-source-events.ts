import { getDemoWorkspace } from "@/lib/demo/load-demo";
import { slugify } from "@/lib/utils/text";
import type { NormalizedSourceEvent, SourceProvider } from "@/types/domain";

type ProviderSeed = Record<SourceProvider, Omit<NormalizedSourceEvent, "workspaceId">[]>;

function createEvent(
  provider: SourceProvider,
  externalId: string,
  sourceTimestamp: string,
  eventType: string,
  payload: Record<string, unknown>,
  extras: Partial<Omit<NormalizedSourceEvent, "workspaceId" | "provider" | "externalId" | "sourceTimestamp" | "eventType" | "payload">> = {}
) {
  return {
    id: `${provider}-${slugify(externalId)}`,
    provider,
    externalId,
    eventType,
    sourceTimestamp,
    payload,
    checksum: `${provider}:${externalId}:${sourceTimestamp}`,
    ...extras,
  } satisfies Omit<NormalizedSourceEvent, "workspaceId">;
}

export function getMockConnectorSeed(): ProviderSeed {
  const workspace = getDemoWorkspace();

  return {
    gmail: workspace.emails.map((email) =>
      createEvent("gmail", email.id, email.occurredAt, "email_thread", {
        subject: email.subject,
        participants: email.participants,
        occurredAt: email.occurredAt,
        tags: email.tags,
        body: email.body,
      }, { threadRef: email.id })
    ),
    calendar: workspace.calendar.map((event) =>
      createEvent("calendar", event.id, event.startAt, "calendar_event", {
        title: event.title,
        startAt: event.startAt,
        endAt: event.endAt,
        attendees: event.attendees,
        recurringKey: event.recurringKey,
        agenda: event.agenda,
        notes: event.notes,
      }, { entityRefs: [event.recurringKey] })
    ),
    slack: [
      createEvent("slack", "slack-launch-ops-1", "2026-03-11T17:20:00.000Z", "slack_message", {
        channel: "#launch-ops",
        participants: ["Olivia Chen", "Maya Patel", "Rafael Kim"],
        tags: ["launch readiness", "pricing exception"],
        subject: "Launch ops thread",
        text: [
          "Decision: Keep Friday as the internal readiness checkpoint unless legal clears the pricing exception by Thursday.",
          "Task: Maya Patel to attach the pricing exception memo by 2026-03-13.",
          "Blocker: Legal sign-off is still open for the Lighthouse exception.",
        ].join("\n"),
      }, { threadRef: "slack-thread-launch-ops" }),
      createEvent("slack", "slack-launch-ops-2", "2026-03-12T18:05:00.000Z", "slack_message", {
        channel: "#launch-ops",
        participants: ["Rafael Kim", "Jordan Lee", "Sana Iqbal"],
        tags: ["launch readiness", "support coverage"],
        subject: "Support rollout thread",
        text: [
          "Task: Jordan Lee to finalize rollback macros by 2026-03-13.",
          "Question: Do we have customer comms approved if launch slips?",
          "Blocker: Support macros are still blocked on the final pricing language.",
        ].join("\n"),
      }, { threadRef: "slack-thread-launch-ops" }),
    ],
    jira: workspace.jira.map((issue) =>
      createEvent("jira", issue.id, issue.dueDate ?? "2026-03-13T18:00:00.000Z", "jira_issue", {
        key: issue.key,
        title: issue.title,
        owner: issue.owner,
        dueDate: issue.dueDate,
        status: issue.status,
        topicHints: issue.topicHints,
        description: issue.description,
      })
    ),
    docs: [],
  };
}

export function getMockEventsForProvider(
  workspaceId: string,
  provider: SourceProvider
): NormalizedSourceEvent[] {
  return getMockConnectorSeed()[provider].map((event) => ({
    ...event,
    workspaceId,
  }));
}
