"use client";

import { EmptyState } from "@/components/app/empty-state";
import { useWorkspace } from "@/components/providers/workspace-provider";

export function TwinScreen() {
  const { snapshot } = useWorkspace();

  if (!snapshot) {
    return (
      <EmptyState
        eyebrow="Twin View"
        title="The organizational twin appears after the workspace is loaded."
        description="This screen turns sources, topics, commitments, and risks into one readable board so the judge can see why the agents are making their recommendations."
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
      <section className="panel panel-strong rounded-[2rem] p-5 sm:p-6">
        <p className="label text-[color:var(--muted)]">Topic Board</p>
        <h2 className="headline mt-2 text-3xl text-[color:var(--deep-forest)]">
          The week revolves around a few overloaded themes.
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {snapshot.twin.topics.map((topic) => {
            const topicSources = snapshot.normalizedSources.filter((source) =>
              source.topicIds.includes(topic.id)
            );
            const topicTasks = snapshot.tasks.filter((task) =>
              task.topicIds.includes(topic.id)
            );
            return (
              <article
                key={topic.id}
                className="rounded-[1.5rem] border border-[color:var(--line)] bg-white/60 p-4"
              >
                <p className="label text-[color:var(--muted)]">Topic</p>
                <h3 className="mt-2 text-xl font-semibold text-[color:var(--deep-forest)]">
                  {topic.label}
                </h3>
                <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">
                  {topic.sourceIds.length} sources and {topicTasks.length} tasks are linked to
                  this topic.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {topicSources.slice(0, 3).map((source) => (
                    <span
                      key={source.id}
                      className="rounded-full bg-[rgba(223,230,216,0.6)] px-3 py-2 text-xs font-semibold text-[color:var(--deep-forest)]"
                    >
                      {source.kind}: {source.title}
                    </span>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <div className="space-y-6">
        <section className="panel rounded-[1.8rem] p-5">
          <p className="label text-[color:var(--muted)]">Risk Nodes</p>
          <div className="mt-4 space-y-3">
            {snapshot.twin.risks.map((risk) => (
              <article
                key={risk.id}
                className="rounded-[1.4rem] border border-[rgba(221,112,76,0.2)] bg-[rgba(255,255,255,0.62)] p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-[color:var(--deep-forest)]">
                    {risk.title}
                  </h3>
                  <span className="rounded-full bg-[rgba(221,112,76,0.14)] px-3 py-1 text-xs font-semibold text-[color:var(--signal)]">
                    {risk.severity}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-6 text-[color:var(--muted)]">
                  {risk.detail}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="panel rounded-[1.8rem] p-5">
          <p className="label text-[color:var(--muted)]">People and ownership</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {snapshot.twin.people.map((person) => (
              <article
                key={person.id}
                className="rounded-[1.3rem] border border-[color:var(--line)] bg-white/60 p-4"
              >
                <h3 className="font-semibold text-[color:var(--deep-forest)]">{person.name}</h3>
                <p className="mt-2 text-sm text-[color:var(--muted)]">{person.role}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="panel rounded-[1.8rem] p-5">
          <p className="label text-[color:var(--muted)]">Document coverage</p>
          {snapshot.docsCoverage.mode === "limited" ? (
            <div className="mt-4 rounded-[1.3rem] border border-dashed border-[color:var(--line)] bg-white/45 p-4 text-sm leading-6 text-[color:var(--muted)]">
              {snapshot.docsCoverage.message}
            </div>
          ) : null}
          <div className="mt-4 space-y-3">
            {snapshot.twin.documents.map((document) => (
              <article
                key={document.id}
                className="rounded-[1.3rem] border border-[color:var(--line)] bg-white/60 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-[color:var(--deep-forest)]">
                    {document.title}
                  </h3>
                  <span className="rounded-full bg-[rgba(45,119,81,0.14)] px-3 py-1 text-xs font-semibold text-[color:var(--success)]">
                    {document.status}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {document.topicIds.map((topicId) => (
                    <span
                      key={topicId}
                      className="rounded-full bg-[rgba(223,230,216,0.6)] px-3 py-2 text-xs font-semibold text-[color:var(--deep-forest)]"
                    >
                      {snapshot.twin.topics.find((topic) => topic.id === topicId)?.label ?? topicId}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
