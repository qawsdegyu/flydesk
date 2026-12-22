# دليل الربح من الإعلانات: إعلاناتك الخاصة (Supabase) + Google AdMob & AdSense

التطبيق مجاني 100% لجميع الطلاب (بدون اشتراكات مدفوعة لإزالة الإعلانات)، ويعتمد على **مصدرَي ربح رئيسيين** يعملان معاً بانسجام تام وبدون مخالفة لسياسات Google Play:

---

## 1. إعلاناتك الخاصة من صفحة الأدمن (Supabase Sponsored Ads) — أعلى عائد ممكن!
لماذا هي كنزك الحقيقي؟ لأن المراكز التعليمية، منصات الدورات، المدرسين الخصوصيين، والمكتبات يدفعون **$15–$50 لكل 1000 ظهور (أو اشتراك أسبوعي/شهري ثابت)** للوصول لطلاب جامعيين وثانوية نشطين، أي **5× إلى 10× أعلى من AdMob وحده**!

### كيف تشغّلها وتتحكم بها؟
1. نفّذ ملف [004_sponsored_ads_and_admin.sql](file:///d:/جامعه/flydesk/supabase/migrations/004_sponsored_ads_and_admin.sql) في Supabase SQL Editor.
2. امنح حسابك صلاحية الأدمن بتشغيل هذا السطر مرة واحدة:
   ```sql
   UPDATE public.profiles SET is_admin = TRUE WHERE id = 'ضع_معرف_حسابك_هنا';
   ```
3. افتح التطبيق ← الإعدادات ⚙️ ← **«👑 لوحة تحكم الأدمن — إدارة إعلاناتك الخاصة»**.
4. أضف أي إعلان جديد (عنوان، وصف، صورة بانر، رابط، نص الزر، ومكان الظهور: `home_top` / `home_banner` / `landing_card` / `website_hero` / `all`) وسيصل فوراً لكل الطلاب عبر **Supabase Realtime** مع عدّاد مشاهدات ونقرات ونسبة `CTR%` لتقديم تقارير احترافية للمعلنين!

---

## 2. إعلانات Google AdMob داخل التطبيق (Android & iOS)

### مواضع الإعلانات المدمجة والآمنة 100% في SkyDesk:
| نوع الإعلان | أين يظهر؟ | العائد المتوقع (eCPM) | ملف التحكم |
|---|---|---|---|
| **Adaptive Banner** | أسفل الشاشة الرئيسية ولوحة الصدارة | $0.40 – $1.80 | `AdBanner.tsx` |
| **Rewarded Ad (المكافأة)** | بعد الهبوط (اختياري: مضاعفة XP ×2 أو درع Streak) | **$4.00 – $15.00 (الأعلى!)** | `LandingScreen.tsx` + `admobService.ts` |
| **Smart Interstitial (بيني ذكي)** | عند العودة من شاشة الهبوط (حد أقصى مرة كل 90 دقيقة فقط!) | $2.50 – $8.00 | `admobService.ts` |

### خطوات تفعيل أرباح Google AdMob الحقيقية:
1. أنشئ حساباً مجانياً على [admob.google.com](https://admob.google.com).
2. أضف تطبيق Android باسم **SkyDesk** (`com.skydesk.app`) واحصل على **App ID** (`ca-app-pub-XXXX~YYYY`).
3. أنشئ 3 وحدات إعلانية (Ad Units):
   - **Banner** ← ضعه في `EXPO_PUBLIC_ADMOB_BANNER_UNIT_ID`
   - **Rewarded** ← ضعه في `EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID`
   - **Interstitial** ← ضعه في `EXPO_PUBLIC_ADMOB_INTERSTITIAL_UNIT_ID`
4. ضع `App ID` في [app.json](file:///d:/جامعه/flydesk/app.json) داخل `react-native-google-mobile-ads.androidAppId`.
5. **خطوة حاسمة جداً:** ضع معرف الناشر الخاص بك داخل [website/app-ads.txt](file:///d:/جامعه/flydesk/website/app-ads.txt) وانشره على نطاقك (`https://skydesk.app/app-ads.txt`) ثم اربط رابط الموقع في صفحة التطبيق على Google Play Console حتى يعتمد AdMob أرباحك بالكامل.

---

## 3. لماذا لا نضع إعلانات داخل «إشعار المؤقت» (Android Notification)؟
بخبرة متاجر التطبيقات وسياسات Google الصارمة:
- **سياسة Google Play (Ads Policy — System Interference / Notification Ads)** و **سياسة Google AdMob** تمنع منعاً باتاً وضع أي إعلان (بانر أو مستطيل أو نص ترويجي تجاري) داخل إشعارات النظام (Notification Shade) أو شاشة القفل!
- أي تطبيق يضع إعلانات داخل الإشعارات يتعرض لـ:
  1. **رفض فوري للتحديث أو حذف التطبيق من Google Play**.
  2. **إغلاق حساب Google AdMob نهائياً ومصادرة الأرباح**.
- **لذلك الحل الاحترافي المربح والآمن 100% هو ما بنيناه لك:**
  - إشعار المؤقت التنازلي الثابت بالسالب (`-HH:MM:SS`) يبقى نظيفاً 100% للرحلة فقط (يرضي مراجعي Google Play ويعطي تجربة فاخرة للطالب).
  - وعندما يضغط الطالب على الإشعار لفتح التطبيق أو عند الهبوط، يرى **إعلانك الممول من Supabase** + **إعلانات Google AdMob الشرعية (Banner + Rewarded + Smart Interstitial)** بأعلى عائد ممكن وبدون أي خطر على حسابك!

---

## 4. إعلانات الموقع الإلكتروني (Google AdSense + Supabase Ads)
- موقع الهبوط [website/index.html](file:///d:/جامعه/flydesk/website/index.html) يحتوي مسبقاً على:
  1. سكريبت سحب **إعلانك الخاص من Supabase** تلقائياً أعلى الصفحة مع تتبع المشاهدات والنقرات.
  2. مساحة **Google AdSense** جاهزة: بعد قبول موقعك في [adsense.google.com](https://adsense.google.com)، فقط أزل علامة التعليق واستبدل `ca-pub-XXXXXXXXXXXXXXXX` بمعرفك!
