-- ============================================================================
-- SkyDesk Migration 004 — Custom Admin Sponsored Ads Engine (Supabase)
-- Includes Impressions/Clicks Tracking, Campaign Scheduling & Admin-Only RLS
-- Run in Supabase SQL Editor after 003_growth_missions_pro_referrals.sql
-- ============================================================================

-- 1. Add Admin Flag to Profiles (Protected by Anti-Tamper Trigger!)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

-- To promote your own account to Admin, run this ONCE in Supabase SQL Editor:
-- UPDATE public.profiles SET is_admin = TRUE WHERE id = 'YOUR_AUTH_USER_UUID';

-- Update Anti-Tamper Guard to also protect is_admin from client modification
CREATE OR REPLACE FUNCTION public.guard_profile_stats()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();

  IF current_setting('app.bypass_profile_guard', TRUE) = 'true'
     OR current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  NEW.passport_number := OLD.passport_number;
  NEW.passport_edition := OLD.passport_edition;
  NEW.daily_minutes := OLD.daily_minutes;
  NEW.last_daily_reset := OLD.last_daily_reset;
  NEW.weekly_minutes := OLD.weekly_minutes;
  NEW.last_weekly_reset := OLD.last_weekly_reset;
  NEW.total_minutes := OLD.total_minutes;
  NEW.total_flights := OLD.total_flights;
  NEW.total_km := OLD.total_km;
  NEW.xp_points := OLD.xp_points;
  NEW.current_streak := OLD.current_streak;
  NEW.last_study_date := OLD.last_study_date;
  NEW.streak_shield_active := OLD.streak_shield_active;
  NEW.daily_ace_badges := OLD.daily_ace_badges;
  NEW.is_pro := OLD.is_pro;
  NEW.pro_expires_at := OLD.pro_expires_at;
  NEW.referrals_count := OLD.referrals_count;
  NEW.is_admin := OLD.is_admin;

  RETURN NEW;
END;
$$;

-- 2. Sponsored Ads Table (Managed from SkyDesk Admin Panel)
CREATE TABLE IF NOT EXISTS public.sponsored_ads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 120),
  subtitle TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  cta_text TEXT NOT NULL DEFAULT 'تعرّف على المزيد',
  target_url TEXT NOT NULL CHECK (target_url ~* '^https?://'),
  placement TEXT NOT NULL DEFAULT 'home_banner'
    CHECK (placement IN ('home_top', 'home_banner', 'landing_card', 'website_hero', 'all')),
  badge_label TEXT NOT NULL DEFAULT 'إعلان ممول',
  accent_color TEXT NOT NULL DEFAULT '#F59E0B',
  priority INTEGER NOT NULL DEFAULT 10,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  show_to_pro BOOLEAN NOT NULL DEFAULT FALSE,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  impressions_count BIGINT NOT NULL DEFAULT 0 CHECK (impressions_count >= 0),
  clicks_count BIGINT NOT NULL DEFAULT 0 CHECK (clicks_count >= 0),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sponsored_ads_active_placement
  ON public.sponsored_ads (is_active, placement, priority DESC, created_at DESC);

-- Helper function to check Admin status cleanly in RLS
CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT is_admin FROM public.profiles WHERE id = auth.uid()),
    FALSE
  );
$$;

-- 3. RLS Policies for Sponsored Ads
ALTER TABLE public.sponsored_ads ENABLE ROW LEVEL SECURITY;

-- Anyone (app users + public website visitors) can read currently active scheduled ads
DROP POLICY IF EXISTS "sponsored_ads_select_active" ON public.sponsored_ads;
CREATE POLICY "sponsored_ads_select_active"
  ON public.sponsored_ads FOR SELECT
  TO anon, authenticated
  USING (
    (is_active = TRUE AND starts_at <= NOW() AND (ends_at IS NULL OR ends_at >= NOW()))
    OR public.is_current_user_admin()
  );

-- Only Admins can create, edit, or delete ads
DROP POLICY IF EXISTS "sponsored_ads_admin_insert" ON public.sponsored_ads;
CREATE POLICY "sponsored_ads_admin_insert"
  ON public.sponsored_ads FOR INSERT
  TO authenticated
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "sponsored_ads_admin_update" ON public.sponsored_ads;
CREATE POLICY "sponsored_ads_admin_update"
  ON public.sponsored_ads FOR UPDATE
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "sponsored_ads_admin_delete" ON public.sponsored_ads;
CREATE POLICY "sponsored_ads_admin_delete"
  ON public.sponsored_ads FOR DELETE
  TO authenticated
  USING (public.is_current_user_admin());

-- 4. Atomic Analytics RPCs (Track Real Impressions & Clicks for Sponsors)
CREATE OR REPLACE FUNCTION public.record_sponsored_ad_impression(p_ad_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.sponsored_ads
  SET impressions_count = impressions_count + 1
  WHERE id = p_ad_id AND is_active = TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_sponsored_ad_click(p_ad_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.sponsored_ads
  SET clicks_count = clicks_count + 1
  WHERE id = p_ad_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_sponsored_ad_impression TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_sponsored_ad_click TO anon, authenticated;

-- Enable Realtime so toggled ads from Admin Panel reflect live on student screens
ALTER PUBLICATION supabase_realtime ADD TABLE public.sponsored_ads;
