import {
  NativeEventEmitter,
  NativeModules,
  Platform,
  type EmitterSubscription,
} from 'react-native';
import type { BlockerMode, InstalledApp } from '../types';
import { LocalStorage } from '../storage/mmkv';
import { isSupabaseConfigured, supabase } from '../services/supabase';

interface NativeBlockerStatus {
  isActive: boolean;
  isBreak: boolean;
  mode: BlockerMode;
  destinationName: string;
  flightEndTimestamp: number;
  sessionId: string;
  emergencyAborted: boolean;
  abortedSessionId: string;
}

interface StartBlockingPayload {
  mode: BlockerMode;
  packages: string[];
  destinationName: string;
  originCity?: string;
  distanceKm?: number;
  seatNumber?: string;
  blockingEnabled?: boolean;
  flightStartTimestamp?: number;
  flightEndTimestamp: number;
  sessionId: string;
}

interface AppBlockerNativeInterface {
  hasUsageStatsPermission(): Promise<boolean>;
  requestUsageStatsPermission(): Promise<boolean>;
  hasOverlayPermission(): Promise<boolean>;
  requestOverlayPermission(): Promise<boolean>;
  isIgnoringBatteryOptimizations(): Promise<boolean>;
  requestIgnoreBatteryOptimizations(): Promise<boolean>;
  getInstalledApps(): Promise<InstalledApp[]>;
  startBlocking(config: StartBlockingPayload): Promise<boolean>;
  updateBlockingRules(mode: BlockerMode, packages: string[]): Promise<boolean>;
  stopBlocking(): Promise<boolean>;
  setBreakMode(isBreak: boolean, updatedFlightEndTimestamp: number): Promise<boolean>;
  getBlockingStatus(): Promise<NativeBlockerStatus>;
  clearEmergencyAbortFlag(): Promise<boolean>;
}

const nativeModule = NativeModules.AppBlockerModule as
  | AppBlockerNativeInterface
  | undefined;

export const DEMO_PHONE_APPS_CATALOG: InstalledApp[] = [
  // Social Media
  { packageName: 'com.instagram.android', appName: 'Instagram', category: 'social', iconBase64: '' },
  { packageName: 'com.zhiliaoapp.musically', appName: 'TikTok', category: 'social', iconBase64: '' },
  { packageName: 'com.facebook.katana', appName: 'Facebook', category: 'social', iconBase64: '' },
  { packageName: 'com.snapchat.android', appName: 'Snapchat', category: 'social', iconBase64: '' },
  { packageName: 'com.twitter.android', appName: 'X (Twitter)', category: 'social', iconBase64: '' },
  { packageName: 'com.whatsapp', appName: 'WhatsApp', category: 'social', iconBase64: '' },
  { packageName: 'org.telegram.messenger', appName: 'Telegram', category: 'social', iconBase64: '' },
  { packageName: 'com.discord', appName: 'Discord', category: 'social', iconBase64: '' },

  // Games
  { packageName: 'com.tencent.ig', appName: 'PUBG Mobile', category: 'game', iconBase64: '' },
  { packageName: 'com.dts.freefireth', appName: 'Free Fire', category: 'game', iconBase64: '' },
  { packageName: 'com.supercell.clashroyale', appName: 'Clash Royale', category: 'game', iconBase64: '' },
  { packageName: 'com.supercell.brawlstars', appName: 'Brawl Stars', category: 'game', iconBase64: '' },
  { packageName: 'com.roblox.client', appName: 'Roblox', category: 'game', iconBase64: '' },

  // Video & Entertainment
  { packageName: 'com.google.android.youtube', appName: 'YouTube', category: 'video', iconBase64: '' },
  { packageName: 'com.netflix.mediaclient', appName: 'Netflix', category: 'video', iconBase64: '' },
  { packageName: 'tv.twitch.android.app', appName: 'Twitch', category: 'video', iconBase64: '' },
  { packageName: 'com.shahid.android', appName: 'Shahid', category: 'video', iconBase64: '' },
  { packageName: 'com.spotify.music', appName: 'Spotify', category: 'video', iconBase64: '' },

  // Study & Productivity
  { packageName: 'com.adobe.reader', appName: 'Adobe Acrobat PDF', category: 'study', iconBase64: '' },
  { packageName: 'notion.id', appName: 'Notion', category: 'study', iconBase64: '' },
  { packageName: 'com.ichi2.anki', appName: 'AnkiDroid', category: 'study', iconBase64: '' },
  { packageName: 'com.google.android.calculator', appName: 'الآلة الحاسبة', category: 'study', iconBase64: '' },
  { packageName: 'com.google.android.apps.classroom', appName: 'Google Classroom', category: 'study', iconBase64: '' },
  { packageName: 'com.microsoft.teams', appName: 'Microsoft Teams', category: 'study', iconBase64: '' },

  // Other / Browsers & Shopping
  { packageName: 'com.android.chrome', appName: 'Google Chrome', category: 'other', iconBase64: '' },
  { packageName: 'com.amazon.mShop.android.shopping', appName: 'Amazon', category: 'other', iconBase64: '' },
];

