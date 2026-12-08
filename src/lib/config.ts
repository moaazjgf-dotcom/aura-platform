import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appConfig } from "@/db/schema";
import { createDefaultConfig, type AppConfigData } from "@/types";

/** Deep-merges stored config over the pristine defaults so new keys always exist. */
function mergeConfig(base: AppConfigData, patch: unknown): AppConfigData {
  if (!patch || typeof patch !== "object") return base;
  const out: Record<string, unknown> = { ...base };
  const baseRecord = base as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    const baseValue = baseRecord[key];
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      baseValue &&
      typeof baseValue === "object" &&
      !Array.isArray(baseValue)
    ) {
      out[key] = { ...(baseValue as object), ...(value as object) };
      const merged = out[key] as Record<string, unknown>;
      const baseNested = baseValue as Record<string, unknown>;
      const patchNested = value as Record<string, unknown>;
      for (const nestedKey of Object.keys(baseNested)) {
        if (
          baseNested[nestedKey] &&
          typeof baseNested[nestedKey] === "object" &&
          !Array.isArray(baseNested[nestedKey]) &&
          patchNested[nestedKey] &&
          typeof patchNested[nestedKey] === "object" &&
          !Array.isArray(patchNested[nestedKey])
        ) {
          merged[nestedKey] = {
            ...(baseNested[nestedKey] as object),
            ...(patchNested[nestedKey] as object),
          };
        }
      }
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out as unknown as AppConfigData;
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

export async function getConfig(): Promise<AppConfigData> {
  const defaults = createDefaultConfig();
  const envBackend = (process.env.NEXT_PUBLIC_API_URL || process.env.VITE_API_URL || "http://127.0.0.1:8000").trim();
  if (!defaults.endpoints.backendApiUrl) {
    defaults.endpoints.backendApiUrl = envBackend;
  }
  try {
    const rows = await withTimeout(db.select().from(appConfig).where(eq(appConfig.id, 1)).limit(1), 1500, []);
    if (rows.length === 0) {
      void db.insert(appConfig).values({ id: 1, data: defaults }).onConflictDoNothing().catch(() => {});
      return defaults;
    }
    const merged = mergeConfig(defaults, rows[0].data);
    if (!merged.endpoints.backendApiUrl) {
      merged.endpoints.backendApiUrl = envBackend;
    }
    return merged;
  } catch {
    return defaults;
  }
}

export async function saveConfig(next: AppConfigData): Promise<AppConfigData> {
  const merged = mergeConfig(createDefaultConfig(), next);
  await db
    .insert(appConfig)
    .values({ id: 1, data: merged, updatedAt: new Date() })
    .onConflictDoUpdate({ target: appConfig.id, set: { data: merged, updatedAt: new Date() } });
  return merged;
}

export async function patchConfig(patch: Partial<AppConfigData>): Promise<AppConfigData> {
  const current = await getConfig();
  return saveConfig(mergeConfig(current, patch));
}
