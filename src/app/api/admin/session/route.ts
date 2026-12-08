import { json } from "@/lib/api";
import { currentAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const identity = await currentAdmin();
  return json({ ok: true, identity });
}
