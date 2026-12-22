-- ============================================================================
-- SkyDesk — Production PostgreSQL Schema, RPCs, RLS & pg_cron (Supabase)
-- Run this entire script in the Supabase SQL Editor.
-- ============================================================================

-- 0. Required Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- ============================================================================
-- 1. Helper: Generate Unique SkyDesk Passport Number (SD-2026-XXXX)
-- ============================================================================
CREATE SEQUENCE IF NOT EXISTS public.passport_serial_seq START 1000;

CREATE OR REPLACE FUNCTION public.generate_passport_number()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year TEXT := TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY');
  v_code TEXT;
  v_candidate TEXT;
  v_exists BOOLEAN;
BEGIN
  LOOP
    v_code := UPPER(SUBSTRING(ENCODE(gen_random_bytes(3), 'hex') FROM 1 FOR 4));
    v_candidate := 'SD-' || v_year || '-' || v_code;
    SELECT EXISTS(SELECT 1 FROM public.profiles WHERE passport_number = v_candidate) INTO v_exists;
    EXIT WHEN NOT v_exists;
  END LOOP;
  RETURN v_candidate;
END;
$$;

-- ============================================================================
-- 2. Tables
-- ============================================================================

-- 2.1 Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 60),
  avatar_id TEXT NOT NULL DEFAULT 'pilot_01',
  passport_number TEXT UNIQUE NOT NULL DEFAULT public.generate_passport_number(),
  passport_edition INTEGER NOT NULL DEFAULT 1 CHECK (passport_edition >= 1),
  home_lat DOUBLE PRECISION NOT NULL DEFAULT 0,
  home_lng DOUBLE PRECISION NOT NULL DEFAULT 0,
  home_city TEXT NOT NULL DEFAULT '',
  daily_minutes INTEGER NOT NULL DEFAULT 0 CHECK (daily_minutes >= 0),
  last_daily_reset DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'UTC')::DATE),
  weekly_minutes INTEGER NOT NULL DEFAULT 0 CHECK (weekly_minutes >= 0),
  last_weekly_reset DATE NOT NULL DEFAULT (DATE_TRUNC('week', NOW() AT TIME ZONE 'UTC')::DATE),
  total_minutes INTEGER NOT NULL DEFAULT 0 CHECK (total_minutes >= 0),
  total_flights INTEGER NOT NULL DEFAULT 0 CHECK (total_flights >= 0),
  total_km INTEGER NOT NULL DEFAULT 0 CHECK (total_km >= 0),
  xp_points INTEGER NOT NULL DEFAULT 0 CHECK (xp_points >= 0),
  current_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  last_study_date DATE,
  streak_shield_active BOOLEAN NOT NULL DEFAULT FALSE,
  daily_ace_badges INTEGER NOT NULL DEFAULT 0 CHECK (daily_ace_badges >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.2 Stamps (24 stamps per passport edition = 4 pages x 6 stamps)
CREATE TABLE IF NOT EXISTS public.stamps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  country_code TEXT NOT NULL CHECK (char_length(country_code) BETWEEN 2 AND 3),
  country_name TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  distance_km INTEGER NOT NULL DEFAULT 0 CHECK (distance_km >= 0),
  passport_edition INTEGER NOT NULL DEFAULT 1 CHECK (passport_edition >= 1),
  earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.3 Co-Pilot Rooms (Group Study Flights)
CREATE TABLE IF NOT EXISTS public.co_pilot_rooms (
  room_code TEXT PRIMARY KEY CHECK (char_length(room_code) BETWEEN 4 AND 10),
  host_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  country_code TEXT NOT NULL,
  country_name TEXT NOT NULL,
  total_minutes INTEGER NOT NULL CHECK (total_minutes > 0),
  distance_km INTEGER NOT NULL DEFAULT 0,
  break_preset TEXT NOT NULL DEFAULT '50_10',
  status TEXT NOT NULL DEFAULT 'boarding' CHECK (status IN ('boarding', 'in_flight', 'landed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.4 Flight Sessions (Direct, Multi-Leg Transit, and Co-Pilot Flights)
CREATE TABLE IF NOT EXISTS public.flight_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  country_code TEXT NOT NULL CHECK (char_length(country_code) BETWEEN 2 AND 3),
  country_name TEXT NOT NULL DEFAULT '',
  total_minutes INTEGER NOT NULL CHECK (total_minutes > 0),
  completed_minutes INTEGER NOT NULL DEFAULT 0 CHECK (completed_minutes >= 0),
  distance_km INTEGER NOT NULL DEFAULT 0 CHECK (distance_km >= 0),
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'paused_transit', 'completed', 'aborted')),
  room_code TEXT REFERENCES public.co_pilot_rooms(room_code) ON DELETE SET NULL,
  total_legs INTEGER NOT NULL DEFAULT 1 CHECK (total_legs >= 1),
  completed_legs INTEGER NOT NULL DEFAULT 0 CHECK (completed_legs >= 0),
  reward_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- 2.5 Daily Ace Winners History (Populated automatically by pg_cron at 00:00 UTC)
CREATE TABLE IF NOT EXISTS public.daily_ace_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  award_date DATE NOT NULL,
  rank SMALLINT NOT NULL CHECK (rank BETWEEN 1 AND 3),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  daily_minutes INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (award_date, rank)
);

-- ============================================================================
-- 3. Performance Indexes (Fast Leaderboards, Passport & Analytics Queries)
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_profiles_daily_leaderboard
  ON public.profiles (last_daily_reset DESC, daily_minutes DESC, xp_points DESC);

CREATE INDEX IF NOT EXISTS idx_profiles_weekly_leaderboard
  ON public.profiles (last_weekly_reset DESC, weekly_minutes DESC, xp_points DESC);

CREATE INDEX IF NOT EXISTS idx_profiles_alltime_leaderboard
  ON public.profiles (total_minutes DESC, xp_points DESC);

CREATE INDEX IF NOT EXISTS idx_stamps_user_edition
  ON public.stamps (user_id, passport_edition, earned_at DESC);

CREATE INDEX IF NOT EXISTS idx_flight_sessions_user_created
  ON public.flight_sessions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_flight_sessions_room_code
  ON public.flight_sessions (room_code)
  WHERE room_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_flight_sessions_transit
  ON public.flight_sessions (user_id, status)
  WHERE status = 'paused_transit';

-- ============================================================================
-- 4. Anti-Tampering Trigger on Profiles
--    Prevents clients from modifying XP, minutes, streaks, or editions directly.
--    Server RPCs set app.bypass_profile_guard = 'true' inside their transaction.
-- ============================================================================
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

  -- Preserve all server-controlled columns when updated directly by a client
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

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_stats ON public.profiles;
CREATE TRIGGER trg_guard_profile_stats
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_stats();

-- Ensure new profile inserts start at zeroed stats regardless of client payload
CREATE OR REPLACE FUNCTION public.enforce_profile_defaults_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_today DATE := (NOW() AT TIME ZONE 'UTC')::DATE;
  v_week_start DATE := DATE_TRUNC('week', NOW() AT TIME ZONE 'UTC')::DATE;
BEGIN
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
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_profile_defaults ON public.profiles;
CREATE TRIGGER trg_enforce_profile_defaults
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_profile_defaults_on_insert();

-- ============================================================================
-- 5. Atomic RPC: complete_flight_session
--    Securely finalizes a study flight (or a transit leg), prevents client
--    tampering, handles UTC midnight resets, streak logic, XP & stamp issuance.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.complete_flight_session(
  p_session_id UUID DEFAULT NULL,
  p_country_code TEXT DEFAULT NULL,
  p_country_name TEXT DEFAULT NULL,
  p_total_minutes INTEGER DEFAULT NULL,
  p_leg_minutes INTEGER DEFAULT NULL,
  p_distance_km INTEGER DEFAULT 0,
  p_total_legs INTEGER DEFAULT 1,
  p_is_final_leg BOOLEAN DEFAULT TRUE,
  p_room_code TEXT DEFAULT NULL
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
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: user must be authenticated';
  END IF;

  -- Lock user's profile row to prevent race conditions
  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for current user';
  END IF;

  -- Validate or create flight session
  IF p_session_id IS NOT NULL THEN
    SELECT * INTO v_session
    FROM public.flight_sessions
    WHERE id = p_session_id AND user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Flight session not found or unauthorized';
    END IF;

    IF v_session.status = 'completed' THEN
      -- Idempotent return if synced twice after offline reconnection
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

  -- Sanitize minutes & distance (anti-cheat server bounds)
  v_effective_minutes := COALESCE(p_leg_minutes, p_total_minutes, v_session.total_minutes, 0);
  IF v_effective_minutes < 1 OR v_effective_minutes > 960 THEN
    RAISE EXCEPTION 'Invalid flight duration: must be between 1 and 960 minutes';
  END IF;

  v_effective_distance := GREATEST(0, LEAST(COALESCE(p_distance_km, v_session.distance_km, 0), 21000));

  -- Daily UTC reset check before adding new study minutes
  IF v_profile.last_daily_reset < v_today THEN
    v_new_daily := v_effective_minutes;
  ELSE
    v_new_daily := v_profile.daily_minutes + v_effective_minutes;
  END IF;

  -- Weekly UTC reset check
  IF v_profile.last_weekly_reset < v_week_start THEN
    v_new_weekly := v_effective_minutes;
  ELSE
    v_new_weekly := v_profile.weekly_minutes + v_effective_minutes;
  END IF;

  -- Streak calculation (with Streak Shield support)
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

  -- Server-side XP calculation (10 XP/min + 150 landing bonus + streak bonus)
  v_earned_xp := (v_effective_minutes * 10)
    + (CASE WHEN p_is_final_leg THEN 150 ELSE 40 END)
    + LEAST(v_new_streak * 10, 150);

  v_final_status := CASE WHEN p_is_final_leg THEN 'completed' ELSE 'paused_transit' END;

  -- Insert or update flight_sessions row
  IF v_session.id IS NULL THEN
    INSERT INTO public.flight_sessions (
      user_id,
      country_code,
      country_name,
      total_minutes,
      completed_minutes,
      distance_km,
      status,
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
      completed_at = CASE WHEN p_is_final_leg THEN NOW() ELSE NULL END
    WHERE id = v_session.id
    RETURNING * INTO v_session;
  END IF;

  -- Issue destination country stamp ONLY on final landing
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

  -- Bypass profile stat guard inside this trusted RPC transaction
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

  -- Check if current passport edition reached 24 stamps (ready for renewal)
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

-- ============================================================================
-- 6. Atomic RPC: claim_rewarded_ad_bonus (2x XP or Streak Shield after AdMob)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.claim_rewarded_ad_bonus(
  p_session_id UUID,
  p_reward_type TEXT -- 'double_xp' or 'streak_shield'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_session public.flight_sessions%ROWTYPE;
  v_bonus_xp INTEGER := 0;
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_session
  FROM public.flight_sessions
  WHERE id = p_session_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_session.status <> 'completed' THEN
    RAISE EXCEPTION 'Completed flight session not found';
  END IF;

  IF v_session.reward_claimed THEN
    RAISE EXCEPTION 'Reward already claimed for this flight';
  END IF;

  UPDATE public.flight_sessions
  SET reward_claimed = TRUE
  WHERE id = v_session.id;

  PERFORM set_config('app.bypass_profile_guard', 'true', TRUE);

  IF p_reward_type = 'double_xp' THEN
    v_bonus_xp := (v_session.completed_minutes * 10) + 150;
    UPDATE public.profiles
    SET xp_points = xp_points + v_bonus_xp
    WHERE id = v_user_id
    RETURNING * INTO v_profile;
  ELSIF p_reward_type = 'streak_shield' THEN
    UPDATE public.profiles
    SET streak_shield_active = TRUE
    WHERE id = v_user_id
    RETURNING * INTO v_profile;
  ELSE
    RAISE EXCEPTION 'Invalid reward type';
  END IF;

  RETURN jsonb_build_object(
    'reward_type', p_reward_type,
    'bonus_xp', v_bonus_xp,
    'xp_points', v_profile.xp_points,
    'streak_shield_active', v_profile.streak_shield_active
  );
END;
$$;

-- ============================================================================
-- 7. Atomic RPC: renew_passport (When current edition has >= 24 stamps)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.renew_passport()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_stamp_count INTEGER;
  v_bonus_xp INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  SELECT COUNT(*) INTO v_stamp_count
  FROM public.stamps
  WHERE user_id = v_user_id AND passport_edition = v_profile.passport_edition;

  IF v_stamp_count < 24 THEN
    RAISE EXCEPTION 'Passport edition % requires 24 stamps to renew (current: %)',
      v_profile.passport_edition, v_stamp_count;
  END IF;

  v_bonus_xp := (v_profile.passport_edition + 1) * 500;

  PERFORM set_config('app.bypass_profile_guard', 'true', TRUE);

  UPDATE public.profiles
  SET
    passport_edition = passport_edition + 1,
    xp_points = xp_points + v_bonus_xp
  WHERE id = v_user_id
  RETURNING * INTO v_profile;

  RETURN jsonb_build_object(
    'new_edition', v_profile.passport_edition,
    'bonus_xp', v_bonus_xp,
    'xp_points', v_profile.xp_points
  );
END;
$$;

-- ============================================================================
-- 8. Secure Leaderboard Query RPC (Daily / Weekly / All-Time)
--    Returns only public pilot metadata and respects UTC boundaries in real-time.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_leaderboard(
  p_period TEXT DEFAULT 'daily',
  p_limit INTEGER DEFAULT 50
)
RETURNS TABLE (
  rank BIGINT,
  user_id UUID,
  full_name TEXT,
  avatar_id TEXT,
  passport_edition INTEGER,
  minutes INTEGER,
  total_flights INTEGER,
  daily_ace_badges INTEGER,
  current_streak INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := (NOW() AT TIME ZONE 'UTC')::DATE;
  v_week_start DATE := DATE_TRUNC('week', NOW() AT TIME ZONE 'UTC')::DATE;
  v_safe_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 50), 100));
BEGIN
  IF p_period = 'daily' THEN
    RETURN QUERY
    SELECT
      ROW_NUMBER() OVER (ORDER BY p.daily_minutes DESC, p.xp_points DESC, p.created_at ASC) AS rank,
      p.id AS user_id,
      p.full_name,
      p.avatar_id,
      p.passport_edition,
      p.daily_minutes AS minutes,
      p.total_flights,
      p.daily_ace_badges,
      p.current_streak
    FROM public.profiles p
    WHERE p.last_daily_reset = v_today AND p.daily_minutes > 0
    ORDER BY p.daily_minutes DESC, p.xp_points DESC, p.created_at ASC
    LIMIT v_safe_limit;

  ELSIF p_period = 'weekly' THEN
    RETURN QUERY
    SELECT
      ROW_NUMBER() OVER (ORDER BY p.weekly_minutes DESC, p.xp_points DESC, p.created_at ASC) AS rank,
      p.id AS user_id,
      p.full_name,
      p.avatar_id,
      p.passport_edition,
      p.weekly_minutes AS minutes,
      p.total_flights,
      p.daily_ace_badges,
      p.current_streak
    FROM public.profiles p
    WHERE p.last_weekly_reset = v_week_start AND p.weekly_minutes > 0
    ORDER BY p.weekly_minutes DESC, p.xp_points DESC, p.created_at ASC
    LIMIT v_safe_limit;

  ELSE
    RETURN QUERY
    SELECT
      ROW_NUMBER() OVER (ORDER BY p.total_minutes DESC, p.xp_points DESC, p.created_at ASC) AS rank,
      p.id AS user_id,
      p.full_name,
      p.avatar_id,
      p.passport_edition,
      p.total_minutes AS minutes,
      p.total_flights,
      p.daily_ace_badges,
      p.current_streak
    FROM public.profiles p
    WHERE p.total_minutes > 0
    ORDER BY p.total_minutes DESC, p.xp_points DESC, p.created_at ASC
    LIMIT v_safe_limit;
  END IF;
END;
$$;

-- ============================================================================
-- 9. Public View for Leaderboard (Safe Public Columns Only)
-- ============================================================================
CREATE OR REPLACE VIEW public.leaderboard_profiles AS
SELECT
  id,
  full_name,
  avatar_id,
  passport_edition,
  CASE
    WHEN last_daily_reset = (NOW() AT TIME ZONE 'UTC')::DATE THEN daily_minutes
    ELSE 0
  END AS daily_minutes,
  CASE
    WHEN last_weekly_reset = DATE_TRUNC('week', NOW() AT TIME ZONE 'UTC')::DATE THEN weekly_minutes
    ELSE 0
  END AS weekly_minutes,
  total_minutes,
  total_flights,
  daily_ace_badges,
  current_streak
FROM public.profiles;

-- ============================================================================
-- 10. Row Level Security (RLS) Policies
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stamps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flight_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.co_pilot_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_ace_history ENABLE ROW LEVEL SECURITY;

-- Profiles: Everyone authenticated can read public leaderboard profiles,
-- only the owner can insert or update their own profile.
DROP POLICY IF EXISTS "profiles_select_public_leaderboard" ON public.profiles;
CREATE POLICY "profiles_select_public_leaderboard"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Stamps: Users read their own stamps; inserts happen via SECURITY DEFINER RPC only.
DROP POLICY IF EXISTS "stamps_select_own" ON public.stamps;
CREATE POLICY "stamps_select_own"
  ON public.stamps FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Helper to check room membership without RLS self-recursion
CREATE OR REPLACE FUNCTION public.is_user_in_room(p_room_code TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.flight_sessions
    WHERE user_id = auth.uid()
      AND room_code = p_room_code
  );
$$;

-- Flight Sessions: Users manage their own sessions & can view co-pilots in the same room.
DROP POLICY IF EXISTS "flight_sessions_select_own_or_room" ON public.flight_sessions;
CREATE POLICY "flight_sessions_select_own_or_room"
  ON public.flight_sessions FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR (room_code IS NOT NULL AND public.is_user_in_room(room_code))
  );

DROP POLICY IF EXISTS "flight_sessions_insert_own" ON public.flight_sessions;
CREATE POLICY "flight_sessions_insert_own"
  ON public.flight_sessions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'in_progress');

