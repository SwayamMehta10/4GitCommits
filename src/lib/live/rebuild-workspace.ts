import type {
  DemoWorkspace,
  NormalizedSourceEvent,
  RawCalendarEvent,
  RawDocument,
  RawEmailThread,
  RawJiraIssue,
  RawMeetingTranscript,
} from "@/types/domain";

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function rebuildWorkspaceFromEvents({
  workspaceId,
  workspaceName,
  story,
  sourceEvents,
}: {
  workspaceId: string;
  workspaceName: string;
  story: string;
  sourceEvents: NormalizedSourceEvent[];
}): DemoWorkspace {
  const emails: RawEmailThread[] = [];
  const meetings: RawMeetingTranscript[] = [];
  const calendar: RawCalendarEvent[] = [];
  const jira: RawJiraIssue[] = [];
  const docs: RawDocument[] = [];

  for (const event of sourceEvents) {
    if (event.provider === "gmail") {
      emails.push({
        id: event.externalId,
        subject: String(event.payload.subject ?? "Gmail thread"),
        participants: asStringArray(event.payload.participants),
        occurredAt: String(event.payload.occurredAt ?? event.sourceTimestamp),
        tags: asStringArray(event.payload.tags),
        body: String(event.payload.body ?? event.payload.snippet ?? ""),
      });
      continue;
    }

    if (event.provider === "slack") {
      emails.push({
        id: event.externalId,
        subject: String(event.payload.subject ?? event.payload.channel ?? "Slack thread"),
        participants: asStringArray(event.payload.participants),
        occurredAt: event.sourceTimestamp,
        tags: asStringArray(event.payload.tags),
        body: String(event.payload.text ?? ""),
      });
      continue;
    }

    if (event.provider === "calendar") {
      calendar.push({
        id: event.externalId,
        title: String(event.payload.title ?? "Calendar event"),
        startAt: String(event.payload.startAt ?? event.sourceTimestamp),
        endAt: String(event.payload.endAt ?? event.sourceTimestamp),
        attendees: asStringArray(event.payload.attendees),
        recurringKey: String(event.payload.recurringKey ?? event.externalId),
        agenda: String(event.payload.agenda ?? ""),
        notes:
          typeof event.payload.notes === "string" ? event.payload.notes : undefined,
      });
      continue;
    }

    if (event.provider === "jira") {
      jira.push({
        id: event.externalId,
        key: String(event.payload.key ?? event.externalId),
        title: String(event.payload.title ?? "Jira issue"),
        owner:
          typeof event.payload.owner === "string" ? event.payload.owner : undefined,
        dueDate:
          typeof event.payload.dueDate === "string" ? event.payload.dueDate : undefined,
        status:
          event.payload.status === "open" ||
          event.payload.status === "in_progress" ||
          event.payload.status === "done" ||
          event.payload.status === "blocked"
            ? event.payload.status
            : "open",
        topicHints: asStringArray(event.payload.topicHints),
        description: String(event.payload.description ?? ""),
      });
      continue;
    }

    if (event.provider === "docs") {
      docs.push({
        id: event.externalId,
        title: String(event.payload.title ?? "Document"),
        owner:
          typeof event.payload.owner === "string" ? event.payload.owner : undefined,
        updatedAt: String(event.payload.updatedAt ?? event.sourceTimestamp),
        status:
          event.payload.status === "draft" || event.payload.status === "final"
            ? event.payload.status
            : "draft",
        topicHints: asStringArray(event.payload.topicHints),
        excerpt: String(event.payload.excerpt ?? ""),
      });
    }
  }

  return {
    id: workspaceId,
    name: workspaceName,
    story,
    emails,
    meetings,
    calendar,
    jira,
    docs,
  };
}
