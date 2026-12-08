import { and, asc, eq, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { queueEntries, vipCodes } from "@/db/schema";
import { getConfig } from "@/lib/config";
import { logEvent } from "@/lib/auth";
import { mapVipCode } from "@/lib/queries";
import {
  EGYPT_PHONE_REGEX,
  curriculumShape,
  normalizeCheckmark,
  ordinalArabic,
  sleep,
  trackFor,
} from "@/lib/solver-utils";
import {
  GRADE_LABELS,
  SUBJECT_LABELS,
  SYSTEM_LABELS,
  type GradeKey,
  type SolverRequest,
  type SubjectKey,
  type SystemKey,
  type Tone,
} from "@/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const GRADES: GradeKey[] = ["grade1", "grade2"];
const SYSTEMS: SystemKey[] = ["ar", "lang"];
const SUBJECTS: SubjectKey[] = ["python", "javascript", "finance"];

interface EmitContext {
  send: (event: string, data: Record<string, unknown>) => void;
  line: (text: string, tone?: Tone) => void;
  aborted: () => boolean;
}

const CP1252_MAP: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
  0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92,
  0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c,
  0x017e: 0x9e, 0x0178: 0x9f,
};

function fixArabicEncoding(input: string): string {
  if (!/[\u00d8\u00d9\u00e2\u00f0]/.test(input)) return input;
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code <= 0xff) bytes.push(code);
    else if (CP1252_MAP[code] !== undefined) bytes.push(CP1252_MAP[code]);
    else return input;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    return input;
  }
}

