import { Platform } from 'react-native';
import mobileAds, {
  AdEventType,
  InterstitialAd,
  MaxAdContentRating,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
  type RequestOptions,
} from 'react-native-google-mobile-ads';
import { LocalStorage } from '../storage/mmkv';

export const CLEAN_AD_REQUEST_OPTIONS: RequestOptions = {
  requestNonPersonalizedAdsOnly: false,
  keywords: [
    'education',
    'study',
    'productivity',
    'books',
    'puzzle games',
    'strategy games',
    'brain games',
    'university',
  ],
};

export const ADMOB_BANNER_UNIT_ID = __DEV__
  ? TestIds.ADAPTIVE_BANNER
  : process.env.EXPO_PUBLIC_ADMOB_BANNER_UNIT_ID?.trim() ||
    'ca-app-pub-2992795359261431/1692075632';

export const ADMOB_NATIVE_UNIT_ID = __DEV__
  ? TestIds.NATIVE
  : process.env.EXPO_PUBLIC_ADMOB_NATIVE_UNIT_ID?.trim() ||
    'ca-app-pub-2992795359261431/8532816151';

export const ADMOB_REWARDED_UNIT_ID = __DEV__
  ? TestIds.REWARDED
  : process.env.EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID?.trim() ||
    'ca-app-pub-2992795359261431/2797631562';

export const ADMOB_INTERSTITIAL_UNIT_ID = __DEV__
  ? TestIds.INTERSTITIAL
  : process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_UNIT_ID?.trim() ||
    'ca-app-pub-2992795359261431/9654326132';

let initialized = false;
const MILESTONE_AD_COOLDOWN_MS = 45 * 60 * 1000; // Minimum 45 min between natural milestone ads
const INTERSTITIAL_COOLDOWN_MS = 90 * 60 * 1000; // Max 1 full-screen interstitial per 90 min
const MAX_DAILY_MILESTONE_ADS = 3; // Strict daily cap so ads stay quiet and non-intrusive

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Checks whether enough cooldown time has elapsed and daily ad cap has not been exceeded.
 * Ensures students never get spammed with frequent popups.
 */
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

export async function initializeAdMob(): Promise<void> {
  if (initialized || Platform.OS === 'web') return;
  try {
    // Enforce clean, family-safe ad filtering (blocks adult/sexual/gambling/mature ads
    // while allowing respectable casual/puzzle games and educational apps)
    await mobileAds().setRequestConfiguration({
      maxAdContentRating: MaxAdContentRating.PG,
    });
    await mobileAds().initialize();
    initialized = true;
  } catch {
    // Gracefully skip if running inside Expo Go / unsupported environment
  }
}

/**
 * Loads and displays a Google AdMob Rewarded Ad (highest eCPM format).
 * Resolves to `true` only if the student completed watching the ad and earned the reward.
 */
export function showRewardedAd(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    try {
      const rewarded = RewardedAd.createForAdRequest(
        ADMOB_REWARDED_UNIT_ID,
        CLEAN_AD_REQUEST_OPTIONS
      );

      let earned = false;
      let settled = false;

      const finish = (value: boolean) => {
        if (settled) return;
        settled = true;
        unsubLoaded();
        unsubEarned();
        unsubClosed();
        unsubError();
        resolve(value);
      };

      const unsubLoaded = rewarded.addAdEventListener(
        RewardedAdEventType.LOADED,
        () => {
          rewarded.show().catch(() => finish(false));
        }
      );

      const unsubEarned = rewarded.addAdEventListener(
        RewardedAdEventType.EARNED_REWARD,
        () => {
          earned = true;
        }
      );

      const unsubClosed = rewarded.addAdEventListener(AdEventType.CLOSED, () => {
        finish(earned);
      });

      const unsubError = rewarded.addAdEventListener(AdEventType.ERROR, () => {
        finish(false);
      });

      rewarded.load();

      setTimeout(() => {
        if (!settled) finish(false);
      }, 15_000);
    } catch {
      resolve(false);
    }
  });
}

/**
 * Displays a calm, strictly rate-limited transition ad ONLY after issuing a boarding ticket
 * or on post-flight transition (never mid-study, max 1 every 90 min, max 3 ads/day total).
 */
export function showCalmTicketTransitionAd(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(false);
  }

  const cadence = LocalStorage.getAdCadence();
  if (
    !canShowCalmMilestoneAd() ||
    Date.now() - cadence.lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS
  ) {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    try {
      const interstitial = InterstitialAd.createForAdRequest(
        ADMOB_INTERSTITIAL_UNIT_ID,
        CLEAN_AD_REQUEST_OPTIONS
      );

      let settled = false;
      const finish = (shown: boolean) => {
        if (settled) return;
        settled = true;
        unsubLoaded();
        unsubClosed();
        unsubError();
        resolve(shown);
      };

      const unsubLoaded = interstitial.addAdEventListener(
        AdEventType.LOADED,
        () => {
          markCalmMilestoneAdShown(true);
          interstitial.show().catch(() => finish(false));
        }
      );

      const unsubClosed = interstitial.addAdEventListener(
        AdEventType.CLOSED,
        () => finish(true)
      );

      const unsubError = interstitial.addAdEventListener(
        AdEventType.ERROR,
        () => finish(false)
      );

      interstitial.load();

      // Never delay takeoff for slow networks
      setTimeout(() => {
        if (!settled) finish(false);
      }, 3_500);
    } catch {
      resolve(false);
    }
  });
}

export const showSmartPostFlightInterstitial = showCalmTicketTransitionAd;
