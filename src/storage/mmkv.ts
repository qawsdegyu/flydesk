import { createMMKV, type MMKV } from 'react-native-mmkv';
import type {
  ActiveFlight,
  BlockerSettings,
  HomeLocation,
  InstalledApp,
  PendingFlightSync,
  Profile,
  Stamp,
  StudentPreferences,
  TransitFlightLocal,
} from '../types';

export const DEFAULT_STUDENT_PREFERENCES: StudentPreferences = {
  notificationsEnabled: true,
  persistentCountdownNotification: true,
  alertTwoHoursRemaining: true,
  alertOneHourRemaining: true,
  alertThirtyMinutesRemaining: true,
  alertFifteenMinutesRemaining: true,
  alertOnLanding: true,
  dailyStreakReminder: false,
  googleMapsEnabled: true,
  autoDetectLocationOnStart: true,
};

// Safe memory fallback if MMKV native module isn't bound (e.g. web preview / tests)
class MemoryFallbackStorage {
  private map = new Map<string, string>();
  getString(key: string): string | undefined {
    return this.map.get(key);
  }
  set(key: string, value: string | number | boolean): void {
    this.map.set(key, String(value));
  }
  remove(key: string): boolean {
    return this.map.delete(key);
  }
}

function createSafeStorage(): MMKV | MemoryFallbackStorage {
  try {
    return createMMKV({ id: 'skydesk-production-v1' });
  } catch {
    return new MemoryFallbackStorage();
  }
}

export const mmkv = createSafeStorage();

const KEYS = {
  BLOCKER_SETTINGS: 'skydesk.blocker.settings',
  STUDENT_PREFS: 'skydesk.student.preferences',
  HOME_LOCATION: 'skydesk.location.home',
  ACTIVE_FLIGHT: 'skydesk.flight.active',
  TRANSIT_FLIGHTS: 'skydesk.flight.transits',
  PENDING_SYNCS: 'skydesk.sync.pending_flights',
  CACHED_PROFILE: 'skydesk.cache.profile',
  CACHED_STAMPS: 'skydesk.cache.stamps',
  SYNCED_PHONE_APPS: 'skydesk.device.apps',
  STUDY_PLAN: 'skydesk.study.plan',
  ADMIN_DOWNLOAD_LINKS: 'skydesk.admin.download_links',
  CLIENT_DEVICE_ID: 'skydesk.client.device_id',
  RESERVED_USERNAMES: 'skydesk.reserved_usernames',
  AD_CADENCE: 'skydesk.ads.cadence',
  SUPABASE_PREFIX: 'skydesk.supabase.auth.',
} as const;

