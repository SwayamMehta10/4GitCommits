import { TOPIC_CATALOG, getTopicLabel } from "@/lib/demo/load-demo";
import {
  canonicalize,
  clamp,
  firstSentence,
  slugify,
  sortByDate,
  unique,
} from "@/lib/utils/text";
import type {
  Decision,
  DecisionStatus,
  DemoWorkspace,
  ExtractedInsight,
  NormalizedSource,
  Task,
  TaskStatus,
} from "@/types/domain";

const TASK_PREFIX = /^(Action|Task):\s*/i;
const DECISION_PREFIX = /^Decision:\s*/i;
const BLOCKER_PREFIX = /^Blocker:\s*/i;
const QUESTION_PREFIX = /^(Question|Open Question):\s*/i;
const DATE_PATTERN = /\b(20\d{2}-\d{2}-\d{2})\b/;

function parseTopicIds(content: string, topicHints: string[] = []) {
  const haystack = `${content}\n${topicHints.join("\n")}`.toLowerCase();
  return unique(
    TOPIC_CATALOG.filter((topic) =>
      topic.keywords.some((keyword) => haystack.includes(keyword))
    ).map((topic) => topic.id)
  );
}

function inferOwner(text: string, participants: string[]) {
  const lowered = text.toLowerCase();
  return participants.find((person) => lowered.includes(person.toLowerCase()));
}

function inferTaskStatus(text: string): TaskStatus {
  const lowered = text.toLowerCase();
  if (lowered.includes("blocked") || lowered.includes("pending")) {
    return "blocked";
  }
  if (lowered.includes("done") || lowered.includes("complete")) {
    return "done";
  }
  if (lowered.includes("in progress")) {
    return "in_progress";
  }
  return "open";
}

function inferDecisionStatus(text: string): DecisionStatus {
  const lowered = text.toLowerCase();
  if (
    lowered.includes("blocked") ||
    lowered.includes("cannot") ||
    lowered.includes("pending")
  ) {
    return "blocked";
  }
  if (
    lowered.includes("tentative") ||
    lowered.includes("if ") ||
    lowered.includes("target")
  ) {
    return "tentative";
  }
  return "confirmed";
}

function calculateTaskConfidence(task: Pick<Task, "owner" | "dueDate" | "status">) {
  let confidence = 0.52;

  if (task.owner) {
    confidence += 0.14;
  }
  if (task.dueDate) {
    confidence += 0.08;
  }
  if (task.status === "blocked") {
    confidence -= 0.12;
  }

  return clamp(confidence);
}

function calculateDecisionConfidence(
  text: string,
  decision: Pick<Decision, "status" | "sourceIds">
) {
  let confidence = 0.54 + (decision.sourceIds.length - 1) * 0.08;
  const lowered = text.toLowerCase();

  if (decision.status === "confirmed") {
    confidence += 0.1;
  }
  if (decision.status === "tentative") {
    confidence -= 0.07;
  }
  if (decision.status === "blocked") {
    confidence -= 0.18;
  }
  if (lowered.includes("if ") || lowered.includes("pending")) {
    confidence -= 0.08;
  }

  return clamp(confidence);
}

function buildSummary(
  source: NormalizedSource,
  decisions: Decision[],
  tasks: Task[],
  blockers: string[]
) {
  const topicLabels = source.topicIds.slice(0, 3).map(getTopicLabel);
  const topicSummary =
    topicLabels.length > 0 ? topicLabels.join(", ") : source.kind;
  return `${source.title} focused on ${topicSummary}. ${decisions.length} decision${
    decisions.length === 1 ? "" : "s"
  }, ${tasks.length} action item${tasks.length === 1 ? "" : "s"}, ${
    blockers.length
  } blocker${blockers.length === 1 ? "" : "s"}.`;
}

function createSourceExcerpt(content: string) {
  const sentence = firstSentence(content);
  return sentence.length > 180 ? `${sentence.slice(0, 177)}...` : sentence;
}

