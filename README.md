# SkyDesk (سكاي ديسك) — Gamified Study & Android App Blocker

تطبيق أندرويد متكامل وقابل للنشر على متجر **Google Play Store** مبني بـ **React Native (Expo Dev Client)** + **TypeScript** + **Native Android (Kotlin)** + **Supabase (PostgreSQL + RLS + pg_cron)** + **Three.js 3D Globe**.

---

## البنية المعمارية للمشروع

- `app.json` — إعدادات Expo Dev Client، صلاحيات أندرويد، AdMob، Google Sign-In، والمكوّن الإضافي `./plugins/withAppBlocker`.
- `supabase/migrations/001_skydesk_schema.sql` — معمارية Supabase الكاملة:
  - الجداول: `profiles`, `stamps`, `flight_sessions`, `co_pilot_rooms`, `daily_ace_history`
  - الفهارس (Indexes) لتسريع لوحة الصدارة اليومية والأسبوعية والعامة
  - الدوال الذرية (RPCs): `complete_flight_session`, `claim_rewarded_ad_bonus`, `renew_passport`, `get_leaderboard`
  - سياسات أمان الصفوف (RLS) + محفّز منع التلاعب بالنقاط من جهة العميل
  - وظيفة `pg_cron` اليومية (`0 0 * * *`) لتصفير `daily_minutes` ومنح شارات **نجم اليوم (Daily Ace)** لأفضل 3 طلاب.
- `native/android/com/skydesk/app/blocker/` — المحرك الأصلي بلغة Kotlin:
  - `AppBlockerService.kt`: Foreground Service (`specialUse`) يراقب التطبيق المفتوح كل `800ms` ويدعم الوضع المزدوج (`WHITELIST` / `BLACKLIST`) مع شاشة الحجب الكاملة (`SYSTEM_ALERT_WINDOW`) والتوقف التلقائي أثناء الاستراحات.
  - `AppBlockerModule.kt`: الجسر البرمجي لجلب التطبيقات المثبتة مع الأيقونات (`PackageManager`)، فحص وطلب الصلاحيات، وتشغيل/إيقاف الخدمة.
  - `AppBlockerPackage.kt`: تسجيل الوحدة الأصلية في React Native.
- `plugins/withAppBlocker.js` — Expo Config Plugin ينسخ ملفات Kotlin ويسجل `AppBlockerPackage` في `MainApplication.kt` ويحقن الصلاحيات والخدمة في `AndroidManifest.xml` تلقائياً عند `expo prebuild`.
- `src/` — الكود المصدري بلغة TypeScript الصارمة (الكوكب ثلاثي الأبعاد `Globe3D`، معادلة Haversine ونظام الترانزيت، 12 شخصية SVG مدمجة، 64 دولة، الأصوات المحيطية الأوفلاين، جواز السفر القابل للتجديد مع تقليب الصفحات، ولوحة الصدارة وسجل الطيران).

---

## خطوات التشغيل والنشر على Google Play

### 1. إعداد Supabase
1. أنشئ مشروعاً جديداً في [Supabase](https://supabase.com).
2. افتح **SQL Editor** والصق كامل محتوى `supabase/migrations/001_skydesk_schema.sql` ثم اضغط **Run**.
3. من **Authentication → Providers**، فعّل **Google** وأضف `Client ID` و `Client Secret`.

### 2. إعداد متغيرات البيئة
انسخ `.env.example` إلى `.env` وأدخل مفاتيحك الحقيقية:
```bash
cp .env.example .env
```

### 3. توليد مشروع أندرويد وتشغيل Dev Client
```bash
npx expo prebuild --platform android --clean
npx expo run:android
```

### 4. بناء نسخة النشر (AAB) لمتجر Google Play عبر EAS
```bash
npm install -g eas-cli
eas build --platform android --profile production
```
> تذكر استبدال معرفات AdMob التجريبية في `app.json` و `.env` بمعرفات تطبيقك الحقيقية من لوحة تحكم Google AdMob قبل رفع ملف `.aab` إلى Google Play Console.
