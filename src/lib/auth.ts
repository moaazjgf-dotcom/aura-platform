import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, subAdmins } from "@/db/schema";
import { getConfig } from "@/lib/config";
import type { AdminIdentity, PermissionKey, Tone } from "@/types";

export type { AdminIdentity };

const SUPER_PERMISSIONS: PermissionKey[] = [
  "overview",
  "curriculum",
  "freeQueue",
  "vipGenerator",
  "pricing",
  "branding",
  "subAdmins",
  "endpoints",
  "jsonFiles",
];

const TOKEN_SECRET = () => process.env.ADMIN_SESSION_SECRET || "aura-internal-stealth-secret";

function sign(payload: string): string {
  return createHmac("sha256", TOKEN_SECRET()).update(payload).digest("base64url");
}

export function createSessionToken(identity: AdminIdentity): string {
  const body = JSON.stringify(identity);
  const exp = Date.now() + 1000 * 60 * 60 * 12;
  return `${Buffer.from(body, "utf8").toString("base64url")}.${exp}.${sign(`${body}.${exp}`)}`;
}

export function readSessionToken(token: string | null | undefined): AdminIdentity | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [body, exp, signature] = parts;
  if (Number(exp) < Date.now()) return null;
  const expected = sign(`${Buffer.from(body, "base64url").toString("utf8")}.${exp}`);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as AdminIdentity;
  } catch {
    return null;
  }
}

export async function currentAdmin(): Promise<AdminIdentity | null> {
  const store = await cookies();
  const raw = store.get("aura_admin_token")?.value ?? null;
  return readSessionToken(raw);
}

export function safeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a ?? ""));
  const bufB = Buffer.from(String(b ?? ""));
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Dual-purpose code resolver: returns an admin identity for the master code or an
 * active sub-admin secret code, otherwise null (caller then treats it as a VIP code).
 */
export async function resolveAdminCode(code: string): Promise<AdminIdentity | null> {
  const clean = code.trim();
  if (!clean) return null;
  const config = await getConfig();
  if (safeEquals(clean, config.secret.masterAdminCode)) {
    return {
      role: "super",
      id: "super",
      name: "المدير العام",
      permissions: SUPER_PERMISSIONS,
      maxTotalAccounts: Number.MAX_SAFE_INTEGER,
      distributedAccounts: 0,
    };
  }
  const rows = await db
    .select()
    .from(subAdmins)
    .where(and(eq(subAdmins.secretCode, clean), eq(subAdmins.active, true)))
    .limit(1);
  if (rows.length === 1) {
    const row = rows[0];
    return {
      role: "sub",
      id: String(row.id),
      name: row.name,
      permissions: row.permissions,
      maxTotalAccounts: row.maxTotalAccounts,
      distributedAccounts: row.distributedAccounts,
    };
  }
  return null;
}

export function can(identity: AdminIdentity | null, permission: PermissionKey): boolean {
  if (!identity) return false;
  if (identity.role === "super") return true;
  return identity.permissions.includes(permission);
}

export async function setAdminCookie(token: string | null) {
  const store = await cookies();
  if (!token) {
    store.delete("aura_admin_token");
    return;
  }
  store.set("aura_admin_token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function logEvent(
  actor: string,
  actorType: "super" | "sub" | "student" | "system",
  action: string,
  detail = "",
  tone: Tone = "info",
) {
  try {
    await db.insert(auditLogs).values({ actor, actorType, action, detail, tone });
  } catch {
    /* audit logging must never break a request */
  }
}

export function randomCode(prefix = "AURA"): string {
  return `${prefix}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export const ALL_PERMISSIONS = SUPER_PERMISSIONS;
