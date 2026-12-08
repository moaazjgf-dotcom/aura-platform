import { eq } from "drizzle-orm";
import { db } from "@/db";
import { curriculumFiles } from "@/db/schema";
import { CURRICULUM_SLOTS, type GradeKey, type SubjectKey, type TrackKey } from "@/types";

export function trackFor(grade: GradeKey, subject: SubjectKey): TrackKey | null {
  if (grade === "grade1") return subject === "javascript" ? "javascript_grade1" : null;
  if (subject === "python") return "python_grade2";
  if (subject === "javascript") return "javascript_grade2";
  if (subject === "finance") return "finance_grade2";
  return null;
}

export const EGYPT_PHONE_REGEX = /^01[0125][0-9]{8}$/;

export function normalizeCheckmark(text: string): string {
  return String(text ?? "")
    .replace(/✅/g, "✓")
    .replace(/✔️/g, "✓")
    .replace(/✔/g, "✓")
    .replace(/❌/g, "✕")
    .replace(/✖️/g, "✕")
    .trim();
}

/** Counts chapters/lessons + exams from the mirrored curriculum JSON slots. */
export async function curriculumShape(grade: GradeKey, subject: SubjectKey) {
  const track = trackFor(grade, subject);
  const fallback = { lessons: 6, chapters: 6, exams: 3 };
  if (!track) return fallback;
  const lessonSlot = CURRICULUM_SLOTS.find(
    (slot) => slot.trackKey === track && slot.kind === "lessons",
  );
  const examSlot = CURRICULUM_SLOTS.find((slot) => slot.trackKey === track && slot.kind === "exams");
  if (!lessonSlot || !examSlot) return fallback;
  const [lessonRow, examRow] = await Promise.all([
    db.select().from(curriculumFiles).where(eq(curriculumFiles.slotKey, lessonSlot.slotKey)).limit(1),
    db.select().from(curriculumFiles).where(eq(curriculumFiles.slotKey, examSlot.slotKey)).limit(1),
  ]);
  const lessons = lessonRow[0]?.itemCount ?? 0;
  const exams = examRow[0]?.itemCount ?? 0;
  return {
    lessons: lessons || fallback.lessons,
    chapters: lessons || fallback.chapters,
    exams: exams || fallback.exams,
  };
}

export function ordinalArabic(index: number): string {
  const names = [
    "الأول",
    "الثاني",
    "الثالث",
    "الرابع",
    "الخامس",
    "السادس",
    "السابع",
    "الثامن",
    "التاسع",
    "العاشر",
    "الحادي عشر",
    "الثاني عشر",
    "الثالث عشر",
    "الرابع عشر",
    "الخامس عشر",
    "السادس عشر",
    "السابع عشر",
    "الثامن عشر",
    "التاسع عشر",
    "العشرون",
  ];
  return names[index - 1] ?? `رقم ${index}`;
}

export function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}
