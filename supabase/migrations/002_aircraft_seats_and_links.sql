-- ============================================================================
-- SkyDesk Migration 002 — Aircraft Seat Booking, Auto Flight Rooms & Deep Links
-- Run this in Supabase SQL Editor after 001_skydesk_schema.sql
-- ============================================================================

-- 1. Enrich co_pilot_rooms into full Live Aircraft / Flight Rooms
ALTER TABLE public.co_pilot_rooms
  ADD COLUMN IF NOT EXISTS origin_city TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS aircraft_name TEXT NOT NULL DEFAULT 'SkyDesk A350',
  ADD COLUMN IF NOT EXISTS max_seats INTEGER NOT NULL DEFAULT 24 CHECK (max_seats BETWEEN 4 AND 60),
  ADD COLUMN IF NOT EXISTS departure_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS estimated_arrival_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_public_link BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. Add airplane seat reservation column to flight_sessions
ALTER TABLE public.flight_sessions
  ADD COLUMN IF NOT EXISTS seat_number TEXT;

-- Prevent two active passengers from double-booking the same seat in the same aircraft
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_seat_per_room
  ON public.flight_sessions (room_code, seat_number)
  WHERE room_code IS NOT NULL
    AND seat_number IS NOT NULL
    AND status = 'in_progress';

-- 3. Optional referral tracking when friends join through an App Invite Link
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS referred_by_passport TEXT;

-- 4. Public Aircraft Manifest RPC (View Live Cabin & Booked Seats via Shared Flight Link)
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
    AND fs.status IN ('in_progress', 'completed', 'paused_transit');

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

-- 5. Atomic Seat Reservation & Boarding RPC
CREATE OR REPLACE FUNCTION public.board_aircraft_with_seat(
  p_room_code TEXT,
  p_seat_number TEXT,
  p_country_code TEXT,
  p_country_name TEXT,
  p_total_minutes INTEGER,
  p_distance_km INTEGER,
  p_total_legs INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_code TEXT := UPPER(TRIM(COALESCE(p_room_code, '')));
  v_seat TEXT := UPPER(TRIM(COALESCE(p_seat_number, '1A')));
  v_taken BOOLEAN;
  v_session_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Check if seat is currently occupied by another active passenger
  SELECT EXISTS(
    SELECT 1
    FROM public.flight_sessions
    WHERE room_code = v_code
      AND seat_number = v_seat
      AND status = 'in_progress'
      AND user_id <> v_user_id
  ) INTO v_taken;

  IF v_taken THEN
    RAISE EXCEPTION 'SEAT_TAKEN: المقعد % محجوز بالفعل من مسافر آخر، يرجى اختيار مقعد فارغ', v_seat;
  END IF;

  INSERT INTO public.flight_sessions (
    user_id,
    country_code,
    country_name,
    total_minutes,
    completed_minutes,
    distance_km,
    status,
    room_code,
    seat_number,
    total_legs,
    completed_legs
  )
  VALUES (
    v_user_id,
    UPPER(p_country_code),
    p_country_name,
    GREATEST(1, p_total_minutes),
    0,
    GREATEST(0, p_distance_km),
    'in_progress',
    v_code,
    v_seat,
    GREATEST(1, p_total_legs),
    0
  )
  RETURNING id INTO v_session_id;

  -- Mark room in_flight when boarding starts
  UPDATE public.co_pilot_rooms
  SET status = 'in_flight'
  WHERE room_code = v_code AND status = 'boarding';

  RETURN jsonb_build_object(
    'session_id', v_session_id,
    'room_code', v_code,
    'seat_number', v_seat
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_aircraft_manifest TO authenticated;
GRANT EXECUTE ON FUNCTION public.board_aircraft_with_seat TO authenticated;
