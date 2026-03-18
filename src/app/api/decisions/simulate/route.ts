import { NextResponse } from "next/server";
import { getLiveSnapshot } from "@/lib/live/service";
import { runChiefOfStaffSwarm } from "@/lib/orchestrator/swarm";

export async function POST(request: Request) {
  const { decisionId, workspaceId } = (await request.json()) as {
    decisionId?: string;
    workspaceId?: string;
  };
  const snapshot = workspaceId
    ? await getLiveSnapshot(workspaceId)
    : await runChiefOfStaffSwarm();

  if (!snapshot) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  const simulation =
    snapshot.decisionSimulations.find((item) => item.decisionId === decisionId) ??
    snapshot.decisionSimulations[0];

  if (!simulation) {
    return NextResponse.json(
      { error: "No decision simulation available." },
      { status: 404 }
    );
  }

  return NextResponse.json({ simulation });
}
