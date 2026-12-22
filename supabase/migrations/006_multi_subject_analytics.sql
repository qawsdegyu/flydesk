-- ============================================================================
-- SkyDesk Migration 006 — Multi-Subject Analytics & Live Mid-Flight Subject Sync
-- Run this in Supabase SQL Editor after 005_live_study_rooms_and_apps.sql
-- ============================================================================

ALTER TABLE public.flight_sessions
  ADD COLUMN IF NOT EXISTS study_subject TEXT NOT NULL DEFAULT 'دراسة عامة',
  ADD COLUMN IF NOT EXISTS subject_minutes JSONB NOT NULL DEFAULT '{}'::JSONB;

-- 1. Allow mid-flight live subject + break status updates inside shared study rooms
DROP FUNCTION IF EXISTS public.update_flight_live_status(UUID, TEXT);

CREATE OR REPLACE FUNCTION public.update_flight_live_status(
  p_session_id UUID,
  p_live_status TEXT,
  p_study_subject TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_clean_subject TEXT := NULLIF(TRIM(COALESCE(p_study_subject, '')), '');
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_live_status NOT IN ('studying', 'break', 'paused', 'completed', 'aborted') THEN
    RAISE EXCEPTION 'Invalid live_status';
  END IF;

  UPDATE public.flight_sessions
  SET live_status = p_live_status,
      study_subject = COALESCE(v_clean_subject, study_subject),
      last_heartbeat_at = NOW()
  WHERE id = p_session_id
    AND user_id = v_user_id;
END;
$$;

-- 2. Upgrade complete_flight_session RPC to store combined study_subject & per-subject minutes
DROP FUNCTION IF EXISTS public.complete_flight_session(
  UUID, TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, TEXT
);

CREATE OR REPLACE FUNCTION public.complete_flight_session(
  p_session_id UUID DEFAULT NULL,
  p_country_code TEXT DEFAULT NULL,
  p_country_name TEXT DEFAULT NULL,
  p_total_minutes INTEGER DEFAULT NULL,
  p_leg_minutes INTEGER DEFAULT NULL,
  p_distance_km INTEGER DEFAULT 0,
  p_total_legs INTEGER DEFAULT 1,
  p_is_final_leg BOOLEAN DEFAULT TRUE,
  p_room_code TEXT DEFAULT NULL,
  p_study_subject TEXT DEFAULT NULL,
  p_subject_minutes JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_session public.flight_sessions%ROWTYPE;
  v_today DATE := (NOW() AT TIME ZONE 'UTC')::DATE;
  v_week_start DATE := DATE_TRUNC('week', NOW() AT TIME ZONE 'UTC')::DATE;
  v_effective_minutes INTEGER;
  v_effective_distance INTEGER;
  v_new_daily INTEGER;
  v_new_weekly INTEGER;
  v_new_streak INTEGER;
  v_shield_consumed BOOLEAN := FALSE;
  v_earned_xp INTEGER;
  v_stamp_id UUID := NULL;
  v_stamps_in_edition INTEGER := 0;
  v_can_renew_passport BOOLEAN := FALSE;
  v_final_status TEXT;
  v_clean_subject TEXT := NULLIF(TRIM(COALESCE(p_study_subject, '')), '');
  v_clean_subjects_map JSONB := COALESCE(p_subject_minutes, '{}'::JSONB);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: user must be authenticated';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for current user';
  END IF;

  IF p_session_id IS NOT NULL THEN
    SELECT * INTO v_session
    FROM public.flight_sessions
    WHERE id = p_session_id AND user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Flight session not found or unauthorized';
    END IF;

    IF v_session.status = 'completed' THEN
      RETURN jsonb_build_object(
        'already_completed', TRUE,
        'session_id', v_session.id,
        'xp_earned', 0,
        'daily_minutes', v_profile.daily_minutes,
        'total_minutes', v_profile.total_minutes,
        'current_streak', v_profile.current_streak,
        'passport_edition', v_profile.passport_edition
      );
    END IF;

    IF v_session.status = 'aborted' THEN
      RAISE EXCEPTION 'Cannot complete an aborted flight session';
    END IF;
  END IF;

  v_effective_minutes := COALESCE(p_leg_minutes, p_total_minutes, v_session.total_minutes, 0);
  IF v_effective_minutes < 1 OR v_effective_minutes > 960 THEN
    RAISE EXCEPTION 'Invalid flight duration: must be between 1 and 960 minutes';
  END IF;

  v_effective_distance := GREATEST(0, LEAST(COALESCE(p_distance_km, v_session.distance_km, 0), 21000));

  IF v_profile.last_daily_reset < v_today THEN
    v_new_daily := v_effective_minutes;
  ELSE
    v_new_daily := v_profile.daily_minutes + v_effective_minutes;
  END IF;

  IF v_profile.last_weekly_reset < v_week_start THEN
    v_new_weekly := v_effective_minutes;
  ELSE
    v_new_weekly := v_profile.weekly_minutes + v_effective_minutes;
  END IF;

  IF v_profile.last_study_date IS NULL THEN
    v_new_streak := 1;
  ELSIF v_profile.last_study_date = v_today THEN
    v_new_streak := GREATEST(v_profile.current_streak, 1);
  ELSIF v_profile.last_study_date = (v_today - 1) THEN
    v_new_streak := v_profile.current_streak + 1;
  ELSIF v_profile.last_study_date = (v_today - 2) AND v_profile.streak_shield_active THEN
    v_new_streak := v_profile.current_streak + 1;
    v_shield_consumed := TRUE;
  ELSE
    v_new_streak := 1;
  END IF;

  v_earned_xp := (v_effective_minutes * 10)
    + (CASE WHEN p_is_final_leg THEN 150 ELSE 40 END)
    + LEAST(v_new_streak * 10, 150);

  v_final_status := CASE WHEN p_is_final_leg THEN 'completed' ELSE 'paused_transit' END;

  IF v_session.id IS NULL THEN
    INSERT INTO public.flight_sessions (
      user_id,
      country_code,
      country_name,
      total_minutes,
      completed_minutes,
      distance_km,
      status,
      live_status,
      study_subject,
      subject_minutes,
      room_code,
      total_legs,
      completed_legs,
      completed_at
    )
    VALUES (
      v_user_id,
      UPPER(COALESCE(p_country_code, 'XX')),
      COALESCE(p_country_name, 'Unknown'),
      COALESCE(p_total_minutes, v_effective_minutes),
      v_effective_minutes,
      v_effective_distance,
      v_final_status,
      CASE WHEN p_is_final_leg THEN 'completed' ELSE 'paused' END,
      COALESCE(v_clean_subject, 'دراسة عامة'),
      v_clean_subjects_map,
      p_room_code,
      GREATEST(1, COALESCE(p_total_legs, 1)),
      1,
      CASE WHEN p_is_final_leg THEN NOW() ELSE NULL END
    )
    RETURNING * INTO v_session;
  ELSE
    UPDATE public.flight_sessions
    SET
      completed_minutes = LEAST(total_minutes, completed_minutes + v_effective_minutes),
      completed_legs = LEAST(total_legs, completed_legs + 1),
      status = v_final_status,
      live_status = CASE WHEN p_is_final_leg THEN 'completed' ELSE 'paused' END,
      study_subject = COALESCE(v_clean_subject, study_subject),
      subject_minutes = CASE
        WHEN v_clean_subjects_map = '{}'::JSONB THEN subject_minutes
        ELSE v_clean_subjects_map
      END,
      completed_at = CASE WHEN p_is_final_leg THEN NOW() ELSE NULL END
    WHERE id = v_session.id
    RETURNING * INTO v_session;
  END IF;

  IF p_is_final_leg THEN
    INSERT INTO public.stamps (
      user_id,
      country_code,
      country_name,
      duration_minutes,
      distance_km,
      passport_edition
    )
    VALUES (
      v_user_id,
      v_session.country_code,
      v_session.country_name,
      v_session.completed_minutes,
      v_session.distance_km,
      v_profile.passport_edition
    )
    RETURNING id INTO v_stamp_id;
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', TRUE);

  UPDATE public.profiles
  SET
    daily_minutes = v_new_daily,
    last_daily_reset = v_today,
    weekly_minutes = v_new_weekly,
    last_weekly_reset = v_week_start,
    total_minutes = total_minutes + v_effective_minutes,
    total_flights = total_flights + (CASE WHEN p_is_final_leg THEN 1 ELSE 0 END),
    total_km = total_km + (
      CASE
        WHEN p_is_final_leg THEN v_effective_distance
        ELSE ROUND(v_effective_distance::NUMERIC / GREATEST(1, v_session.total_legs))::INTEGER
      END
    ),
    xp_points = xp_points + v_earned_xp,
    current_streak = v_new_streak,
    last_study_date = v_today,
    streak_shield_active = CASE WHEN v_shield_consumed THEN FALSE ELSE streak_shield_active END
  WHERE id = v_user_id
  RETURNING * INTO v_profile;

  SELECT COUNT(*) INTO v_stamps_in_edition
  FROM public.stamps
  WHERE user_id = v_user_id AND passport_edition = v_profile.passport_edition;

  v_can_renew_passport := v_stamps_in_edition >= 24;

  RETURN jsonb_build_object(
    'already_completed', FALSE,
    'session_id', v_session.id,
    'status', v_session.status,
    'stamp_id', v_stamp_id,
    'xp_earned', v_earned_xp,
    'daily_minutes', v_profile.daily_minutes,
    'weekly_minutes', v_profile.weekly_minutes,
    'total_minutes', v_profile.total_minutes,
    'total_flights', v_profile.total_flights,
    'total_km', v_profile.total_km,
    'xp_points', v_profile.xp_points,
    'current_streak', v_profile.current_streak,
    'passport_edition', v_profile.passport_edition,
    'stamps_in_edition', v_stamps_in_edition,
    'can_renew_passport', v_can_renew_passport
  );
END;
$$;
