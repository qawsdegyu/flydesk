import { COUNTRIES } from '../data/countries';
import type { Country } from '../types';
import { calculateFlightMinutes, calculateHaversineKm } from './flightMath';

export interface PilotRank {
  level: number;
  titleAr: string;
  titleEn: string;
  minXp: number;
  nextMinXp: number | null;
  color: string;
  emoji: string;
}

export const PILOT_RANKS: PilotRank[] = [
  { level: 1, titleAr: 'متدرب', titleEn: 'Cadet', minXp: 0, nextMinXp: 1500, color: '#9CA3AF', emoji: '' },
  { level: 2, titleAr: 'طيار مبتدئ', titleEn: 'Second Officer', minXp: 1500, nextMinXp: 5000, color: '#60A5FA', emoji: '' },
  { level: 3, titleAr: 'مساعد كابتن', titleEn: 'First Officer', minXp: 5000, nextMinXp: 12000, color: '#22C55E', emoji: '' },
  { level: 4, titleAr: 'كابتن', titleEn: 'Captain', minXp: 12000, nextMinXp: 25000, color: '#EAB308', emoji: '' },
  { level: 5, titleAr: 'طيار أول', titleEn: 'Senior Captain', minXp: 25000, nextMinXp: 50000, color: '#A855F7', emoji: '' },
  { level: 6, titleAr: 'قائد أسطول', titleEn: 'Fleet Commander', minXp: 50000, nextMinXp: null, color: '#FACC15', emoji: '' },
];

export function resolvePilotRank(xpPoints: number): {
  rank: PilotRank;
  progressPercent: number;
  xpToNext: number;
} {
  let current = PILOT_RANKS[0];
  for (const r of PILOT_RANKS) {
    if (xpPoints >= r.minXp) {
      current = r;
    }
  }
  if (!current.nextMinXp) {
    return { rank: current, progressPercent: 100, xpToNext: 0 };
  }
  const span = current.nextMinXp - current.minXp;
  const gained = Math.max(0, xpPoints - current.minXp);
  const progressPercent = Math.min(100, Math.round((gained / span) * 100));
  return {
    rank: current,
    progressPercent,
    xpToNext: Math.max(0, current.nextMinXp - xpPoints),
  };
}

export interface StudySubjectPreset {
  id: string;
  labelAr: string;
  emoji: string;
  color: string;
}

export const STUDY_SUBJECT_PRESETS: StudySubjectPreset[] = [
  { id: 'general', labelAr: 'دراسة عامة', emoji: '', color: '#3B82F6' },
  { id: 'math', labelAr: 'رياضيات', emoji: '', color: '#E56B6F' },
  { id: 'languages', labelAr: 'إنجليزي ولغات', emoji: '', color: '#8B6CE8' },
  { id: 'science', labelAr: 'فيزياء وكيمياء', emoji: '', color: '#45B69C' },
  { id: 'medicine', labelAr: 'أحياء وطب', emoji: '', color: '#F4B942' },
  { id: 'coding', labelAr: 'برمجة', emoji: '', color: '#38BDF8' },
  { id: 'exams', labelAr: 'امتحانات', emoji: '', color: '#EC4899' },
  { id: 'business', labelAr: 'إدارة واقتصاد', emoji: '', color: '#FB923C' },
];

export interface QuickDurationOption {
  minutes: number;
  labelAr: string;
  tagAr: string;
}

export const QUICK_DURATION_PRESETS: QuickDurationOption[] = [
  { minutes: 45, labelAr: '45 د', tagAr: 'جلسة سريعة' },
  { minutes: 75, labelAr: '75 د', tagAr: 'تركيز عميق' },
  { minutes: 120, labelAr: 'ساعتان', tagAr: 'ماراثون' },
  { minutes: 180, labelAr: '3 ساعات', tagAr: 'اختبارات' },
];

/**
 * Matches a student's available study time (e.g. 45 / 75 / 120 / 180 min)
 * to the closest real-world destination country using Haversine distance.
 */
export function findBestCountryForDuration(
  originLat: number,
  originLng: number,
  targetMinutes: number,
  excludeCode?: string
): Country {
  let best = COUNTRIES[0];
  let bestDiff = Number.POSITIVE_INFINITY;

  for (const country of COUNTRIES) {
    if (excludeCode && country.code === excludeCode) continue;
    const km = calculateHaversineKm(originLat, originLng, country.lat, country.lng);
    const mins = calculateFlightMinutes(km);
    const diff = Math.abs(mins - targetMinutes);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = country;
    }
  }
  return best;
}

export interface DailyQuestItem {
  id: 'first_flight' | 'focus_60m' | 'daily_goal';
  titleAr: string;
  rewardXp: number;
  current: number;
  target: number;
  completed: boolean;
}

export function buildDailyQuests(params: {
  dailyMinutes: number;
  dailyGoalMinutes: number;
}): DailyQuestItem[] {
  const goal = Math.max(30, params.dailyGoalMinutes || 120);
  return [
    {
      id: 'first_flight',
      titleAr: 'أكمل أول رحلة تركيز اليوم',
      rewardXp: 120,
      current: params.dailyMinutes > 0 ? 1 : 0,
      target: 1,
      completed: params.dailyMinutes > 0,
    },
    {
      id: 'focus_60m',
      titleAr: 'حلّق لمدة 60 دقيقة متراكمة اليوم',
      rewardXp: 180,
      current: Math.min(60, params.dailyMinutes),
      target: 60,
      completed: params.dailyMinutes >= 60,
    },
    {
      id: 'daily_goal',
      titleAr: `حقق هدفك اليومي (${goal} دقيقة)`,
      rewardXp: 250,
      current: Math.min(goal, params.dailyMinutes),
      target: goal,
      completed: params.dailyMinutes >= goal,
    },
  ];
}
