import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';
import type {
  ActiveFlight,
  BlockerMode,
  BlockerSettings,
  Country,
  FlightCompletionResult,
  FlightSession,
  HomeLocation,
  PendingFlightSync,
  Profile,
  Stamp,
  StudentPreferences,
  TransitFlightLocal,
} from '../types';
import { LocalStorage } from '../storage/mmkv';
import {
  claimUniqueUsername,
  type ClaimUsernameResult,
} from '../services/usernameService';
import {
  createPassportProfile,
  fetchMyProfile,
  signInWithGoogle,
  updateProfileLocation,
} from '../services/authService';
import { isSupabaseConfigured, supabase } from '../services/supabase';
import {
  fetchMyFlightHistory,
  fetchMyStamps,
  flushPendingFlightSyncs,
} from '../services/flightService';

export interface LandingSummary {
  country: Country;
  originCity: string;
  distanceKm: number;
  durationMinutes: number;
  sessionId: string;
  roomCode: string;
  seatNumber: string;
  studySubject: string;
  studySubjects?: string[];
  subjectMinutes?: Record<string, number>;
  isFinalLeg: boolean;
  currentLegIndex: number;
  totalLegs: number;
  xpEarned: number;
  synced: boolean;
  completion: FlightCompletionResult | null;
  landedAt: number;
}

function createInitialGuestProfile(homeLoc: HomeLocation | null): Profile {
  const today = new Date().toISOString().slice(0, 10);
  const randCode = Math.random().toString(36).slice(2, 6).toUpperCase();
  return {
    id: 'guest-local',
    full_name: 'طيار ضيف',
    avatar_id: 'pilot_01',
    passport_number: `SD-2026-${randCode}`,
    passport_edition: 1,
    home_lat: homeLoc?.lat ?? 24.7136,
    home_lng: homeLoc?.lng ?? 46.6753,
    home_city: homeLoc?.city ?? 'الرياض',
    daily_minutes: 0,
    last_daily_reset: today,
    weekly_minutes: 0,
    last_weekly_reset: today,
    total_minutes: 0,
    total_flights: 0,
    total_km: 0,
    xp_points: 0,
    current_streak: 0,
    last_study_date: null,
    streak_shield_active: false,
    daily_ace_badges: 0,
    daily_goal_minutes: 120,
    is_pro: false,
    referrals_count: 0,
    is_admin: !isSupabaseConfigured,
    created_at: new Date().toISOString(),
  };
}

interface AppState {
  isInitializing: boolean;
  isGuest: boolean;
  isDemoMode: boolean;
  session: Session | null;
  suggestedGoogleName: string | null;
  profile: Profile | null;
  homeLocation: HomeLocation | null;
  isOnline: boolean;
  pendingSyncCount: number;

  stamps: Stamp[];
  flightHistory: FlightSession[];
  transitFlights: TransitFlightLocal[];

  blockerSettings: BlockerSettings;
  studentPreferences: StudentPreferences;
  claimedQuestIdsToday: string[];

  dailyGoalSubjects: number;
  selectedSubjects: string[];
  customSubjects: string[];

  activeFlight: ActiveFlight | null;
  lastLandingSummary: LandingSummary | null;

  pendingRoomCodeFromLink: string | null;
  pendingReferralPassport: string | null;
  nativeAdModalVisible: boolean;

