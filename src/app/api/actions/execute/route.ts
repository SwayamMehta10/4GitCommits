import { NextResponse } from "next/server";
import { executeLiveAction } from "@/lib/live/service";
import type { ActionLogEntry, ActionProposal } from "@/types/domain";

export async function POST(request: Request) {
  const { proposal } = (await request.json()) as { proposal?: ActionProposal };

  if (!proposal) {
    return NextResponse.json({ error: "Missing proposal." }, { status: 400 });
  }

  if (proposal.workspaceId.startsWith("workspace-live-")) {
    const result = await executeLiveAction({
      workspaceId: proposal.workspaceId,
      actionId: proposal.id,
    });
    return NextResponse.json(result);
  }

  const nextStatus =
    proposal.status === "approved" || proposal.status === "executed"
      ? "executed"
      : "failed";
  const createdAt = new Date().toISOString();

  const updatedProposal: ActionProposal = {
    ...proposal,
    status: nextStatus,
  };

  const logEntry: ActionLogEntry = {
    id: `log-${proposal.id}-${createdAt}`,
    workspaceId: proposal.workspaceId,
    actionId: proposal.id,
    provider: proposal.provider,
    status: nextStatus,
    createdAt,
    message:
      nextStatus === "executed"
        ? `${proposal.title} was executed through the mock adapter after explicit approval.`
        : `${proposal.title} could not execute because it was not approved.`,
  };

  return NextResponse.json({ proposal: updatedProposal, logEntry });
}
