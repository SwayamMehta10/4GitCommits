import calendar from "@/data/demo/calendar.json";
import docs from "@/data/demo/docs.json";
import emails from "@/data/demo/emails.json";
import jira from "@/data/demo/jira.json";
import meetings from "@/data/demo/meetings.json";
import { slugify } from "@/lib/utils/text";
import type {
  DemoWorkspace,
  Person,
  RawCalendarEvent,
  RawDocument,
  RawEmailThread,
  RawJiraIssue,
  RawMeetingTranscript,
} from "@/types/domain";

const PERSON_DIRECTORY: Record<string, string> = {
  "Olivia Chen": "Product lead",
  "Rafael Kim": "Engineering manager",
  "Maya Patel": "Finance and pricing",
  "Noah Brooks": "Growth and revenue ops",
  "Jordan Lee": "Support lead",
  "Sana Iqbal": "Program manager",
  "Priya Raman": "Legal counsel",
};

export const TOPIC_CATALOG = [
  {
    id: "topic-launch-readiness",
    label: "Launch readiness",
    keywords: ["launch readiness", "launch", "rollout", "go/no-go", "release"],
  },
  {
    id: "topic-pricing-exception",
    label: "Pricing exception",
    keywords: [
      "pricing exception",
      "exception language",
      "lighthouse",
      "gross margin",
    ],
  },
  {
    id: "topic-load-testing",
    label: "Load testing",
    keywords: ["load test", "load testing", "traffic", "rehearsal", "performance"],
  },
  {
    id: "topic-legal-signoff",
    label: "Legal sign-off",
    keywords: ["legal", "sign-off", "approval", "approved", "terms"],
  },
  {
    id: "topic-support-coverage",
    label: "Support coverage",
    keywords: ["support", "rollback", "macros", "escalation", "customer comms"],
  },
];

export function getDemoWorkspace(): DemoWorkspace {
  return {
    id: "workspace-launch-week",
    name: "Acme launch week",
    story:
      "A product team is pushing toward a Friday launch while pricing and legal issues remain undocumented.",
    emails: emails as RawEmailThread[],
    meetings: meetings as RawMeetingTranscript[],
    calendar: calendar as RawCalendarEvent[],
    jira: jira as RawJiraIssue[],
    docs: docs as RawDocument[],
  };
}

export function getPeopleForWorkspace(workspace: DemoWorkspace): Person[] {
  const names = new Set<string>();

  for (const source of [
    ...workspace.emails.flatMap((entry) => entry.participants),
    ...workspace.meetings.flatMap((entry) => entry.participants),
    ...workspace.calendar.flatMap((entry) => entry.attendees),
  ]) {
    names.add(source);
  }

  for (const issue of workspace.jira) {
    if (issue.owner) {
      names.add(issue.owner);
    }
  }

  for (const doc of workspace.docs) {
    if (doc.owner) {
      names.add(doc.owner);
    }
  }

  return [...names]
    .sort((left, right) => left.localeCompare(right))
    .map((name) => ({
      id: `person-${slugify(name)}`,
      name,
      role: PERSON_DIRECTORY[name],
    }));
}

export function getTopicLabel(topicId: string) {
  return TOPIC_CATALOG.find((topic) => topic.id === topicId)?.label ?? topicId;
}
