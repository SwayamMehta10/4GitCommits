"use client";

import { EmptyState } from "@/components/app/empty-state";
import { useWorkspace } from "@/components/providers/workspace-provider";

function statusStyle(status: string) {
  switch (status) {
    case "executed":
      return "bg-[rgba(45,119,81,0.16)] text-[color:var(--success)]";
    case "rejected":
    case "failed":
      return "bg-[rgba(221,112,76,0.14)] text-[color:var(--signal)]";
    case "approved":
      return "bg-[rgba(215,168,93,0.18)] text-[color:var(--warning)]";
    default:
      return "bg-[rgba(22,52,41,0.08)] text-[color:var(--deep-forest)]";
  }
}

export function ActionsScreen() {
  const {
    snapshot,
    approveAction,
    rejectAction,
    executeAction,
    refreshActions,
    isBusy,
  } = useWorkspace();

  if (!snapshot) {
    return (
      <EmptyState
        eyebrow="Action Queue"
        title="Load a workspace to review the provider-aware action queue."
        description="This queue previews Slack drafts, Jira tasks, decision memos, and calendar changes. Only Slack and Jira actions execute against live providers in v1."
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
      <section className="space-y-4">
        <div className="panel panel-strong rounded-[1.8rem] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="label text-[color:var(--muted)]">Action Queue</p>
              <h2 className="headline mt-2 text-3xl text-[color:var(--deep-forest)]">
                Preview first. Approve second. Execute last.
              </h2>
            </div>
            <button
              type="button"
              onClick={refreshActions}
              disabled={isBusy}
              className="rounded-full border border-[color:var(--line)] px-4 py-2 text-sm font-semibold text-[color:var(--deep-forest)] transition hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Refresh proposals
            </button>
          </div>
        </div>

        {snapshot.actionProposals.map((proposal) => {
          const canExecute = proposal.provider === "slack" || proposal.provider === "jira";

          return (
            <article key={proposal.id} className="panel rounded-[1.8rem] p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full bg-[rgba(22,52,41,0.08)] px-3 py-1 text-xs font-semibold text-[color:var(--deep-forest)]">
                      {proposal.provider}
                    </span>
                    <span className="rounded-full bg-[rgba(215,168,93,0.18)] px-3 py-1 text-xs font-semibold text-[color:var(--warning)]">
                      {proposal.riskLevel}
                    </span>
                  </div>
                  <h3 className="mt-3 text-2xl font-semibold text-[color:var(--deep-forest)]">
                    {proposal.title}
                  </h3>
                  <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">
                    Target: {proposal.target}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-2 text-xs font-semibold ${statusStyle(proposal.status)}`}>
                  {proposal.status}
                </span>
              </div>

              <div className="mt-5 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
                <div className="rounded-[1.4rem] border border-[color:var(--line)] bg-white/60 p-4">
                  <p className="label text-[color:var(--muted)]">Rationale</p>
                  <ul className="mt-3 space-y-2 text-sm leading-6 text-[color:var(--muted)]">
                    {proposal.rationale.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-[1.4rem] border border-[color:var(--line)] bg-[#fffdf8] p-4">
                  <p className="label text-[color:var(--muted)]">Payload preview</p>
                  <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs leading-6 text-[color:var(--foreground)]">
                    {JSON.stringify(proposal.previewPayload, null, 2)}
                  </pre>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void approveAction(proposal.id)}
                  disabled={proposal.status === "executed" || proposal.status === "rejected"}
                  className="rounded-full bg-[color:var(--deep-forest)] px-4 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => void rejectAction(proposal.id)}
                  disabled={proposal.status === "executed"}
                  className="rounded-full border border-[color:var(--line)] px-4 py-3 text-sm font-semibold text-[color:var(--deep-forest)] transition hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => void executeAction(proposal.id)}
                  disabled={proposal.status !== "approved" || isBusy || !canExecute}
                  className="rounded-full bg-[color:var(--signal)] px-4 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {canExecute ? "Execute" : "Preview only"}
                </button>
              </div>
            </article>
          );
        })}
      </section>

      <section className="panel rounded-[1.8rem] p-5">
        <p className="label text-[color:var(--muted)]">Execution Log</p>
        <h3 className="mt-2 text-2xl font-semibold text-[color:var(--deep-forest)]">
          Human-in-the-loop record
        </h3>
        <div className="mt-5 space-y-3">
          {snapshot.actionLog.length > 0 ? (
            snapshot.actionLog.map((entry) => (
              <article
                key={entry.id}
                className="rounded-[1.4rem] border border-[color:var(--line)] bg-white/60 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[color:var(--deep-forest)]">
                    {entry.provider} • {entry.actionId}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyle(entry.status)}`}>
                    {entry.status}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">
                  {entry.message}
                </p>
              </article>
            ))
          ) : (
            <div className="rounded-[1.4rem] border border-dashed border-[color:var(--line)] bg-white/45 p-5 text-sm leading-6 text-[color:var(--muted)]">
              Nothing has executed yet. Approve a proposal, then run a Slack or Jira action to populate the audit trail.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
