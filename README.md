# أورا | AURA — 3D Interactive Curriculum Solver Platform

منصة متكاملة لإنهاء مناهج كويرو والمسارات الرقمية عبر مرحلتين دراسيتين، بواجهة عربية RTL كاملة،
مشهد ثلاثي الأبعاد تفاعلي، ومعالجة لحظية (Live Terminal) بعلامات صح خضراء متوهجة — مع لوحة تحكم
داخلية خفية 100% (بدون أي مسار `/admin` وبدون أي زر عام).

---

## 1. المسارات المدعومة

| المرحلة | المفتاح | المادة | الاسم الظاهر |
| --- | --- | --- | --- |
| الصف الأول الثانوي | `grade1` | `javascript` | حل الجافا سكريبت |
| الثاني البكالوريا | `grade2` | `python` | حل البايثون |
| الثاني البكالوريا | `grade2` | `javascript` | حل الجافا سكريبت |
| الثاني البكالوريا | `grade2` | `finance` | حل الثقافة المالية |

---

## 2. البنية التقنية

هذا المستودع مبني على **Next.js (App Router) + PostgreSQL + Drizzle ORM** كطبقة Full-Stack واحدة،
مع مجلد `backend/` جاهز (FastAPI) لتنفيذ عمليات الحل الفعلية عبر `silent_solver_worker.py`.

```
.
├── src/
│   ├── App.tsx                     # الحالة الداخلية الكاملة للتطبيق (منصة + لوحة تحكم خفية)
│   ├── app/
│   │   ├── layout.tsx              # dir="rtl" lang="ar" + خطوط Cairo/Tajawal/JetBrains Mono
│   │   ├── page.tsx                # نقطة الدخول العامة الوحيدة
│   │   ├── globals.css             # الهوية البصرية + الحركات + التدرجات
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── state/route.ts                      # الحالة العامة الآمنة
│   │       ├── orders/route.ts                     # إنشاء طلب اشتراك + رابط تليجرام/واتساب
│   │       ├── solver/stream/route.ts              # بث SSE للتنفيذ الحي + نظام الدور
│   │       ├── curriculum/status/route.ts
│   │       ├── curriculum/upload/[slot]/route.ts   # 8 خانات ملفات مباشرة
│   │       └── admin/
│   │           ├── login/route.ts      # صندوق VIP ثنائي الغرض (كود مدير / كود VIP)
│   │           ├── logout/route.ts
│   │           ├── session/route.ts
│   │           ├── config/route.ts
│   │           ├── data/route.ts
│   │           ├── packages/route.ts
│   │           ├── orders/route.ts
│   │           ├── vip-codes/route.ts
│   │           ├── sub-admins/route.ts
│   │           ├── logs/route.ts
│   │           ├── queue/route.ts
│   │           └── test-connection/route.ts
│   ├── components/
│   │   ├── three/  HeroScene3D.tsx · TiltCard3D.tsx
│   │   ├── common/ Navbar.tsx · Footer.tsx · MaintenanceScreen.tsx · EmptyState.tsx · ui.tsx
│   │   ├── solver/ ProgressiveCardWizard.tsx · LiveTerminal.tsx
│   │   ├── vip/    VipAccessModal.tsx · VipWorkspace.tsx
│   │   ├── payment/SubscribeModal.tsx
│   │   └── admin/  StealthAdminModal.tsx · adminUi.tsx · Tab*.tsx (9 تبويبات)
│   ├── hooks/  usePlatformStore.tsx · useStealthAdminTriggers.ts · useSolverStream.ts
│   ├── lib/    config.ts · auth.ts · api.ts · queries.ts · solver-utils.ts · checkout.ts · links.ts · validation.ts
│   ├── db/     schema.ts · index.ts
│   ├── views/  HomePage.tsx · AdminDashboardPage.tsx
│   └── types/  index.ts        # كل الأنواع + الحالة الابتدائية النظيفة 100%
├── backend/
│   ├── main.py                        # FastAPI — Grade-aware endpoint & curriculum resolution
│   ├── silent_solver_worker.py        # stub بنفس توقيع الإنتاج تماماً (قابل للاستبدال المباشر)
│   ├── firebase_admin_service.py      # Firestore اختياري
│   ├── requirements.txt
│   ├── .env.example
│   └── curriculum_json/.gitkeep       # ضع هنا ملفات الـ JSON الثمانية
├── firebase/  firebase.json · firestore.rules · storage.rules
└── .env.example
```

---

## 3. الدخول الخفي للوحة التحكم (3 طرق — بلا أي أثر عام)

