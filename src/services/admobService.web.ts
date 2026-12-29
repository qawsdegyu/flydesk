import { LocalStorage } from '../storage/mmkv';

export const CLEAN_AD_REQUEST_OPTIONS = {};
export const ADMOB_BANNER_UNIT_ID = 'web-banner-disabled';
export const ADMOB_NATIVE_UNIT_ID = 'web-native-disabled';
export const ADMOB_REWARDED_UNIT_ID = 'web-rewarded-disabled';
export const ADMOB_INTERSTITIAL_UNIT_ID = 'web-interstitial-disabled';

const MILESTONE_AD_COOLDOWN_MS = 45 * 60 * 1000;
const MAX_DAILY_MILESTONE_ADS = 3;

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function canShowCalmMilestoneAd(): boolean {
  const cadence = LocalStorage.getAdCadence();
  const today = getTodayKey();
  const countToday = cadence.dailyDate === today ? cadence.dailyCount : 0;
  if (countToday >= MAX_DAILY_MILESTONE_ADS) return false;
  if (Date.now() - cadence.lastMilestoneAdAt < MILESTONE_AD_COOLDOWN_MS) {
    return false;
  }
  return true;
}

export function markCalmMilestoneAdShown(isInterstitial = false): void {
  const now = Date.now();
  const today = getTodayKey();
  const prev = LocalStorage.getAdCadence();
  const countToday = prev.dailyDate === today ? prev.dailyCount : 0;
  LocalStorage.saveAdCadence({
    lastMilestoneAdAt: now,
    lastInterstitialAt: isInterstitial ? now : prev.lastInterstitialAt,
    dailyDate: today,
    dailyCount: countToday + 1,
  });
}

export async function initializeAdMob(): Promise<void> {}

export function showRewardedAd(): Promise<boolean> {
  return Promise.resolve(false);
}

export function showCalmTicketTransitionAd(): Promise<boolean> {
  return Promise.resolve(false);
}

export function showSmartPostFlightInterstitial(): Promise<boolean> {
  return Promise.resolve(false);
}
