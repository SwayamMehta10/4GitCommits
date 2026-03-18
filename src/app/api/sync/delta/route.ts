import { NextResponse } from "next/server";
import { syncLiveWorkspace } from "@/lib/live/service";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    workspaceId: string;
    providers?: Array<"gmail" | "calendar" | "slack" | "jira">;
  };
  const result = await syncLiveWorkspace(body);
  return NextResponse.json(result);
}
