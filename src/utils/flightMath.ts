import type { BreakPresetId, FlightSegment } from '../types';

const EARTH_RADIUS_KM = 6371;
const AVERAGE_CRUISE_SPEED_KMH = 800;
const TAKEOFF_LANDING_OVERHEAD_MIN = 20;
const MIN_FLIGHT_MINUTES = 25;
export const TRANSIT_THRESHOLD_MINUTES = 240; // 4 hours

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes Great-Circle distance between two coordinates using the Haversine formula.
 */
export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c);
}

/**
 * Converts distance (km) into Estimated Flight Duration (minutes) based on:
 * Average jet cruise speed ~800 km/h + 20 minutes takeoff/landing overhead.
 */
export function calculateFlightMinutes(distanceKm: number): number {
  const rawMinutes = Math.round(
    (distanceKm / AVERAGE_CRUISE_SPEED_KMH) * 60 + TAKEOFF_LANDING_OVERHEAD_MIN
  );
  return Math.max(MIN_FLIGHT_MINUTES, rawMinutes);
}

/**
 * Suggests multi-leg transit splits when a destination requires > 4 hours (240 min).
 */
export function buildTransitLegDurations(totalMinutes: number, legCount: number): number[] {
  const safeLegs = Math.max(2, Math.min(legCount, 6));
  const baseLeg = Math.floor(totalMinutes / safeLegs);
  const remainder = totalMinutes % safeLegs;
  const legs: number[] = [];
  for (let i = 0; i < safeLegs; i++) {
    legs.push(baseLeg + (i < remainder ? 1 : 0));
  }
  return legs;
}

export function getRecommendedTransitLegs(totalMinutes: number): number {
  if (totalMinutes <= TRANSIT_THRESHOLD_MINUTES) return 1;
  return Math.max(2, Math.min(5, Math.ceil(totalMinutes / 120)));
}

/**
 * Splits a flight leg's study duration into study + break segments according to the selected preset.
 * Note: Study time equals totalMinutes, breaks are inserted cleanly between study blocks.
 */
export function buildFlightSegments(
  studyMinutesTotal: number,
  preset: BreakPresetId
): FlightSegment[] {
  const totalStudySeconds = Math.max(60, Math.round(studyMinutesTotal * 60));

  if (preset === 'continuous') {
    return [{ type: 'study', durationSeconds: totalStudySeconds, index: 0 }];
  }

  const blockStudySec = preset === '50_10' ? 50 * 60 : 25 * 60;
  const blockBreakSec = preset === '50_10' ? 10 * 60 : 5 * 60;

  const segments: FlightSegment[] = [];
  let remaining = totalStudySeconds;
  let idx = 0;

  while (remaining > 0) {
    const chunk = Math.min(remaining, blockStudySec);
    segments.push({ type: 'study', durationSeconds: chunk, index: idx++ });
    remaining -= chunk;

    // Insert break only if another meaningful study block remains (>= 10 min)
    if (remaining >= 600) {
      segments.push({ type: 'break', durationSeconds: blockBreakSec, index: idx++ });
    }
  }

  return segments;
}

export function getTotalSegmentsDurationSeconds(segments: FlightSegment[]): number {
  return segments.reduce((acc, s) => acc + s.durationSeconds, 0);
}

/**
 * Given elapsed seconds since takeoff, finds which study/break segment is active.
 */
export function resolveActiveSegment(
  segments: FlightSegment[],
  elapsedSeconds: number
): {
  currentSegment: FlightSegment;
  segmentRemainingSeconds: number;
  totalRemainingSeconds: number;
  overallProgress: number;
  isFinished: boolean;
} {
  const totalDuration = getTotalSegmentsDurationSeconds(segments);
  const clampedElapsed = Math.max(0, Math.min(elapsedSeconds, totalDuration));
  const totalRemainingSeconds = Math.max(0, totalDuration - clampedElapsed);
  const overallProgress = totalDuration > 0 ? clampedElapsed / totalDuration : 1;

  if (clampedElapsed >= totalDuration) {
    const last = segments[segments.length - 1] ?? {
      type: 'study',
      durationSeconds: 0,
      index: 0,
    };
    return {
      currentSegment: last,
      segmentRemainingSeconds: 0,
      totalRemainingSeconds: 0,
      overallProgress: 1,
      isFinished: true,
    };
  }

  let cursor = 0;
  for (const seg of segments) {
    if (clampedElapsed < cursor + seg.durationSeconds) {
      return {
        currentSegment: seg,
        segmentRemainingSeconds: Math.max(0, cursor + seg.durationSeconds - clampedElapsed),
        totalRemainingSeconds,
        overallProgress,
        isFinished: false,
      };
    }
    cursor += seg.durationSeconds;
  }

  const last = segments[segments.length - 1];
  return {
    currentSegment: last,
    segmentRemainingSeconds: 0,
    totalRemainingSeconds: 0,
    overallProgress: 1,
    isFinished: true,
  };
}

export function formatMinutesArabic(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins} دقيقة`;
  if (mins === 0) return `${hrs} ساعة`;
  return `${hrs} س ${mins} د`;
}

export function formatTimerHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

/**
 * Returns remaining HH:MM:SS until 00:00:00 UTC for the Daily Resetting Leaderboard.
 */
export function getUtcMidnightCountdown(): string {
  const now = new Date();
  const nextMidnightUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const remainingSec = Math.max(0, Math.floor((nextMidnightUtc - now.getTime()) / 1000));
  const h = Math.floor(remainingSec / 3600);
  const m = Math.floor((remainingSec % 3600) / 60);
  const s = remainingSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/**
 * Converts latitude/longitude into 3D Cartesian coordinates on a sphere of given radius.
 */
export function latLngToVector3(
  lat: number,
  lng: number,
  radius: number
): { x: number; y: number; z: number } {
  const phi = toRadians(90 - lat);
  const theta = toRadians(lng + 180);

  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);

  return { x, y, z };
}

/**
 * Converts a 3D point on the globe sphere back to latitude/longitude (for Touch Raycasting).
 */
export function vector3ToLatLng(
  x: number,
  y: number,
  z: number,
  radius: number
): { lat: number; lng: number } {
  const clampedY = Math.max(-1, Math.min(1, y / radius));
  const lat = 90 - (Math.acos(clampedY) * 180) / Math.PI;
  const theta = Math.atan2(z, -x);
  let lng = (theta * 180) / Math.PI - 180;
  if (lng < -180) lng += 360;
  if (lng > 180) lng -= 360;
  return { lat, lng };
}

export function generateCoPilotRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  }
  return code;
}