DROP POLICY IF EXISTS "flight_sessions_update_abort_own" ON public.flight_sessions;
CREATE POLICY "flight_sessions_update_abort_own"
  ON public.flight_sessions FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND status IN ('in_progress', 'aborted'));

-- Co-Pilot Rooms: Authenticated users can view rooms by code & host can create/update
DROP POLICY IF EXISTS "co_pilot_rooms_select_all" ON public.co_pilot_rooms;
CREATE POLICY "co_pilot_rooms_select_all"
  ON public.co_pilot_rooms FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "co_pilot_rooms_insert_host" ON public.co_pilot_rooms;
CREATE POLICY "co_pilot_rooms_insert_host"
  ON public.co_pilot_rooms FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = host_user_id);

DROP POLICY IF EXISTS "co_pilot_rooms_update_host" ON public.co_pilot_rooms;
CREATE POLICY "co_pilot_rooms_update_host"
  ON public.co_pilot_rooms FOR UPDATE
  TO authenticated
  USING (auth.uid() = host_user_id)
  WITH CHECK (auth.uid() = host_user_id);

-- Daily Ace History: Publicly readable by authenticated users
DROP POLICY IF EXISTS "daily_ace_history_select_all" ON public.daily_ace_history;
CREATE POLICY "daily_ace_history_select_all"
  ON public.daily_ace_history FOR SELECT
  TO authenticated
  USING (TRUE);