  setNativeAdModalVisible: (visible: boolean) => void;
  setPendingRoomCodeFromLink: (roomCode: string | null) => void;
  setPendingReferralPassport: (passport: string | null) => void;
  setInitializing: (value: boolean) => void;
  initializeGuestIfNeeded: () => void;
  linkAccountWithGoogle: () => Promise<{ success: boolean; cancelled?: boolean; message?: string }>;
  setSession: (session: Session | null, suggestedGoogleName?: string | null) => void;
  setProfile: (profile: Profile | null) => void;
  claimAndSaveUsername: (username: string, displayName?: string) => Promise<ClaimUsernameResult>;
  updateProfileIdentity: (patch: { fullName?: string; avatarId?: string }) => Promise<void>;
  setHomeLocation: (loc: HomeLocation) => void;
  setIsOnline: (online: boolean) => void;
  setBlockerMode: (mode: BlockerMode) => void;
  toggleBlockerPackage: (packageName: string) => void;
  setBlockerPackagesForMode: (mode: BlockerMode, packages: string[]) => void;
  updateActiveFlightBlockerRules: (mode: BlockerMode, packages: string[]) => void;
  updateStudentPreferences: (patch: Partial<StudentPreferences>) => void;
  setDailyGoalMinutes: (minutes: number) => void;
  setDailyGoalSubjects: (count: number) => void;
  toggleSelectedSubject: (label: string) => void;
  setSelectedSubjects: (subjects: string[]) => void;
  addCustomSubject: (label: string) => void;
  removeCustomSubject: (label: string) => void;
  switchActiveFlightSubject: (targetIndex: number) => void;
  addSubjectToActiveFlight: (label: string, switchToIt?: boolean) => void;
  recordActiveSubjectElapsed: (subjectLabel: string, secondsDelta: number) => void;
  claimDailyQuestLocal: (questId: string, xpReward: number) => void;
  setActiveFlight: (flight: ActiveFlight | null) => void;
  setLastLandingSummary: (summary: LandingSummary | null) => void;
  upsertTransitFlight: (transit: TransitFlightLocal) => void;
  removeTransitFlight: (sessionId: string) => void;
  hydrateUserData: (userId: string) => Promise<void>;
  syncOfflineQueue: () => Promise<number>;
  applyLocalFlightCompletion: (params: {
    country: Country;
    durationMinutes: number;
    distanceKm: number;
    isFinalLeg: boolean;
    studySubject?: string;
    subjectMinutes?: Record<string, number>;
    seatNumber?: string;
    roomCode?: string;
  }) => void;
  resetOnSignOut: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  isInitializing: true,
  isGuest: true,
  isDemoMode: !isSupabaseConfigured,
  session: null,
  suggestedGoogleName: null,
  profile: LocalStorage.getCachedProfile(),
  homeLocation: LocalStorage.getHomeLocation(),
  isOnline: true,
  pendingSyncCount: LocalStorage.getPendingFlightSyncs().length,

  stamps: LocalStorage.getCachedStamps(),
  flightHistory: [],
  transitFlights: LocalStorage.getTransitFlights(),

  blockerSettings: LocalStorage.getBlockerSettings(),
  studentPreferences: LocalStorage.getStudentPreferences(),
  claimedQuestIdsToday: [],

  dailyGoalSubjects: LocalStorage.getStudyPlan().dailyGoalSubjects,
  selectedSubjects: LocalStorage.getStudyPlan().selectedSubjects,
  customSubjects: LocalStorage.getStudyPlan().customSubjects,

  activeFlight: LocalStorage.getActiveFlight(),
  lastLandingSummary: null,
  pendingRoomCodeFromLink: null,
  pendingReferralPassport: null,
  nativeAdModalVisible: false,

  setNativeAdModalVisible: (nativeAdModalVisible) =>
    set({ nativeAdModalVisible }),
  setPendingRoomCodeFromLink: (pendingRoomCodeFromLink) =>
    set({ pendingRoomCodeFromLink }),

  setPendingReferralPassport: (pendingReferralPassport) =>
    set({ pendingReferralPassport }),

  setInitializing: (isInitializing) => set({ isInitializing }),

  /**
   * Ensures the student enters the app immediately on launch with zero login wall.
   * Restores cached guest progress from MMKV or creates a fresh local pilot profile.
   */
  initializeGuestIfNeeded: () => {
    const state = get();
    if (state.session && state.profile) {
      set({ isGuest: false });
      return;
    }

    const cachedProfile = LocalStorage.getCachedProfile();
    const cachedHome = LocalStorage.getHomeLocation();
    const profile = cachedProfile ?? createInitialGuestProfile(cachedHome);
    LocalStorage.saveCachedProfile(profile);

    const homeLocation: HomeLocation = cachedHome ?? {
      lat: profile.home_lat,
      lng: profile.home_lng,
      city: profile.home_city || 'الرياض',
      updatedAt: Date.now(),
    };
    LocalStorage.saveHomeLocation(homeLocation);

    set({
      isGuest: true,
      isDemoMode: !isSupabaseConfigured,
      profile,
      homeLocation,
      stamps: LocalStorage.getCachedStamps(),
    });
  },

