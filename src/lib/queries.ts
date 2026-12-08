import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  auditLogs,
  curriculumFiles,
  orders,
  pricingPackages,
  queueEntries,
  subAdmins,
  vipCodes,
} from "@/db/schema";
import {
  CURRICULUM_SLOTS,
  toPublicConfig,
  type AuditLog,
  type CurriculumSlotMeta,
  type Order,
  type PricingPackage,
  type PublicConfig,
  type QueueEntry,
  type SubAdmin,
  type VipCode,
} from "@/types";
import { getConfig } from "@/lib/config";

const iso = (value: Date | null | undefined) => (value ? value.toISOString() : null);

export async function getPublicState(): Promise<{ config: PublicConfig; packages: PricingPackage[] }> {
  const config = await getConfig();
  const rows = await db
    .select()
    .from(pricingPackages)
    .where(eq(pricingPackages.active, true))
    .orderBy(pricingPackages.sortOrder, pricingPackages.id);
  return { config: toPublicConfig(config), packages: rows.map(mapPackage) };
}

export function mapPackage(row: typeof pricingPackages.$inferSelect): PricingPackage {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    price: row.price,
    accounts: row.accounts,
    durationLabel: row.durationLabel,
    highlights: row.highlights ?? [],
    featured: row.featured,
    active: row.active,
    sortOrder: row.sortOrder,
    createdAt: iso(row.createdAt) ?? "",
  };
}

export function mapOrder(row: typeof orders.$inferSelect): Order {
  return {
    id: row.id,
    orderCode: row.orderCode,
    packageName: row.packageName,
    price: row.price,
    studentName: row.studentName,
    phone: row.phone,
    channel: row.channel === "whatsapp" ? "whatsapp" : "telegram",
    status: (row.status as Order["status"]) ?? "new",
    createdAt: iso(row.createdAt) ?? "",
  };
}

export function mapVipCode(row: typeof vipCodes.$inferSelect): VipCode {
  return {
    id: row.id,
    code: row.code,
    clientLabel: row.clientLabel,
    maxAccounts: row.maxAccounts,
    usedAccounts: row.usedAccounts,
    allowedSubjects: row.allowedSubjects ?? [],
    allowedGrades: row.allowedGrades ?? [],
    expiresAt: iso(row.expiresAt),
    active: row.active,
    ownerId: row.ownerId,
    ownerName: row.ownerName,
    createdAt: iso(row.createdAt) ?? "",
  };
}

export function mapSubAdmin(row: typeof subAdmins.$inferSelect): SubAdmin {
  return {
    id: row.id,
    name: row.name,
    secretCode: row.secretCode,
    maxTotalAccounts: row.maxTotalAccounts,
    distributedAccounts: row.distributedAccounts,
    permissions: row.permissions ?? [],
    active: row.active,
    createdAt: iso(row.createdAt) ?? "",
  };
}

export function mapLog(row: typeof auditLogs.$inferSelect): AuditLog {
  return {
    id: row.id,
    actor: row.actor,
    actorType: (row.actorType as AuditLog["actorType"]) ?? "system",
    action: row.action,
    detail: row.detail,
    tone: (row.tone as AuditLog["tone"]) ?? "info",
    createdAt: iso(row.createdAt) ?? "",
  };
}

export function mapQueue(row: typeof queueEntries.$inferSelect): QueueEntry {
  return {
    id: row.id,
    studentCode: row.studentCode,
    phone: row.phone,
    subject: row.subject as QueueEntry["subject"],
    grade: row.grade as QueueEntry["grade"],
    isVip: row.isVip,
    status: row.status as QueueEntry["status"],
    joinedAt: iso(row.joinedAt) ?? "",
    startedAt: iso(row.startedAt),
    finishedAt: iso(row.finishedAt),
  };
}

export async function listLogs(limit = 120): Promise<AuditLog[]> {
  const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(limit);
  return rows.map(mapLog);
}

export async function listQueue(): Promise<QueueEntry[]> {
  const rows = await db.select().from(queueEntries).orderBy(desc(queueEntries.id)).limit(200);
  return rows.map(mapQueue);
}

export async function listOrders(): Promise<Order[]> {
  const rows = await db.select().from(orders).orderBy(desc(orders.id)).limit(300);
  return rows.map(mapOrder);
}

export async function listVipCodes(ownerId?: string): Promise<VipCode[]> {
  const rows = ownerId
    ? await db.select().from(vipCodes).where(eq(vipCodes.ownerId, ownerId)).orderBy(desc(vipCodes.id))
    : await db.select().from(vipCodes).orderBy(desc(vipCodes.id));
  return rows.map(mapVipCode);
}

export async function listSubAdmins(): Promise<SubAdmin[]> {
  const rows = await db.select().from(subAdmins).orderBy(desc(subAdmins.id));
  return rows.map(mapSubAdmin);
}

export async function listPackages(includeInactive = false): Promise<PricingPackage[]> {
  const rows = includeInactive
    ? await db.select().from(pricingPackages).orderBy(pricingPackages.sortOrder, pricingPackages.id)
    : await db
        .select()
        .from(pricingPackages)
        .where(eq(pricingPackages.active, true))
        .orderBy(pricingPackages.sortOrder, pricingPackages.id);
  return rows.map(mapPackage);
}

export async function getCurriculumStatus(): Promise<CurriculumSlotMeta[]> {
  const rows = await db.select().from(curriculumFiles);
  const bySlot = new Map(rows.map((row) => [row.slotKey, row]));
  return CURRICULUM_SLOTS.map((slot) => {
    const row = bySlot.get(slot.slotKey);
    return {
      slotKey: slot.slotKey,
      trackKey: slot.trackKey,
      kind: slot.kind,
      label: slot.label,
      fileName: row?.fileName ?? slot.fileName,
      exists: Boolean(row),
      sizeBytes: row?.sizeBytes ?? 0,
      itemCount: row?.itemCount ?? 0,
      updatedAt: iso(row?.updatedAt ?? null),
    };
  });
}

export async function getKpis() {
  const [pkgRows, orderRows, vipRows, subRows, logRows, queueRows] = await Promise.all([
    db.select().from(pricingPackages),
    db.select().from(orders),
    db.select().from(vipCodes),
    db.select().from(subAdmins),
    db.select().from(auditLogs),
    db.select().from(queueEntries),
  ]);
  const solved = queueRows.filter((row) => row.status === "done").length;
  return {
    packages: pkgRows.length,
    activePackages: pkgRows.filter((row) => row.active).length,
    orders: orderRows.length,
    newOrders: orderRows.filter((row) => row.status === "new").length,
    revenue: orderRows.reduce((sum, row) => sum + (row.price || 0), 0),
    vipCodes: vipRows.length,
    activeVipCodes: vipRows.filter((row) => row.active).length,
    quotaUsed: vipRows.reduce((sum, row) => sum + (row.usedAccounts || 0), 0),
    quotaTotal: vipRows.reduce((sum, row) => sum + (row.maxAccounts || 0), 0),
    subAdmins: subRows.length,
    logs: logRows.length,
    solvedAccounts: solved,
    inQueue: queueRows.filter((row) => row.status === "waiting").length,
    running: queueRows.filter((row) => row.status === "active").length,
  };
}
