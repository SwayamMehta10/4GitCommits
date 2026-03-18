"use client";

import { useState } from "react";
import { useWorkspace } from "@/components/providers/workspace-provider";

export function EmptyState({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  const { loadDemo, connectWorkspace, requestMagicLink, isBusy } = useWorkspace();
  const [email, setEmail] = useState("");

  return (
    <section className="panel panel-strong animate-rise-in rounded-[2rem] px-6 py-12 text-center sm:px-10">
      <p className="label text-[color:var(--muted)]">{eyebrow}</p>
      <h2 className="headline mt-4 text-3xl text-[color:var(--deep-forest)]">{title}</h2>
      <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-[color:var(--muted)] sm:text-base">
        {description}
      </p>
      <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <button
          type="button"
          onClick={connectWorkspace}
          disabled={isBusy}
          className="rounded-full bg-[color:var(--deep-forest)] px-5 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Connect Workspace
        </button>
        <button
          type="button"
          onClick={loadDemo}
          disabled={isBusy}
          className="rounded-full border border-[color:var(--line)] bg-white/70 px-5 py-3 text-sm font-semibold text-[color:var(--deep-forest)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Import Demo Workspace
        </button>
      </div>

      <div className="mx-auto mt-6 flex max-w-xl flex-col gap-3 rounded-[1.6rem] border border-[color:var(--line)] bg-white/55 p-4 text-left sm:flex-row sm:items-center">
        <input
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Work email for Supabase magic link"
          className="min-w-0 flex-1 rounded-full border border-[color:var(--line)] bg-white px-4 py-3 text-sm text-[color:var(--foreground)] outline-none transition focus:border-[color:var(--deep-forest)]"
        />
        <button
          type="button"
          onClick={() => requestMagicLink(email)}
          disabled={isBusy || email.trim().length === 0}
          className="rounded-full border border-[color:var(--line)] px-4 py-3 text-sm font-semibold text-[color:var(--deep-forest)] transition hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Send magic link
        </button>
      </div>
    </section>
  );
}