1. **صندوق «دخول VIP بكود» ثنائي الغرض** — إدخال كود المدير العام (افتراضياً `AURA-ADMIN-99`،
   قابل للتغيير من تبويب الهوية) أو كود أي مشرف فرعي يفتح لوحة التحكم الداخلية فوراً.
   أي كود آخر يُعامل ككود VIP للطالب.
2. **إيماءة اللمس السرية** — 15 ضغطة متتالية خلال 5 ثوانٍ على شعار المنصة في الهيدر أو على سطر
   حقوق النشر في الفوتر (يمكن ضبط العدد/المهلة أو إيقافها كلياً من لوحة التحكم).
3. **اختصار لوحة المفاتيح** — `Ctrl + Alt + Shift + K` أو كتابة `AURA99` بسرعة في أي مكان خارج حقول الإدخال.

لا يوجد أي مسار `/admin`، ولا أي زر أو رابط عام، ولا Firebase Auth. جلسة اللوحة تُحفظ في
`sessionStorage` فقط (تُفقد بإغلاق التبويب) بينما تكون الجلسة الفعلية في كوكيز `httpOnly` موقّعة HMAC.

---

## 4. التبويبات التسعة

1. نظرة عامة وسجل العمليات — مؤشرات حية + سجل تدقيق كامل (بدون تخزين أي كلمة سر).
2. التحكم في المراحل والمواد — مفعل / مقفول / مخفي + رسالة قفل مخصصة لكل عنصر من 7 عناصر.
3. إعدادات القسم المجاني ونظام الدور — تفعيل القسم، FIFO حقيقي، مدة التهدئة، مراقبة وتصفير، وضع الصيانة.
4. مولد أكواد وروابط VIP — كود + توليد عشوائي، سقف الحسابات، المواد والمراحل المسموحة، تاريخ الانتهاء، نسخ الكود/التعليمات/الرابط.
5. إدارة المشرفين والصلاحيات *(المدير العام فقط)* — كود دخول سري مستقل، سقف توزيع، صلاحيات دقيقة.
6. الباقات وروابط التليجرام والواتساب — CRUD كامل + الطلبات الواردة + بيانات الدفع.
7. الهوية والدخول السري والفوتر — الاسم، النصوص، الألوان، كود المدير، الإيماءة، بصمة «صنع بواسطة»، وشارة اسم النموذج.
8. السيرفر والروابط والتأخير *(المدير العام فقط)* — `backend_api_url` + زر التحقق من الاتصال مع زمن الاستجابة، روابط المسارات الأربعة، التأخير بالثواني.
9. ملفات الدروس والامتحانات *(المدير العام فقط)* — 8 خانات مباشرة مع فحص حي ورفع فوري.

---

## 5. التكامل مع `silent_solver_worker.py`

`backend/main.py` يبني `endpoint_config` بالمفاتيح المطلوبة حرفياً:

```python
endpoint_config = {
    "programming_login_url": ...,   # من GRADE1_JAVASCRIPT_LOGIN_URL عندما grade == "grade1"
    "programming_api_base": ...,    # من GRADE1_JAVASCRIPT_API_BASE
    "finance_login_url": ...,
    "finance_api_base": ...,
    "step_delay_ms": int(step_delay_seconds * 1000),
}
```

ثم يطبّق `login_start_delay_seconds` مع عدّاد عربي نظيف، ويشغّل `worker.run(credentials, curriculum)`
داخل `asyncio.to_thread` بينما تُمرَّر كل نداءات `emit(message, tone=...)` عبر `asyncio.Queue`
باستخدام `loop.call_soon_threadsafe` لبث SSE سلس.

قراءة ملفات المنهج تتم مباشرة من `backend/curriculum_json/`:
`grade1_javascript_lessons.json` و `grade1_javascript_exams.json` مع الرجوع التلقائي إلى
`javascript_lessons.json` / `javascript_exams.json` إذا لم تُضف ملفات الأول الثانوي بعد.

---

## 6. التشغيل

### الواجهة + قاعدة البيانات
```bash
cp .env.example .env          # عدّل DATABASE_URL و ADMIN_SESSION_SECRET
npm install
npx drizzle-kit push          # إنشاء الجداول
npm run build && npm start
```

### الباك إند (اختياري — محرك تنفيذ مستقل)
```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python main.py                # http://localhost:8000/api/health
```

ثم ضع رابط السيرفر في تبويب «السيرفر والروابط والتأخير» واضغط **زر التحقق من الاتصال بالسيرفر**.
عند ترك الرابط فارغاً تعمل المنصة بمحرك التنفيذ المدمج بنفس الرسائل وعلامات الصح تماماً.

---

## 7. الحالة الابتدائية

المنصة تبدأ **نظيفة 100%**: لا باقات، لا أكواد VIP، لا طلبات، لا مشرفين، لا بطاقات مميزات.
كل شيء يُضاف من لوحة التحكم.
