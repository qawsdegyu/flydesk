import type { RealtimeChannel } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './supabase';
import { LocalStorage } from '../storage/mmkv';
import type {
  AircraftManifest,
  BreakPresetId,
  CoPilotParticipant,
  CoPilotRoom,
  Country,
  FlightCompletionResult,
  FlightSession,
  LeaderboardEntry,
  LeaderboardPeriod,
  PeerStudyLiveStatus,
  PendingFlightSync,
  PublicStudyRoom,
  Stamp,
} from '../types';
import { generateCoPilotRoomCode } from '../utils/flightMath';

export async function createFlightSessionOnServer(params: {
  userId: string;
  country: Country;
  totalMinutes: number;
  distanceKm: number;
  totalLegs: number;
  roomCode?: string | null;
  seatNumber?: string | null;
  studySubject?: string;
}): Promise<string> {
  if (params.roomCode && params.seatNumber) {
    try {
      const { data, error } = await supabase.rpc('board_aircraft_with_seat', {
        p_room_code: params.roomCode,
        p_seat_number: params.seatNumber,
        p_country_code: params.country.code,
        p_country_name: params.country.nameAr,
        p_total_minutes: params.totalMinutes,
        p_distance_km: params.distanceKm,
        p_total_legs: params.totalLegs,
      });
      if (!error && data) {
        return (data as { session_id: string }).session_id;
      }
      if (error && error.message.includes('SEAT_TAKEN')) {
        throw error;
      }
    } catch (rpcErr) {
      if (rpcErr instanceof Error && rpcErr.message.includes('SEAT_TAKEN')) {
        throw rpcErr;
      }
      // Fallback to standard insert if migration 002 hasn't been applied yet
    }
  }

  const { data, error } = await supabase
    .from('flight_sessions')
    .insert({
      user_id: params.userId,
      country_code: params.country.code,
      country_name: params.country.nameAr,
      total_minutes: params.totalMinutes,
      completed_minutes: 0,
      distance_km: params.distanceKm,
      status: 'in_progress',
      live_status: 'studying',
      study_subject: params.studySubject ?? 'دراسة عامة',
      room_code: params.roomCode ?? null,
      seat_number: params.seatNumber ?? null,
      total_legs: params.totalLegs,
      completed_legs: 0,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw error ?? new Error('Failed to create flight session');
  }
  return (data as { id: string }).id;
}

export async function abortFlightSessionOnServer(sessionId: string): Promise<void> {
  if (!isSupabaseConfigured || !sessionId || sessionId.startsWith('local-')) return;
  await supabase
    .from('flight_sessions')
    .update({ status: 'aborted', live_status: 'aborted' })
    .eq('id', sessionId);
}

export async function updateFlightLiveStatusRPC(
  sessionId: string | null,
  liveStatus: PeerStudyLiveStatus,
  studySubject?: string
): Promise<void> {
  if (!isSupabaseConfigured || !sessionId || sessionId.startsWith('local-')) return;
  try {
    const payload: Record<string, unknown> = {
      p_session_id: sessionId,
      p_live_status: liveStatus,
    };
    if (studySubject) {
      payload.p_study_subject = studySubject;
    }
    const { error } = await supabase.rpc('update_flight_live_status', payload);
    if (error && studySubject) {
      await supabase.rpc('update_flight_live_status', {
        p_session_id: sessionId,
        p_live_status: liveStatus,
      });
    }
  } catch {
    // Graceful no-op if migration hasn't been applied yet
  }
}

/**
 * Calls atomic server RPC `complete_flight_session` to securely award minutes,
 * streak, XP, per-subject breakdown, and destination stamp. Queues offline if unreachable.
 */
export async function completeFlightSessionRPC(params: {
  sessionId: string | null;
  countryCode: string;
  countryName: string;
  totalMinutes: number;
  legMinutes: number;
  distanceKm: number;
  totalLegs: number;
  isFinalLeg: boolean;
  roomCode: string | null;
  studySubject?: string;
  subjectMinutes?: Record<string, number>;
}): Promise<{ synced: boolean; result: FlightCompletionResult | null }> {
  const basePayload = {
    p_session_id:
      params.sessionId && !params.sessionId.startsWith('local-')
        ? params.sessionId
        : null,
    p_country_code: params.countryCode,
    p_country_name: params.countryName,
    p_total_minutes: params.totalMinutes,
    p_leg_minutes: params.legMinutes,
    p_distance_km: params.distanceKm,
    p_total_legs: params.totalLegs,
    p_is_final_leg: params.isFinalLeg,
    p_room_code: params.roomCode,
  };

  try {
    const enrichedPayload = {
      ...basePayload,
      p_study_subject: params.studySubject ?? null,
      p_subject_minutes: params.subjectMinutes ?? null,
    };
    let { data, error } = await supabase.rpc('complete_flight_session', enrichedPayload);
    if (error) {
      // Fallback gracefully if migration 006 hasn't been executed yet
      const fallbackRes = await supabase.rpc('complete_flight_session', basePayload);
      data = fallbackRes.data;
      error = fallbackRes.error;
    }
    if (error) throw error;
    return { synced: true, result: data as FlightCompletionResult };
  } catch {
    // Queue in MMKV for automatic sync once connection returns
    const pendingItem: PendingFlightSync = {
      localId: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sessionId: basePayload.p_session_id,
      countryCode: params.countryCode,
      countryName: params.countryName,
      totalMinutes: params.totalMinutes,
      legMinutes: params.legMinutes,
      distanceKm: params.distanceKm,
      totalLegs: params.totalLegs,
      isFinalLeg: params.isFinalLeg,
      roomCode: params.roomCode,
      studySubject: params.studySubject,
      subjectMinutes: params.subjectMinutes,
      completedAt: Date.now(),
    };
    LocalStorage.enqueuePendingFlightSync(pendingItem);
    return { synced: false, result: null };
  }
}

export async function flushPendingFlightSyncs(): Promise<number> {
  const queue = LocalStorage.getPendingFlightSyncs();
  if (queue.length === 0) return 0;

  const remaining: PendingFlightSync[] = [];
  let syncedCount = 0;

  for (const item of queue) {
    try {
      const basePayload = {
        p_session_id: item.sessionId,
        p_country_code: item.countryCode,
        p_country_name: item.countryName,
        p_total_minutes: item.totalMinutes,
        p_leg_minutes: item.legMinutes,
        p_distance_km: item.distanceKm,
        p_total_legs: item.totalLegs,
        p_is_final_leg: item.isFinalLeg,
        p_room_code: item.roomCode,
      };
      let { error } = await supabase.rpc('complete_flight_session', {
        ...basePayload,
        p_study_subject: item.studySubject ?? null,
        p_subject_minutes: item.subjectMinutes ?? null,
      });
      if (error) {
        const fallback = await supabase.rpc('complete_flight_session', basePayload);
        error = fallback.error;
      }
      if (error) {
        remaining.push(item);
      } else {
        syncedCount++;
      }
    } catch {
      remaining.push(item);
    }
  }

  LocalStorage.setPendingFlightSyncs(remaining);
  return syncedCount;
}

export async function claimRewardedAdBonusRPC(
  sessionId: string,
  rewardType: 'double_xp' | 'streak_shield'
): Promise<{ bonus_xp: number; xp_points: number; streak_shield_active: boolean }> {
  const { data, error } = await supabase.rpc('claim_rewarded_ad_bonus', {
    p_session_id: sessionId,
    p_reward_type: rewardType,
  });
  if (error) throw error;
  return data as { bonus_xp: number; xp_points: number; streak_shield_active: boolean };
}

export async function renewPassportRPC(): Promise<{
  new_edition: number;
  bonus_xp: number;
  xp_points: number;
}> {
  const { data, error } = await supabase.rpc('renew_passport');
  if (error) throw error;
  return data as { new_edition: number; bonus_xp: number; xp_points: number };
}

export async function fetchMyStamps(userId: string): Promise<Stamp[]> {
  if (!isSupabaseConfigured) return LocalStorage.getCachedStamps();
  const { data, error } = await supabase
    .from('stamps')
    .select('*')
    .eq('user_id', userId)
    .order('earned_at', { ascending: true });

  if (error) throw error;
  const stamps = (data as Stamp[]) ?? [];
  LocalStorage.saveCachedStamps(stamps);
  return stamps;
}

export async function fetchMyFlightHistory(userId: string): Promise<FlightSession[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('flight_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) throw error;
  return (data as FlightSession[]) ?? [];
}

export async function fetchLeaderboard(
  period: LeaderboardPeriod,
  limit = 50
): Promise<LeaderboardEntry[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.rpc('get_leaderboard', {
    p_period: period,
    p_limit: limit,
  });
  if (error) throw error;
  return (data as LeaderboardEntry[]) ?? [];
}

// ============================================================================
// Aircraft Flight Rooms (Auto-Created on Every Flight + Seat Booking Manifest)
// ============================================================================
export const DEMO_PUBLIC_STUDY_ROOMS: PublicStudyRoom[] = [
  {
    room_code: 'MED204',
    host_user_id: 'demo-1',
    host_username: 'sara_ahmad',
    host_name: 'الكابتن سارة الأحمد',
    host_avatar_id: 'explorer_03',
    origin_city: 'الرياض',
    country_code: 'GB',
    country_name: 'بريطانيا',
    aircraft_name: 'A350-900',
    study_subject: 'طب وعلوم',
    total_minutes: 120,
    distance_km: 4939,
    break_preset: '50_10',
    max_seats: 24,
    status: 'in_flight',
    created_at: new Date(Date.now() - 42 * 60_000).toISOString(),
    active_count: 4,
    studying_count: 3,
    break_count: 1,
    finished_count: 1,
    stopped_count: 1,
  },
  {
    room_code: 'DEV880',
    host_user_id: 'demo-2',
    host_username: 'tariq_m',
    host_name: 'طارق المنصور',
    host_avatar_id: 'astro_02',
    origin_city: 'دبي',
    country_code: 'JP',
    country_name: 'اليابان',
    aircraft_name: 'A350-900',
    study_subject: 'برمجة',
    total_minutes: 90,
    distance_km: 7930,
    break_preset: '50_10',
    max_seats: 24,
    status: 'in_flight',
    created_at: new Date(Date.now() - 25 * 60_000).toISOString(),
    active_count: 3,
    studying_count: 2,
    break_count: 1,
    finished_count: 1,
    stopped_count: 0,
  },
  {
    room_code: 'EXM512',
    host_user_id: 'demo-4',
    host_username: 'layan_o',
    host_name: 'ليان العتيبي',
    host_avatar_id: 'scholar_04',
    origin_city: 'عمّان',
    country_code: 'TR',
    country_name: 'تركيا',
    aircraft_name: 'A321neo',
    study_subject: 'امتحانات',
    total_minutes: 75,
    distance_km: 1280,
    break_preset: '25_5',
    max_seats: 24,
    status: 'in_flight',
    created_at: new Date(Date.now() - 18 * 60_000).toISOString(),
    active_count: 3,
    studying_count: 3,
    break_count: 0,
    finished_count: 0,
    stopped_count: 1,
  },
];

export function buildDemoPeersForRoom(
  roomCode: string,
  fallbackSubject = 'دراسة عامة'
): CoPilotParticipant[] {
  const clean = roomCode.trim().toUpperCase();
  const room = DEMO_PUBLIC_STUDY_ROOMS.find((r) => r.room_code === clean);
  if (!room) return [];

  const subj = room.study_subject || fallbackSubject;
  return [
    {
      user_id: room.host_user_id,
      username: room.host_username,
      full_name: room.host_name,
      avatar_id: room.host_avatar_id,
      passport_edition: 3,
      status: 'in_progress',
      live_status: 'studying',
      study_subject: subj,
      completed_minutes: 42,
      joined_at: room.created_at,
      seat_number: '1B',
    },
    {
      user_id: `${clean}-peer-2`,
      username: 'omar_dev',
      full_name: 'عمر الخالدي',
      avatar_id: 'coder_05',
      passport_edition: 2,
      status: 'in_progress',
      live_status: room.break_count > 0 ? 'break' : 'studying',
      study_subject: subj,
      completed_minutes: 38,
      joined_at: new Date(Date.now() - 38 * 60_000).toISOString(),
      seat_number: '1C',
    },
    {
      user_id: `${clean}-peer-3`,
      username: 'noura_h',
      full_name: 'نورة الحربي',
      avatar_id: 'scholar_04',
      passport_edition: 2,
      status: 'in_progress',
      live_status: 'studying',
      study_subject: subj,
      completed_minutes: 31,
      joined_at: new Date(Date.now() - 31 * 60_000).toISOString(),
      seat_number: '2D',
    },
    {
      user_id: `${clean}-peer-4`,
      username: 'faisal_s',
      full_name: 'فيصل السالم',
      avatar_id: 'pilot_01',
      passport_edition: 1,
      status: 'completed',
      live_status: 'completed',
      study_subject: subj,
      completed_minutes: room.total_minutes,
      joined_at: new Date(Date.now() - 95 * 60_000).toISOString(),
      seat_number: '2A',
    },
    ...(room.stopped_count > 0
      ? [
          {
            user_id: `${clean}-peer-5`,
            full_name: 'زياد الشهري',
            avatar_id: 'explorer_03',
            passport_edition: 1,
            status: 'aborted' as const,
            live_status: 'aborted' as const,
            study_subject: subj,
            completed_minutes: 14,
            joined_at: new Date(Date.now() - 22 * 60_000).toISOString(),
            seat_number: '3C',
          },
        ]
      : []),
  ];
}

export async function fetchPublicStudyRooms(limit = 20): Promise<PublicStudyRoom[]> {
  if (!isSupabaseConfigured) {
    return DEMO_PUBLIC_STUDY_ROOMS;
  }
  try {
    const { data, error } = await supabase.rpc('get_public_study_rooms', {
      p_limit: limit,
    });
    if (error) throw error;
    const rows = (data as PublicStudyRoom[]) ?? [];
    return rows.length > 0 ? rows : DEMO_PUBLIC_STUDY_ROOMS;
  } catch {
    return DEMO_PUBLIC_STUDY_ROOMS;
  }
}

export async function createCoPilotRoom(params: {
  hostUserId: string;
  originCity?: string;
  country: Country;
  totalMinutes: number;
  distanceKm: number;
  breakPreset: BreakPresetId;
  aircraftName?: string;
  studySubject?: string;
  isPublicListing?: boolean;
}): Promise<CoPilotRoom> {
  const roomCode = generateCoPilotRoomCode();
  const departureAt = new Date().toISOString();
  const estimatedArrivalAt = new Date(
    Date.now() + params.totalMinutes * 60_000
  ).toISOString();

  const { data, error } = await supabase
    .from('co_pilot_rooms')
    .insert({
      room_code: roomCode,
      host_user_id: params.hostUserId,
      origin_city: params.originCity ?? '',
      country_code: params.country.code,
      country_name: params.country.nameAr,
      aircraft_name: params.aircraftName ?? 'SkyDesk A350',
      study_subject: params.studySubject ?? 'دراسة عامة',
      is_public_listing: params.isPublicListing ?? true,
      max_seats: 24,
      total_minutes: params.totalMinutes,
      distance_km: params.distanceKm,
      break_preset: params.breakPreset,
      status: 'in_flight',
      departure_at: departureAt,
      estimated_arrival_at: estimatedArrivalAt,
      is_public_link: true,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as CoPilotRoom;
}

export async function lookupCoPilotRoom(roomCode: string): Promise<CoPilotRoom | null> {
  if (!isSupabaseConfigured) return null;
  const cleaned = roomCode.trim().toUpperCase();
  const { data, error } = await supabase
    .from('co_pilot_rooms')
    .select('*')
    .eq('room_code', cleaned)
    .maybeSingle();

  if (error) throw error;
  return (data as CoPilotRoom | null) ?? null;
}

export async function fetchAircraftManifest(
  roomCode: string
): Promise<AircraftManifest | null> {
  const cleaned = roomCode.trim().toUpperCase();
  if (!isSupabaseConfigured) {
    const demoRoom = DEMO_PUBLIC_STUDY_ROOMS.find((r) => r.room_code === cleaned);
    if (!demoRoom) return null;
    const peers = buildDemoPeersForRoom(cleaned, demoRoom.study_subject);
    return {
      room_code: demoRoom.room_code,
      host_user_id: demoRoom.host_user_id,
      host_name: demoRoom.host_name,
      host_avatar_id: demoRoom.host_avatar_id,
      host_passport_edition: 3,
      origin_city: demoRoom.origin_city,
      country_code: demoRoom.country_code,
      country_name: demoRoom.country_name,
      aircraft_name: demoRoom.aircraft_name,
      max_seats: demoRoom.max_seats,
      total_minutes: demoRoom.total_minutes,
      distance_km: demoRoom.distance_km,
      break_preset: demoRoom.break_preset,
      status: demoRoom.status,
      departure_at: demoRoom.created_at,
      estimated_arrival_at: new Date(
        Date.now() + demoRoom.total_minutes * 60_000
      ).toISOString(),
      passengers: peers.map((p) => ({
        session_id: p.user_id,
        user_id: p.user_id,
        seat_number: p.seat_number,
        status: p.status,
        live_status: p.live_status,
        study_subject: p.study_subject,
        completed_minutes: p.completed_minutes,
        full_name: p.full_name,
        avatar_id: p.avatar_id,
        passport_edition: p.passport_edition,
        joined_at: p.joined_at ?? demoRoom.created_at,
      })),
    };
  }
  const { data, error } = await supabase.rpc('get_aircraft_manifest', {
    p_room_code: cleaned,
  });

  if (!error && data) {
    return data as AircraftManifest;
  }

  // Fallback if migration 002 RPC is not yet installed
  const room = await lookupCoPilotRoom(cleaned);
  if (!room) return null;
  const participants = await fetchCoPilotParticipants(cleaned);
  return {
    room_code: room.room_code,
    host_user_id: room.host_user_id,
    host_name: participants[0]?.full_name ?? 'كابتن الرحلة',
    host_avatar_id: participants[0]?.avatar_id ?? 'pilot_01',
    host_passport_edition: participants[0]?.passport_edition ?? 1,
    origin_city: room.origin_city ?? '',
    country_code: room.country_code,
    country_name: room.country_name,
    aircraft_name: room.aircraft_name ?? 'SkyDesk A350',
    max_seats: room.max_seats ?? 24,
    total_minutes: room.total_minutes,
    distance_km: room.distance_km,
    break_preset: room.break_preset,
    status: room.status,
    departure_at: room.departure_at ?? room.created_at,
    estimated_arrival_at: room.estimated_arrival_at ?? null,
    passengers: participants.map((p) => ({
      session_id: p.user_id,
      user_id: p.user_id,
      seat_number: p.seat_number,
      status: p.status,
      live_status: p.live_status,
      study_subject: p.study_subject,
      completed_minutes: p.completed_minutes,
      full_name: p.full_name,
      avatar_id: p.avatar_id,
      passport_edition: p.passport_edition,
      joined_at: p.joined_at ?? room.created_at,
    })),
  };
}

export async function fetchCoPilotParticipants(
  roomCode: string
): Promise<CoPilotParticipant[]> {
  const cleaned = roomCode.trim().toUpperCase();
  if (!isSupabaseConfigured) {
    return buildDemoPeersForRoom(cleaned);
  }
  const { data, error } = await supabase
    .from('flight_sessions')
    .select(
      'user_id, status, live_status, study_subject, completed_minutes, seat_number, created_at, profiles:user_id(full_name, avatar_id, passport_edition)'
    )
    .eq('room_code', cleaned);

  if (error || !data) return [];

  return (data as Array<{
    user_id: string;
    status: FlightSession['status'];
    live_status?: PeerStudyLiveStatus | null;
    study_subject?: string | null;
    completed_minutes?: number | null;
    seat_number: string | null;
    created_at?: string | null;
    profiles:
      | { full_name: string; avatar_id: string; passport_edition: number }
      | { full_name: string; avatar_id: string; passport_edition: number }[]
      | null;
  }>).map((row) => {
    const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    const derivedLiveStatus: PeerStudyLiveStatus =
      row.live_status ??
      (row.status === 'completed'
        ? 'completed'
        : row.status === 'aborted'
        ? 'aborted'
        : 'studying');
    return {
      user_id: row.user_id,
      full_name: prof?.full_name ?? 'طيار شريك',
      avatar_id: prof?.avatar_id ?? 'pilot_01',
      passport_edition: prof?.passport_edition ?? 1,
      status: row.status,
      live_status: derivedLiveStatus,
      study_subject: row.study_subject ?? 'دراسة عامة',
      completed_minutes: row.completed_minutes ?? 0,
      joined_at: row.created_at ?? undefined,
      seat_number: row.seat_number ?? null,
    };
  });
}

let copilotChannelSeq = 0;

export function subscribeCoPilotRoom(
  roomCode: string,
  onUpdate: () => void
): RealtimeChannel | null {
  if (!isSupabaseConfigured) return null;
  try {
    return supabase
      .channel(`copilot-${roomCode}-${++copilotChannelSeq}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'flight_sessions',
          filter: `room_code=eq.${roomCode}`,
        },
        () => onUpdate()
      )
      .subscribe();
  } catch {
    return null;
  }
}
