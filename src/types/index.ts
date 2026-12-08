/**
 * أورا | AURA — shared domain types + raw clean initial defaults.
 * This module is isomorphic (safe for both server & client bundles).
 */

export type GradeKey = "grade1" | "grade2";
export type SystemKey = "ar" | "lang";
export type SubjectKey = "python" | "javascript" | "finance";
export type TrackKey =
  | "python_grade2"
  | "javascript_grade2"
  | "javascript_grade1"
  | "finance_grade2";

export type ToggleState = "on" | "locked" | "hidden";

export interface ToggleEntry {
  state: ToggleState;
  lockNotice: string;
}

export type Tone = "info" | "success" | "warning" | "error";

export interface FeatureCard {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export interface PricingPackage {
  id: number;
  name: string;
  description: string;
  price: number;
  accounts: number;
  durationLabel: string;
  highlights: string[];
  featured: boolean;
  active: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface Order {
  id: number;
  orderCode: string;
  packageName: string;
  price: number;
  studentName: string;
  phone: string;
  channel: "telegram" | "whatsapp";
  status: "new" | "activated" | "cancelled";
  createdAt: string;
}

export interface VipCode {
  id: number;
  code: string;
  clientLabel: string;
  maxAccounts: number;
  usedAccounts: number;
  allowedSubjects: SubjectKey[];
  allowedGrades: GradeKey[];
  expiresAt: string | null;
  active: boolean;
  ownerId: string;
  ownerName: string;
  createdAt: string;
}

export type PermissionKey =
  | "overview"
  | "curriculum"
  | "freeQueue"
  | "vipGenerator"
  | "pricing"
  | "branding"
  | "subAdmins"
  | "endpoints"
  | "jsonFiles";

export interface SubAdmin {
  id: number;
  name: string;
  secretCode: string;
  maxTotalAccounts: number;
  distributedAccounts: number;
  permissions: PermissionKey[];
  active: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  actor: string;
  actorType: "super" | "sub" | "student" | "system";
  action: string;
  detail: string;
  tone: Tone;
  createdAt: string;
}

export interface QueueEntry {
  id: number;
  studentCode: string;
  phone: string;
  subject: SubjectKey;
  grade: GradeKey;
  isVip: boolean;
  status: "waiting" | "active" | "done" | "failed";
  joinedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface CurriculumSlotMeta {
  slotKey: string;
  trackKey: TrackKey;
  kind: "lessons" | "exams";
  label: string;
  fileName: string;
  exists: boolean;
  sizeBytes: number;
  itemCount: number;
  updatedAt: string | null;
}

export interface TrackEndpoints {
  loginUrl: string;
  apiBase: string;
}

export interface AppConfigData {
  branding: {
    platformName: string;
    platformNameEn: string;
    heroTitle: string;
    heroSubtitle: string;
    heroBadge: string;
    colorFrom: string;
    colorVia: string;
    colorTo: string;
  };
  features: FeatureCard[];
  freeSection: { enabled: boolean; title: string; subtitle: string };
  maintenance: { enabled: boolean; message: string };
  queue: { enabled: boolean; cooldownSeconds: number };
  contact: {
    telegramUsername: string;
    telegramLink: string;
    whatsappNumber: string;
    whatsappLink: string;
    vodafoneCash: string;
    instapay: string;
  };
  footer: {
    creatorStamp: string;
    showCreatorStamp: boolean;
    showModelBadge: boolean;
    modelName: string;
    copyright: string;
  };
  endpoints: {
    backendApiUrl: string;
    loginStartDelaySeconds: number;
    stepDelaySeconds: number;
    tracks: Record<TrackKey, TrackEndpoints>;
  };
  secret: {
    masterAdminCode: string;
    tapTriggerEnabled: boolean;
    tapCount: number;
    tapWindowMs: number;
    keyboardSequence: string;
  };
  toggles: {
    grade1: ToggleEntry;
    grade2: ToggleEntry;
    systemAr: ToggleEntry;
    systemLang: ToggleEntry;
    subjectPython: ToggleEntry;
    subjectJavascript: ToggleEntry;
    subjectFinance: ToggleEntry;
  };
}

export const SUBJECT_LABELS: Record<SubjectKey, string> = {
  python: "حل البايثون",
  javascript: "حل الجافا سكريبت",
  finance: "حل الثقافة المالية",
};

export const GRADE_LABELS: Record<GradeKey, string> = {
  grade1: "الصف الأول الثانوي",
  grade2: "الثاني البكالوريا",
};

export const SYSTEM_LABELS: Record<SystemKey, string> = {
  ar: "عربي",
  lang: "لغات",
};

export const TRACK_LABELS: Record<TrackKey, string> = {
  python_grade2: "بايثون — الثاني البكالوريا",
  javascript_grade2: "جافا سكريبت — الثاني البكالوريا",
  javascript_grade1: "جافا سكريبت — الأول الثانوي",
  finance_grade2: "الثقافة المالية — الثاني البكالوريا",
};

export const CURRICULUM_SLOTS: {
  slotKey: string;
  trackKey: TrackKey;
  kind: "lessons" | "exams";
  label: string;
  fileName: string;
}[] = [
  { slotKey: "python_lessons", trackKey: "python_grade2", kind: "lessons", label: "ملف دروس البايثون", fileName: "python_lessons.json" },
  { slotKey: "python_exams", trackKey: "python_grade2", kind: "exams", label: "ملف امتحانات البايثون", fileName: "python_exams.json" },
  { slotKey: "javascript_lessons", trackKey: "javascript_grade2", kind: "lessons", label: "ملف دروس الجافا سكريبت", fileName: "javascript_lessons.json" },
  { slotKey: "javascript_exams", trackKey: "javascript_grade2", kind: "exams", label: "ملف امتحانات الجافا سكريبت", fileName: "javascript_exams.json" },
  { slotKey: "finance_lessons", trackKey: "finance_grade2", kind: "lessons", label: "ملف دروس الثقافة المالية", fileName: "finance_lessons.json" },
  { slotKey: "finance_exams", trackKey: "finance_grade2", kind: "exams", label: "ملف امتحانات الثقافة المالية", fileName: "finance_exams.json" },
  { slotKey: "grade1_javascript_lessons", trackKey: "javascript_grade1", kind: "lessons", label: "ملف دروس جافا سكريبت — الأول الثانوي", fileName: "grade1_javascript_lessons.json" },
  { slotKey: "grade1_javascript_exams", trackKey: "javascript_grade1", kind: "exams", label: "ملف امتحانات جافا سكريبت — الأول الثانوي", fileName: "grade1_javascript_exams.json" },
];

const toggle = (lockNotice = ""): ToggleEntry => ({ state: "on", lockNotice });

/** 100% raw clean initial state — zero dummy data. */
export function createDefaultConfig(): AppConfigData {
  return {
    branding: {
      platformName: "أورا",
      platformNameEn: "AURA",
      heroTitle: "أورا | AURA",
      heroSubtitle:
        "منصة ذكية لإنهاء مناهج كويرو والمسارات الرقمية بالكامل — بخطوات واضحة، ومتابعة لحظية لكل مرحلة حتى اكتمال المنهج.",
      heroBadge: "حل آلي متكامل للمناهج الرقمية",
      colorFrom: "#6366F1",
      colorVia: "#8B5CF6",
      colorTo: "#06B6D4",
    },
    features: [],
    freeSection: {
      enabled: true,
      title: "ابدأ حل منهجك الآن",
      subtitle: "اختر صفك الدراسي ثم نظام الدراسة ثم المادة، وأدخل بياناتك لنبدأ فوراً.",
    },
    maintenance: { enabled: false, message: "المنصة تحت الصيانة حالياً، سنعود قريباً." },
    queue: { enabled: true, cooldownSeconds: 10 },
    contact: {
      telegramUsername: "",
      telegramLink: "",
      whatsappNumber: "",
      whatsappLink: "",
      vodafoneCash: "",
      instapay: "",
    },
    footer: {
      creatorStamp: "",
      showCreatorStamp: false,
      showModelBadge: true,
      modelName: "Claude — Anthropic",
      copyright: "جميع الحقوق محفوظة",
    },
    endpoints: {
      backendApiUrl: "",
      loginStartDelaySeconds: 5,
      stepDelaySeconds: 0.6,
      tracks: {
        python_grade2: { loginUrl: "", apiBase: "" },
        javascript_grade2: { loginUrl: "", apiBase: "" },
        javascript_grade1: { loginUrl: "", apiBase: "" },
        finance_grade2: { loginUrl: "", apiBase: "" },
      },
    },
    secret: {
      masterAdminCode: "AURA-ADMIN-99",
      tapTriggerEnabled: true,
      tapCount: 15,
      tapWindowMs: 5000,
      keyboardSequence: "AURA99",
    },
    toggles: {
      grade1: toggle(),
      grade2: toggle(),
      systemAr: toggle(),
      systemLang: toggle(),
      subjectPython: toggle(),
      subjectJavascript: toggle(),
      subjectFinance: toggle(),
    },
  };
}

/** The public-safe slice of the config (secret codes are never shipped to the browser). */
export type PublicConfig = Omit<AppConfigData, "secret"> & {
  secret: { tapTriggerEnabled: boolean; tapCount: number; tapWindowMs: number; keyboardSequence: string };
};

export function toPublicConfig(config: AppConfigData): PublicConfig {
  return {
    ...config,
    secret: {
      tapTriggerEnabled: config.secret.tapTriggerEnabled,
      tapCount: config.secret.tapCount,
      tapWindowMs: config.secret.tapWindowMs,
      keyboardSequence: config.secret.keyboardSequence,
    },
  };
}

export interface AdminIdentity {
  role: "super" | "sub";
  id: string;
  name: string;
  permissions: PermissionKey[];
  maxTotalAccounts: number;
  distributedAccounts: number;
}

export interface DashboardData {
  config: AppConfigData;
  kpis: Record<string, number>;
  packages: PricingPackage[];
  orders: Order[];
  vipCodes: VipCode[];
  subAdmins: SubAdmin[];
  logs: AuditLog[];
  queue: QueueEntry[];
  curriculum: CurriculumSlotMeta[];
}

export interface SolverRequest {
  grade: GradeKey;
  system: SystemKey;
  subject: SubjectKey;
  phone: string;
  code: string;
  password: string;
  vipCode?: string | null;
}

export interface TerminalLine {
  id: string;
  text: string;
  tone: Tone;
  time: string;
}
