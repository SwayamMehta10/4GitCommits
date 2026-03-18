import { NextResponse } from "next/server";
import { runChiefOfStaffSwarm } from "@/lib/orchestrator/swarm";

export async function POST() {
  const snapshot = await runChiefOfStaffSwarm();
  return NextResponse.json({ snapshot });
}
