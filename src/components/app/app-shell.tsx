"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWorkspace } from "@/components/providers/workspace-provider";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard" },
  { href: "/twin", label: "Twin View" },
  { href: "/actions", label: "Action Queue" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    snapshot,
    agentTrace,
    isBusy,
    error,
    loadDemo,
    connectWorkspace,
    rerunAgents,
    syncLiveProviders,
  } = useWorkspace();
  const isLive = snapshot?.workspaceMode === "live";

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="mesh-orb absolute left-[-8rem] top-[-6rem] h-64 w-64 rounded-full bg-[radial-gradient(circle,_rgba(215,168,93,0.34),_transparent_68%)]" />
      <div className="mesh-orb absolute right-[-4rem] top-32 h-72 w-72 rounded-full bg-[radial-gradient(circle,_rgba(45,119,81,0.22),_transparent_68%)]" />
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <header className="panel panel-strong animate-rise-in rounded-[2rem] px-5 py-5 sm:px-8 sm:py-7">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl">
              <p className="label text-[color:var(--muted)]">AI Chief-of-Staff</p>
              <h1 className="headline mt-3 text-4xl leading-none tracking-tight text-[color:var(--deep-forest)] sm:text-5xl">
                Detect coordination debt before it slows the launch.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-7 text-[color:var(--muted)] sm:text-base">
                A visible agent swarm for product, engineering, and ops teams.
                It maps commitments, exposes weak decisions, and only executes low-risk
                actions after human approval.
              </p>
            </div>
            <div className="flex min-w-[17rem] flex-col gap-3 rounded-[1.6rem] border border-[color:var(--line)] bg-white/55 p-4 text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
              <div className="flex items-center justify-between gap-3">
                <span className="label text-[color:var(--muted)]">Workspace</span>
                <span className="rounded-full border border-[color:var(--line)] bg-[color:var(--sage)] px-3 py-1 text-[0.72rem] font-semibold text-[color:var(--deep-forest)]">
                  {snapshot
                    ? snapshot.workspaceMode === "live"
                      ? "Live mode"
                      : "Demo mode"
                    : "No workspace"}
                </span>
              </div>
              <p className="text-[0.92rem] leading-6 text-[color:var(--muted)]">
                {snapshot
                  ? `${agentTrace.length || snapshot.agentRuns.length} visible agent updates are attached to the current run.`
                  : "Connect a live workspace or import the seeded demo to trigger the visible swarm."}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={snapshot ? rerunAgents : connectWorkspace}
                  disabled={isBusy}
                  className="rounded-full bg-[color:var(--deep-forest)] px-4 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {snapshot ? "Rerun Agents" : "Connect Workspace"}
                </button>
                <button
                  type="button"
                  onClick={snapshot && isLive ? () => syncLiveProviders() : loadDemo}
                  disabled={isBusy}
                  className="rounded-full border border-[color:var(--line)] px-4 py-3 text-sm font-semibold text-[color:var(--deep-forest)] transition hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {snapshot && isLive ? "Sync Live Sources" : "Import Demo"}
                </button>
              </div>
            </div>
          </div>
        </header>

        <div className="mt-4 flex flex-col gap-4">
          <nav className="panel flex flex-wrap items-center justify-between gap-4 rounded-[1.6rem] px-4 py-3">
            <div className="flex flex-wrap gap-2">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                      active
                        ? "bg-[color:var(--deep-forest)] text-white"
                        : "text-[color:var(--muted)] hover:bg-white/70"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
            <div className="text-sm text-[color:var(--muted)]">
              {snapshot
                ? `${snapshot.workspaceName} • ${snapshot.workspaceMode} • ${snapshot.weeklySummary.actionItemsCount} open commitments`
                : "Demo-first workspace with a separate live connector path"}
            </div>
          </nav>

          {error ? (
            <div className="panel rounded-[1.4rem] border-[color:rgba(221,112,76,0.35)] px-4 py-3 text-sm text-[color:var(--signal)]">
              {error}
            </div>
          ) : null}
        </div>

        <main className="flex-1 py-6">{children}</main>
      </div>
    </div>
  );
}