export function normalizeWorkspace(workspace: DemoWorkspace): NormalizedSource[] {
  const emailSources: NormalizedSource[] = workspace.emails.map((email) => ({
    id: email.id,
    kind: "email",
    title: email.subject,
    occurredAt: email.occurredAt,
    participants: email.participants,
    content: email.body,
    excerpt: createSourceExcerpt(email.body),
    topicIds: parseTopicIds(email.body, email.tags),
    metadata: {
      tags: email.tags,
    },
  }));

  const meetingSources: NormalizedSource[] = workspace.meetings.map((meeting) => ({
    id: meeting.id,
    kind: "meeting",
    title: meeting.title,
    occurredAt: meeting.occurredAt,
    participants: meeting.participants,
    content: meeting.transcript,
    excerpt: createSourceExcerpt(meeting.transcript),
    topicIds: parseTopicIds(meeting.transcript),
    metadata: {
      recurringKey: meeting.recurringKey,
    },
  }));

  const calendarSources: NormalizedSource[] = workspace.calendar.map((event) => ({
    id: event.id,
    kind: "calendar",
    title: event.title,
    occurredAt: event.startAt,
    participants: event.attendees,
    content: `${event.agenda}\n${event.notes ?? ""}`.trim(),
    excerpt: createSourceExcerpt(event.agenda),
    topicIds: parseTopicIds(`${event.agenda}\n${event.notes ?? ""}`),
    metadata: {
      recurringKey: event.recurringKey,
      startAt: event.startAt,
      endAt: event.endAt,
    },
  }));

  const jiraSources: NormalizedSource[] = workspace.jira.map((issue) => ({
    id: issue.id,
    kind: "jira",
    title: `${issue.key} ${issue.title}`,
    occurredAt: issue.dueDate ?? workspace.calendar[0]?.startAt ?? new Date().toISOString(),
    participants: issue.owner ? [issue.owner] : [],
    content: `${issue.title}\n${issue.description}`,
    excerpt: createSourceExcerpt(issue.description),
    topicIds: parseTopicIds(issue.description, issue.topicHints),
    metadata: {
      dueDate: issue.dueDate,
      status: issue.status,
      key: issue.key,
    },
  }));

  const docSources: NormalizedSource[] = workspace.docs.map((doc) => ({
    id: doc.id,
    kind: "doc",
    title: doc.title,
    occurredAt: doc.updatedAt,
    participants: doc.owner ? [doc.owner] : [],
    content: doc.excerpt,
    excerpt: createSourceExcerpt(doc.excerpt),
    topicIds: parseTopicIds(doc.excerpt, doc.topicHints),
    metadata: {
      status: doc.status,
    },
  }));

  return sortByDate(
    [...emailSources, ...meetingSources, ...calendarSources, ...jiraSources, ...docSources],
    (source) => source.occurredAt
  );
}

function extractTasksFromSource(source: NormalizedSource): Task[] {
  const explicitTasks = source.content
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => TASK_PREFIX.test(line))
    .map((line) => line.replace(TASK_PREFIX, "").trim());

  const jiraTask =
    source.kind === "jira"
      ? [
          {
            text: source.title.replace(/^[A-Z]+-\d+\s+/, ""),
            status: inferTaskStatus(String(source.metadata.status ?? "open")),
            dueDate:
              typeof source.metadata.dueDate === "string"
                ? source.metadata.dueDate
                : undefined,
            owner: source.participants[0],
          },
        ]
      : [];

  const parsedTasks = explicitTasks.map((taskText) => {
    const dueDate = taskText.match(DATE_PATTERN)?.[1];
    const owner = inferOwner(taskText, source.participants);
    const status = inferTaskStatus(taskText);
    const cleanTitle = taskText
      .replace(DATE_PATTERN, "")
      .replace(/\s+by\s+$/i, "")
      .replace(/\.$/, "")
      .trim();

    return {
      id: `task-${slugify(cleanTitle)}`,
      title: cleanTitle,
      owner,
      dueDate,
      status,
      confidence: calculateTaskConfidence({ owner, dueDate, status }),
      sourceIds: [source.id],
      topicIds: source.topicIds,
    } satisfies Task;
  });

  return [
    ...parsedTasks,
    ...jiraTask.map((task) => ({
      id: `task-${slugify(task.text)}`,
      title: task.text,
      owner: task.owner,
      dueDate: task.dueDate,
      status: task.status,
      confidence: calculateTaskConfidence(task),
      sourceIds: [source.id],
      topicIds: source.topicIds,
    })),
  ];
}

