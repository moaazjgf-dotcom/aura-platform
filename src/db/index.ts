import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS app_config (
    id integer PRIMARY KEY DEFAULT 1,
    data jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS pricing_packages (
    id serial PRIMARY KEY,
    name text NOT NULL,
    description text NOT NULL DEFAULT '',
    price integer NOT NULL DEFAULT 0,
    accounts integer NOT NULL DEFAULT 1,
    duration_label text NOT NULL DEFAULT '',
    highlights jsonb NOT NULL DEFAULT '[]'::jsonb,
    featured boolean NOT NULL DEFAULT false,
    active boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS orders (
    id serial PRIMARY KEY,
    order_code text NOT NULL UNIQUE,
    package_name text NOT NULL,
    price integer NOT NULL DEFAULT 0,
    student_name text NOT NULL DEFAULT '',
    phone text NOT NULL,
    channel text NOT NULL DEFAULT 'telegram',
    status text NOT NULL DEFAULT 'new',
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS vip_codes (
    id serial PRIMARY KEY,
    code text NOT NULL UNIQUE,
    client_label text NOT NULL DEFAULT '',
    max_accounts integer NOT NULL DEFAULT 10,
    used_accounts integer NOT NULL DEFAULT 0,
    allowed_subjects jsonb NOT NULL DEFAULT '[]'::jsonb,
    allowed_grades jsonb NOT NULL DEFAULT '[]'::jsonb,
    expires_at timestamptz,
    active boolean NOT NULL DEFAULT true,
    owner_id text NOT NULL DEFAULT 'super',
    owner_name text NOT NULL DEFAULT 'المدير العام',
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS sub_admins (
    id serial PRIMARY KEY,
    name text NOT NULL,
    secret_code text NOT NULL UNIQUE,
    max_total_accounts integer NOT NULL DEFAULT 0,
    distributed_accounts integer NOT NULL DEFAULT 0,
    permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS audit_logs (
    id serial PRIMARY KEY,
    actor text NOT NULL DEFAULT 'system',
    actor_type text NOT NULL DEFAULT 'system',
    action text NOT NULL,
    detail text NOT NULL DEFAULT '',
    tone text NOT NULL DEFAULT 'info',
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS queue_entries (
    id serial PRIMARY KEY,
    student_code text NOT NULL,
    phone text NOT NULL DEFAULT '',
    subject text NOT NULL,
    grade text NOT NULL,
    is_vip boolean NOT NULL DEFAULT false,
    status text NOT NULL DEFAULT 'waiting',
    joined_at timestamptz NOT NULL DEFAULT now(),
    started_at timestamptz,
    finished_at timestamptz
  );
  CREATE TABLE IF NOT EXISTS curriculum_files (
    id serial PRIMARY KEY,
    slot_key text NOT NULL UNIQUE,
    file_name text NOT NULL,
    size_bytes integer NOT NULL DEFAULT 0,
    item_count integer NOT NULL DEFAULT 0,
    content jsonb,
    updated_at timestamptz NOT NULL DEFAULT now()
  );
`;

const databaseUrl = process.env.DATABASE_URL?.trim();

const globalForDb = globalThis as typeof globalThis & {
  __auraPgliteV2?: PGlite;
  __auraPgPoolV2?: Pool;
  __auraSchemaInitV2?: boolean;
};

type DbInstance = ReturnType<typeof drizzlePglite>;

let dbInstance: DbInstance;

if (databaseUrl) {
  const pool =
    globalForDb.__auraPgPoolV2 ??
    new Pool({ connectionString: databaseUrl });
  if (process.env.NODE_ENV !== "production") {
    globalForDb.__auraPgPoolV2 = pool;
  }
  if (!globalForDb.__auraSchemaInitV2) {
    globalForDb.__auraSchemaInitV2 = true;
    void pool.query(SCHEMA_SQL).catch(console.error);
  }
  dbInstance = drizzlePg(pool) as unknown as DbInstance;
} else {
  const dataDir = path.join(process.cwd(), ".pglite_data");
  const pidFile = path.join(dataDir, "postmaster.pid");
  if (!globalForDb.__auraPgliteV2 && fs.existsSync(pidFile)) {
    fs.rmSync(pidFile, { force: true });
  }

  let client = globalForDb.__auraPgliteV2;
  if (!client) {
    try {
      client = new PGlite(dataDir);
    } catch {
      client = new PGlite();
    }
    if (process.env.NODE_ENV !== "production") {
      globalForDb.__auraPgliteV2 = client;
    }
  }

  if (!globalForDb.__auraSchemaInitV2) {
    globalForDb.__auraSchemaInitV2 = true;
    void client.waitReady.then(() => client!.exec(SCHEMA_SQL)).catch(console.error);
  }

  dbInstance = drizzlePglite(client);
}

export const db = dbInstance;