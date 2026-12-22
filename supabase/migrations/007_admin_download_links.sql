-- ============================================================================
-- SkyDesk Migration 007 — Admin-Controlled Website Download Buttons & Platforms
-- Lets the owner dynamically enable/disable/add Android, Windows, MacBook,
-- iOS (App Store), or custom download links right from the Admin Dashboard.
-- Run in Supabase SQL Editor after 004_sponsored_ads_and_admin.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.app_download_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_key TEXT NOT NULL DEFAULT 'custom'
    CHECK (platform_key IN ('android', 'windows', 'mac', 'ios', 'tablet', 'custom')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 90),
  subtitle TEXT NOT NULL DEFAULT '',
  badge_text TEXT NOT NULL DEFAULT '',
  action_type TEXT NOT NULL DEFAULT 'external_url'
    CHECK (action_type IN ('external_url', 'desktop_app')),
  download_url TEXT NOT NULL DEFAULT '',
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 10,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_download_links_enabled_order
  ON public.app_download_links (is_enabled, sort_order ASC, created_at ASC);

ALTER TABLE public.app_download_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_download_links_select" ON public.app_download_links;
CREATE POLICY "app_download_links_select"
  ON public.app_download_links FOR SELECT
  TO anon, authenticated
  USING (is_enabled = TRUE OR public.is_current_user_admin());

DROP POLICY IF EXISTS "app_download_links_admin_insert" ON public.app_download_links;
CREATE POLICY "app_download_links_admin_insert"
  ON public.app_download_links FOR INSERT
  TO authenticated
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "app_download_links_admin_update" ON public.app_download_links;
CREATE POLICY "app_download_links_admin_update"
  ON public.app_download_links FOR UPDATE
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "app_download_links_admin_delete" ON public.app_download_links;
CREATE POLICY "app_download_links_admin_delete"
  ON public.app_download_links FOR DELETE
  TO authenticated
  USING (public.is_current_user_admin());

-- Seed default download slots:
-- Android, Microsoft Windows Desktop App, and MacBook active; iOS disabled by default until ready
INSERT INTO public.app_download_links (
  platform_key, title, subtitle, badge_text, action_type, download_url, is_enabled, sort_order
)
SELECT * FROM (
  VALUES
    (
      'android',
      'تنزيل للأندرويد (Google Play)',
      'النسخة الكاملة لهواتف أندرويد مع قفل التطبيقات المشتتة',
      'متاح الآن',
      'external_url',
      'https://play.google.com/store/apps/details?id=com.skydesk.app',
      TRUE,
      1
    ),
    (
      'windows',
      'تطبيق الكمبيوتر (Microsoft Windows)',
      'تثبيت مباشر للابتوب والكمبيوتر — يعمل أوفلاين بنافذة مستقلة',
      'Windows 10/11',
      'desktop_app',
      '/app/',
      TRUE,
      2
    ),
    (
      'mac',
      'تطبيق ماك بوك (MacBook)',
      'تثبيت وتشغيل مباشر على أجهزة Mac من المتصفح أو شريط Dock',
      'macOS',
      'desktop_app',
      '/app/',
      TRUE,
      3
    ),
    (
      'ios',
      'تنزيل للآيفون والآيباد (App Store)',
      'متوفر عبر متجر Apple App Store',
      'iOS',
      'external_url',
      'https://apps.apple.com/app/skydesk',
      FALSE,
      4
    )
) AS seed(platform_key, title, subtitle, badge_text, action_type, download_url, is_enabled, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.app_download_links);
