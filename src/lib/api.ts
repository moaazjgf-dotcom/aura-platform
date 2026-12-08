import { NextResponse } from "next/server";
import { can, currentAdmin, type AdminIdentity } from "@/lib/auth";
import type { PermissionKey } from "@/types";

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export interface GuardResult {
  identity: AdminIdentity | null;
  response: NextResponse | null;
}

export async function guard(permission?: PermissionKey): Promise<GuardResult> {
  const identity = await currentAdmin();
  if (!identity) {
    return { identity: null, response: fail("جلسة لوحة التحكم غير مفعّلة", 401) };
  }
  if (permission && !can(identity, permission)) {
    return { identity, response: fail("لا تملك صلاحية الوصول لهذا القسم", 403) };
  }
  return { identity, response: null };
}

export function numberId(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
