import { NextResponse } from "next/server";
import { rerunLiveWorkspace } from "@/lib/live/service";
import { runChiefOfStaffSwarm } from "@/lib/orchestrator/swarm";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { workspaceId?: string };

  if (body.workspaceId) {
    const { snapshot, runId } = await rerunLiveWorkspace(body.workspaceId);
    return NextResponse.json({ snapshot, runId });
  }

  const snapshot = await runChiefOfStaffSwarm();
  return NextResponse.json({ snapshot, runId: snapshot.latestRunId ?? null });
}
