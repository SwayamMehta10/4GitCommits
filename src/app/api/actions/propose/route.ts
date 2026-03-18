import { NextResponse } from "next/server";
import { getLiveSnapshot } from "@/lib/live/service";
import { runChiefOfStaffSwarm } from "@/lib/orchestrator/swarm";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { workspaceId?: string };
  const snapshot = body.workspaceId
    ? await getLiveSnapshot(body.workspaceId)
    : await runChiefOfStaffSwarm();

  if (!snapshot) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  return NextResponse.json({ actionProposals: snapshot.actionProposals });
}
