import { NextResponse } from "next/server";
import { createSeededLiveWorkspace } from "@/lib/live/service";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    story?: string;
    ownerEmail?: string;
  };
  const { snapshot, runId } = await createSeededLiveWorkspace(body);
  return NextResponse.json({ snapshot, runId });
}
