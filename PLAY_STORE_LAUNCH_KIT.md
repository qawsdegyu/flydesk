# دليل الإطلاق والنمو الفيروسي والقبول في Google Play — SkyDesk

هذا الدليل مبني على أفضل ممارسات السوق لتطبيقات الدراسة والتركيز (مثل Forest و Duolingo و Focus Flight) لتعظيم التحميلات العضوية، تحسين التحويل للباقة المدفوعة، وتجاوز مراجعة Google Play Console من أول محاولة.

---

## 1. تحسين متجر التطبيقات (Google Play ASO — عربي وإنجليزي)

### العنوان (Title — حد 30 حرفاً)
- **العربي:** `SkyDesk: دراسة، تركيز وحظر تطبيقات` (أو `SkyDesk: سافر وادرس بتركيز`)
- **الإنجليزي:** `SkyDesk: Study Flight & Blocker`

### الوصف القصير (Short Description — حد 80 حرفاً)
- **العربي:** `حوّل دراستك لرحلة حول العالم! كوكب 3D، حجز مقاعد، حظر مشتتات وجواز سفر رقمي ✈️`
- **الإنجليزي:** `Turn study sessions into 3D world flights! Block apps, book seats & collect stamps.`

### الكلمات المفتاحية الذهبية (High-Intent Keywords)
`تطبيق دراسة`، `حظر التطبيقات`، `تنظيم الوقت للطلاب`، `بومودورو عربي`، `التركيز في المذاكرة`، `قفل السوشيال ميديا`، `امتحانات توجيهي قدرات`، `study timer`، `app blocker`، `gamified focus`.

---

## 2. نصوص القبول الرسمية في Google Play Console (مهم جداً!)

بما أن التطبيق يستخدم صلاحيات حساسة لحظر التطبيقات المشتتة، أضف هذه التصريحات حرفياً داخل **App Content → Permissions Declaration** في Google Play Console:

1. **`PACKAGE_USAGE_STATS` (Usage Access):**
   > *SkyDesk is a student study-focus and distraction-blocking app. During an active user-initiated study flight session, the app monitors only the foreground package name locally on-device to detect if the student opened a distracted/blocked app according to their chosen Whitelist or Blacklist rules. Zero usage data is uploaded, stored externally, or shared with third parties.*

2. **`QUERY_ALL_PACKAGES` (Installed Apps List):**
   > *Required for the core App Blocker feature so the student can view and select which installed apps to allow (Strict Focus Whitelist) or block (Distraction Blacklist) during study flights. App lists remain strictly local on-device in MMKV storage.*

3. **`FOREGROUND_SERVICE_SPECIAL_USE` (`study_focus_app_blocker`):**
   > *Maintains the live user-initiated study flight countdown notification and enforces the user's chosen distraction blocker rules while studying, automatically pausing during breaks and terminating upon landing or emergency abort. Includes a short screen-recording demo video showing the user starting a flight, opening a blocked app, seeing the SkyDesk overlay, and returning to study.*

4. **`SYSTEM_ALERT_WINDOW` (Display Over Other Apps):**
   > *Displays the SkyDesk cockpit focus shield when a blocked app is opened during an active study flight, offering immediate options to return to study or cancel the flight.*

---

## 3. استراتيجية الانتشار الفيروسي (Viral Growth Loop — K-Factor > 1.2)

1. **مشاركة بطاقة قصص إنستغرام وتيك توك (Story Mode 9:16):**
   - تم دمج قالب `قالب قصص إنستغرام / تيك توك ✨` داخل [LandingScreen.tsx](file:///d:/جامعه/flydesk/src/screens/LandingScreen.tsx) يعرض مادة الدراسة، مدة التركيز، المقعد، الرتبة، والـ Streak مع رابط `skydesk.app`.
   - **تكتيك الإطلاق:** أطلق تحدي **#رحلة_المذاكرة** على TikTok و Instagram Reels (فيديو 15 ثانية يظهر لف الكوكب 3D + حجز مقعد النافذة `1A` + حظر إنستغرام لحظياً + طباعة ختم طوكيو!).
2. **غرف الطائرات الجماعية قبل الامتحانات (Study-With-Me Live Planes):**
   - كل مسافر يفتح طيارة تلقائياً برابط مباشر (`https://skydesk.app/flight/CODE`). شجّع طلاب الجامعات والثانوية (التوجيهي / القدرات / التحصيلي / الطب) على مشاركة رابط طيارتهم في قروبات واتساب وتيليجرام الدراسة ("فتحت طيارة لليابان ساعتين مراجعة فيزياء — باقي 20 مقعد فاضي ✈️").
3. **محرك الإحالة المزدوج (Double-Sided Referral Engine):**
   - في [003_growth_missions_pro_referrals.sql](file:///d:/جامعه/flydesk/supabase/migrations/003_growth_missions_pro_referrals.sql): كل صديق يسجل عبر رابطك يمنح **كليكما** `+500 XP` ودرع Streak فوراً، ودعوة **3 أصدقاء** تفتح لك عضوية **SkyDesk First Class** مجاناً لمدة 7 أيام!

---

## 4. استراتيجية التسعير والربحية (Monetization Funnel)
- **المستوى المجاني السخي (Acquisition Engine):** يضم الكوكب 3D، حظر التطبيقات، حجز المقاعد، الجواز، والصدارة — مع إعلان بانر غير مزعج + إعلان مكافأة اختياري بعد الهبوط لمضاعفة XP أو درع Streak.
- **عضوية SkyDesk First Class (`Pro`):**
  - الباقة السنوية `$24.99/سنة` (`$2.08/شهر` مع 7 أيام مجانية — خصم 58% مرسّخ نفسياً مقابل الباقة الشهرية `$4.99/شهر`).
  - للتسعير المحلي في أسواق الشرق الأوسط (مصر، الأردن، السعودية، المغرب)، فعّل **Purchasing Power Parity (PPP)** داخل Google Play Console لتتراوح الباقة السنوية بين `$9.99–$19.99` حسب الدولة لرفع معدل التحويل بـ 3 أضعاف!

---

## 5. قائمة التحقق النهائية قبل رفع ملف `.aab`
1. نفّذ ملفات SQL بالترتيب في Supabase SQL Editor:
   - `001_skydesk_schema.sql` → `002_aircraft_seats_and_links.sql` → `003_growth_missions_pro_referrals.sql`
2. انسخ `.env.example` إلى `.env` وأدخل مفاتيح Supabase و Google Web Client ID ومعرفات AdMob الإنتاجية.
3. انشر مجلد `website/` على Vercel أو Cloudflare Pages واربط نطاق `skydesk.app` (مع إضافة `/.well-known/assetlinks.json` لتفعيل Android App Links التلقائية).
4. ابنِ حزمة Google Play عبر EAS:
   ```bash
   eas build --platform android --profile production
   ```
