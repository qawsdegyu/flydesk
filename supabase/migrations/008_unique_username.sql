-- ============================================================================
-- SkyDesk Migration 008 — Globally Unique Username (@username) Across App & Web
-- Guarantees no two users across the mobile app, desktop app, or website
-- can ever hold the same username (case-insensitive).
-- ============================================================================

-- 1. Add unique username column to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username TEXT;

-- Safe backfill for any existing profiles without a username
UPDATE public.profiles
SET username = LOWER(REGEXP_REPLACE(COALESCE(NULLIF(passport_number, ''), 'pilot_' || SUBSTRING(id::TEXT FROM 1 FOR 8)), '[^a-zA-Z0-9_]', '_', 'g'))
WHERE username IS NULL OR trim(username) = '';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS chk_profiles_username_format;
ALTER TABLE public.profiles
  ADD CONSTRAINT chk_profiles_username_format
  CHECK (username IS NULL OR username ~ '^[a-z0-9_]{3,24}$');

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_lower_unique
  ON public.profiles (LOWER(username))
  WHERE username IS NOT NULL;

-- 2. Global Username Registry (unifies authenticated profiles + pre-Google web/app guests)
CREATE TABLE IF NOT EXISTS public.username_registry (
  username_lower TEXT PRIMARY KEY CHECK (username_lower ~ '^[a-z0-9_]{3,24}$'),
  display_username TEXT NOT NULL,
  user_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_device_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_username_registry_device
  ON public.username_registry (client_device_id);

-- Backfill existing profiles into global registry
INSERT INTO public.username_registry (username_lower, display_username, user_id, client_device_id)
SELECT
  LOWER(username),
  LOWER(username),
  id,
  'profile-' || id::TEXT
FROM public.profiles
WHERE username IS NOT NULL
ON CONFLICT (username_lower) DO NOTHING;

-- RLS: Registry can only be queried/claimed safely through controlled RPCs
ALTER TABLE public.username_registry ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "username_registry_public_read" ON public.username_registry;
CREATE POLICY "username_registry_public_read"
  ON public.username_registry FOR SELECT
  TO anon, authenticated
  USING (TRUE);

-- 3. Keep profiles.username <-> username_registry automatically synchronized
CREATE OR REPLACE FUNCTION public.sync_profile_username_to_registry()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm TEXT;
BEGIN
  IF NEW.username IS NULL OR trim(NEW.username) = '' THEN
    RETURN NEW;
  END IF;

  v_norm := LOWER(REGEXP_REPLACE(trim(NEW.username), '^@+', ''));

  IF v_norm !~ '^[a-z0-9_]{3,24}$' THEN
    RAISE EXCEPTION 'INVALID_USERNAME_FORMAT';
  END IF;

  NEW.username := v_norm;

  -- Check if taken by another user in profiles or username_registry
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE LOWER(p.username) = v_norm AND p.id <> NEW.id
  ) OR EXISTS (
    SELECT 1 FROM public.username_registry r
    WHERE r.username_lower = v_norm
      AND r.user_id IS NOT NULL
      AND r.user_id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'USERNAME_TAKEN: هذا اليوزر نيم مستخدم بالفعل لشخص آخر';
  END IF;

  -- Remove any old registry entry owned by this profile
  DELETE FROM public.username_registry WHERE user_id = NEW.id AND username_lower <> v_norm;

  INSERT INTO public.username_registry (username_lower, display_username, user_id, client_device_id, updated_at)
  VALUES (v_norm, v_norm, NEW.id, 'profile-' || NEW.id::TEXT, NOW())
  ON CONFLICT (username_lower) DO UPDATE
    SET user_id = NEW.id,
        display_username = v_norm,
        updated_at = NOW();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_username ON public.profiles;
CREATE TRIGGER trg_sync_profile_username
  BEFORE INSERT OR UPDATE OF username ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_username_to_registry();

-- 4. Guard against non-owner updates while keeping username changes uniquely validated
CREATE OR REPLACE FUNCTION public.check_username_available(
  p_username TEXT,
  p_client_device_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_norm TEXT := LOWER(REGEXP_REPLACE(trim(COALESCE(p_username, '')), '^@+', ''));
  v_existing RECORD;
BEGIN
  IF v_norm !~ '^[a-z0-9_]{3,24}$' OR v_norm !~ '[a-z0-9]' THEN
    RETURN jsonb_build_object(
      'valid', FALSE,
      'available', FALSE,
      'normalized', v_norm,
      'reason', 'يجب أن يتكون اسم المستخدم من 3 إلى 24 حرفاً إنجليزياً أو رقماً أو (_)'
    );
  END IF;

  IF v_norm IN ('admin', 'skydesk', 'support', 'system', 'root', 'moderator', 'null', 'undefined') THEN
    RETURN jsonb_build_object(
      'valid', FALSE,
      'available', FALSE,
      'normalized', v_norm,
      'reason', 'هذا الاسم محجوز للنظام، اختر اسماً آخر'
    );
  END IF;

  -- Check profiles first
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE LOWER(p.username) = v_norm
      AND (v_uid IS NULL OR p.id <> v_uid)
  ) THEN
    RETURN jsonb_build_object(
      'valid', TRUE,
      'available', FALSE,
      'normalized', v_norm,
      'reason', 'اسم المستخدم محجوز بالفعل لشخص آخر'
    );
  END IF;

  -- Check global guest/web registry
  SELECT * INTO v_existing
  FROM public.username_registry r
  WHERE r.username_lower = v_norm;

  IF FOUND THEN
    IF (v_uid IS NOT NULL AND v_existing.user_id = v_uid)
       OR (v_existing.user_id IS NULL AND p_client_device_id IS NOT NULL AND v_existing.client_device_id = p_client_device_id) THEN
      RETURN jsonb_build_object('valid', TRUE, 'available', TRUE, 'normalized', v_norm);
    END IF;

    RETURN jsonb_build_object(
      'valid', TRUE,
      'available', FALSE,
      'normalized', v_norm,
      'reason', 'اسم المستخدم محجوز بالفعل لشخص آخر'
    );
  END IF;

  RETURN jsonb_build_object('valid', TRUE, 'available', TRUE, 'normalized', v_norm);
END;
$$;

-- 5. Atomic Username Claim RPC (usable by both app guests, web guests, and signed-in Google users)
CREATE OR REPLACE FUNCTION public.claim_username(
  p_username TEXT,
  p_client_device_id TEXT,
  p_full_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_norm TEXT := LOWER(REGEXP_REPLACE(trim(COALESCE(p_username, '')), '^@+', ''));
  v_device TEXT := COALESCE(NULLIF(trim(p_client_device_id), ''), 'anon-device');
  v_existing RECORD;
BEGIN
  IF v_norm !~ '^[a-z0-9_]{3,24}$' OR v_norm !~ '[a-z0-9]' THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'INVALID_FORMAT',
      'message', 'يجب أن يتكون اسم المستخدم من 3 إلى 24 حرفاً إنجليزياً أو رقماً أو (_)'
    );
  END IF;

  IF v_norm IN ('admin', 'skydesk', 'support', 'system', 'root', 'moderator', 'null', 'undefined') THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'RESERVED_USERNAME',
      'message', 'هذا الاسم محجوز للنظام، اختر اسم مستخدم مختلفاً'
    );
  END IF;

  -- Transaction-scoped lock on the normalized username prevents race-condition duplicates
  PERFORM pg_advisory_xact_lock(hashtext('skydesk_username_' || v_norm));

  -- Reject if owned by a different profile
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE LOWER(p.username) = v_norm
      AND (v_uid IS NULL OR p.id <> v_uid)
  ) THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'USERNAME_TAKEN',
      'message', 'اسم المستخدم @' || v_norm || ' مستخدم بالفعل لشخص آخر'
    );
  END IF;

  -- Check registry ownership
  SELECT * INTO v_existing
  FROM public.username_registry
  WHERE username_lower = v_norm
  FOR UPDATE;

  IF FOUND THEN
    IF NOT (
      (v_uid IS NOT NULL AND v_existing.user_id = v_uid)
      OR (v_existing.user_id IS NULL AND v_existing.client_device_id = v_device)
    ) THEN
      RETURN jsonb_build_object(
        'success', FALSE,
        'code', 'USERNAME_TAKEN',
        'message', 'اسم المستخدم @' || v_norm || ' محجوز بالفعل في التطبيق أو الموقع'
      );
    END IF;
  END IF;

  -- Release previous username held by this same guest device or authenticated user
  IF v_uid IS NOT NULL THEN
    DELETE FROM public.username_registry
    WHERE (user_id = v_uid OR (user_id IS NULL AND client_device_id = v_device))
      AND username_lower <> v_norm;
  ELSE
    DELETE FROM public.username_registry
    WHERE user_id IS NULL
      AND client_device_id = v_device
      AND username_lower <> v_norm;
  END IF;

  INSERT INTO public.username_registry (username_lower, display_username, user_id, client_device_id, updated_at)
  VALUES (v_norm, v_norm, v_uid, v_device, NOW())
  ON CONFLICT (username_lower) DO UPDATE
    SET user_id = COALESCE(EXCLUDED.user_id, public.username_registry.user_id),
        client_device_id = CASE
          WHEN EXCLUDED.user_id IS NOT NULL THEN EXCLUDED.client_device_id
          ELSE public.username_registry.client_device_id
        END,
        updated_at = NOW();

  -- Sync onto profiles if authenticated user already has a profile row
  IF v_uid IS NOT NULL THEN
    PERFORM set_config('app.bypass_profile_guard', 'true', TRUE);
    UPDATE public.profiles
    SET username = v_norm,
        full_name = COALESCE(NULLIF(trim(p_full_name), ''), full_name)
    WHERE id = v_uid;
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'username', v_norm
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_username_available(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_username(TEXT, TEXT, TEXT) TO anon, authenticated;

-- 6. Expose username in Leaderboard & Public Study Rooms / Aircraft Manifests
DROP VIEW IF EXISTS public.leaderboard_profiles;
CREATE VIEW public.leaderboard_profiles
  WITH (security_invoker = true) AS
SELECT
  id,
  username,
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

GRANT SELECT ON public.leaderboard_profiles TO authenticated;

DROP FUNCTION IF EXISTS public.get_leaderboard(TEXT, INTEGER);

CREATE FUNCTION public.get_leaderboard(
  p_period TEXT DEFAULT 'daily',
  p_limit INTEGER DEFAULT 50
)
RETURNS TABLE (
  rank BIGINT,
  user_id UUID,
  username TEXT,
  full_name TEXT,
  avatar_id TEXT,
  passport_edition INTEGER,
  minutes INTEGER,
  total_flights INTEGER,
  daily_ace_badges INTEGER,
  current_streak INTEGER
)
LANGUAGE plpgsql
STABLE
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
      p.username,
      p.full_name,
      p.avatar_id,
      p.passport_edition,
      p.daily_minutes AS minutes,
      p.total_flights,
      p.daily_ace_badges,
      p.current_streak
    FROM public.profiles p
    WHERE p.last_daily_reset = v_today
      AND p.daily_minutes > 0
    ORDER BY p.daily_minutes DESC, p.xp_points DESC, p.created_at ASC
    LIMIT v_safe_limit;
  ELSIF p_period = 'weekly' THEN
    RETURN QUERY
    SELECT
      ROW_NUMBER() OVER (ORDER BY p.weekly_minutes DESC, p.xp_points DESC, p.created_at ASC) AS rank,
      p.id AS user_id,
      p.username,
      p.full_name,
      p.avatar_id,
      p.passport_edition,
      p.weekly_minutes AS minutes,
      p.total_flights,
      p.daily_ace_badges,
      p.current_streak
    FROM public.profiles p
    WHERE p.last_weekly_reset = v_week_start
      AND p.weekly_minutes > 0
    ORDER BY p.weekly_minutes DESC, p.xp_points DESC, p.created_at ASC
    LIMIT v_safe_limit;
  ELSE
    RETURN QUERY
    SELECT
      ROW_NUMBER() OVER (ORDER BY p.total_minutes DESC, p.xp_points DESC, p.created_at ASC) AS rank,
      p.id AS user_id,
      p.username,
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

CREATE OR REPLACE FUNCTION public.get_public_study_rooms(p_limit INTEGER DEFAULT 24)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rooms JSONB;
BEGIN
  SELECT COALESCE(jsonb_agg(row_data ORDER BY active_count DESC, created_at DESC), '[]'::JSONB)
  INTO v_rooms
  FROM (
    SELECT
      r.room_code,
      r.host_user_id,
      hp.username AS host_username,
      hp.full_name AS host_name,
      hp.avatar_id AS host_avatar_id,
      r.origin_city,
      r.country_code,
      r.country_name,
      r.aircraft_name,
      r.study_subject,
      r.total_minutes,
      r.distance_km,
      r.break_preset,
      r.max_seats,
      r.status,
      r.created_at,
      COUNT(fs.id) FILTER (WHERE fs.status = 'in_progress') AS active_count,
      COUNT(fs.id) FILTER (WHERE fs.status = 'in_progress' AND fs.live_status = 'studying') AS studying_count,
      COUNT(fs.id) FILTER (WHERE fs.status = 'in_progress' AND fs.live_status = 'break') AS break_count,
      COUNT(fs.id) FILTER (WHERE fs.status = 'completed') AS finished_count,
      COUNT(fs.id) FILTER (WHERE fs.status = 'aborted') AS stopped_count
    FROM public.co_pilot_rooms r
    JOIN public.profiles hp ON hp.id = r.host_user_id
    LEFT JOIN public.flight_sessions fs ON fs.room_code = r.room_code
    WHERE r.is_public_listing = TRUE
      AND r.status IN ('boarding', 'in_flight')
      AND r.created_at >= NOW() - INTERVAL '18 hours'
    GROUP BY r.room_code, r.host_user_id, hp.username, hp.full_name, hp.avatar_id
    LIMIT GREATEST(1, LEAST(p_limit, 50))
  ) AS row_data;

  RETURN v_rooms;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_aircraft_manifest(p_room_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT := UPPER(TRIM(COALESCE(p_room_code, '')));
  v_room RECORD;
  v_seats JSONB;
BEGIN
  SELECT
    r.*,
    p.username AS host_username,
    p.full_name AS host_name,
    p.avatar_id AS host_avatar_id,
    p.passport_edition AS host_passport_edition
  INTO v_room
  FROM public.co_pilot_rooms r
  JOIN public.profiles p ON p.id = r.host_user_id
  WHERE r.room_code = v_code;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'session_id', fs.id,
        'user_id', fs.user_id,
        'seat_number', fs.seat_number,
        'status', fs.status,
        'live_status', COALESCE(fs.live_status, 'studying'),
        'study_subject', COALESCE(fs.study_subject, v_room.study_subject, 'دراسة عامة'),
        'completed_minutes', fs.completed_minutes,
        'username', pr.username,
        'full_name', pr.full_name,
        'avatar_id', pr.avatar_id,
        'passport_edition', pr.passport_edition,
        'joined_at', fs.created_at
      )
      ORDER BY fs.created_at ASC
    ),
    '[]'::JSONB
  )
  INTO v_seats
  FROM public.flight_sessions fs
  JOIN public.profiles pr ON pr.id = fs.user_id
  WHERE fs.room_code = v_code
    AND fs.status IN ('in_progress', 'completed', 'paused_transit', 'aborted');

  RETURN jsonb_build_object(
    'room_code', v_room.room_code,
    'host_user_id', v_room.host_user_id,
    'host_username', v_room.host_username,
    'host_name', v_room.host_name,
    'host_avatar_id', v_room.host_avatar_id,
    'host_passport_edition', v_room.host_passport_edition,
    'origin_city', v_room.origin_city,
    'country_code', v_room.country_code,
    'country_name', v_room.country_name,
    'aircraft_name', v_room.aircraft_name,
    'study_subject', COALESCE(v_room.study_subject, 'دراسة عامة'),
    'is_public_listing', COALESCE(v_room.is_public_listing, TRUE),
    'max_seats', v_room.max_seats,
    'total_minutes', v_room.total_minutes,
    'distance_km', v_room.distance_km,
    'break_preset', v_room.break_preset,
    'status', v_room.status,
    'departure_at', v_room.departure_at,
    'estimated_arrival_at', v_room.estimated_arrival_at,
    'passengers', v_seats
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_leaderboard(TEXT, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_study_rooms(INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_aircraft_manifest(TEXT) TO anon, authenticated;