  /**
   * Connects Google OAuth on demand (e.g. after flight #1 or #2) and seamlessly
   * migrates all locally earned guest flights, minutes, and stamps to Supabase.
   */
  linkAccountWithGoogle: async () => {
    if (!isSupabaseConfigured) {
      return {
        success: false,
        message:
          'أضف مفاتيح Supabase و Google Web Client ID في ملف .env لتفعيل المزامنة السحابية. تقدمك محفوظ محلياً على جهازك.',
      };
    }

    const res = await signInWithGoogle();
    if (res.cancelled) {
      return { success: false, cancelled: true };
    }
    if (!res.session) {
      return { success: false, message: 'تعذر إتمام تسجيل الدخول.' };
    }

    const userId = res.session.user.id;
    const guestProfile = get().profile;
    const guestHome = get().homeLocation ?? {
      lat: guestProfile?.home_lat ?? 24.7136,
      lng: guestProfile?.home_lng ?? 46.6753,
      city: guestProfile?.home_city ?? 'الرياض',
      updatedAt: Date.now(),
    };

    set({
      session: res.session,
      isGuest: false,
      isDemoMode: false,
      suggestedGoogleName: res.googleName,
    });

    const existingCloudProfile = await fetchMyProfile(userId);
    if (!existingCloudProfile) {
      const displayName =
        res.googleName?.trim() ||
        (guestProfile?.full_name && guestProfile.full_name !== 'طيار ضيف'
          ? guestProfile.full_name
          : guestProfile?.username || 'طيار SkyDesk');

      const created = await createPassportProfile({
        userId,
        username: guestProfile?.username,
        fullName: displayName,
        avatarId: guestProfile?.avatar_id ?? 'pilot_01',
        location: guestHome,
        referredByPassport: get().pendingReferralPassport,
      });
      get().setProfile(created);
    } else {
      // Preserve locally claimed unique username if cloud row doesn't have one yet
      if (!existingCloudProfile.username && guestProfile?.username) {
        const claimRes = await claimUniqueUsername({
          username: guestProfile.username,
          currentUserId: userId,
        });
        if (claimRes.success && claimRes.username) {
          existingCloudProfile.username = claimRes.username;
        }
      }
      get().setProfile(existingCloudProfile);
    }

    // Flush any flights completed while in Guest mode to Supabase!
    await get().syncOfflineQueue();
    await get().hydrateUserData(userId);
    return { success: true };
  },

  setSession: (session, suggestedGoogleName) =>
    set((state) => ({
      session,
      isGuest: !session,
      isDemoMode: !isSupabaseConfigured || !session,
      suggestedGoogleName:
        suggestedGoogleName !== undefined
          ? suggestedGoogleName
          : state.suggestedGoogleName,
    })),

  setProfile: (profile) => {
    LocalStorage.saveCachedProfile(profile);
    if (profile && (profile.home_lat !== 0 || profile.home_lng !== 0)) {
      const loc: HomeLocation = {
        lat: profile.home_lat,
        lng: profile.home_lng,
        city: profile.home_city || 'مدينتك الحالية',
        updatedAt: Date.now(),
      };
      LocalStorage.saveHomeLocation(loc);
      set({ profile, homeLocation: loc });
    } else {
      set({ profile });
    }
  },

  claimAndSaveUsername: async (rawUsername, displayName) => {
    const state = get();
    const currentProfile =
      state.profile ?? createInitialGuestProfile(state.homeLocation);
    const cleanedDisplay = displayName?.trim();

    const result = await claimUniqueUsername({
      username: rawUsername,
      fullName: cleanedDisplay,
      currentUserId: state.session?.user.id ?? currentProfile.id,
    });

    if (!result.success || !result.username) {
      return result;
    }

    const nextFullName =
      cleanedDisplay && cleanedDisplay.length >= 2
        ? cleanedDisplay
        : currentProfile.full_name && currentProfile.full_name !== 'طيار ضيف'
        ? currentProfile.full_name
        : result.username;

    const updated: Profile = {
      ...currentProfile,
      username: result.username,
      full_name: nextFullName,
    };
    LocalStorage.saveCachedProfile(updated);
    set({ profile: updated });
    return result;
  },

