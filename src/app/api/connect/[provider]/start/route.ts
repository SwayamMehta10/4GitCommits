import { NextResponse } from "next/server";
import { buildSlackAuthorizeUrl, hasSlackOAuthEnv } from "@/lib/live/slack";

const VALID_PROVIDERS = new Set(["gmail", "calendar", "slack", "jira"]);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params;
  const { searchParams } = new URL(request.url);
  const workspaceId = searchParams.get("workspaceId");

  if (!VALID_PROVIDERS.has(provider)) {
    return NextResponse.json({ error: "Unsupported provider." }, { status: 404 });
  }

  if (!workspaceId) {
    return NextResponse.json({ error: "Missing workspaceId." }, { status: 400 });
  }

  if (provider === "slack" && hasSlackOAuthEnv()) {
    return NextResponse.redirect(buildSlackAuthorizeUrl(workspaceId, request.url));
  }

  const redirectUrl = new URL(
    `/api/connect/${provider}/callback?workspaceId=${workspaceId}&mock=1`,
    request.url
  );

  return NextResponse.redirect(redirectUrl);
}
