import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import {
  createDefaultConfig,
  type AppConfigData,
  type GradeKey,
  type PermissionKey,
  type SubjectKey,
  type Tone,
} from "@/types";

/** Single-row JSON document holding every editable platform setting. */
export const appConfig = pgTable("app_config", {
  id: integer("id").primaryKey().default(1),
  data: jsonb("data").notNull().$type<AppConfigData>().default(createDefaultConfig()),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const pricingPackages = pgTable("pricing_packages", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  price: integer("price").notNull().default(0),
  accounts: integer("accounts").notNull().default(1),
  durationLabel: text("duration_label").notNull().default(""),
  highlights: jsonb("highlights").notNull().$type<string[]>().default([]),
  featured: boolean("featured").notNull().default(false),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  orderCode: text("order_code").notNull().unique(),
  packageName: text("package_name").notNull(),
  price: integer("price").notNull().default(0),
  studentName: text("student_name").notNull().default(""),
  phone: text("phone").notNull(),
  channel: text("channel").notNull().default("telegram"),
  status: text("status").notNull().default("new"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const vipCodes = pgTable("vip_codes", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  clientLabel: text("client_label").notNull().default(""),
  maxAccounts: integer("max_accounts").notNull().default(10),
  usedAccounts: integer("used_accounts").notNull().default(0),
  allowedSubjects: jsonb("allowed_subjects").notNull().$type<SubjectKey[]>().default([]),
  allowedGrades: jsonb("allowed_grades").notNull().$type<GradeKey[]>().default([]),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  ownerId: text("owner_id").notNull().default("super"),
  ownerName: text("owner_name").notNull().default("المدير العام"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const subAdmins = pgTable("sub_admins", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  secretCode: text("secret_code").notNull().unique(),
  maxTotalAccounts: integer("max_total_accounts").notNull().default(0),
  distributedAccounts: integer("distributed_accounts").notNull().default(0),
  permissions: jsonb("permissions").notNull().$type<PermissionKey[]>().default([]),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  actor: text("actor").notNull().default("system"),
  actorType: text("actor_type").notNull().default("system"),
  action: text("action").notNull(),
  detail: text("detail").notNull().default(""),
  tone: text("tone").notNull().$type<Tone>().default("info"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const queueEntries = pgTable("queue_entries", {
  id: serial("id").primaryKey(),
  studentCode: text("student_code").notNull(),
  phone: text("phone").notNull().default(""),
  subject: text("subject").notNull(),
  grade: text("grade").notNull(),
  isVip: boolean("is_vip").notNull().default(false),
  status: text("status").notNull().default("waiting"),
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

/** The 8 live curriculum file slots mirrored from backend/curriculum_json/. */
export const curriculumFiles = pgTable("curriculum_files", {
  id: serial("id").primaryKey(),
  slotKey: text("slot_key").notNull().unique(),
  fileName: text("file_name").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0),
  itemCount: integer("item_count").notNull().default(0),
  content: jsonb("content"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