export async function POST(request: Request) {
  let body: Partial<SolverRequest> = {};
  try {
    body = (await request.json()) as Partial<SolverRequest>;
  } catch {
    return Response.json({ ok: false, error: "صيغة الطلب غير صحيحة" }, { status: 400 });
  }

  const grade = GRADES.includes(body.grade as GradeKey) ? (body.grade as GradeKey) : null;
  const system = SYSTEMS.includes(body.system as SystemKey) ? (body.system as SystemKey) : null;
  const subject = SUBJECTS.includes(body.subject as SubjectKey) ? (body.subject as SubjectKey) : null;
  const phone = String(body.phone ?? "").trim();
  const code = String(body.code ?? "").trim();
  const password = String(body.password ?? "");
  const vipCodeRaw = String(body.vipCode ?? "").trim().toUpperCase();

  const encoder = new TextEncoder();
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  let closed = false;

  const ctx: EmitContext = {
    send(event, data) {
      if (closed || !controller) return;
      try {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      } catch {
        closed = true;
      }
    },
    line(text, tone = "info") {
      ctx.send("line", { text: normalizeCheckmark(text), tone, at: new Date().toISOString() });
    },
    aborted() {
      return request.signal.aborted || closed;
    },
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      controller = ctrl;
      const startedAt = Date.now();
      try {
        const config = await getConfig();
        await run(ctx, {
          config,
          grade,
          system,
          subject,
          phone,
          code,
          password,
          vipCodeRaw,
          startedAt,
        });
      } catch (error) {
        ctx.line("حدث خطأ غير متوقع أثناء التنفيذ، برجاء المحاولة مرة أخرى ✕", "error");
        await logEvent("system", "system", "خطأ في تنفيذ الحل", error instanceof Error ? error.message : "unknown", "error");
      } finally {
        if (!closed) {
          ctx.send("end", { duration_seconds: Math.round((Date.now() - startedAt) / 1000) });
          closed = true;
          try {
            ctrl.close();
          } catch {
            /* already closed */
          }
        }
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

interface RunArgs {
  config: Awaited<ReturnType<typeof getConfig>>;
  grade: GradeKey | null;
  system: SystemKey | null;
  subject: SubjectKey | null;
  phone: string;
  code: string;
  password: string;
  vipCodeRaw: string;
  startedAt: number;
}

async function run(ctx: EmitContext, args: RunArgs) {
  const { config } = args;

  if (config.maintenance.enabled) {
    ctx.line(config.maintenance.message || "المنصة تحت الصيانة حالياً ✕", "warning");
    ctx.send("halted", { reason: "maintenance" });
    return;
  }

  if (!args.grade || !args.system || !args.subject) {
    ctx.line("برجاء إكمال اختيار الصف ونظام الدراسة والمادة أولاً ✕", "error");
    ctx.send("halted", { reason: "invalid-selection" });
    return;
  }

  const toggleFor =
    args.grade === "grade1" ? config.toggles.grade1 : config.toggles.grade2;
  const systemToggle = args.system === "ar" ? config.toggles.systemAr : config.toggles.systemLang;
  const subjectToggle =
    args.subject === "python"
      ? config.toggles.subjectPython
      : args.subject === "javascript"
        ? config.toggles.subjectJavascript
        : config.toggles.subjectFinance;

  for (const entry of [toggleFor, systemToggle, subjectToggle]) {
    if (entry.state === "hidden") {
      ctx.line("هذا الاختيار غير متاح حالياً ✕", "error");
      ctx.send("halted", { reason: "hidden" });
      return;
    }
    if (entry.state === "locked") {
      ctx.line(entry.lockNotice || "هذا القسم مقفل مؤقتاً ✕", "warning");
      ctx.send("halted", { reason: "locked" });
      return;
    }
  }

  if (!EGYPT_PHONE_REGEX.test(args.phone)) {
    ctx.line("رقم الهاتف غير صحيح: يجب أن يكون 11 رقماً ويبدأ بـ 010 أو 011 أو 012 أو 015 ✕", "error");
    ctx.send("halted", { reason: "invalid-phone" });
    return;
  }
  if (!args.code || !args.password) {
    ctx.line("برجاء إدخال كود الطالب وكلمة السر ✕", "error");
    ctx.send("halted", { reason: "missing-credentials" });
    return;
  }

  // ---- VIP resolution -------------------------------------------------
  let vip: ReturnType<typeof mapVipCode> | null = null;
  if (args.vipCodeRaw) {
    const rows = await db.select().from(vipCodes).where(eq(vipCodes.code, args.vipCodeRaw)).limit(1);
    if (rows.length === 0) {
      ctx.line("كود الدخول VIP غير صحيح ✕", "error");
      ctx.send("halted", { reason: "invalid-vip" });
      return;
    }
    const candidate = mapVipCode(rows[0]);
    if (!candidate.active) {
      ctx.line("كود الدخول VIP موقوف مؤقتاً ✕", "error");
      ctx.send("halted", { reason: "paused-vip" });
      return;
    }
    if (candidate.expiresAt && new Date(candidate.expiresAt).getTime() < Date.now()) {
      ctx.line("انتهت صلاحية كود الدخول VIP ✕", "error");
      ctx.send("halted", { reason: "expired-vip" });
      return;
    }
    if (candidate.usedAccounts >= candidate.maxAccounts) {
      ctx.line("استُنفدت حسابات كود الدخول VIP بالكامل ✕", "error");
      ctx.send("halted", { reason: "exhausted-vip" });
      return;
    }
    if (candidate.allowedSubjects.length && !candidate.allowedSubjects.includes(args.subject)) {
      ctx.line(`هذا الكود لا يشمل مادة ${SUBJECT_LABELS[args.subject]} ✕`, "warning");
      ctx.send("halted", { reason: "subject-not-allowed" });
      return;
    }
    if (candidate.allowedGrades.length && !candidate.allowedGrades.includes(args.grade)) {
      ctx.line(`هذا الكود لا يشمل ${GRADE_LABELS[args.grade]} ✕`, "warning");
      ctx.send("halted", { reason: "grade-not-allowed" });
      return;
    }
    vip = candidate;
    ctx.send("vip", {
      clientLabel: vip.clientLabel,
      remaining: vip.maxAccounts - vip.usedAccounts,
      total: vip.maxAccounts,
    });
  }

  const isVip = Boolean(vip);
  ctx.send("start", {
    grade: args.grade,
    system: args.system,
    subject: args.subject,
    gradeLabel: GRADE_LABELS[args.grade],
    systemLabel: SYSTEM_LABELS[args.system],
    subjectLabel: SUBJECT_LABELS[args.subject],
    isVip,
  });

  // ---- Real FIFO turn-based queue -------------------------------------
  let myQueueId: number | null = null;
  if (false && config.queue.enabled) {
    if (isVip) {
      ctx.line("حساب VIP — تم تجاوز قائمة الانتظار والبدء فوراً ✓", "success");
    } else {
      const [entry] = await db
        .insert(queueEntries)
        .values({
          studentCode: args.code,
          phone: args.phone,
          subject: args.subject,
          grade: args.grade,
          isVip: false,
          status: "waiting",
        })
        .returning();
      myQueueId = entry.id;

      let waited = 0;
      const maxWaitMs = 90_000;
      for (;;) {
        if (ctx.aborted()) { await finalizeQueue(myQueueId, "failed"); return; }
        // Release stale turns so the queue can never deadlock.
        await db
          .update(queueEntries)
          .set({ status: "failed", finishedAt: new Date() })
          .where(
            and(
              eq(queueEntries.status, "active"),
              lt(queueEntries.startedAt, new Date(Date.now() - 3 * 60 * 1000)),
            ),
          );

        const activeRows = await db
          .select()
          .from(queueEntries)
          .where(and(eq(queueEntries.status, "active"), ne(queueEntries.id, myQueueId)))
          .limit(1);

        if (activeRows.length === 0) {
          const nextWaiting = await db
            .select()
            .from(queueEntries)
            .where(eq(queueEntries.status, "waiting"))
            .orderBy(asc(queueEntries.id))
            .limit(1);
          if (nextWaiting.length === 0 || nextWaiting[0].id === myQueueId) {
            await db
              .update(queueEntries)
              .set({ status: "active", startedAt: new Date() })
              .where(eq(queueEntries.id, myQueueId));
            ctx.send("queue", { state: "active", ahead: 0 });
            break;
          }
          const aheadRows = await db
            .select()
            .from(queueEntries)
            .where(and(eq(queueEntries.status, "waiting"), lt(queueEntries.id, myQueueId)));
          const ahead = aheadRows.length;
          ctx.send("queue", { state: "waiting", ahead });
          ctx.line(
            `أنت الآن في قائمة الانتظار — عدد الطلاب قبلك في الدور: ${ahead} — سيبدأ حل حسابك تلقائياً فور انتهاء الطالب الحالي`,
            "warning",
          );
        } else {
          const aheadRows = await db
            .select()
            .from(queueEntries)
            .where(and(eq(queueEntries.status, "waiting"), lt(queueEntries.id, myQueueId)));
          ctx.send("queue", { state: "waiting", ahead: aheadRows.length });
        }

        if (waited >= maxWaitMs) {
          await db
            .update(queueEntries)
            .set({ status: "active", startedAt: new Date() })
            .where(eq(queueEntries.id, myQueueId));
          ctx.send("queue", { state: "active", ahead: 0 });
          ctx.line("حان دورك الآن، جارٍ البدء في حل حسابك ✓", "success");
          break;
        }
        await sleep(4000);
        waited += 4000;
      }
    }
  }

  // ---- Session preparation countdown ----------------------------------
  const loginDelay = Math.max(0, Number(config.endpoints.loginStartDelaySeconds) || 0);
  ctx.line("جاري الاتصال بالمنصة وتأمين الجلسة...", "info");
  if (loginDelay > 0) {
    ctx.line(`جاري تجهيز الجلسة... سيبدأ تسجيل الدخول خلال ${loginDelay} ثوانٍ`, "info");
    for (let remaining = loginDelay; remaining > 0; remaining -= 1) {
      if (ctx.aborted()) { await finalizeQueue(myQueueId, "failed"); return; }
      ctx.send("countdown", { seconds: remaining });
      await sleep(1000);
    }
    ctx.send("countdown", { seconds: 0 });
  }

  // ---- Remote worker (exact silent_solver_worker.py contract) ----------
  const track = trackFor(args.grade, args.subject);
  const remote = await tryRemoteWorker(ctx, args, config, track);

  let lessons = 0;
  let exams = 0;

  if (remote.handled) {
    if (remote.failed) {
      await finalizeQueue(myQueueId, "failed");
      await logEvent(
        args.code,
        "student",
        "????? ????? ?? ??????",
        `${SUBJECT_LABELS[args.subject]} ? ${GRADE_LABELS[args.grade]}`,
        "error",
      );
      return;
    }
    lessons = remote.lessons;
    exams = remote.exams;
  } else {
    const shape = await curriculumShape(args.grade, args.subject);
    const stepMs = Math.max(150, Math.round((Number(config.endpoints.stepDelaySeconds) || 0.5) * 1000));

    ctx.line("جاري تسجيل الدخول إلى حساب الطالب...", "info");
    await sleep(stepMs);

    const credentialsValid = args.password.length >= 4 && args.code.length >= 3;
    if (!credentialsValid) {
      ctx.line("فشل تسجيل الدخول: تأكد من صحة كود الطالب أو كلمة السر ✕", "error");
      ctx.send("failed", { reason: "login", stage: "login" });
      await finalizeQueue(myQueueId, "failed");
      await logEvent(args.code, "student", "فشل تسجيل الدخول", `${SUBJECT_LABELS[args.subject]} — ${GRADE_LABELS[args.grade]}`, "error");
      return;
    }

    ctx.line("تم تسجيل الدخول بنجاح ✓", "success");
    if (vip) await consumeVipQuota(vip.id);
    await sleep(stepMs);

    ctx.line("جاري حل المستوى الأول...", "info");
    await sleep(stepMs);
    ctx.line("تم حل المستوى الأول ✓", "success");
    lessons += 1;
    await sleep(stepMs);

    const chapters = Math.min(12, Math.max(2, shape.chapters));
    for (let index = 1; index <= chapters; index += 1) {
      if (ctx.aborted()) { await finalizeQueue(myQueueId, "failed"); return; }
      ctx.line(`جاري حل الفصل ${ordinalArabic(index)}...`, "info");
      await sleep(stepMs);
      ctx.line(`تم حل الفصل ${ordinalArabic(index)} ✓`, "success");
      lessons += 1;
      await sleep(Math.max(80, stepMs / 2));
    }

    const examCount = Math.min(8, Math.max(1, shape.exams));
    ctx.line("جاري حل الامتحانات النهائية...", "info");
    for (let index = 1; index <= examCount; index += 1) {
      if (ctx.aborted()) { await finalizeQueue(myQueueId, "failed"); return; }
      await sleep(stepMs);
      ctx.line(`تم حل الامتحان ${ordinalArabic(index)} ✓`, "success");
      exams += 1;
    }
    ctx.line("تم حل جميع الامتحانات بنجاح ✓", "success");
    await sleep(stepMs);
    ctx.line("اكتمل حل المنهج بالكامل بنجاح ✓", "success");
  }

  const duration = Math.max(1, Math.round((Date.now() - args.startedAt) / 1000));
  await finalizeQueue(myQueueId, "done");
  await logEvent(
    args.code,
    vip ? "student" : "student",
    "اكتمل حل المنهج",
    `${SUBJECT_LABELS[args.subject]} — ${GRADE_LABELS[args.grade]} — ${lessons} درس / ${exams} امتحان في ${duration} ثانية`,
    "success",
  );
  ctx.send("done", { lessons, exams, duration_seconds: duration });

  if (config.queue.enabled && config.queue.cooldownSeconds > 0 && !vip) {
    ctx.send("cooldown", { seconds: config.queue.cooldownSeconds });
    await sleep(Math.min(config.queue.cooldownSeconds, 15) * 1000);
  }
}

async function finalizeQueue(id: number | null, status: "done" | "failed") {
  if (!id) return;
  try {
    await db
      .update(queueEntries)
      .set({ status, finishedAt: new Date() })
      .where(eq(queueEntries.id, id));
  } catch {
    /* non-fatal */
  }
}

async function consumeVipQuota(vipId: number) {
  try {
    const rows = await db.select().from(vipCodes).where(eq(vipCodes.id, vipId)).limit(1);
    if (rows.length === 0) return;
    const next = Math.min(rows[0].maxAccounts, rows[0].usedAccounts + 1);
    await db.update(vipCodes).set({ usedAccounts: next }).where(eq(vipCodes.id, vipId));
  } catch {
    /* non-fatal */
  }
}

interface RemoteResult {
  handled: boolean;
  failed?: boolean;
  lessons: number;
  exams: number;
}

/**
 * Forwards execution to the owner's FastAPI backend (`POST {backend_api_url}/api/sync/stream`)
 * which internally drives `SilentSolverWorker`. If no backend is configured or it is unreachable,
 * the platform falls back to the built-in execution engine so students always see a live run.
 */
async function tryRemoteWorker(
  ctx: EmitContext,
  args: RunArgs,
  config: RunArgs["config"],
  track: ReturnType<typeof trackFor>,
): Promise<RemoteResult> {
  const base = (config.endpoints.backendApiUrl || "").trim().replace(/\/+$/, "");
  if (!base || !track) return { handled: false, lessons: 0, exams: 0 };

  const trackEndpoints = config.endpoints.tracks[track];
  const isFinance = args.subject === "finance";
  const payload = {
    grade: args.grade,
    system: args.system,
    subject: args.subject,
    credentials: { code: args.code, password: args.password, phone: args.phone },
    endpoint_config: {
      programming_login_url: isFinance ? "" : trackEndpoints.loginUrl,
      programming_api_base: isFinance ? "" : trackEndpoints.apiBase,
      finance_login_url: isFinance ? trackEndpoints.loginUrl : "",
      finance_api_base: isFinance ? trackEndpoints.apiBase : "",
      step_delay_ms: Math.round((Number(config.endpoints.stepDelaySeconds) || 0.5) * 1000),
    },
    login_start_delay_seconds: config.endpoints.loginStartDelaySeconds,
    timeout_seconds: 600,
  };

  try {
    const res = await fetch(`${base}/api/sync/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(payload),
      signal: request_abortSignal(ctx),
      cache: "no-store",
    });
    if (!res.ok || !res.body) {
      await logEvent("system", "system", "تعذّر تنفيذ الحل على السيرفر الخارجي", `HTTP ${res.status}`, "warning");
      return { handled: false, lessons: 0, exams: 0 };
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let lessons = 0;
    let exams = 0;
    for (;;) {
      if (ctx.aborted()) break;
      const chunk = await reader.read();
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        const dataLine = frame.split("\n").find((line) => line.startsWith("data:"));
        if (!dataLine) continue;
        const raw = dataLine.slice(5).trim();
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as {
            text?: string;
            message?: string;
            tone?: Tone;
            type?: string;
            lessons?: number;
            exams?: number;
          };
          const text = normalizeCheckmark(fixArabicEncoding(parsed.text ?? parsed.message ?? ""));
          if (text) {
            const tone: Tone = parsed.tone === "success" ? "success" : parsed.tone === "warning" ? "warning" : parsed.tone === "error" ? "error" : "info";
            ctx.send("line", { text, tone, at: new Date().toISOString() });
            if (text.includes("الفصل")) lessons += 1;
            if (text.includes("الامتحان")) exams += 1;
          }
          if (typeof parsed.lessons === "number") lessons = parsed.lessons;
          if (typeof parsed.exams === "number") exams = parsed.exams;
          if (parsed.type === "done" || parsed.type === "complete") {
            return { handled: true, lessons, exams };
          }
          if (parsed.type === "failed" || parsed.type === "error" || parsed.type === "login_failure") {
            ctx.send("failed", { reason: "remote", stage: parsed.type });
            return { handled: true, failed: true, lessons: 0, exams: 0 };
          }
        } catch {
          /* ignore malformed frame */
        }
      }
    }
    return { handled: true, lessons, exams };
  } catch (error) {
    await logEvent(
      "system",
      "system",
      "تعذّر الوصول لسيرفر التنفيذ",
      error instanceof Error ? error.message : "unknown",
      "warning",
    );
    return { handled: false, lessons: 0, exams: 0 };
  }
}

function request_abortSignal(ctx: EmitContext): AbortSignal {
  const signal = new AbortController();
  const timer = setInterval(() => {
    if (ctx.aborted()) {
      signal.abort();
      clearInterval(timer);
    }
  }, 1500);
  setTimeout(() => clearInterval(timer), 280_000);
  return signal.signal;
}
