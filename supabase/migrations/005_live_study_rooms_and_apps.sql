-- ============================================================================
-- SkyDesk Migration 005 — Live Public Study Rooms, Peer Status & Phone App Sync
-- Run this in Supabase SQL Editor after 004_sponsored_ads_and_admin.sql
-- ============================================================================

-- 1. Room Visibility (Public Discovery vs Private Solo/Invite-Only) & Study Subject
ALTER TABLE public.co_pilot_rooms
  ADD COLUMN IF NOT EXISTS is_public_listing BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS study_subject TEXT NOT NULL DEFAULT 'دراسة عامة';

-- 2. Granular Real-Time Peer Study Status inside Flight Rooms
ALTER TABLE public.flight_sessions
  ADD COLUMN IF NOT EXISTS live_status TEXT NOT NULL DEFAULT 'studying'
    CHECK (live_status IN ('studying', 'break', 'paused', 'completed', 'aborted')),
  ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Allow passengers in a room to broadcast their live studying/break status updates
CREATE OR REPLACE FUNCTION public.update_flight_live_status(
  p_session_id UUID,
  p_live_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_live_status NOT IN ('studying', 'break', 'paused', 'completed', 'aborted') THEN
    RAISE EXCEPTION 'Invalid live_status';
  END IF;

  UPDATE public.flight_sessions
  SET live_status = p_live_status,
      last_heartbeat_at = NOW()
  WHERE id = p_session_id
    AND user_id = v_user_id;
END;
$$;

-- 3. Synced Phone Installed Apps Catalog (lets Web/PC show & manage phone apps)
CREATE TABLE IF NOT EXISTS public.user_device_apps (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  apps JSONB NOT NULL DEFAULT '[]'::JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_device_apps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_device_apps_owner_rw" ON public.user_device_apps;
CREATE POLICY "user_device_apps_owner_rw" ON public.user_device_apps
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. Public Live Study Rooms Discovery RPC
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
    GROUP BY r.room_code, r.host_user_id, hp.full_name, hp.avatar_id
    LIMIT GREATEST(1, LEAST(p_limit, 50))
  ) AS row_data;

  RETURN v_rooms;
END;
$$;

-- 5. Enrich Aircraft Manifest RPC with live_status & study_subject per passenger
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

GRANT EXECUTE ON FUNCTION public.update_flight_live_status TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_study_rooms TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.get_aircraft_manifest TO authenticated, anon;
