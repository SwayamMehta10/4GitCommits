import { z } from "zod";
import { NextResponse } from "next/server";
import { seedSlackWorkspace, syncLiveWorkspace } from "@/lib/live/service";

const requestSchema = z.object({
  workspaceId: z.string(),
  channelId: z.string().min(1),
});

export async function POST(request: Request) {
  const body = requestSchema.parse(await request.json());
  const seeded = await seedSlackWorkspace(body);
  const result = await syncLiveWorkspace({
    workspaceId: body.workspaceId,
    providers: ["slack"],
  });

  return NextResponse.json({
    ...seeded,
    snapshot: result.snapshot,
    runId: result.runId,
  });
}