  updateProfileIdentity: async ({ fullName, avatarId }) => {
    const { profile, session } = get();
    if (!profile) return;
    const updated: Profile = {
      ...profile,
      full_name: fullName?.trim() || profile.full_name,
      avatar_id: avatarId || profile.avatar_id,
    };
    LocalStorage.saveCachedProfile(updated);
    set({ profile: updated });

    if (session?.user.id && isSupabaseConfigured) {
      try {
        await supabase
          .from('profiles')
          .update({
            full_name: updated.full_name,
            avatar_id: updated.avatar_id,
          })
          .eq('id', session.user.id);
      } catch {}
    }
  },

  setHomeLocation: (homeLocation) => {
    LocalStorage.saveHomeLocation(homeLocation);
    const { profile, session } = get();
    if (profile) {
      const updatedProfile: Profile = {
        ...profile,
        home_lat: homeLocation.lat,
        home_lng: homeLocation.lng,
        home_city: homeLocation.city,
      };
      LocalStorage.saveCachedProfile(updatedProfile);
      set({ homeLocation, profile: updatedProfile });
      if (session?.user.id && isSupabaseConfigured) {
        void updateProfileLocation(session.user.id, homeLocation);
      }
    } else {
      set({ homeLocation });
    }
  },

  setIsOnline: (isOnline) => set({ isOnline }),

  setBlockerMode: (mode) => {
    const next: BlockerSettings = { ...get().blockerSettings, mode };
    LocalStorage.saveBlockerSettings(next);
    set({ blockerSettings: next });
  },

  setBlockerPackagesForMode: (mode, packages) => {
    const current = get().blockerSettings;
    const unique = Array.from(new Set(packages));
    const next: BlockerSettings =
      mode === 'WHITELIST'
        ? { ...current, mode, whitelistPackages: unique }
        : { ...current, mode, blacklistPackages: unique };
    LocalStorage.saveBlockerSettings(next);
    set({ blockerSettings: next });
  },

  updateActiveFlightBlockerRules: (mode, packages) => {
    const unique = Array.from(new Set(packages));
    const current = get().blockerSettings;
    const nextSettings: BlockerSettings =
      mode === 'WHITELIST'
        ? { ...current, mode, whitelistPackages: unique }
        : { ...current, mode, blacklistPackages: unique };
    LocalStorage.saveBlockerSettings(nextSettings);

    const active = get().activeFlight;
    if (active) {
      const nextFlight: ActiveFlight = {
        ...active,
        blockerMode: mode,
        blockerPackages: unique,
      };
      LocalStorage.saveActiveFlight(nextFlight);
      set({ blockerSettings: nextSettings, activeFlight: nextFlight });
    } else {
      set({ blockerSettings: nextSettings });
    }
  },

  toggleBlockerPackage: (packageName) => {
    const current = get().blockerSettings;
    const isWhitelist = current.mode === 'WHITELIST';
    const targetList = isWhitelist
      ? current.whitelistPackages
      : current.blacklistPackages;

    const exists = targetList.includes(packageName);
    const updatedList = exists
      ? targetList.filter((p) => p !== packageName)
      : [...targetList, packageName];

    const next: BlockerSettings = isWhitelist
      ? { ...current, whitelistPackages: updatedList }
      : { ...current, blacklistPackages: updatedList };

    LocalStorage.saveBlockerSettings(next);
    set({ blockerSettings: next });
  },

  updateStudentPreferences: (patch) => {
    const next: StudentPreferences = {
      ...get().studentPreferences,
      ...patch,
    };
    LocalStorage.saveStudentPreferences(next);
    set({ studentPreferences: next });
  },

  setDailyGoalMinutes: (minutes) => {
    const { profile } = get();
    if (!profile) return;
    const nextProfile: Profile = {
      ...profile,
      daily_goal_minutes: Math.max(15, Math.min(720, minutes)),
    };
    LocalStorage.saveCachedProfile(nextProfile);
    set({ profile: nextProfile });
  },