-- Permissions for RPCs & Views
GRANT SELECT ON public.leaderboard_profiles TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_flight_session TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_rewarded_ad_bonus TO authenticated;
GRANT EXECUTE ON FUNCTION public.renew_passport TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_leaderboard TO authenticated;

-- ============================================================================
-- 11. pg_cron Job: Daily Reset at 00:00 UTC + Top 3 "Daily Ace" Badges
-- ============================================================================
CREATE OR REPLACE FUNCTION public.reset_daily_leaderboard_and_award_aces()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := (NOW() AT TIME ZONE 'UTC')::DATE;
  v_yesterday DATE := ((NOW() AT TIME ZONE 'UTC')::DATE - 1);
  v_week_start DATE := DATE_TRUNC('week', NOW() AT TIME ZONE 'UTC')::DATE;
  v_winner RECORD;
  v_rank SMALLINT := 0;
  v_rank_bonus INTEGER;
BEGIN
  PERFORM set_config('app.bypass_profile_guard', 'true', TRUE);

  -- 1. Award "Daily Ace" badges & bonus XP to Top 3 pilots of the finished day
  FOR v_winner IN
    SELECT id, daily_minutes
    FROM public.profiles
    WHERE daily_minutes > 0
      AND last_daily_reset <= v_yesterday
    ORDER BY daily_minutes DESC, xp_points DESC, created_at ASC
    LIMIT 3
  LOOP
    v_rank := v_rank + 1;
    v_rank_bonus := CASE v_rank WHEN 1 THEN 500 WHEN 2 THEN 300 ELSE 200 END;

    INSERT INTO public.daily_ace_history (award_date, rank, user_id, daily_minutes)
    VALUES (v_yesterday, v_rank, v_winner.id, v_winner.daily_minutes)
    ON CONFLICT (award_date, rank) DO NOTHING;

    UPDATE public.profiles
    SET
      daily_ace_badges = daily_ace_badges + 1,
      xp_points = xp_points + v_rank_bonus
    WHERE id = v_winner.id;
  END LOOP;

  -- 2. Reset daily_minutes for all users for the new UTC day
  UPDATE public.profiles
  SET
    daily_minutes = 0,
    last_daily_reset = v_today
  WHERE last_daily_reset < v_today OR daily_minutes > 0;

  -- 3. On Mondays (ISO day 1), reset weekly_minutes
  IF EXTRACT(ISODOW FROM (NOW() AT TIME ZONE 'UTC')) = 1 THEN
    UPDATE public.profiles
    SET
      weekly_minutes = 0,
      last_weekly_reset = v_week_start
    WHERE last_weekly_reset < v_week_start OR weekly_minutes > 0;
  END IF;
END;
$$;

-- Unschedule existing job if re-running script
SELECT cron.unschedule('skydesk-daily-leaderboard-reset')
WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'skydesk-daily-leaderboard-reset'
);

-- Schedule daily at 00:00 UTC
SELECT cron.schedule(
  'skydesk-daily-leaderboard-reset',
  '0 0 * * *',
  $$SELECT public.reset_daily_leaderboard_and_award_aces();$$
);

-- Enable Realtime for Co-Pilot Mode live tracking
ALTER PUBLICATION supabase_realtime ADD TABLE public.co_pilot_rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.flight_sessions;