export interface BlockerPermissionSnapshot {
  usageStats: boolean;
  overlay: boolean;
  batteryOptimizedIgnored: boolean;
  isNativeAvailable: boolean;
}

export const AppBlockerBridge = {
  isAvailable(): boolean {
    return Platform.OS === 'android' && Boolean(nativeModule);
  },

  async checkAllPermissions(): Promise<BlockerPermissionSnapshot> {
    if (!nativeModule || Platform.OS !== 'android') {
      return {
        usageStats: false,
        overlay: false,
        batteryOptimizedIgnored: false,
        isNativeAvailable: false,
      };
    }

    const [usageStats, overlay, batteryOptimizedIgnored] = await Promise.all([
      nativeModule.hasUsageStatsPermission(),
      nativeModule.hasOverlayPermission(),
      nativeModule.isIgnoringBatteryOptimizations(),
    ]);

    return {
      usageStats,
      overlay,
      batteryOptimizedIgnored,
      isNativeAvailable: true,
    };
  },

  async requestUsageStatsPermission(): Promise<void> {
    if (nativeModule) await nativeModule.requestUsageStatsPermission();
  },

  async requestOverlayPermission(): Promise<void> {
    if (nativeModule) await nativeModule.requestOverlayPermission();
  },

  async requestIgnoreBatteryOptimizations(): Promise<void> {
    if (nativeModule) await nativeModule.requestIgnoreBatteryOptimizations();
  },

  /**
   * Fetches installed apps from Android PackageManager, caches locally, and
   * optionally syncs metadata to Supabase so Web/PC sessions see the phone's apps too.
   */
  async getInstalledApps(userId?: string): Promise<InstalledApp[]> {
    if (nativeModule && Platform.OS === 'android') {
      const apps = await nativeModule.getInstalledApps();
      LocalStorage.saveSyncedPhoneApps(apps);
      if (userId && isSupabaseConfigured) {
        const lightweight = apps.map(({ packageName, appName, category }) => ({
          packageName,
          appName,
          category,
          iconBase64: '',
        }));
        void supabase
          .from('user_device_apps')
          .upsert({
            user_id: userId,
            apps: lightweight,
            updated_at: new Date().toISOString(),
          })
          .then(() => undefined, () => undefined);
      }
      return apps;
    }

    // On Web / PC: pull synced phone apps from Supabase if logged in, else cached / rich catalog
    if (userId && isSupabaseConfigured) {
      try {
        const { data } = await supabase
          .from('user_device_apps')
          .select('apps')
          .eq('user_id', userId)
          .maybeSingle();
        if (data && Array.isArray((data as { apps?: unknown }).apps)) {
          const synced = (data as { apps: InstalledApp[] }).apps;
          if (synced.length > 0) {
            LocalStorage.saveSyncedPhoneApps(synced);
            return synced;
          }
        }
      } catch {
        // Fallback to local cache / catalog
      }
    }

    const cached = LocalStorage.getSyncedPhoneApps();
    return cached.length > 0 ? cached : DEMO_PHONE_APPS_CATALOG;
  },

  async startBlocking(config: StartBlockingPayload): Promise<boolean> {
    if (!nativeModule || Platform.OS !== 'android') return false;
    return nativeModule.startBlocking(config);
  },

  async updateBlockingRules(
    mode: BlockerMode,
    packages: string[]
  ): Promise<boolean> {
    if (!nativeModule || Platform.OS !== 'android') return false;
    return nativeModule.updateBlockingRules(mode, packages);
  },

  async stopBlocking(): Promise<boolean> {
    if (!nativeModule || Platform.OS !== 'android') return false;
    return nativeModule.stopBlocking();
  },

  async setBreakMode(
    isBreak: boolean,
    updatedFlightEndTimestamp: number
  ): Promise<boolean> {
    if (!nativeModule || Platform.OS !== 'android') return false;
    return nativeModule.setBreakMode(isBreak, updatedFlightEndTimestamp);
  },

  async getBlockingStatus(): Promise<NativeBlockerStatus | null> {
    if (!nativeModule || Platform.OS !== 'android') return null;
    return nativeModule.getBlockingStatus();
  },

  async clearEmergencyAbortFlag(): Promise<void> {
    if (nativeModule && Platform.OS === 'android') {
      await nativeModule.clearEmergencyAbortFlag();
    }
  },

  subscribeEmergencyLanding(
    callback: (payload: { sessionId: string; timestamp: number }) => void
  ): EmitterSubscription | null {
    if (!nativeModule || Platform.OS !== 'android') return null;
    const emitter = new NativeEventEmitter(NativeModules.AppBlockerModule);
    return emitter.addListener('SkyDeskEmergencyLanding', (event) => {
      callback(event as { sessionId: string; timestamp: number });
    });
  },
};