export interface AdCadenceState {
  lastMilestoneAdAt: number;
  lastInterstitialAt: number;
  dailyDate: string;
  dailyCount: number;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = mmkv.getString(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    mmkv.set(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

export const LocalStorage = {
  // Supabase Auth AsyncStorage-compatible adapter backed by MMKV
  supabaseAuthAdapter: {
    getItem: async (key: string): Promise<string | null> => {
      return mmkv.getString(`${KEYS.SUPABASE_PREFIX}${key}`) ?? null;
    },
    setItem: async (key: string, value: string): Promise<void> => {
      mmkv.set(`${KEYS.SUPABASE_PREFIX}${key}`, value);
    },
    removeItem: async (key: string): Promise<void> => {
      mmkv.remove(`${KEYS.SUPABASE_PREFIX}${key}`);
    },
  },

  // Blocker Settings
  getBlockerSettings(): BlockerSettings {
    return readJson<BlockerSettings>(KEYS.BLOCKER_SETTINGS, {
      mode: 'BLACKLIST',
      whitelistPackages: [],
      blacklistPackages: [
        'com.instagram.android',
        'com.zhiliaoapp.musically',
        'com.facebook.katana',
        'com.snapchat.android',
      ],
    });
  },
  saveBlockerSettings(settings: BlockerSettings): void {
    writeJson(KEYS.BLOCKER_SETTINGS, settings);
  },

  // Student Notification & Location/Maps Preferences
  getStudentPreferences(): StudentPreferences {
    return {
      ...DEFAULT_STUDENT_PREFERENCES,
      ...readJson<Partial<StudentPreferences>>(KEYS.STUDENT_PREFS, {}),
    };
  },
  saveStudentPreferences(prefs: StudentPreferences): void {
    writeJson(KEYS.STUDENT_PREFS, prefs);
  },

  // Student Home GPS Location
  getHomeLocation(): HomeLocation | null {
    return readJson<HomeLocation | null>(KEYS.HOME_LOCATION, null);
  },
  saveHomeLocation(loc: HomeLocation): void {
    writeJson(KEYS.HOME_LOCATION, loc);
  },

  // Active In-Flight State (survives app restart & offline mode)
  getActiveFlight(): ActiveFlight | null {
    return readJson<ActiveFlight | null>(KEYS.ACTIVE_FLIGHT, null);
  },
  saveActiveFlight(flight: ActiveFlight | null): void {
    if (!flight) {
      mmkv.remove(KEYS.ACTIVE_FLIGHT);
    } else {
      writeJson(KEYS.ACTIVE_FLIGHT, flight);
    }
  },

  // Multi-Leg Transit Flights
  getTransitFlights(): TransitFlightLocal[] {
    return readJson<TransitFlightLocal[]>(KEYS.TRANSIT_FLIGHTS, []);
  },
  saveTransitFlights(flights: TransitFlightLocal[]): void {
    writeJson(KEYS.TRANSIT_FLIGHTS, flights);
  },

  // Offline Sync Queue
  getPendingFlightSyncs(): PendingFlightSync[] {
    return readJson<PendingFlightSync[]>(KEYS.PENDING_SYNCS, []);
  },
  enqueuePendingFlightSync(item: PendingFlightSync): PendingFlightSync[] {
    const current = LocalStorage.getPendingFlightSyncs();
    const updated = [...current, item];
    writeJson(KEYS.PENDING_SYNCS, updated);
    return updated;
  },
  setPendingFlightSyncs(items: PendingFlightSync[]): void {
    writeJson(KEYS.PENDING_SYNCS, items);
  },

  // Cached Profile & Stamps for Offline Mode
  getCachedProfile(): Profile | null {
    return readJson<Profile | null>(KEYS.CACHED_PROFILE, null);
  },
  saveCachedProfile(profile: Profile | null): void {
    if (!profile) mmkv.remove(KEYS.CACHED_PROFILE);
    else writeJson(KEYS.CACHED_PROFILE, profile);
  },

  getCachedStamps(): Stamp[] {
    return readJson<Stamp[]>(KEYS.CACHED_STAMPS, []);
  },
  saveCachedStamps(stamps: Stamp[]): void {
    writeJson(KEYS.CACHED_STAMPS, stamps);
  },

  // Categorized Phone Apps Cache (synced between Android & Web)
  getSyncedPhoneApps(): InstalledApp[] {
    return readJson<InstalledApp[]>(KEYS.SYNCED_PHONE_APPS, []);
  },
  saveSyncedPhoneApps(apps: InstalledApp[]): void {
    writeJson(KEYS.SYNCED_PHONE_APPS, apps);
  },

  // Flexible Multi-Subject Study Planner
  getStudyPlan(): {
    dailyGoalSubjects: number;
    selectedSubjects: string[];
    customSubjects: string[];
  } {
    return readJson(KEYS.STUDY_PLAN, {
      dailyGoalSubjects: 2,
      selectedSubjects: ['دراسة عامة'],
      customSubjects: [],
    });
  },
  saveStudyPlan(plan: {
    dailyGoalSubjects: number;
    selectedSubjects: string[];
    customSubjects: string[];
  }): void {
    writeJson(KEYS.STUDY_PLAN, plan);
  },

  getAdminDownloadLinks<T>(fallback: T): T {
    return readJson<T>(KEYS.ADMIN_DOWNLOAD_LINKS, fallback);
  },
  saveAdminDownloadLinks<T>(links: T): void {
    writeJson(KEYS.ADMIN_DOWNLOAD_LINKS, links);
  },

  getClientDeviceId(): string | null {
    return mmkv.getString(KEYS.CLIENT_DEVICE_ID) ?? null;
  },
  saveClientDeviceId(id: string): void {
    mmkv.set(KEYS.CLIENT_DEVICE_ID, id);
  },

  getReservedUsernames(): Record<string, string> {
    return readJson<Record<string, string>>(KEYS.RESERVED_USERNAMES, {});
  },
  saveReservedUsernames(map: Record<string, string>): void {
    writeJson(KEYS.RESERVED_USERNAMES, map);
  },

  getAdCadence(): AdCadenceState {
    return readJson<AdCadenceState>(KEYS.AD_CADENCE, {
      lastMilestoneAdAt: 0,
      lastInterstitialAt: 0,
      dailyDate: '',
      dailyCount: 0,
    });
  },
  saveAdCadence(state: AdCadenceState): void {
    writeJson(KEYS.AD_CADENCE, state);
  },
};
