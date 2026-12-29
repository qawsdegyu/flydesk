export const CLEAN_AD_REQUEST_OPTIONS = {};
export const ADMOB_BANNER_UNIT_ID = 'web-banner-disabled';
export const ADMOB_NATIVE_UNIT_ID = 'web-native-disabled';
export const ADMOB_REWARDED_UNIT_ID = 'web-rewarded-disabled';
export const ADMOB_INTERSTITIAL_UNIT_ID = 'web-interstitial-disabled';

export async function initializeAdMob(): Promise<void> {}

export function showRewardedAd(): Promise<boolean> {
  return Promise.resolve(false);
}

export function showSmartPostFlightInterstitial(): Promise<boolean> {
  return Promise.resolve(false);
}
