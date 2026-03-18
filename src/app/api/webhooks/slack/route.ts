import { NextResponse } from "next/server";
import { handleWebhook } from "@/lib/live/service";

export async function POST(request: Request) {
  const { searchParams } = new URL(request.url);
  const workspaceId = searchParams.get("workspaceId");

  if (!workspaceId) {
    return NextResponse.json({ error: "Missing workspaceId." }, { status: 400 });
  }

  const payload = await request.json().catch(() => ({}));
  const result = await handleWebhook({
    workspaceId,
    provider: "slack",
    payload,
  });

  return NextResponse.json(result);
}
