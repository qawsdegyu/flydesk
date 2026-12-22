-- ============================================================================
-- SkyDesk Migration 003 — Study Missions, Daily Goals, Pilot Ranks,
-- Pro Membership (First Class) & Double-Sided Viral Referral Rewards
-- Run this in Supabase SQL Editor after 002_aircraft_seats_and_links.sql
-- ============================================================================

-- 1. Profile Growth, Goal & Subscription Columns
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS daily_goal_minutes INTEGER NOT NULL DEFAULT 120
    CHECK (daily_goal_minutes BETWEEN 15 AND 720),
  ADD COLUMN IF NOT EXISTS is_pro BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pro_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS referrals_count INTEGER NOT NULL DEFAULT 0 CHECK (referrals_count >= 0);

-- 2. Study Subject / Mission Tag on Sessions & Stamps
ALTER TABLE public.flight_sessions
  ADD COLUMN IF NOT EXISTS study_subject TEXT NOT NULL DEFAULT 'دراسة عامة';

ALTER TABLE public.stamps
  ADD COLUMN IF NOT EXISTS study_subject TEXT NOT NULL DEFAULT 'دراسة عامة';

-- 3. Double-Sided Viral Referral Reward Trigger:
--    When a new student creates a profile using a friend's passport number,
--    BOTH the inviter AND the new student immediately receive +500 XP & Streak Shield!
CREATE OR REPLACE FUNCTION public.process_referral_reward_on_profile_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inviter_id UUID;
BEGIN
  IF NEW.referred_by_passport IS NULL OR TRIM(NEW.referred_by_passport) = '' THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_inviter_id
  FROM public.profiles
  WHERE passport_number = UPPER(TRIM(NEW.referred_by_passport))
    AND id <> NEW.id
  LIMIT 1;

  IF v_inviter_id IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', TRUE);

  -- Reward Inviter (+500 XP, Streak Shield, referrals_count +1; 3 referrals = 7 days First Class Pro!)
  UPDATE public.profiles
  SET
    xp_points = xp_points + 500,
    streak_shield_active = TRUE,
    referrals_count = referrals_count + 1,
    is_pro = CASE WHEN referrals_count + 1 >= 3 THEN TRUE ELSE is_pro END,
    pro_expires_at = CASE
      WHEN referrals_count + 1 >= 3 THEN GREATEST(COALESCE(pro_expires_at, NOW()), NOW()) + INTERVAL '7 days'
      ELSE pro_expires_at
    END
  WHERE id = v_inviter_id;

  -- Reward New Student (+500 Welcome Bonus XP + Streak Shield)
  UPDATE public.profiles
  SET
    xp_points = xp_points + 500,
    streak_shield_active = TRUE
  WHERE id = NEW.id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_process_referral_reward ON public.profiles;
CREATE TRIGGER trg_process_referral_reward
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.process_referral_reward_on_profile_insert();

-- 4. Update Anti-Tamper Guard so clients can update daily_goal_minutes safely
--    while keeping is_pro, pro_expires_at, and referrals_count server-protected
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

  RETURN NEW;
END;
$$;

-- 5. Daily Quest Reward Claim RPC (Server-validated bonus XP)
CREATE TABLE IF NOT EXISTS public.daily_quest_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  quest_id TEXT NOT NULL,
  claim_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'UTC')::DATE),
  xp_awarded INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, quest_id, claim_date)
);

ALTER TABLE public.daily_quest_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "daily_quest_claims_select_own" ON public.daily_quest_claims;
CREATE POLICY "daily_quest_claims_select_own"
  ON public.daily_quest_claims FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.claim_daily_quest(p_quest_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_today DATE := (NOW() AT TIME ZONE 'UTC')::DATE;
  v_xp INTEGER := 120;
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  v_xp := CASE p_quest_id
    WHEN 'first_flight' THEN 120
    WHEN 'focus_60m' THEN 180
    WHEN 'daily_goal' THEN 250
    ELSE 100
  END;

  INSERT INTO public.daily_quest_claims (user_id, quest_id, claim_date, xp_awarded)
  VALUES (v_user_id, p_quest_id, v_today, v_xp)
  ON CONFLICT (user_id, quest_id, claim_date) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('already_claimed', TRUE, 'xp_awarded', 0);
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', TRUE);

  UPDATE public.profiles
  SET xp_points = xp_points + v_xp
  WHERE id = v_user_id
  RETURNING * INTO v_profile;

  RETURN jsonb_build_object(
    'already_claimed', FALSE,
    'xp_awarded', v_xp,
    'xp_points', v_profile.xp_points
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.claim_daily_quest TO authenticated;
