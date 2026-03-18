import { CONNECTOR_LABELS } from "@/lib/live/constants";
import { clampPercentage } from "@/lib/utils/text";
import type {
  ChangeSummary,
  ConnectorState,
  DecisionSignal,
  MeetingAlert,
  NormalizedSource,
  SourceFreshness,
  WorkspaceSnapshot,
} from "@/types/domain";

function minutesSince(timestamp?: string) {
  if (!timestamp) {
    return null;
  }

  return Math.max(
    0,
    Math.round((Date.now() - new Date(timestamp).getTime()) / (1000 * 60))
  );
}

export function buildSourceFreshness(
  connectorStates: ConnectorState[]
): SourceFreshness {
  const providers = connectorStates.map((state) => {
    const ageMinutes = minutesSince(state.lastSyncedAt);
    const status =
      ageMinutes === null
        ? "offline"
        : ageMinutes <= 90
          ? "fresh"
          : "stale";

    return {
      provider: state.provider,
      label: CONNECTOR_LABELS[state.provider],
      ageMinutes,
      status,
    } as const;
  });

  const connected = providers.filter((provider) => provider.ageMinutes !== null);
  const freshnessScore =
    connected.length === 0
      ? 0
      : connected.reduce((sum, provider) => {
          const age = provider.ageMinutes ?? 999;
          return sum + Math.max(0, 100 - Math.min(100, age));
        }, 0) / connected.length;

  return {
    overallScore: clampPercentage(freshnessScore),
    providers,
  };
}

export function buildChangeSummary(
  previousSnapshot: WorkspaceSnapshot | null,
  nextSnapshot: WorkspaceSnapshot
): ChangeSummary {
  if (!previousSnapshot) {
    return {
      headline: "First live sync completed.",
      comparedAt: nextSnapshot.loadedAt,
      newSourceCount: nextSnapshot.normalizedSources.length,
      newRiskCount: nextSnapshot.twin.risks.length,
      resolvedRiskCount: 0,
      newActionCount: nextSnapshot.actionProposals.length,
      highlights: [
        `${nextSnapshot.normalizedSources.length} sources were ingested into the live workspace.`,
        `${nextSnapshot.twin.risks.length} risks and ${nextSnapshot.actionProposals.length} action proposals were generated.`,
      ],
    };
  }

  const previousRiskIds = new Set(previousSnapshot.twin.risks.map((risk) => risk.id));
  const nextRiskIds = new Set(nextSnapshot.twin.risks.map((risk) => risk.id));
  const previousActionIds = new Set(
    previousSnapshot.actionProposals.map((proposal) => proposal.id)
  );

  const newRiskCount = nextSnapshot.twin.risks.filter((risk) => !previousRiskIds.has(risk.id)).length;
  const resolvedRiskCount = previousSnapshot.twin.risks.filter(
    (risk) => !nextRiskIds.has(risk.id)
  ).length;
  const newSourceCount = Math.max(
    0,
    nextSnapshot.normalizedSources.length - previousSnapshot.normalizedSources.length
  );
  const newActionCount = nextSnapshot.actionProposals.filter(
    (proposal) => !previousActionIds.has(proposal.id)
  ).length;

  return {
    headline:
      newSourceCount > 0
        ? "New evidence changed the operating picture."
        : "The latest rerun refreshed risk and action state.",
    comparedAt: previousSnapshot.loadedAt,
    newSourceCount,
    newRiskCount,
    resolvedRiskCount,
    newActionCount,
    highlights: [
      `${newSourceCount} new source${newSourceCount === 1 ? "" : "s"} landed since the last run.`,
      `${newRiskCount} new risk${newRiskCount === 1 ? "" : "s"} appeared and ${resolvedRiskCount} resolved.`,
      `${newActionCount} fresh action proposal${newActionCount === 1 ? "" : "s"} entered the queue.`,
    ],
  };
}

export function buildMeetingHeatmap(
  sources: NormalizedSource[],
  alerts: MeetingAlert[]
) {
  const alertMap = new Map(alerts.map((alert) => [alert.meetingId, alert.score]));
  const buckets = new Map<string, { label: string; count: number; avgScore: number }>();

  for (const source of sources.filter((item) => item.kind === "calendar")) {
    const date = new Date(source.occurredAt);
    const day = date.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
    const hour = String(date.getUTCHours()).padStart(2, "0");
    const key = `${day}-${hour}`;
    const current = buckets.get(key) ?? { label: `${day} ${hour}:00`, count: 0, avgScore: 0 };
    const nextCount = current.count + 1;
    const score = alertMap.get(source.id) ?? 0;

    buckets.set(key, {
      label: current.label,
      count: nextCount,
      avgScore: Math.round((current.avgScore * current.count + score) / nextCount),
    });
  }

  return [...buckets.values()].sort((left, right) => left.label.localeCompare(right.label));
}

export function buildConfidenceWaterfall(signal?: DecisionSignal) {
  if (!signal) {
    return [];
  }

  return [
    { label: "Evidence", value: Math.round(signal.evidenceCoverage * 100), tone: "forest" },
    {
      label: "Stakeholders",
      value: Math.round(signal.stakeholderCoverage * 100),
      tone: "forest",
    },
    {
      label: "Documentation",
      value: Math.round(signal.documentationCoverage * 100),
      tone: "gold",
    },
    {
      label: "Freshness",
      value: Math.round(signal.freshnessScore * 100),
      tone: "forest",
    },
    {
      label: "Contradiction",
      value: Math.round(signal.contradictionScore * 100),
      tone: "signal",
    },
    {
      label: "Blocker pressure",
      value: Math.round(signal.blockerPressure * 100),
      tone: "signal",
    },
  ] as const;
}
