import { guard, json } from "@/lib/api";
import { getCurriculumStatus } from "@/lib/queries";
import { CURRICULUM_SLOTS } from "@/types";

export const dynamic = "force-dynamic";

/** Live inspection of the 8 curriculum JSON slots mirrored from backend/curriculum_json/. */
export async function GET() {
  const { response } = await guard("jsonFiles");
  if (response) return response;
  const slots = await getCurriculumStatus();
  return json({
    ok: true,
    slots,
    totalFiles: slots.filter((slot) => slot.exists).length,
    totalItems: slots.reduce((sum, slot) => sum + slot.itemCount, 0),
    definitions: CURRICULUM_SLOTS,
  });
}
