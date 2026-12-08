import { db } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  try {
    await db.execute(sql`select 1`);
    return Response.json({
      ok: true,
      status: "healthy",
      service: "aura-platform",
      latency_ms: Date.now() - started,
      time: new Date().toISOString(),
    });
  } catch {
    return Response.json(
      { ok: false, status: "degraded", service: "aura-platform", latency_ms: Date.now() - started },
      { status: 500 },
    );
  }
}