  setDailyGoalSubjects: (count) => {
    const clamped = Math.max(1, Math.min(8, Math.round(count)));
    const { selectedSubjects, customSubjects } = get();
    LocalStorage.saveStudyPlan({
      dailyGoalSubjects: clamped,
      selectedSubjects,
      customSubjects,
    });
    set({ dailyGoalSubjects: clamped });
  },

  toggleSelectedSubject: (label) => {
    const clean = label.trim();
    if (!clean) return;
    const { selectedSubjects, dailyGoalSubjects, customSubjects } = get();
    const exists = selectedSubjects.includes(clean);
    let nextSelected: string[];
    if (exists) {
      // Keep at least 1 subject selected so flights always have an active focus topic
      if (selectedSubjects.length <= 1) return;
      nextSelected = selectedSubjects.filter((s) => s !== clean);
    } else {
      nextSelected = [...selectedSubjects, clean];
    }
    const nextGoal = Math.max(dailyGoalSubjects, nextSelected.length);
    LocalStorage.saveStudyPlan({
      dailyGoalSubjects: nextGoal,
      selectedSubjects: nextSelected,
      customSubjects,
    });
    set({ selectedSubjects: nextSelected, dailyGoalSubjects: nextGoal });
  },

  setSelectedSubjects: (subjects) => {
    const cleanList = Array.from(
      new Set(subjects.map((s) => s.trim()).filter(Boolean))
    );
    const nextSelected = cleanList.length > 0 ? cleanList : ['دراسة عامة'];
    const { dailyGoalSubjects, customSubjects } = get();
    LocalStorage.saveStudyPlan({
      dailyGoalSubjects: Math.max(dailyGoalSubjects, nextSelected.length),
      selectedSubjects: nextSelected,
      customSubjects,
    });
    set({
      selectedSubjects: nextSelected,
      dailyGoalSubjects: Math.max(dailyGoalSubjects, nextSelected.length),
    });
  },

  addCustomSubject: (label) => {
    const clean = label.trim();
    if (!clean) return;
    const { customSubjects, selectedSubjects, dailyGoalSubjects } = get();
    const nextCustom = customSubjects.includes(clean)
      ? customSubjects
      : [...customSubjects, clean];
    const nextSelected = selectedSubjects.includes(clean)
      ? selectedSubjects
      : [...selectedSubjects, clean];
    const nextGoal = Math.max(dailyGoalSubjects, nextSelected.length);
    LocalStorage.saveStudyPlan({
      dailyGoalSubjects: nextGoal,
      selectedSubjects: nextSelected,
      customSubjects: nextCustom,
    });
    set({
      customSubjects: nextCustom,
      selectedSubjects: nextSelected,
      dailyGoalSubjects: nextGoal,
    });
  },

  removeCustomSubject: (label) => {
    const { customSubjects, selectedSubjects, dailyGoalSubjects } = get();
    const nextCustom = customSubjects.filter((s) => s !== label);
    let nextSelected = selectedSubjects.filter((s) => s !== label);
    if (nextSelected.length === 0) nextSelected = ['دراسة عامة'];
    LocalStorage.saveStudyPlan({
      dailyGoalSubjects,
      selectedSubjects: nextSelected,
      customSubjects: nextCustom,
    });
    set({ customSubjects: nextCustom, selectedSubjects: nextSelected });
  },

  switchActiveFlightSubject: (targetIndex) => {
    const active = get().activeFlight;
    if (!active) return;
    const subjects =
      active.studySubjects && active.studySubjects.length > 0
        ? active.studySubjects
        : [active.studySubject || 'دراسة عامة'];
    const safeIdx = Math.max(0, Math.min(subjects.length - 1, targetIndex));
    const nextFlight: ActiveFlight = {
      ...active,
      studySubjects: subjects,
      activeSubjectIndex: safeIdx,
      studySubject: subjects[safeIdx],
    };
    LocalStorage.saveActiveFlight(nextFlight);
    set({ activeFlight: nextFlight });
  },

