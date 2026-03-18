import { NextResponse } from "next/server";
import { handleWebhook } from "@/lib/live/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ resource: string }> }
) {
  const { resource } = await params;
  const { searchParams } = new URL(request.url);
  const workspaceId = searchParams.get("workspaceId");

  if (!workspaceId) {
    return NextResponse.json({ error: "Missing workspaceId." }, { status: 400 });
  }

  if (resource !== "gmail" && resource !== "calendar") {
    return NextResponse.json({ error: "Unsupported Google webhook." }, { status: 404 });
  }

  const payload = await request.json().catch(() => ({}));
  const result = await handleWebhook({
    workspaceId,
    provider: resource,
    payload,
  });

  return NextResponse.json(result);
}
