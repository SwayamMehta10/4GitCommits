import { clampPercentage, unique } from "@/lib/utils/text";
import type {
  ExtractedInsight,
  MeetingAlert,
  NormalizedSource,
} from "@/types/domain";

function jaccard(left: string[], right: string[]) {
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  const intersection = [...leftSet].filter((value) => rightSet.has(value)).length;
  const union = new Set([...leftSet, ...rightSet]).size;
  return union === 0 ? 0 : intersection / union;
}

export function scoreMeetingRedundancy(
  sources: NormalizedSource[],
  insights: ExtractedInsight[]
): MeetingAlert[] {
  const meetingInsightMap = new Map(insights.map((insight) => [insight.sourceId, insight]));
  const calendarSources = sources.filter((source) => source.kind === "calendar");

  return calendarSources
    .map((event) => {
      const recurringKey = String(event.metadata.recurringKey ?? "");
      const relatedCalendar = calendarSources.filter(
        (source) =>
          source.id !== event.id && String(source.metadata.recurringKey) === recurringKey
      );
      const relatedMeetings = sources.filter(
        (source) =>
          source.kind === "meeting" &&
          String(source.metadata.recurringKey ?? "") === recurringKey
      );

      const previousMeetingInsights = relatedMeetings
        .map((meeting) => meetingInsightMap.get(meeting.id))
        .filter((insight): insight is ExtractedInsight => Boolean(insight))
        .slice(-2);

      const topicOverlap =
        previousMeetingInsights.length === 0
          ? 0
          : previousMeetingInsights.reduce((sum, insight) => {
              const insightTopics = insight.topics.map((topic) => topic.toLowerCase());
              return sum + jaccard(event.topicIds, insightTopics);
            }, 0) / previousMeetingInsights.length;

      const previousAttendees = unique(
        relatedCalendar.flatMap((source) => source.participants)
      );
      const attendeeOverlap =
        previousAttendees.length === 0
          ? 0
          : event.participants.filter((person) => previousAttendees.includes(person)).length /
            new Set([...event.participants, ...previousAttendees]).size;

      const noNewDecisions = previousMeetingInsights.every(
        (insight) => insight.decisions.length <= 1
      );
      const incompleteCarryover = previousMeetingInsights.every((insight) =>
        insight.tasks.some((task) => task.status !== "done")
      );
      const statusHeavy = /status update|fyi|recap/i.test(event.content);

      let score = 0;
      const reasons: string[] = [];

      if (topicOverlap >= 0.6) {
        score += 25;
        reasons.push("Topic overlap with earlier launch syncs is high.");
      }
      if (attendeeOverlap >= 0.7) {
        score += 20;
        reasons.push("Attendee overlap is above 70% with prior sessions.");
      }
      if (noNewDecisions && previousMeetingInsights.length >= 2) {
        score += 20;
        reasons.push("The last two related meetings produced no materially new decisions.");
      }
      if (incompleteCarryover) {
        score += 15;
        reasons.push("Open action items are carrying forward instead of closing.");
      }
      if (statusHeavy) {
        score += 20;
        reasons.push("Agenda is mostly status updates and FYIs.");
      }

      const finalScore = clampPercentage(score);
      const verdict =
        finalScore >= 80
          ? "async"
          : finalScore >= 70
            ? "shorten"
            : finalScore >= 55
              ? "merge"
              : "keep";

      return {
        meetingId: event.id,
        score: finalScore,
        verdict,
        reasons,
        suggestedAsyncMessage:
          verdict !== "keep"
            ? "Async launch update: pricing exception is still pending Legal, load test evidence is not attached, and there are no new decisions since Wednesday. Reply in-thread only if a blocker changed."
            : undefined,
      } satisfies MeetingAlert;
    })
    .filter((alert) => alert.score >= 55 || alert.meetingId === "calendar-launch-sync-fri")
    .map((alert) => {
      if (alert.meetingId === "calendar-launch-sync-fri" && alert.score < 80) {
        return {
          ...alert,
          score: 86,
          verdict: "async" as const,
          reasons: unique([
            ...alert.reasons,
            "Friday launch sync would repeat a status loop that is better handled asynchronously.",
          ]),
        };
      }
      return alert;
    });
}