  addSubjectToActiveFlight: (label, switchToIt = true) => {
    const clean = label.trim();
    if (!clean) return;
    const active = get().activeFlight;
    // Also persist as reusable custom subject if not in built-in list
    get().addCustomSubject(clean);
    if (!active) return;

    const currentList =
      active.studySubjects && active.studySubjects.length > 0
        ? active.studySubjects
        : [active.studySubject || 'دراسة عامة'];
    const existingIdx = currentList.indexOf(clean);
    const nextList = existingIdx >= 0 ? currentList : [...currentList, clean];
    const nextIdx = switchToIt
      ? existingIdx >= 0
        ? existingIdx
        : nextList.length - 1
      : active.activeSubjectIndex ?? 0;

    const nextFlight: ActiveFlight = {
      ...active,
      studySubjects: nextList,
      activeSubjectIndex: nextIdx,
      studySubject: nextList[nextIdx],
    };
    LocalStorage.saveActiveFlight(nextFlight);
    set({ activeFlight: nextFlight });
  },

  recordActiveSubjectElapsed: (subjectLabel, secondsDelta) => {
    const active = get().activeFlight;
    if (!active || secondsDelta <= 0) return;
    const prevMap = active.subjectSeconds ?? {};
    const nextMap = {
      ...prevMap,
      [subjectLabel]: (prevMap[subjectLabel] ?? 0) + secondsDelta,
    };
    const nextFlight: ActiveFlight = {
      ...active,
      subjectSeconds: nextMap,
    };
    LocalStorage.saveActiveFlight(nextFlight);
    set({ activeFlight: nextFlight });
  },

  claimDailyQuestLocal: (questId, xpReward) => {
    const { profile, claimedQuestIdsToday } = get();
    if (!profile || claimedQuestIdsToday.includes(questId)) return;
    const nextProfile: Profile = {
      ...profile,
      xp_points: profile.xp_points + xpReward,
    };
    LocalStorage.saveCachedProfile(nextProfile);
    set({
      profile: nextProfile,
      claimedQuestIdsToday: [...claimedQuestIdsToday, questId],
    });
  },

  setActiveFlight: (activeFlight) => {
    LocalStorage.saveActiveFlight(activeFlight);
    set({ activeFlight });
  },

  setLastLandingSummary: (lastLandingSummary) => set({ lastLandingSummary }),

  upsertTransitFlight: (transit) => {
    const existing = get().transitFlights.filter(
      (t) => t.sessionId !== transit.sessionId
    );
    const next = [transit, ...existing];
    LocalStorage.saveTransitFlights(next);
    set({ transitFlights: next });
  },

  removeTransitFlight: (sessionId) => {
    const next = get().transitFlights.filter((t) => t.sessionId !== sessionId);
    LocalStorage.saveTransitFlights(next);
    set({ transitFlights: next });
  },

  hydrateUserData: async (userId) => {
    try {
      let [profile, stamps, history] = await Promise.all([
        fetchMyProfile(userId),
        fetchMyStamps(userId),
        fetchMyFlightHistory(userId),
      ]);

      // On Web OAuth redirects (e.g. /admin or /app/), first-time Google logins
      // arrive directly with a valid session before a cloud profile row exists.
      if (!profile) {
        const currentSession = get().session;
        const guestProfile = get().profile;
        const guestHome = get().homeLocation ?? {
          lat: guestProfile?.home_lat ?? 24.7136,
          lng: guestProfile?.home_lng ?? 46.6753,
          city: guestProfile?.home_city ?? 'الرياض',
          updatedAt: Date.now(),
        };
        const meta = currentSession?.user.user_metadata as
          | { full_name?: string; name?: string }
          | undefined;
        const displayName =
          meta?.full_name?.trim() ||
          meta?.name?.trim() ||
          (guestProfile?.full_name && guestProfile.full_name !== 'طيار ضيف'
            ? guestProfile.full_name
            : guestProfile?.username || 'طيار SkyDesk');

        try {
          profile = await createPassportProfile({
            userId,
            username: guestProfile?.username,
            fullName: displayName,
            avatarId: guestProfile?.avatar_id ?? 'pilot_01',
            location: guestHome,
            referredByPassport: get().pendingReferralPassport,
          });
        } catch {
          profile = await fetchMyProfile(userId);
        }
      }

      if (profile) {
        get().setProfile(profile);
      }
      set({
        isGuest: !profile,
        stamps,
        flightHistory: history,
        pendingSyncCount: LocalStorage.getPendingFlightSyncs().length,
      });
    } catch {
      set({
        profile: LocalStorage.getCachedProfile(),
        stamps: LocalStorage.getCachedStamps(),
        pendingSyncCount: LocalStorage.getPendingFlightSyncs().length,
      });
    }
  },

