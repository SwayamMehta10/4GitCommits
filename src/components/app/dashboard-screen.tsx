"use client";

import Link from "next/link";
import { buildConfidenceWaterfall, buildMeetingHeatmap } from "@/lib/live/analytics";
import { EmptyState } from "@/components/app/empty-state";
import { useWorkspace } from "@/components/providers/workspace-provider";

const ROLE_LABELS = {
  intake: "Intake Agent",
  twin: "Twin Agent",
  decision: "Decision Agent",
  action: "Action Agent",
} as const;

function MetricCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "forest" | "signal" | "gold";
}) {
  const toneClass =
    tone === "signal"
      ? "bg-[rgba(221,112,76,0.16)] text-[color:var(--signal)]"
      : tone === "gold"
        ? "bg-[rgba(215,168,93,0.2)] text-[color:var(--warning)]"
        : "bg-[rgba(45,119,81,0.16)] text-[color:var(--success)]";

  return (
    <div className="panel rounded-[1.6rem] p-4">
      <p className="label text-[color:var(--muted)]">{label}</p>
      <div className={`mt-4 inline-flex rounded-full px-4 py-2 text-2xl font-bold ${toneClass}`}>
        {value}
      </div>
    </div>
  );
}

function ConnectorCard({
  label,
  status,
  sourceCount,
  lastSyncedAt,
  action,
}: {
  label: string;
  status: string;
  sourceCount: number;
  lastSyncedAt?: string;
  action?: React.ReactNode;
}) {
  const tone =
    status === "connected"
      ? "bg-[rgba(45,119,81,0.16)] text-[color:var(--success)]"
      : status === "error"
        ? "bg-[rgba(221,112,76,0.16)] text-[color:var(--signal)]"
        : "bg-[rgba(215,168,93,0.18)] text-[color:var(--warning)]";

  return (
    <article className="rounded-[1.4rem] border border-[color:var(--line)] bg-white/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="label text-[color:var(--muted)]">Connector</p>
          <h4 className="mt-2 text-lg font-semibold text-[color:var(--deep-forest)]">{label}</h4>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tone}`}>
          {status}
        </span>
      </div>
      <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">
        {sourceCount} source{sourceCount === 1 ? "" : "s"} synced
        {lastSyncedAt ? ` • ${new Date(lastSyncedAt).toLocaleString()}` : ""}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </article>
  );
}

export function DashboardScreen() {
  const {
    snapshot,
    agentTrace,
    loadDemo,
    connectWorkspace,
    syncLiveProviders,
    connectProvider,
    seedSlackChannel,
    isBusy,
  } = useWorkspace();

  if (!snapshot) {
    return (
      <EmptyState
        eyebrow="Dashboard"
        title="Choose between a durable live workspace and the seeded backup demo."
        description="The live path uses persisted connector state, sync history, and a visible agent run trace. The demo path remains available as a deterministic fallback when credentials or providers are unavailable."
      />
    );
  }

  const isLive = snapshot.workspaceMode === "live";
  const traceRuns = agentTrace.length > 0 ? agentTrace : snapshot.agentRuns;
  const topLeak = snapshot.knowledgeLeaks[0];
  const topMeeting = snapshot.meetingAlerts[0];
  const topMeetingRisk = snapshot.meetingRiskAlerts[0];
  const riskyDecision = [...snapshot.decisionSimulations].sort(
    (left, right) => left.confidence - right.confidence
  )[0];
  const riskyMeetingSource = topMeetingRisk
    ? snapshot.normalizedSources.find((source) => source.id === topMeetingRisk.meetingId)
    : null;
  const riskySignal = snapshot.decisionSignals.find(
    (signal) => signal.decisionId === riskyDecision?.decisionId
  );
  const heatmap = buildMeetingHeatmap(snapshot.normalizedSources, snapshot.meetingAlerts).slice(
    0,
    8
  );
  const waterfall = buildConfidenceWaterfall(riskySignal);

  return (
    <div className="space-y-6">
      <section className="grid gap-6 lg:grid-cols-[1.3fr_0.95fr]">
        <div className="panel panel-strong animate-rise-in rounded-[2rem] px-6 py-6 sm:px-8">
          <p className="label text-[color:var(--muted)]">Weekly Brief</p>
          <div className="mt-4 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <h2 className="headline text-3xl leading-tight text-[color:var(--deep-forest)] sm:text-4xl">
                {snapshot.weeklySummary.headline}
              </h2>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-[color:var(--muted)] sm:text-base">
                {snapshot.weeklySummary.narrative}
              </p>
            </div>
            <div className="rounded-[1.5rem] border border-[color:var(--line)] bg-white/55 p-4">
              <p className="label text-[color:var(--muted)]">Mode</p>
              <p className="mt-3 max-w-xs text-sm leading-6 text-[color:var(--foreground)]">
                {isLive
                  ? "This workspace is backed by persisted live connector state and sync history."
                  : "This workspace is the deterministic backup demo and keeps the seeded artifacts intact."}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={isLive ? () => syncLiveProviders() : loadDemo}
                  disabled={isBusy}
                  className="rounded-full bg-[color:var(--deep-forest)] px-4 py-2 text-sm font-semibold text-white transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isLive ? "Sync all providers" : "Reload demo"}
                </button>
                <button
                  type="button"
                  onClick={isLive ? connectWorkspace : loadDemo}
                  disabled={isBusy}
                  className="rounded-full border border-[color:var(--line)] px-4 py-2 text-sm font-semibold text-[color:var(--deep-forest)] transition hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isLive ? "Open fresh live workspace" : "Keep demo ready"}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="panel rounded-[2rem] p-5">
          <p className="label text-[color:var(--muted)]">Delta Since Last Run</p>
          <h3 className="headline mt-2 text-2xl text-[color:var(--deep-forest)]">
            {snapshot.changeSummary.headline}
          </h3>
          <div className="mt-4 space-y-2 text-sm leading-6 text-[color:var(--muted)]">
            {snapshot.changeSummary.highlights.map((highlight) => (
              <div
                key={highlight}
                className="rounded-[1.1rem] border border-[color:var(--line)] bg-white/60 px-3 py-2"
              >
                {highlight}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <MetricCard
          label="Open commitments"
          value={snapshot.weeklySummary.actionItemsCount}
          tone="forest"
        />
        <MetricCard
          label="Risky decisions"
          value={snapshot.weeklySummary.riskyDecisionsCount}
          tone="signal"
        />
        <MetricCard
          label="Redundant meetings"
          value={snapshot.weeklySummary.redundantMeetingsCount}
          tone="gold"
        />
        <MetricCard
          label="Underprepared meetings"
          value={snapshot.weeklySummary.meetingRiskCount}
          tone="signal"
        />
        <MetricCard
          label="Undocumented topics"
          value={snapshot.weeklySummary.undocumentedTopicsCount}
          tone="signal"
        />
        <MetricCard
          label="Freshness score"
          value={snapshot.sourceFreshness.overallScore}
          tone={
            snapshot.sourceFreshness.overallScore >= 70
              ? "forest"
              : snapshot.sourceFreshness.overallScore >= 45
                ? "gold"
                : "signal"
          }
        />
      </section>

      <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-6">
          <div className="panel rounded-[1.8rem] p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="label text-[color:var(--muted)]">Connector Health</p>
                <h3 className="headline mt-2 text-2xl text-[color:var(--deep-forest)]">
                  Live provider state is visible.
                </h3>
              </div>
              <span className="rounded-full border border-[color:var(--line)] bg-white/70 px-3 py-1 text-xs font-semibold text-[color:var(--muted)]">
                {isLive ? "Supabase-backed" : "Demo fallback"}
              </span>
            </div>
            <div className="mt-5 grid gap-3">
              {isLive && snapshot.connectorStates.length > 0 ? (
                snapshot.connectorStates.map((state) => (
                  <ConnectorCard
                    key={state.provider}
                    label={state.label}
                    status={state.status}
                    sourceCount={state.sourceCount}
                    lastSyncedAt={state.lastSyncedAt}
                    action={
                      state.status === "connected" ? (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              syncLiveProviders([
                                state.provider as "gmail" | "calendar" | "slack" | "jira",
                              ])
                            }
                            className="rounded-full border border-[color:var(--line)] px-3 py-2 text-xs font-semibold text-[color:var(--deep-forest)] transition hover:bg-white/80"
                          >
                            Sync {state.label}
                          </button>
                          {state.provider === "slack" ? (
                            <button
                              type="button"
                              onClick={() => {
                                const channelId = window.prompt(
                                  "Enter the Slack channel ID to seed with the mock launch-week messages."
                                );

                                if (channelId) {
                                  void seedSlackChannel(channelId);
                                }
                              }}
                              className="rounded-full border border-[color:var(--line)] px-3 py-2 text-xs font-semibold text-[color:var(--deep-forest)] transition hover:bg-white/80"
                            >
                              Seed Slack Data
                            </button>
                          ) : null}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => connectProvider(state.provider as "gmail" | "calendar" | "slack" | "jira")}
                          className="rounded-full border border-[color:var(--line)] px-3 py-2 text-xs font-semibold text-[color:var(--deep-forest)] transition hover:bg-white/80"
                        >
                          Connect {state.label}
                        </button>
                      )
                    }
                  />
                ))
              ) : (
                <div className="rounded-[1.4rem] border border-dashed border-[color:var(--line)] bg-white/45 p-4 text-sm leading-6 text-[color:var(--muted)]">
                  Demo mode keeps the connector architecture offline while the seeded backup story stays fully functional.
                </div>
              )}
            </div>
          </div>

          <div className="panel rounded-[1.8rem] p-5">
            <p className="label text-[color:var(--muted)]">Sync History</p>
            <h3 className="mt-2 text-xl font-semibold text-[color:var(--deep-forest)]">
              Recent pipeline activity
            </h3>
            <div className="mt-4 space-y-3">
              {snapshot.syncJobs.length > 0 ? (
                snapshot.syncJobs.slice(0, 5).map((job) => (
                  <article
                    key={job.id}
                    className="rounded-[1.3rem] border border-[color:var(--line)] bg-white/60 p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-[color:var(--deep-forest)]">
                        {job.provider}
                      </span>
                      <span className="rounded-full bg-[rgba(22,52,41,0.08)] px-3 py-1 text-xs font-semibold text-[color:var(--deep-forest)]">
                        {job.status}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-[color:var(--muted)]">
                      {job.message}
                    </p>
                  </article>
                ))
              ) : (
                <div className="rounded-[1.3rem] border border-dashed border-[color:var(--line)] bg-white/45 p-4 text-sm leading-6 text-[color:var(--muted)]">
                  No live sync history yet. The demo workspace bypasses connector jobs entirely.
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="panel rounded-[2rem] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="label text-[color:var(--muted)]">Visible Agent Trace</p>
              <h3 className="headline mt-2 text-2xl text-[color:var(--deep-forest)]">
                The operating memory stays readable.
              </h3>
            </div>
            <span className="rounded-full border border-[color:var(--line)] bg-white/70 px-3 py-1 text-xs font-semibold text-[color:var(--muted)]">
              {snapshot.weeklySummary.agentMode === "openrouter"
                ? "OpenRouter"
                : "Deterministic"}
            </span>
          </div>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            {traceRuns.map((agentRun) => (
              <article
                key={agentRun.id}
                className="rounded-[1.5rem] border border-[color:var(--line)] bg-white/55 p-4"
              >
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="label text-[color:var(--muted)]">{ROLE_LABELS[agentRun.role]}</p>
                    <h4 className="mt-2 text-lg font-semibold text-[color:var(--deep-forest)]">
                      {agentRun.headline}
                    </h4>
                  </div>
                  <span className="rounded-full bg-[rgba(22,52,41,0.08)] px-3 py-1 text-xs font-semibold text-[color:var(--deep-forest)]">
                    {agentRun.durationMs}ms
                  </span>
                </div>
                <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">
                  {agentRun.summary}
                </p>
                <ul className="mt-4 space-y-2 text-sm text-[color:var(--foreground)]">
                  {agentRun.notes.map((note) => (
                    <li key={note} className="rounded-2xl bg-white/65 px-3 py-2">
                      {note}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-4">
        <div className="panel rounded-[1.7rem] p-5">
          <p className="label text-[color:var(--muted)]">Meeting overload</p>
          <h3 className="mt-3 text-xl font-semibold text-[color:var(--deep-forest)]">
            {topMeeting?.verdict === "async"
              ? "Friday Launch Sync should move async."
              : "Meeting load is under control."}
          </h3>
          <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">
            {topMeeting?.reasons[0] ?? "No high-confidence redundancy alert detected."}
          </p>
        </div>

        <div className="panel rounded-[1.7rem] p-5">
          <p className="label text-[color:var(--muted)]">Meeting risk</p>
          <h3 className="mt-3 text-xl font-semibold text-[color:var(--deep-forest)]">
            {topMeetingRisk
              ? `${riskyMeetingSource?.title ?? "Upcoming meeting"} is ${topMeetingRisk.severity} risk.`
              : "No underprepared meeting detected."}
          </h3>
          <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">
            {topMeetingRisk?.reasons[0] ??
              "All upcoming meetings have the necessary people and supporting material."}
          </p>
        </div>

        <div className="panel rounded-[1.7rem] p-5">
          <p className="label text-[color:var(--muted)]">Knowledge leak</p>
          <h3 className="mt-3 text-xl font-semibold text-[color:var(--deep-forest)]">
            {topLeak
              ? `${topLeak.topic} is still tribal knowledge.`
              : "Documentation coverage is stable."}
          </h3>
          <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">
            {topLeak
              ? `${topLeak.sources.length} sources mention it, but no canonical document exists yet.`
              : snapshot.docsCoverage.message}
          </p>
        </div>

        <div className="panel rounded-[1.7rem] p-5">
          <p className="label text-[color:var(--muted)]">Decision pressure</p>
          <h3 className="mt-3 text-xl font-semibold text-[color:var(--deep-forest)]">
            {riskyDecision
              ? `${Math.round(riskyDecision.confidence * 100)}% confidence on the launch call`
              : "No risky launch call detected."}
          </h3>
          <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">
            {riskyDecision?.recommendedAlternative ??
              "The current decision set is well-supported by evidence."}
          </p>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="panel rounded-[1.8rem] p-5">
          <p className="label text-[color:var(--muted)]">Meeting Load Heatmap</p>
          <h3 className="mt-2 text-2xl font-semibold text-[color:var(--deep-forest)]">
            Time slots accumulating recurring drag
          </h3>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {heatmap.map((cell) => (
              <article
                key={cell.label}
                className="rounded-[1.3rem] border border-[color:var(--line)] bg-white/60 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[color:var(--deep-forest)]">
                    {cell.label}
                  </span>
                  <span className="rounded-full bg-[rgba(215,168,93,0.18)] px-3 py-1 text-xs font-semibold text-[color:var(--warning)]">
                    {cell.count} mtg
                  </span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[color:var(--muted)]">
                  Average redundancy score: {cell.avgScore}
                </p>
              </article>
            ))}
          </div>
        </div>

        <div className="panel rounded-[1.8rem] p-5">
          <p className="label text-[color:var(--muted)]">Decision Confidence Waterfall</p>
          <h3 className="mt-2 text-2xl font-semibold text-[color:var(--deep-forest)]">
            What is moving the main launch call
          </h3>
          <div className="mt-5 space-y-3">
            {waterfall.map((step) => (
              <article
                key={step.label}
                className="rounded-[1.3rem] border border-[color:var(--line)] bg-white/60 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[color:var(--deep-forest)]">
                    {step.label}
                  </span>
                  <span className="text-sm font-semibold text-[color:var(--muted)]">
                    {step.value}%
                  </span>
                </div>
                <div className="mt-3 h-3 overflow-hidden rounded-full bg-[rgba(22,52,41,0.08)]">
                  <div
                    className={`h-full rounded-full ${
                      step.tone === "signal"
                        ? "bg-[color:var(--signal)]"
                        : step.tone === "gold"
                          ? "bg-[color:var(--warning)]"
                          : "bg-[color:var(--success)]"
                    }`}
                    style={{ width: `${step.value}%` }}
                  />
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="panel rounded-[2rem] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="label text-[color:var(--muted)]">Action Queue Preview</p>
            <h3 className="headline mt-2 text-2xl text-[color:var(--deep-forest)]">
              Provider-aware actions stay queued behind approval.
            </h3>
          </div>
          <Link
            href="/actions"
            className="rounded-full border border-[color:var(--line)] px-4 py-2 text-sm font-semibold text-[color:var(--deep-forest)] transition hover:bg-white/70"
          >
            Open action queue
          </Link>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {snapshot.actionProposals.map((proposal) => (
            <article
              key={proposal.id}
              className="rounded-[1.4rem] border border-[color:var(--line)] bg-white/55 p-4"
            >
              <div className="flex items-center justify-between gap-4">
                <p className="text-base font-semibold text-[color:var(--deep-forest)]">
                  {proposal.title}
                </p>
                <span className="rounded-full bg-[rgba(22,52,41,0.08)] px-3 py-1 text-xs font-semibold text-[color:var(--deep-forest)]">
                  {proposal.provider}
                </span>
              </div>
              <ul className="mt-4 space-y-2 text-sm leading-6 text-[color:var(--muted)]">
                {proposal.rationale.slice(0, 2).map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
