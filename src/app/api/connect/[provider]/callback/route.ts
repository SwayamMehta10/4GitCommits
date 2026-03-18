import { NextResponse } from "next/server";
import {
  connectProvider,
  saveOAuthAccount,
  syncLiveWorkspace,
} from "@/lib/live/service";
import { exchangeSlackCode, hasSlackOAuthEnv } from "@/lib/live/slack";

const VALID_PROVIDERS = new Set(["gmail", "calendar", "slack", "jira"]);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params;
  const { searchParams } = new URL(request.url);
  const workspaceId = searchParams.get("workspaceId") ?? searchParams.get("state");

  if (!VALID_PROVIDERS.has(provider) || !workspaceId) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (
    provider !== "gmail" &&
    provider !== "calendar" &&
    provider !== "slack" &&
    provider !== "jira"
  ) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (provider === "slack" && hasSlackOAuthEnv()) {
    const code = searchParams.get("code");

    if (!code) {
      return NextResponse.redirect(
        new URL(`/?mode=live&workspaceId=${workspaceId}&connectError=slack`, request.url)
      );
    }

    try {
      const token = await exchangeSlackCode(code, request.url);
      const authedUserId =
        typeof token.metadata.authedUserId === "string"
          ? token.metadata.authedUserId
          : undefined;

      await saveOAuthAccount({
        workspaceId,
        provider: "slack",
        authMode: "oauth",
        accessToken: token.accessToken,
        scopes: token.scopes,
        metadata: token.metadata,
        externalUserId: authedUserId,
      });
      await syncLiveWorkspace({ workspaceId, providers: ["slack"] });
    } catch {
      return NextResponse.redirect(
        new URL(`/?mode=live&workspaceId=${workspaceId}&connectError=slack`, request.url)
      );
    }

    return NextResponse.redirect(
      new URL(`/?mode=live&workspaceId=${workspaceId}`, request.url)
    );
  }

  await connectProvider(workspaceId, provider, "mock");
  await syncLiveWorkspace({ workspaceId, providers: [provider] });

  return NextResponse.redirect(new URL(`/?mode=live&workspaceId=${workspaceId}`, request.url));
}
