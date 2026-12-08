import { getPublicState } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await getPublicState();
    return Response.json({ ok: true, ...state });
  } catch (error) {
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : "تعذّر تحميل إعدادات المنصة" },
      { status: 500 },
    );
  }
}
