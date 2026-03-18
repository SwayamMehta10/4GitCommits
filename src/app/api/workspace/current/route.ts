import { NextResponse } from "next/server";
import { getLiveSnapshot } from "@/lib/live/service";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const workspaceId = searchParams.get("workspaceId");

  if (!workspaceId) {
    return NextResponse.json({ error: "Missing workspaceId." }, { status: 400 });
  }

  const snapshot = await getLiveSnapshot(workspaceId);

  if (!snapshot) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  return NextResponse.json({ snapshot });
}
