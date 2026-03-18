import { NextResponse } from "next/server";
import { getAgentStream } from "@/lib/live/agent-stream";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const runId = searchParams.get("runId");

  if (!runId) {
    return NextResponse.json({ error: "Missing runId." }, { status: 400 });
  }

  const runs = getAgentStream(runId);
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      for (const run of runs) {
        controller.enqueue(
          encoder.encode(`event: agent\ndata: ${JSON.stringify(run)}\n\n`)
        );
        await new Promise((resolve) => setTimeout(resolve, 80));
      }

      controller.enqueue(encoder.encode("event: done\ndata: {}\n\n"));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
