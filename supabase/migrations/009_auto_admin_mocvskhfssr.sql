-- ============================================================================
-- SkyDesk Migration 009 — Designated Owner Auto-Admin (mocvskhfssr@gmail.com)
-- Ensures mocvskhfssr@gmail.com automatically receives is_admin = TRUE
-- immediately upon signing in via Google OAuth (Mobile, Web, or Chrome /admin),
-- while blocking any unauthorized client from setting is_admin on insert.
-- ============================================================================

-- 1. Enforce strict is_admin assignment on profile insert using verified auth.users email
CREATE OR REPLACE FUNCTION public.enforce_profile_defaults_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_today DATE := (NOW() AT TIME ZONE 'UTC')::DATE;
  v_week_start DATE := DATE_TRUNC('week', NOW() AT TIME ZONE 'UTC')::DATE;
  v_email TEXT := '';
BEGIN
  SELECT LOWER(TRIM(COALESCE(email, '')))
  INTO v_email
  FROM auth.users
  WHERE id = NEW.id;

  NEW.passport_number := public.generate_passport_number();
  NEW.passport_edition := 1;
  NEW.daily_minutes := 0;
  NEW.last_daily_reset := v_today;
  NEW.weekly_minutes := 0;
  NEW.last_weekly_reset := v_week_start;
  NEW.total_minutes := 0;
  NEW.total_flights := 0;
  NEW.total_km := 0;
  NEW.xp_points := 0;
  NEW.current_streak := 0;
  NEW.last_study_date := NULL;
  NEW.streak_shield_active := FALSE;
  NEW.daily_ace_badges := 0;
  NEW.is_pro := FALSE;
  NEW.pro_expires_at := NULL;
  NEW.referrals_count := 0;
  NEW.is_admin := (v_email = 'mocvskhfssr@gmail.com');

  RETURN NEW;
END;
$$;

-- 2. Auto-provision & promote profile immediately when mocvskhfssr@gmail.com
--    completes first Google OAuth login in auth.users
CREATE OR REPLACE FUNCTION public.auto_create_owner_admin_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email TEXT := LOWER(TRIM(COALESCE(NEW.email, '')));
  v_full_name TEXT;
BEGIN
  IF v_email = 'mocvskhfssr@gmail.com' THEN
    v_full_name := COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
      'SkyDesk Admin'
    );

    INSERT INTO public.profiles (
      id,
      username,
      full_name,
      avatar_id,
      home_lat,
      home_lng,
      home_city,
      is_admin
    )
    VALUES (
      NEW.id,
      'skydesk_owner',
      v_full_name,
      'pilot_01',
      24.7136,
      46.6753,
      'الرياض',
      TRUE
    )
    ON CONFLICT (id) DO UPDATE
      SET is_admin = TRUE;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_create_owner_admin ON auth.users;
CREATE TRIGGER trg_auto_create_owner_admin
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_create_owner_admin_profile();

-- 3. Promote immediately if mocvskhfssr@gmail.com already exists in auth.users
DO $$
DECLARE
  v_uid UUID;
  v_name TEXT;
BEGIN
  SELECT
    id,
    COALESCE(
      NULLIF(TRIM(raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(raw_user_meta_data->>'name'), ''),
      'SkyDesk Admin'
    )
  INTO v_uid, v_name
  FROM auth.users
  WHERE LOWER(TRIM(email)) = 'mocvskhfssr@gmail.com'
  LIMIT 1;

  IF v_uid IS NOT NULL THEN
    PERFORM set_config('app.bypass_profile_guard', 'true', TRUE);
    INSERT INTO public.profiles (id, username, full_name, avatar_id, is_admin)
    VALUES (v_uid, 'skydesk_owner', v_name, 'pilot_01', TRUE)
    ON CONFLICT (id) DO UPDATE
      SET is_admin = TRUE;
  END IF;
END;
$$;
