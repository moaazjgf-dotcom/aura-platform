import { eq } from "drizzle-orm";
import { db } from "@/db";
import { curriculumFiles } from "@/db/schema";
import { fail, guard, json } from "@/lib/api";
import { logEvent } from "@/lib/auth";
import { CURRICULUM_SLOTS } from "@/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function countItems(content: unknown): number {
  if (!content || typeof content !== "object") return 0;
  const record = content as Record<string, unknown>;
  for (const key of ["lessons", "exams", "chapters", "levels", "items", "data"]) {
    const value = record[key];
    if (Array.isArray(value)) return value.length;
    if (value && typeof value === "object") return Object.keys(value as object).length;
  }
  if (Array.isArray(content)) return content.length;
  return Object.keys(record).length;
}

/** Direct backend file upload for one of the 8 curriculum slots. */
export async function POST(request: Request, context: { params: Promise<{ slot: string }> }) {
  const { identity, response } = await guard("jsonFiles");
  if (response) return response;

  const { slot } = await context.params;
  const definition = CURRICULUM_SLOTS.find((item) => item.slotKey === slot);
  if (!definition) return fail("خانة الملف غير معروفة", 404);

  let content: unknown = null;
  let sizeBytes = 0;
  const contentType = request.headers.get("content-type") ?? "";

  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return fail("لم يتم إرفاق أي ملف");
      const text = await file.text();
      sizeBytes = new TextEncoder().encode(text).length;
      content = JSON.parse(text);
    } else {
      const body = (await request.json()) as { content?: unknown; raw?: string };
      if (body.content !== undefined) {
        content = body.content;
        sizeBytes = new TextEncoder().encode(JSON.stringify(content)).length;
      } else if (typeof body.raw === "string") {
        content = JSON.parse(body.raw);
        sizeBytes = new TextEncoder().encode(body.raw).length;
      } else {
        return fail("محتوى الملف مطلوب");
      }
    }
  } catch {
    return fail("الملف ليس بصيغة JSON صالحة");
  }

  const itemCount = countItems(content);
  const rows = await db
    .insert(curriculumFiles)
    .values({
      slotKey: definition.slotKey,
      fileName: definition.fileName,
      sizeBytes,
      itemCount,
      content,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: curriculumFiles.slotKey,
      set: { fileName: definition.fileName, sizeBytes, itemCount, content, updatedAt: new Date() },
    })
    .returning();

  await logEvent(
    identity?.name ?? "admin",
    identity?.role ?? "sub",
    "رفع ملف منهج",
    `${definition.label} — ${itemCount} عنصر — ${(sizeBytes / 1024).toFixed(1)} ك.ب`,
    "success",
  );

  return json({
    ok: true,
    slot: {
      slotKey: rows[0].slotKey,
      trackKey: definition.trackKey,
      kind: definition.kind,
      label: definition.label,
      fileName: rows[0].fileName,
      exists: true,
      sizeBytes: rows[0].sizeBytes,
      itemCount: rows[0].itemCount,
      updatedAt: rows[0].updatedAt.toISOString(),
    },
  });
}

export async function DELETE(request: Request, context: { params: Promise<{ slot: string }> }) {
  const { identity, response } = await guard("jsonFiles");
  if (response) return response;
  const { slot } = await context.params;
  const definition = CURRICULUM_SLOTS.find((item) => item.slotKey === slot);
  if (!definition) return fail("خانة الملف غير معروفة", 404);
  await db.delete(curriculumFiles).where(eq(curriculumFiles.slotKey, slot));
  await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "حذف ملف منهج", definition.label, "warning");
  return json({ ok: true });
}