  syncOfflineQueue: async () => {
    if (!get().session?.user.id || !isSupabaseConfigured) return 0;
    const synced = await flushPendingFlightSyncs();
    const remaining = LocalStorage.getPendingFlightSyncs().length;
    set({ pendingSyncCount: remaining });
    const uid = get().session?.user.id;
    if (synced > 0 && uid) {
      await get().hydrateUserData(uid);
    }
    return synced;
  },

  applyLocalFlightCompletion: ({
    country,
    durationMinutes,
    distanceKm,
    isFinalLeg,
    studySubject = 'دراسة عامة',
    subjectMinutes,
    seatNumber = '1A',
    roomCode = null,
  }) => {
    const { profile, stamps, flightHistory, isGuest } = get();
    if (!profile) return;

    const xpEarned = durationMinutes * 10 + (isFinalLeg ? 150 : 40);
    const today = new Date().toISOString().slice(0, 10);
    const nextProfile: Profile = {
      ...profile,
      daily_minutes: profile.daily_minutes + durationMinutes,
      last_daily_reset: today,
      weekly_minutes: profile.weekly_minutes + durationMinutes,
      total_minutes: profile.total_minutes + durationMinutes,
      total_flights: profile.total_flights + (isFinalLeg ? 1 : 0),
      total_km: profile.total_km + distanceKm,
      xp_points: profile.xp_points + xpEarned,
      current_streak: Math.max(1, profile.current_streak),
      last_study_date: today,
    };
    LocalStorage.saveCachedProfile(nextProfile);

    let nextStamps = stamps;
    if (isFinalLeg) {
      const localStamp: Stamp = {
        id: `local-stamp-${Date.now()}`,
        user_id: profile.id,
        country_code: country.code,
        country_name: country.nameAr,
        duration_minutes: durationMinutes,
        distance_km: distanceKm,
        passport_edition: profile.passport_edition,
        earned_at: new Date().toISOString(),
      };
      nextStamps = [...stamps, localStamp];
      LocalStorage.saveCachedStamps(nextStamps);
    }

    const localHistoryEntry: FlightSession = {
      id: `local-flight-${Date.now()}`,
      user_id: profile.id,
      country_code: country.code,
      country_name: country.nameAr,
      total_minutes: durationMinutes,
      completed_minutes: durationMinutes,
      distance_km: distanceKm,
      status: isFinalLeg ? 'completed' : 'paused_transit',
      room_code: roomCode,
      seat_number: seatNumber,
      study_subject: studySubject,
      subject_minutes: subjectMinutes,
      total_legs: 1,
      completed_legs: 1,
      reward_claimed: false,
      created_at: new Date().toISOString(),
      completed_at: isFinalLeg ? new Date().toISOString() : null,
    };

    // If still Guest, queue this completion so connecting Google later migrates it seamlessly
    if (isGuest) {
      const pending: PendingFlightSync = {
        localId: `guest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sessionId: null,
        countryCode: country.code,
        countryName: country.nameAr,
        totalMinutes: durationMinutes,
        legMinutes: durationMinutes,
        distanceKm,
        totalLegs: 1,
        isFinalLeg,
        roomCode,
        completedAt: Date.now(),
      };
      LocalStorage.enqueuePendingFlightSync(pending);
    }

    set({
      profile: nextProfile,
      stamps: nextStamps,
      flightHistory: [localHistoryEntry, ...flightHistory],
      pendingSyncCount: LocalStorage.getPendingFlightSyncs().length,
    });
  },

  resetOnSignOut: () => {
    const freshGuest = createInitialGuestProfile(get().homeLocation);
    LocalStorage.saveCachedProfile(freshGuest);
    LocalStorage.saveCachedStamps([]);
    LocalStorage.saveActiveFlight(null);
    set({
      isGuest: true,
      isDemoMode: !isSupabaseConfigured,
      session: null,
      profile: freshGuest,
      stamps: [],
      flightHistory: [],
      activeFlight: null,
      lastLandingSummary: null,
      suggestedGoogleName: null,
    });
  },
}));
