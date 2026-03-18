import { z } from "zod";
import { NextResponse } from "next/server";
import { updateActionApproval } from "@/lib/live/service";

const requestSchema = z.object({
  workspaceId: z.string(),
  actionId: z.string(),
  status: z.enum(["approved", "rejected"]),
  actor: z.string().optional(),
});

export async function POST(request: Request) {
  const body = requestSchema.parse(await request.json());
  const proposal = await updateActionApproval(body);

  if (!proposal) {
    return NextResponse.json({ error: "Action not found." }, { status: 404 });
  }

  return NextResponse.json({ proposal });
}
