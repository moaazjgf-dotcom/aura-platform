import { fail, guard, json } from "@/lib/api";
import { logEvent } from "@/lib/auth";
import { getConfig, patchConfig } from "@/lib/config";
import type { AppConfigData } from "@/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const { identity, response } = await guard();
  if (response) return response;
  const config = await getConfig();
  return json({ ok: true, config, identity });
}

export async function PUT(request: Request) {
  const { identity, response } = await guard("branding");
  if (response) return response;
  let patch: Partial<AppConfigData> = {};
  try {
    patch = (await request.json()) as Partial<AppConfigData>;
  } catch {
    return fail("صيغة الإعدادات غير صالحة");
  }
  // Server/endpoints & curriculum edits are Super Admin only.
  if (identity?.role !== "super") {
    delete patch.endpoints;
  }
  const config = await patchConfig(patch);
  await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "تحديث إعدادات المنصة", Object.keys(patch).join("، "), "info");
  return json({ ok: true, config });
}
