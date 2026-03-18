"use client";

import Link from "next/link";
import { buildConfidenceWaterfall } from "@/lib/live/analytics";
import { EmptyState } from "@/components/app/empty-state";
import { useWorkspace } from "@/components/providers/workspace-provider";

export function DecisionScreen({ decisionId }: { decisionId: string }) {
  const { snapshot, isBusy, simulateDecision } = useWorkspace();

  if (!snapshot) {
    return (
      <EmptyState
        eyebrow="Decision Simulator"
        title="Load the workspace to inspect launch confidence."
        description="The decision screen shows what evidence is missing, which stakeholders are absent, and what safer path the Decision Agent recommends."
      />
    );
  }

  const selectedDecision =
    snapshot.decisions.find((decision) => decision.id === decisionId) ?? snapshot.decisions[0];
  const simulation =
    snapshot.decisionSimulations.find(
      (item) => item.decisionId === selectedDecision?.id
    ) ?? snapshot.decisionSimulations[0];
  const signal =
    snapshot.decisionSignals.find((item) => item.decisionId === selectedDecision?.id) ??
    snapshot.decisionSignals[0];
  const waterfall = buildConfidenceWaterfall(signal);

  if (!selectedDecision || !simulation) {
    return (
      <EmptyState
        eyebrow="Decision Simulator"
        title="No decisions are available in the current snapshot."
        description="Reload the demo workspace to regenerate the launch decisions and their supporting evidence."
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <section className="panel panel-strong rounded-[2rem] p-6">
        <p className="label text-[color:var(--muted)]">Selected decision</p>
        <h2 className="headline mt-3 text-4xl leading-tight text-[color:var(--deep-forest)]">
          {selectedDecision.text}
        </h2>
        <div className="mt-6 flex flex-wrap items-center gap-6">
          <div className="flex h-28 w-28 items-center justify-center rounded-full border border-[color:var(--line)] bg-white/70">
            <div className="text-center">
              <div className="text-3xl font-bold text-[color:var(--deep-forest)]">
                {Math.round(simulation.confidence * 100)}%
              </div>
              <div className="label mt-1 text-[color:var(--muted)]">confidence</div>
            </div>
          </div>
          <div className="max-w-xl text-sm leading-7 text-[color:var(--muted)]">
            {simulation.recommendedAlternative ??
              "Confidence is strong enough for this decision to proceed without extra mitigation."}
          </div>
          <button
            type="button"
            onClick={() => simulateDecision(selectedDecision.id)}
            disabled={isBusy}
            className="rounded-full bg-[color:var(--deep-forest)] px-4 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Re-simulate
          </button>
        </div>

        <div className="mt-8 grid gap-4">
          {simulation.explanation.map((item) => (
            <article
              key={item}
              className="rounded-[1.4rem] border border-[color:var(--line)] bg-white/60 p-4 text-sm leading-6 text-[color:var(--foreground)]"
            >
              {item}
            </article>
          ))}
        </div>
      </section>

      <div className="space-y-6">
        <section className="panel rounded-[1.8rem] p-5">
          <p className="label text-[color:var(--muted)]">Missing evidence</p>
          <div className="mt-4 space-y-3">
            {simulation.missingEvidence.map((item) => (
              <div
                key={item}
                className="rounded-[1.3rem] bg-[rgba(215,168,93,0.18)] px-4 py-3 text-sm font-semibold text-[color:var(--warning)]"
              >
                {item}
              </div>
            ))}
          </div>
        </section>

        <section className="panel rounded-[1.8rem] p-5">
          <p className="label text-[color:var(--muted)]">Missing stakeholders</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {simulation.missingStakeholders.map((person) => (
              <span
                key={person}
                className="rounded-full bg-[rgba(221,112,76,0.14)] px-3 py-2 text-xs font-semibold text-[color:var(--signal)]"
              >
                {person}
              </span>
            ))}
          </div>
        </section>

        <section className="panel rounded-[1.8rem] p-5">
          <p className="label text-[color:var(--muted)]">Blockers</p>
          <div className="mt-4 space-y-3">
            {simulation.blockers.map((blocker) => (
              <div
                key={blocker}
                className="rounded-[1.3rem] border border-[color:var(--line)] bg-white/60 px-4 py-3 text-sm leading-6 text-[color:var(--muted)]"
              >
                {blocker}
              </div>
            ))}
          </div>
        </section>

        <section className="panel rounded-[1.8rem] p-5">
          <p className="label text-[color:var(--muted)]">Confidence waterfall</p>
          <div className="mt-4 space-y-3">
            {waterfall.map((item) => (
              <article
                key={item.label}
                className="rounded-[1.3rem] border border-[color:var(--line)] bg-white/60 px-4 py-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[color:var(--deep-forest)]">
                    {item.label}
                  </span>
                  <span className="text-xs font-semibold text-[color:var(--muted)]">
                    {item.value}%
                  </span>
                </div>
                <div className="mt-3 h-3 overflow-hidden rounded-full bg-[rgba(22,52,41,0.08)]">
                  <div
                    className={`h-full rounded-full ${
                      item.tone === "signal"
                        ? "bg-[color:var(--signal)]"
                        : item.tone === "gold"
                          ? "bg-[color:var(--warning)]"
                          : "bg-[color:var(--success)]"
                    }`}
                    style={{ width: `${item.value}%` }}
                  />
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="panel rounded-[1.8rem] p-5">
          <p className="label text-[color:var(--muted)]">Other decisions</p>
          <div className="mt-4 space-y-3">
            {snapshot.decisions.map((decision) => (
              <Link
                key={decision.id}
                href={`/decisions/${decision.id}`}
                className="block rounded-[1.3rem] border border-[color:var(--line)] bg-white/60 px-4 py-3 text-sm font-semibold text-[color:var(--deep-forest)] transition hover:bg-white"
              >
                {decision.text}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