function extractDecisionsFromSource(source: NormalizedSource): Decision[] {
  return source.content
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => DECISION_PREFIX.test(line))
    .map((line) => line.replace(DECISION_PREFIX, "").trim())
    .map((text) => {
      const status = inferDecisionStatus(text);
      const decision: Decision = {
        id: `decision-${slugify(text)}`,
        text,
        status,
        confidence: 0,
        topicIds: source.topicIds,
        sourceIds: [source.id],
      };

      return {
        ...decision,
        confidence: calculateDecisionConfidence(text, decision),
      };
    });
}

function mergeTasks(tasks: Task[]) {
  const clusters = new Map<string, Task[]>();

  for (const task of tasks) {
    const key = canonicalize(task.title);
    const cluster = clusters.get(key) ?? [];
    cluster.push(task);
    clusters.set(key, cluster);
  }

  return [...clusters.values()].map((cluster) => {
    const first = cluster[0];
    const statuses = cluster.map((task) => task.status);
    const owner = cluster.find((task) => task.owner)?.owner;
    const dueDate = cluster.find((task) => task.dueDate)?.dueDate;
    const sourceIds = unique(cluster.flatMap((task) => task.sourceIds));
    const topicIds = unique(cluster.flatMap((task) => task.topicIds));
    const status = statuses.includes("blocked")
      ? "blocked"
      : statuses.includes("in_progress")
        ? "in_progress"
        : statuses.includes("done")
          ? "done"
          : "open";

    const confidence = clamp(
      Math.max(...cluster.map((task) => task.confidence)) +
        (sourceIds.length - 1) * 0.08 +
        (owner ? 0.05 : -0.06) +
        (dueDate ? 0.03 : -0.04)
    );

    return {
      ...first,
      owner,
      dueDate,
      status,
      sourceIds,
      topicIds,
      confidence,
    } satisfies Task;
  });
}

function mergeDecisions(decisions: Decision[]) {
  const clusters = new Map<string, Decision[]>();

  for (const decision of decisions) {
    const key = canonicalize(decision.text);
    const cluster = clusters.get(key) ?? [];
    cluster.push(decision);
    clusters.set(key, cluster);
  }

  return [...clusters.values()].map((cluster) => {
    const first = cluster[0];
    const sourceIds = unique(cluster.flatMap((decision) => decision.sourceIds));
    const topicIds = unique(cluster.flatMap((decision) => decision.topicIds));
    const statuses = cluster.map((decision) => decision.status);
    const status = statuses.includes("blocked")
      ? "blocked"
      : statuses.includes("tentative")
        ? "tentative"
        : "confirmed";

    const merged: Decision = {
      ...first,
      status,
      sourceIds,
      topicIds,
      confidence: 0,
    };

    return {
      ...merged,
      confidence: calculateDecisionConfidence(merged.text, merged),
    };
  });
}

export function extractWorkspaceInsights(normalizedSources: NormalizedSource[]) {
  const insights = normalizedSources.map((source) => {
    const decisions = extractDecisionsFromSource(source);
    const tasks = extractTasksFromSource(source);
    const blockers = source.content
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => BLOCKER_PREFIX.test(line))
      .map((line) => line.replace(BLOCKER_PREFIX, "").trim());
    const openQuestions = source.content
      .split("\n")
      .map((line) => line.trim())
      .filter(
        (line) => QUESTION_PREFIX.test(line) || (line.includes("?") && line.length > 10)
      )
      .map((line) => line.replace(QUESTION_PREFIX, "").trim());

    const insight: ExtractedInsight = {
      sourceId: source.id,
      summary: "",
      decisions,
      tasks,
      blockers,
      openQuestions,
      topics: source.topicIds.map(getTopicLabel),
      confidence: clamp(
        0.55 +
          decisions.length * 0.05 +
          tasks.length * 0.03 -
          blockers.length * 0.04 +
          source.topicIds.length * 0.02
      ),
    };

    return {
      ...insight,
      summary: buildSummary(source, decisions, tasks, blockers),
    };
  });

  return {
    insights,
    tasks: mergeTasks(insights.flatMap((insight) => insight.tasks)),
    decisions: mergeDecisions(insights.flatMap((insight) => insight.decisions)),
  };
}
