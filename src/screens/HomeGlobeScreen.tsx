import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Armchair,
  Bell,
  ChevronLeft,
  CloudOff,
  Download,
  Edit3,
  ExternalLink,
  HelpCircle,
  LayoutGrid,
  MapPin,
  MoreVertical,
  PlaneTakeoff,
  Play,
  RefreshCw,
  Route,
  Search,
  Settings,
  Share2,
  Shield,
  Shuffle,
  Square,
  Target,
  Users,
  X,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  blurActiveElementWeb,
  BREAK_PRESETS,
  COLORS,
  FONTS,
  ltrIsolate,
  TEXT_ALIGN_START,
} from '../theme/theme';
import { COUNTRIES, findCountryByCode } from '../data/countries';
import { AvatarBadge } from '../data/avatars';
import { Globe3D } from '../components/Globe3D';
import { GlassCard } from '../components/GlassCard';
import { AdBanner } from '../components/AdBanner';
import { SponsoredAdSlot } from '../components/SponsoredAdSlot';
import {
  AircraftSeatMap,
  getSeatMetadata,
  pickFirstAvailableSeat,
} from '../components/AircraftSeatMap';
import { InviteAppButton } from '../components/InviteAppButton';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { StudySubjectPlanner } from '../components/StudySubjectPlanner';
import { useResponsive } from '../hooks/useResponsive';
import {
  buildFlightSegments,
  buildTransitLegDurations,
  calculateFlightMinutes,
  calculateHaversineKm,
  formatMinutesArabic,
  generateCoPilotRoomCode,
  getRecommendedTransitLegs,
  getTotalSegmentsDurationSeconds,
  TRANSIT_THRESHOLD_MINUTES,
} from '../utils/flightMath';
import { useAppStore } from '../store/useAppStore';
import { detectCurrentHomeLocation } from '../services/locationService';
import {
  createCoPilotRoom,
  createFlightSessionOnServer,
  fetchAircraftManifest,
  fetchPublicStudyRooms,
} from '../services/flightService';
import {
  parseIncomingSkyDeskUrl,
  shareFlightRoomLink,
} from '../services/shareService';
import {
  scheduleInFlightMilestones,
  scheduleUpcomingFlightReminder,
} from '../services/notificationService';
import {
  computeCompassDirectionAr,
  openRouteInGoogleMaps,
} from '../services/mapsService';
import {
  findBestCountryForDuration,
  QUICK_DURATION_PRESETS,
  STUDY_SUBJECT_PRESETS,
} from '../utils/gamification';
import { AppBlockerBridge } from '../native/AppBlockerBridge';
import {
  detectWebPlatformOS,
  isRunningStandalonePwa,
  subscribePwaInstallAvailability,
  triggerPwaInstall,
} from '../utils/webFocusShield';
import type {
  ActiveFlight,
  AircraftManifest,
  BreakPresetId,
  Country,
  PublicStudyRoom,
  TransitFlightLocal,
} from '../types';
import type { RootStackParamList } from '../navigation/AppNavigator';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

const AIRCRAFT_FLEET = ['A350-900', 'B787-9', 'A321neo'] as const;

function formatYptClockHms(totalMinutes: number): string {
  const safeMins = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(safeMins / 60);
  const mins = safeMins % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${hrs}:${pad(mins)}:00`;
}

function getArabicShortDateHeader(): string {
  const now = new Date();
  const weekdays = [
    'الأحد',
    'الإثنين',
    'الثلاثاء',
    'الأربعاء',
    'الخميس',
    'الجمعة',
    'السبت',
  ];
  const day = weekdays[now.getDay()] ?? 'اليوم';
  return `${day}، ${now.getMonth() + 1}/${now.getDate()}`;
}

export const HomeGlobeScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { useSplitCockpit, globeHeight, horizontalPadding } = useResponsive();
  const [isGlobeDragging, setIsGlobeDragging] = useState(false);

  const profile = useAppStore((s) => s.profile);
  const isGuest = useAppStore((s) => s.isGuest);
  const homeLocation = useAppStore((s) => s.homeLocation);
  const blockerSettings = useAppStore((s) => s.blockerSettings);
  const studentPreferences = useAppStore((s) => s.studentPreferences);
  const transitFlights = useAppStore((s) => s.transitFlights);
  const selectedSubjects = useAppStore((s) => s.selectedSubjects);
  const pendingSyncCount = useAppStore((s) => s.pendingSyncCount);
  const pendingRoomCodeFromLink = useAppStore((s) => s.pendingRoomCodeFromLink);
  const setPendingRoomCodeFromLink = useAppStore((s) => s.setPendingRoomCodeFromLink);
  const toggleSelectedSubject = useAppStore((s) => s.toggleSelectedSubject);
  const setSelectedSubjects = useAppStore((s) => s.setSelectedSubjects);
  const customSubjects = useAppStore((s) => s.customSubjects);
  const flightHistory = useAppStore((s) => s.flightHistory);
  const setHomeLocation = useAppStore((s) => s.setHomeLocation);
  const setActiveFlight = useAppStore((s) => s.setActiveFlight);
  const upsertTransitFlight = useAppStore((s) => s.upsertTransitFlight);

  const originLat = homeLocation?.lat ?? profile?.home_lat ?? 24.7136;
  const originLng = homeLocation?.lng ?? profile?.home_lng ?? 46.6753;
  const originCity = homeLocation?.city ?? profile?.home_city ?? 'الرياض';

  const [cockpitTab, setCockpitTab] = useState<'subjects' | 'boarding' | 'tools'>('subjects');
  const [editSubjectsExpanded, setEditSubjectsExpanded] = useState(false);
  const [clockTipVisible, setClockTipVisible] = useState(false);

  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const [selectedSeat, setSelectedSeat] = useState<string>('1A');
  const [roomVisibility, setRoomVisibility] = useState<'public' | 'private'>('public');
  const [seatModalVisible, setSeatModalVisible] = useState(false);
  const [breakPreset, setBreakPreset] = useState<BreakPresetId>('50_10');
  const [useTransit, setUseTransit] = useState(false);
  const [transitLegs, setTransitLegs] = useState(2);
  const [refreshingGps, setRefreshingGps] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [canInstallPwa, setCanInstallPwa] = useState(false);
  const [isStandalonePwa, setIsStandalonePwa] = useState(() => isRunningStandalonePwa());
  const [installModalVisible, setInstallModalVisible] = useState(false);
  const [installTab, setInstallTab] = useState<'desktop' | 'android' | 'ios'>(() =>
    detectWebPlatformOS()
  );

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    return subscribePwaInstallAvailability(setCanInstallPwa);
  }, []);

  const handleInstallPress = async () => {
    if (canInstallPwa && installTab !== 'ios') {
      const installed = await triggerPwaInstall();
      if (installed) {
        setIsStandalonePwa(true);
        return;
      }
    }
    blurActiveElementWeb();
    setInstallTab(detectWebPlatformOS());
    setInstallModalVisible(true);
  };

  // Search Modal
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Join / Inspect Shared Flight Room Modal + Public Study Rooms Radar
  const [flightLinkModalVisible, setFlightLinkModalVisible] = useState(false);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [joinedManifest, setJoinedManifest] = useState<AircraftManifest | null>(null);
  const [loadingManifest, setLoadingManifest] = useState(false);
  const [publicRooms, setPublicRooms] = useState<PublicStudyRoom[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  const loadPublicRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const list = await fetchPublicStudyRooms(16);
      setPublicRooms(list);
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    if (!flightLinkModalVisible || joinedManifest) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadPublicRooms();
    });
    return () => {
      active = false;
    };
  }, [flightLinkModalVisible, joinedManifest, loadPublicRooms]);

  const handleSelectCountry = useCallback(
    (country: Country, clearJoinedRoom = true) => {
      setSelectedCountry(country);
      if (clearJoinedRoom) {
        setJoinedManifest(null);
      }
      const dist = calculateHaversineKm(originLat, originLng, country.lat, country.lng);
      const mins = calculateFlightMinutes(dist);
      if (mins > TRANSIT_THRESHOLD_MINUTES) {
        setTransitLegs(getRecommendedTransitLegs(mins));
      } else {
        setUseTransit(false);
      }
    },
    [originLat, originLng]
  );

  // Computes total minutes studied per subject from local/cloud flight history
  const subjectTotalsMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const session of flightHistory) {
      if (session.status !== 'completed' && session.status !== 'paused_transit') {
        continue;
      }
      if (session.subject_minutes && Object.keys(session.subject_minutes).length > 0) {
        for (const [sub, mins] of Object.entries(session.subject_minutes)) {
          map[sub] = (map[sub] ?? 0) + Number(mins || 0);
        }
      } else if (session.study_subject) {
        map[session.study_subject] =
          (map[session.study_subject] ?? 0) + (session.completed_minutes || session.total_minutes || 0);
      }
    }
    return map;
  }, [flightHistory]);

  // Unified colorful YPT-style subject rows
  const yptSubjectRows = useMemo(() => {
    const fallbackPalette = ['#38BDF8', '#E56B6F', '#8B6CE8', '#45B69C', '#F4B942', '#EC4899'];
    const baseRows = STUDY_SUBJECT_PRESETS.slice(1, 5).map((preset) => ({
      label: preset.labelAr,
      color: preset.color,
      minutes: subjectTotalsMap[preset.labelAr] ?? 0,
    }));
    const customRows = customSubjects.map((lbl, idx) => ({
      label: lbl,
      color: fallbackPalette[idx % fallbackPalette.length],
      minutes: subjectTotalsMap[lbl] ?? 0,
    }));
    // Show custom subjects first + core subjects cleanly (4-6 rows matching clean screenshot)
    return [...customRows, ...baseRows].slice(0, 6);
  }, [customSubjects, subjectTotalsMap]);

  const handlePlaySubjectRow = (subjectLabel: string) => {
    if (!selectedSubjects.includes(subjectLabel)) {
      setSelectedSubjects([
        subjectLabel,
        ...selectedSubjects.filter((s) => s !== 'دراسة عامة'),
      ]);
    }
    if (!selectedCountry) {
      const quickCountry = findBestCountryForDuration(originLat, originLng, 45);
      handleSelectCountry(quickCountry);
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setCockpitTab('boarding');
  };

  const openSharedAircraftByCode = useCallback(
    async (rawInput: string) => {
      const parsed = parseIncomingSkyDeskUrl(rawInput);
      const code = (parsed.flightRoomCode ?? rawInput).trim().toUpperCase();
      if (code.length < 4) {
        Alert.alert('كود غير مكتمل', 'أدخل كود الرحلة أو الصق الرابط بالكامل.');
        return;
      }

      setLoadingManifest(true);
      try {
        const manifest = await fetchAircraftManifest(code);
        if (!manifest) {
          Alert.alert('الرحلة غير موجودة', 'تأكد من صحة الكود أو أن الرحلة ما زالت نشطة.');
          return;
        }

        const matched = findCountryByCode(manifest.country_code);
        if (matched) {
          handleSelectCountry(matched, false);
        }
        setBreakPreset(manifest.break_preset);
        setJoinedManifest(manifest);

        const occupied = manifest.passengers
          .map((p) => p.seat_number)
          .filter((s): s is string => Boolean(s));
        setSelectedSeat(pickFirstAvailableSeat(occupied));
        setFlightLinkModalVisible(true);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        Alert.alert('خطأ في الاتصال', 'تعذر تحميل بيانات الطائرة حالياً.');
      } finally {
        setLoadingManifest(false);
      }
    },
    [handleSelectCountry]
  );

  useEffect(() => {
    if (!pendingRoomCodeFromLink) return;
    const code = pendingRoomCodeFromLink;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setPendingRoomCodeFromLink(null);
      void openSharedAircraftByCode(code);
    });
    return () => {
      active = false;
    };
  }, [openSharedAircraftByCode, pendingRoomCodeFromLink, setPendingRoomCodeFromLink]);

  const flightMetrics = useMemo(() => {
    if (!selectedCountry) return null;
    const distanceKm =
      joinedManifest?.distance_km ??
      calculateHaversineKm(
        originLat,
        originLng,
        selectedCountry.lat,
        selectedCountry.lng
      );
    const totalMinutes =
      joinedManifest?.total_minutes ?? calculateFlightMinutes(distanceKm);
    const supportsTransit =
      !joinedManifest && totalMinutes > TRANSIT_THRESHOLD_MINUTES;
    const legs = supportsTransit && useTransit ? transitLegs : 1;
    const legDurations =
      legs > 1 ? buildTransitLegDurations(totalMinutes, legs) : [totalMinutes];
    const plannedSegments = buildFlightSegments(legDurations[0], breakPreset);
    const totalWithBreaksMinutes = Math.round(
      getTotalSegmentsDurationSeconds(plannedSegments) / 60
    );
    const breakMinutesTotal = Math.max(0, totalWithBreaksMinutes - legDurations[0]);
    const plannedAircraftName =
      joinedManifest?.aircraft_name ??
      AIRCRAFT_FLEET[
        distanceKm > 5000 ? 0 : distanceKm > 2000 ? 1 : 2
      ];

    return {
      distanceKm,
      totalMinutes,
      supportsTransit,
      legs,
      legDurations,
      currentLegMinutes: legDurations[0],
      breakMinutesTotal,
      plannedAircraftName,
    };
  }, [selectedCountry, originLat, originLng, useTransit, transitLegs, joinedManifest, breakPreset]);

  const handleRandomDestination = () => {
    const candidates = COUNTRIES.filter((c) => c.code !== selectedCountry?.code);
    const random = candidates[Math.floor(Math.random() * candidates.length)];
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    handleSelectCountry(random);
  };

  const handleRefreshLocation = async () => {
    setRefreshingGps(true);
    try {
      const updated = await detectCurrentHomeLocation();
      setHomeLocation(updated);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      Alert.alert(
        'تحديد الموقع',
        error instanceof Error ? error.message : 'تعذر قراءة موقعك حالياً.'
      );
    } finally {
      setRefreshingGps(false);
    }
  };

  const launchFlightExecution = async (params: {
    country: Country;
    distanceKm: number;
    totalFlightMinutes: number;
    currentLegMinutes: number;
    totalLegs: number;
    currentLegIndex: number;
    existingSessionId?: string;
    legDurations?: number[];
  }) => {
    if (!profile) return;

    if (Platform.OS === 'android' && AppBlockerBridge.isAvailable()) {
      const perms = await AppBlockerBridge.checkAllPermissions();
      if (!perms.usageStats || !perms.overlay) {
        Alert.alert(
          'تفعيل حظر التطبيقات',
          'لإقفال التطبيقات المشتتة أثناء الجلسة، يلزم تفعيل صلاحيتي الوصول للاستخدام والعرض فوق التطبيقات.',
          [
            {
              text: 'ضبط الصلاحيات',
              onPress: () => navigation.navigate('AppBlocker'),
            },
            {
              text: 'المتابعة بدون حظر',
              style: 'cancel',
              onPress: () => {
                void proceedTakeoff(params, false);
              },
            },
          ]
        );
        return;
      }
    }

    await proceedTakeoff(params, true);
  };

  const proceedTakeoff = async (
    params: {
      country: Country;
      distanceKm: number;
      totalFlightMinutes: number;
      currentLegMinutes: number;
      totalLegs: number;
      currentLegIndex: number;
      existingSessionId?: string;
      legDurations?: number[];
    },
    enableNativeBlocker: boolean
  ) => {
    if (!profile) return;
    setLaunching(true);
    try {
      const aircraftName =
        joinedManifest?.aircraft_name ??
        AIRCRAFT_FLEET[
          params.distanceKm > 5000 ? 0 : params.distanceKm > 2000 ? 1 : 2
        ];

      // Auto-create shareable flight room (cloud if signed in, local room code if guest/offline)
      let roomCode = joinedManifest?.room_code ?? null;
      if (!roomCode) {
        if (!isGuest) {
          try {
            const createdRoom = await createCoPilotRoom({
              hostUserId: profile.id,
              originCity,
              country: params.country,
              totalMinutes: params.currentLegMinutes,
              distanceKm: params.distanceKm,
              breakPreset,
              aircraftName,
              studySubject:
                selectedSubjects.length > 0
                  ? selectedSubjects.join(' · ')
                  : 'دراسة عامة',
              isPublicListing: roomVisibility === 'public',
            });
            roomCode = createdRoom.room_code;
          } catch {
            roomCode = generateCoPilotRoomCode();
          }
        } else {
          roomCode = generateCoPilotRoomCode();
        }
      }

      let sessionId = params.existingSessionId ?? `local-${Date.now()}`;
      if (!params.existingSessionId && !isGuest) {
        try {
          sessionId = await createFlightSessionOnServer({
            userId: profile.id,
            country: params.country,
            totalMinutes: params.totalFlightMinutes,
            distanceKm: params.distanceKm,
            totalLegs: params.totalLegs,
            roomCode,
            seatNumber: selectedSeat,
            studySubject:
              selectedSubjects.length > 0
                ? selectedSubjects.join(' · ')
                : 'دراسة عامة',
          });
        } catch (err) {
          if (err instanceof Error && err.message.includes('SEAT_TAKEN')) {
            Alert.alert(
              'المقعد محجوز',
              'حجز مسافر آخر هذا المقعد للتو، اختر مقعداً فارغاً آخر.'
            );
            if (joinedManifest) {
              void openSharedAircraftByCode(joinedManifest.room_code);
            }
            return;
          }
          sessionId = `local-${Date.now()}`;
        }
      }

      if (params.totalLegs > 1 && !params.existingSessionId) {
        const transitRecord: TransitFlightLocal = {
          sessionId,
          country: params.country,
          distanceKm: params.distanceKm,
          totalMinutes: params.totalFlightMinutes,
          completedMinutes: 0,
          totalLegs: params.totalLegs,
          completedLegs: 0,
          legDurations:
            params.legDurations ??
            buildTransitLegDurations(params.totalFlightMinutes, params.totalLegs),
          createdAt: Date.now(),
        };
        upsertTransitFlight(transitRecord);
      }

      const segments = buildFlightSegments(params.currentLegMinutes, breakPreset);
      const totalSeconds = getTotalSegmentsDurationSeconds(segments);
      const startedAt = Date.now();
      const flightEndTimestamp = startedAt + totalSeconds * 1000;

      const selectedPackages =
        blockerSettings.mode === 'WHITELIST'
          ? blockerSettings.whitelistPackages
          : blockerSettings.blacklistPackages;

      const shouldRunForegroundService =
        Platform.OS === 'android' &&
        AppBlockerBridge.isAvailable() &&
        (enableNativeBlocker || studentPreferences.persistentCountdownNotification);

      if (shouldRunForegroundService) {
        await AppBlockerBridge.startBlocking({
          mode: blockerSettings.mode,
          packages: selectedPackages,
          destinationName: params.country.nameAr,
          originCity,
          distanceKm: params.distanceKm,
          seatNumber: selectedSeat,
          blockingEnabled: enableNativeBlocker,
          flightStartTimestamp: startedAt,
          flightEndTimestamp,
          sessionId,
        });
      }

      void scheduleInFlightMilestones({
        destinationName: params.country.nameAr,
        seatNumber: selectedSeat,
        flightEndTimestamp,
        preferences: studentPreferences,
      });

      const normalizedSubjects =
        selectedSubjects.length > 0 ? selectedSubjects : ['دراسة عامة'];

      const activeFlight: ActiveFlight = {
        sessionId,
        country: params.country,
        originLat,
        originLng,
        originCity,
        distanceKm: params.distanceKm,
        totalFlightMinutes: params.totalFlightMinutes,
        currentLegMinutes: params.currentLegMinutes,
        totalLegs: params.totalLegs,
        currentLegIndex: params.currentLegIndex,
        breakPreset,
        segments,
        startedAt,
        flightEndTimestamp,
        blockerMode: blockerSettings.mode,
        blockerPackages: selectedPackages,
        roomCode,
        seatNumber: selectedSeat,
        aircraftName,
        studySubject: normalizedSubjects[0],
        studySubjects: normalizedSubjects,
        activeSubjectIndex: 0,
        subjectSeconds: {},
        roomVisibility: joinedManifest ? 'public' : roomVisibility,
      };

      setActiveFlight(activeFlight);
      setFlightLinkModalVisible(false);
      setSeatModalVisible(false);
      setJoinedManifest(null);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      navigation.navigate('InFlight');
    } finally {
      setLaunching(false);
    }
  };

  const handleResumeTransit = (transit: TransitFlightLocal) => {
    const nextLegIdx = transit.completedLegs + 1;
    const legMins =
      transit.legDurations[transit.completedLegs] ??
      Math.max(30, transit.totalMinutes - transit.completedMinutes);

    void launchFlightExecution({
      country: transit.country,
      distanceKm: transit.distanceKm,
      totalFlightMinutes: transit.totalMinutes,
      currentLegMinutes: legMins,
      totalLegs: transit.totalLegs,
      currentLegIndex: nextLegIdx,
      existingSessionId: transit.sessionId,
      legDurations: transit.legDurations,
    });
  };

  const filteredCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) =>
        c.nameAr.includes(q) ||
        c.capitalAr.includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.iata.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const blockerCount =
    blockerSettings.mode === 'WHITELIST'
      ? blockerSettings.whitelistPackages.length
      : blockerSettings.blacklistPackages.length;

  const seatMeta = getSeatMetadata(selectedSeat);
  const dailyGoal = profile?.daily_goal_minutes ?? 120;
  const dailyMinutes = profile?.daily_minutes ?? 0;
  const heroClockMinutes = flightMetrics ? flightMetrics.currentLegMinutes : dailyMinutes;

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ResponsiveContainer>
          <ScrollView
            scrollEnabled={!isGlobeDragging}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* ================================================================= */}
            {/* TOP MATTE CHARCOAL BAND (#191B1F) — Header + Clock + Globe + Tabs */}
            {/* ================================================================= */}
            <View style={[styles.upperBand, { paddingHorizontal: horizontalPadding }]}>
              {/* Minimalist Header Matching YPT Reference */}
              <View style={styles.topBar}>
                <TouchableOpacity
                  activeOpacity={0.78}
                  onPress={handleRefreshLocation}
                  style={styles.dDayPill}
                >
                  <MapPin color={COLORS.skyCyan} size={13} strokeWidth={2} />
                  <Text style={styles.dDayText} numberOfLines={1}>
                    {useSplitCockpit && profile?.username
                      ? `${ltrIsolate(`@${profile.username}`)} · ${originCity}`
                      : profile?.username
                      ? ltrIsolate(`@${profile.username}`)
                      : originCity}
                  </Text>
                  <RefreshCw
                    color={COLORS.textMuted}
                    size={11}
                    style={refreshingGps ? { opacity: 0.35 } : undefined}
                  />
                </TouchableOpacity>

                <Text style={styles.dateCenterText} numberOfLines={1}>
                  {getArabicShortDateHeader()}
                </Text>

                <View style={styles.topActions}>
                  {pendingSyncCount > 0 && !isGuest && (
                    <View style={styles.miniActionBtn}>
                      <CloudOff color={COLORS.amber} size={14} />
                    </View>
                  )}

                  {Platform.OS === 'web' && !isStandalonePwa && (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => void handleInstallPress()}
                      accessibilityLabel="تنزيل وتثبيت SkyDesk على جهازك"
                      style={
                        useSplitCockpit ? styles.pwaInstallBtn : styles.miniActionBtn
                      }
                    >
                      <Download
                        color={useSplitCockpit ? COLORS.ctaText : COLORS.textPrimary}
                        size={15}
                        strokeWidth={2}
                      />
                      {useSplitCockpit && (
                        <Text style={styles.pwaInstallText}>تثبيت</Text>
                      )}
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => {
                      blurActiveElementWeb();
                      setSearchVisible(true);
                    }}
                    accessibilityLabel="بحث وجهة"
                    style={styles.miniActionBtn}
                  >
                    <Search color={COLORS.textPrimary} size={17} strokeWidth={1.8} />
                  </TouchableOpacity>

                  <InviteAppButton variant="icon" />

                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => navigation.navigate('Settings')}
                    accessibilityLabel="الإعدادات والأدوات"
                    style={styles.gridMenuBtn}
                  >
                    <LayoutGrid color={COLORS.textPrimary} size={19} strokeWidth={1.8} />
                    <View style={styles.gridRedDot} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Hero Centered Tabular Clock + Help Badge (YPT Signature) */}
              <View style={styles.heroClockWrap}>
                <View style={styles.heroClockLine}>
                  <Text style={styles.heroClockText}>
                    {ltrIsolate(formatYptClockHms(heroClockMinutes))}
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => setClockTipVisible((v) => !v)}
                    accessibilityLabel="تفاصيل المؤقت"
                    style={styles.helpCircleBtn}
                  >
                    <HelpCircle color={COLORS.textMuted} size={17} strokeWidth={1.8} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.heroSubReadout}>
                  {selectedCountry && flightMetrics
                    ? `رحلة ${originCity} ← ${selectedCountry.nameAr} (${flightMetrics.distanceKm.toLocaleString('en-US')} كم) · اليوم ${dailyMinutes} د`
                    : `اليوم ${dailyMinutes} د من أصل ${dailyGoal} د · اختر دولة أو اضغط ▶`}
                </Text>

                {clockTipVisible && (
                  <Text style={styles.clockTipText}>
                    اختر أي دولة على الكوكب ليُحسب وقت الطيران تلقائياً، أو اضغط على زر التشغيل الملون بجانب أي مادة بالأسفل.
                  </Text>
                )}
              </View>

              {/* Optional Admin Top Ad Slot from Supabase */}
              <SponsoredAdSlot placement="home_top" />

              {/* Ongoing Transit Banner */}
              {transitFlights.length > 0 && (
                <GlassCard style={styles.transitCard}>
                  <View style={styles.transitRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.transitLabel}>رحلة ترانزيت قيد الاستكمال</Text>
                      <Text style={styles.transitTitle}>
                        {transitFlights[0].country.nameAr} · المحطة{' '}
                        {transitFlights[0].completedLegs + 1} من{' '}
                        {transitFlights[0].totalLegs}
                      </Text>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => handleResumeTransit(transitFlights[0])}
                      style={styles.transitBtn}
                    >
                      <Text style={styles.transitBtnText}>استئناف</Text>
                    </TouchableOpacity>
                  </View>
                </GlassCard>
              )}

              {/* Interactive 3D Globe + Route Controls */}
              <View
                style={useSplitCockpit ? styles.splitCockpit : styles.stackCockpit}
              >
                <View
                  style={[
                    styles.globePane,
                    useSplitCockpit && styles.splitLeftPane,
                  ]}
                >
                  <View style={styles.globeStage}>
                    <Globe3D
                      originLat={originLat}
                      originLng={originLng}
                      originCity={originCity}
                      selectedCountry={selectedCountry}
                      onSelectCountry={(c) => handleSelectCountry(c)}
                      onInteractionChange={setIsGlobeDragging}
                      height={useSplitCockpit ? globeHeight : Math.min(globeHeight, 290)}
                    />

                    {!selectedCountry && (
                      <View style={styles.globeHint} pointerEvents="none">
                        <Text style={styles.globeHintText}>
                          حرّك الكوكب والمس أي دولة للسفر إليها
                        </Text>
                      </View>
                    )}

                    <View style={styles.globeFooterBar}>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={handleRandomDestination}
                        style={styles.globeActionChip}
                      >
                        <Shuffle
                          color={COLORS.textPrimary}
                          size={14}
                          strokeWidth={1.8}
                        />
                        <Text style={styles.globeActionText}>وجهة عشوائية</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => {
                          blurActiveElementWeb();
                          setFlightLinkModalVisible(true);
                        }}
                        style={styles.globeActionChip}
                      >
                        <Users
                          color={COLORS.textPrimary}
                          size={14}
                          strokeWidth={1.8}
                        />
                        <Text style={styles.globeActionText}>
                          {joinedManifest
                            ? `غرفة ${joinedManifest.room_code}`
                            : 'غرف الدراسة المشتركة'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Quick Study Duration Presets */}
                  <View style={styles.quickRow}>
                    <Text style={styles.quickLabel}>المدة</Text>
                    <View style={styles.quickPills}>
                      {QUICK_DURATION_PRESETS.map((preset) => (
                        <TouchableOpacity
                          key={preset.minutes}
                          activeOpacity={0.78}
                          onPress={() => {
                            const matched = findBestCountryForDuration(
                              originLat,
                              originLng,
                              preset.minutes,
                              selectedCountry?.code
                            );
                            void Haptics.selectionAsync();
                            handleSelectCountry(matched);
                          }}
                          style={styles.quickPill}
                        >
                          <Text style={styles.quickPillText}>{preset.labelAr}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>

                {/* On Desktop/iPad Split Cockpit, show Ready-to-Fly Boarding Gate beside Globe */}
                {useSplitCockpit && (
                  <View style={styles.splitRightPane}>
                    {selectedCountry && flightMetrics ? (
                      <GlassCard strong style={styles.boardingCard}>
                        {/* Route Title */}
                        <View style={styles.routeHeader}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.routeKicker}>
                              {joinedManifest
                                ? `رحلة مشتركة · ${joinedManifest.room_code}`
                                : `${originCity} ← ${selectedCountry.capitalAr}`}
                            </Text>
                            <View style={styles.destRow}>
                              <Text style={styles.destHeadline}>
                                {selectedCountry.nameAr}
                              </Text>
                              <View style={styles.iataTag}>
                                <Text style={styles.iataText}>
                                  {selectedCountry.iata}
                                </Text>
                              </View>
                            </View>
                          </View>
                          <TouchableOpacity
                            onPress={() => {
                              setSelectedCountry(null);
                              setJoinedManifest(null);
                            }}
                            style={styles.closeBtn}
                          >
                            <X color={COLORS.textSecondary} size={17} />
                          </TouchableOpacity>
                        </View>

                        <View style={styles.metricsRow}>
                          <View style={styles.metricCell}>
                            <Text style={styles.metricLabel}>المسافة</Text>
                            <Text style={styles.metricValue}>
                              {flightMetrics.distanceKm.toLocaleString('en-US')} كم
                            </Text>
                          </View>
                          <View style={styles.metricDivider} />
                          <View style={styles.metricCell}>
                            <Text style={styles.metricLabel}>مدة الدراسة</Text>
                            <Text style={styles.metricValue}>
                              {formatMinutesArabic(flightMetrics.currentLegMinutes)}
                            </Text>
                            {flightMetrics.breakMinutesTotal > 0 && (
                              <Text style={styles.metricSubNote}>
                                + {flightMetrics.breakMinutesTotal} د استراحة
                              </Text>
                            )}
                          </View>
                        </View>

                        {/* Seat + Blocker + Maps Quick Rows */}
                        <View style={styles.groupedRows}>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => {
                              blurActiveElementWeb();
                              void Haptics.selectionAsync();
                              setSeatModalVisible(true);
                            }}
                            style={styles.settingRow}
                          >
                            <View style={styles.settingRowLeft}>
                              <Armchair color={COLORS.textSecondary} size={17} strokeWidth={1.8} />
                              <Text style={styles.settingRowTitle}>المقعد</Text>
                            </View>
                            <View style={styles.settingRowRight}>
                              <Text style={styles.settingRowVal}>
                                {selectedSeat} · {seatMeta.positionAr}
                              </Text>
                              <ChevronLeft color={COLORS.textMuted} size={16} />
                            </View>
                          </TouchableOpacity>

                          <View style={styles.rowSeparator} />

                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => navigation.navigate('AppBlocker')}
                            style={styles.settingRow}
                          >
                            <View style={styles.settingRowLeft}>
                              <Shield color={COLORS.textSecondary} size={17} strokeWidth={1.8} />
                              <Text style={styles.settingRowTitle}>
                                {Platform.OS === 'web'
                                  ? 'درع التركيز للكمبيوتر'
                                  : 'حظر التطبيقات'}
                              </Text>
                            </View>
                            <View style={styles.settingRowRight}>
                              <Text style={styles.settingRowVal}>
                                {Platform.OS === 'web'
                                  ? 'نشط · المتصفح'
                                  : blockerSettings.mode === 'WHITELIST'
                                  ? `المسموح فقط (${blockerCount})`
                                  : `حظر المشتتات (${blockerCount})`}
                              </Text>
                              <ChevronLeft color={COLORS.textMuted} size={16} />
                            </View>
                          </TouchableOpacity>

                          {studentPreferences.googleMapsEnabled && (
                            <>
                              <View style={styles.rowSeparator} />
                              <View style={styles.settingRow}>
                                <TouchableOpacity
                                  activeOpacity={0.75}
                                  onPress={() =>
                                    void openRouteInGoogleMaps(
                                      originLat,
                                      originLng,
                                      selectedCountry.lat,
                                      selectedCountry.lng
                                    )
                                  }
                                  style={styles.settingRowLeft}
                                >
                                  <ExternalLink color={COLORS.textSecondary} size={16} strokeWidth={1.8} />
                                  <Text style={styles.settingRowTitle} numberOfLines={1}>
                                    خريطة {ltrIsolate('Google Maps')} ·{' '}
                                    {computeCompassDirectionAr(
                                      originLat,
                                      originLng,
                                      selectedCountry.lat,
                                      selectedCountry.lng
                                    )}
                                  </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  activeOpacity={0.75}
                                  onPress={() => {
                                    void scheduleUpcomingFlightReminder({
                                      countryName: selectedCountry.nameAr,
                                      hoursFromNow: 2,
                                    })
                                      .then(() =>
                                        Alert.alert(
                                          'تم جدولة التذكير',
                                          `سيصلك تنبيه قبل رحلتك إلى ${selectedCountry.nameAr} بعد ساعتين.`
                                        )
                                      )
                                      .catch(() => {});
                                  }}
                                  style={styles.remindIconBtn}
                                >
                                  <Bell color={COLORS.textSecondary} size={13} strokeWidth={1.8} />
                                  <Text style={styles.remindBtnText}>تذكير</Text>
                                </TouchableOpacity>
                              </View>
                            </>
                          )}
                        </View>

                        <TouchableOpacity
                          activeOpacity={0.88}
                          disabled={launching}
                          onPress={() =>
                            launchFlightExecution({
                              country: selectedCountry,
                              distanceKm: flightMetrics.distanceKm,
                              totalFlightMinutes: flightMetrics.totalMinutes,
                              currentLegMinutes: flightMetrics.currentLegMinutes,
                              totalLegs: flightMetrics.legs,
                              currentLegIndex: 1,
                              legDurations: flightMetrics.legDurations,
                            })
                          }
                          style={styles.primaryCta}
                        >
                          {launching ? (
                            <ActivityIndicator color={COLORS.ctaText} />
                          ) : (
                            <>
                              <PlaneTakeoff color={COLORS.ctaText} size={19} strokeWidth={2} />
                              <Text style={styles.primaryCtaText}>
                                ابدأ الرحلة إلى {selectedCountry.nameAr}
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                      </GlassCard>
                    ) : (
                      <GlassCard style={styles.idleCard}>
                        <Text style={styles.idleTitle}>اختر وجهة أو اضغط ▶ على مادة</Text>
                        <Text style={styles.idleDesc}>
                          حرّك الكوكب والمس أي دولة، أو اختر مدة دراستك، أو اضغط على زر التشغيل الملون بجانب مادتك بالأسفل للإقلاع فوراً.
                        </Text>
                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() => navigation.navigate('AppBlocker')}
                          style={styles.idleBlockerRow}
                        >
                          <View style={styles.settingRowLeft}>
                            <Shield color={COLORS.textSecondary} size={16} strokeWidth={1.8} />
                            <Text style={styles.settingRowTitle}>
                              {Platform.OS === 'web'
                                ? 'درع التركيز للكمبيوتر والمتصفح'
                                : 'إعدادات حظر التطبيقات'}
                            </Text>
                          </View>
                          <View style={styles.settingRowRight}>
                            <Text style={styles.settingRowVal}>
                              {Platform.OS === 'web'
                                ? 'إشعارات وملء شاشة'
                                : `${blockerCount} تطبيق`}
                            </Text>
                            <ChevronLeft color={COLORS.textMuted} size={16} />
                          </View>
                        </TouchableOpacity>
                      </GlassCard>
                    )}
                  </View>
                )}
              </View>

              {/* YPT Horizontal Underline Tabs Divider Bar */}
              <View style={styles.underlineTabsRow}>
                {[
                  { id: 'subjects' as const, label: 'المواد والرحلة' },
                  {
                    id: 'boarding' as const,
                    label: selectedCountry ? `التذكرة · ${selectedCountry.nameAr}` : 'تذكرة الصعود',
                  },
                  { id: 'tools' as const, label: 'الأدوات والحظر' },
                ].map((tab) => {
                  const active = cockpitTab === tab.id;
                  return (
                    <TouchableOpacity
                      key={tab.id}
                      activeOpacity={0.8}
                      onPress={() => setCockpitTab(tab.id)}
                      style={[
                        styles.underlineTabBtn,
                        active && styles.underlineTabBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.underlineTabText,
                          active && styles.underlineTabTextActive,
                        ]}
                        numberOfLines={1}
                      >
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* ================================================================= */}
            {/* LOWER PURE DARK ZONE (#0E0F12) — YPT Subject Play Rows & Boarding */}
            {/* ================================================================= */}
            <View style={[styles.lowerBand, { paddingHorizontal: horizontalPadding }]}>
              {cockpitTab === 'subjects' && (
                <View style={styles.yptFeedWrap}>
                  {/* Compact Quick-Launch Banner if Country Selected on Mobile */}
                  {!useSplitCockpit && selectedCountry && flightMetrics && (
                    <View style={styles.compactLaunchStrip}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.compactLaunchTitle}>
                          {selectedCountry.nameAr} ({selectedCountry.iata}) ·{' '}
                          {formatMinutesArabic(flightMetrics.currentLegMinutes)}
                        </Text>
                        <Text style={styles.compactLaunchSub}>
                          مقعد {selectedSeat} · {selectedSubjects.join(' + ')}
                        </Text>
                      </View>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        disabled={launching}
                        onPress={() =>
                          launchFlightExecution({
                            country: selectedCountry,
                            distanceKm: flightMetrics.distanceKm,
                            totalFlightMinutes: flightMetrics.totalMinutes,
                            currentLegMinutes: flightMetrics.currentLegMinutes,
                            totalLegs: flightMetrics.legs,
                            currentLegIndex: 1,
                            legDurations: flightMetrics.legDurations,
                          })
                        }
                        style={styles.compactLaunchBtn}
                      >
                        {launching ? (
                          <ActivityIndicator size="small" color={COLORS.ctaText} />
                        ) : (
                          <>
                            <PlaneTakeoff color={COLORS.ctaText} size={15} strokeWidth={2.2} />
                            <Text style={styles.compactLaunchBtnText}>أقلع</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* YPT Signature Borderless Subject Play List */}
                  <View style={styles.subjectList}>
                    {yptSubjectRows.map((sub) => {
                      const isIncluded = selectedSubjects.includes(sub.label);
                      return (
                        <View key={sub.label} style={styles.yptSubjectRow}>
                          <TouchableOpacity
                            activeOpacity={0.82}
                            onPress={() => handlePlaySubjectRow(sub.label)}
                            accessibilityLabel={`بدء دراسة ${sub.label}`}
                            style={[
                              styles.playCircleBtn,
                              { backgroundColor: sub.color },
                            ]}
                          >
                            <Play
                              color="#0E0F12"
                              fill="#0E0F12"
                              size={15}
                              style={{ marginLeft: 1 }}
                            />
                          </TouchableOpacity>

                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => toggleSelectedSubject(sub.label)}
                            style={styles.yptSubjectLabelWrap}
                          >
                            <Text style={styles.yptSubjectName} numberOfLines={1}>
                              {sub.label}
                            </Text>
                            {isIncluded && (
                              <View style={styles.subjectActiveDot} />
                            )}
                          </TouchableOpacity>

                          <Text style={styles.yptSubjectClock}>
                            {ltrIsolate(formatYptClockHms(sub.minutes))}
                          </Text>

                          <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => toggleSelectedSubject(sub.label)}
                            accessibilityLabel={`خيارات ${sub.label}`}
                            style={styles.yptMoreBtn}
                          >
                            <MoreVertical color={COLORS.textMuted} size={17} />
                          </TouchableOpacity>
                        </View>
                      );
                    })}

                    {/* Challenge Row (Teal Target Icon) */}
                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => navigation.navigate('MainTabs', { screen: 'LeaderboardTab' })}
                      style={styles.yptChallengeRow}
                    >
                      <View style={styles.challengeCircleIcon}>
                        <Target color="#F4F5F7" size={17} strokeWidth={2} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.yptSubjectName}>التحدي اليومي</Text>
                      </View>
                      <Text style={styles.yptChallengeMeta}>
                        {dailyMinutes} / {dailyGoal} د
                      </Text>
                    </TouchableOpacity>

                    {/* Study Time + Blocker Toggle Row */}
                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => navigation.navigate('AppBlocker')}
                      style={styles.yptStudyTimeRow}
                    >
                      <Square color={COLORS.textMuted} size={17} strokeWidth={1.6} />
                      <Text style={styles.yptStudyTimeLabel}>وقت الدراسة وقفل المشتتات</Text>
                      <Text style={styles.yptStudyTimeRight}>
                        {Platform.OS === 'web'
                          ? 'درع الويب'
                          : blockerSettings.mode === 'WHITELIST'
                          ? `المسموح (${blockerCount})`
                          : `محظور (${blockerCount})`}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Edit Subject Matte Pill Button (Exact YPT "Edit subject" Pill) */}
                  <View style={styles.editSubjectRow}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => setEditSubjectsExpanded((v) => !v)}
                      style={styles.editSubjectPill}
                    >
                      <Edit3 color={COLORS.textSecondary} size={14} strokeWidth={1.8} />
                      <Text style={styles.editSubjectText}>
                        {editSubjectsExpanded ? 'إخفاء تعديل المواد' : 'تعديل المواد وخطة اليوم'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {editSubjectsExpanded && (
                    <GlassCard style={{ marginTop: 4 }}>
                      <StudySubjectPlanner
                        plannedMinutes={flightMetrics?.currentLegMinutes ?? 0}
                      />
                    </GlassCard>
                  )}

                  {/* Custom Admin Sponsored Ad Slot (Supabase) */}
                  <SponsoredAdSlot placement="home_banner" />
                </View>
              )}

              {cockpitTab === 'boarding' && (
                <View style={styles.stackRightPane}>
                  {selectedCountry && flightMetrics ? (
                    <GlassCard strong style={styles.boardingCard}>
                      {/* Route Title */}
                      <View style={styles.routeHeader}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.routeKicker}>
                            {joinedManifest
                              ? `رحلة مشتركة · ${joinedManifest.room_code}`
                              : `${originCity} ← ${selectedCountry.capitalAr}`}
                          </Text>
                          <View style={styles.destRow}>
                            <Text style={styles.destHeadline}>
                              {selectedCountry.nameAr}
                            </Text>
                            <View style={styles.iataTag}>
                              <Text style={styles.iataText}>
                                {selectedCountry.iata}
                              </Text>
                            </View>
                          </View>
                        </View>
                        <TouchableOpacity
                          onPress={() => {
                            setSelectedCountry(null);
                            setJoinedManifest(null);
                            setCockpitTab('subjects');
                          }}
                          style={styles.closeBtn}
                        >
                          <X color={COLORS.textSecondary} size={17} />
                        </TouchableOpacity>
                      </View>

                      <View style={styles.metricsRow}>
                        <View style={styles.metricCell}>
                          <Text style={styles.metricLabel}>المسافة</Text>
                          <Text style={styles.metricValue}>
                            {flightMetrics.distanceKm.toLocaleString('en-US')} كم
                          </Text>
                        </View>
                        <View style={styles.metricDivider} />
                        <View style={styles.metricCell}>
                          <Text style={styles.metricLabel}>مدة الدراسة</Text>
                          <Text style={styles.metricValue}>
                            {formatMinutesArabic(flightMetrics.currentLegMinutes)}
                          </Text>
                          {flightMetrics.breakMinutesTotal > 0 && (
                            <Text style={styles.metricSubNote}>
                              + {flightMetrics.breakMinutesTotal} د استراحة
                            </Text>
                          )}
                        </View>
                      </View>

                      <View style={styles.groupedRows}>
                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() => {
                            blurActiveElementWeb();
                            void Haptics.selectionAsync();
                            setSeatModalVisible(true);
                          }}
                          style={styles.settingRow}
                        >
                          <View style={styles.settingRowLeft}>
                            <Armchair color={COLORS.textSecondary} size={17} strokeWidth={1.8} />
                            <Text style={styles.settingRowTitle}>المقعد</Text>
                          </View>
                          <View style={styles.settingRowRight}>
                            <Text style={styles.settingRowVal}>
                              {selectedSeat} · {seatMeta.positionAr}
                            </Text>
                            <ChevronLeft color={COLORS.textMuted} size={16} />
                          </View>
                        </TouchableOpacity>

                        <View style={styles.rowSeparator} />

                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() => navigation.navigate('AppBlocker')}
                          style={styles.settingRow}
                        >
                          <View style={styles.settingRowLeft}>
                            <Shield color={COLORS.textSecondary} size={17} strokeWidth={1.8} />
                            <Text style={styles.settingRowTitle}>
                              {Platform.OS === 'web'
                                ? 'درع التركيز للكمبيوتر'
                                : 'حظر التطبيقات'}
                            </Text>
                          </View>
                          <View style={styles.settingRowRight}>
                            <Text style={styles.settingRowVal}>
                              {Platform.OS === 'web'
                                ? 'نشط · المتصفح'
                                : blockerSettings.mode === 'WHITELIST'
                                ? `المسموح فقط (${blockerCount})`
                                : `حظر المشتتات (${blockerCount})`}
                            </Text>
                            <ChevronLeft color={COLORS.textMuted} size={16} />
                          </View>
                        </TouchableOpacity>

                        {studentPreferences.googleMapsEnabled && (
                          <>
                            <View style={styles.rowSeparator} />
                            <View style={styles.settingRow}>
                              <TouchableOpacity
                                activeOpacity={0.75}
                                onPress={() =>
                                  void openRouteInGoogleMaps(
                                    originLat,
                                    originLng,
                                    selectedCountry.lat,
                                    selectedCountry.lng
                                  )
                                }
                                style={styles.settingRowLeft}
                              >
                                <ExternalLink color={COLORS.textSecondary} size={16} strokeWidth={1.8} />
                                <Text style={styles.settingRowTitle} numberOfLines={1}>
                                  خريطة {ltrIsolate('Google Maps')} ·{' '}
                                  {computeCompassDirectionAr(
                                    originLat,
                                    originLng,
                                    selectedCountry.lat,
                                    selectedCountry.lng
                                  )}
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                activeOpacity={0.75}
                                accessibilityLabel="جدولة تذكير قبل الرحلة"
                                onPress={() => {
                                  void scheduleUpcomingFlightReminder({
                                    countryName: selectedCountry.nameAr,
                                    hoursFromNow: 2,
                                  })
                                    .then(() =>
                                      Alert.alert(
                                        'تم جدولة التذكير',
                                        `سيصلك تنبيه قبل رحلتك إلى ${selectedCountry.nameAr} بعد ساعتين.`
                                      )
                                    )
                                    .catch((err) =>
                                      Alert.alert(
                                        'الإشعارات',
                                        err instanceof Error ? err.message : 'فعّل إذن الإشعارات أولاً.'
                                      )
                                    );
                                }}
                                style={styles.remindIconBtn}
                              >
                                <Bell color={COLORS.textSecondary} size={13} strokeWidth={1.8} />
                                <Text style={styles.remindBtnText}>تذكير</Text>
                              </TouchableOpacity>
                            </View>
                          </>
                        )}
                      </View>

                      {flightMetrics.supportsTransit && (
                        <View style={styles.transitBox}>
                          <View style={styles.transitBoxHead}>
                            <Route color={COLORS.textSecondary} size={15} />
                            <Text style={styles.transitBoxTitle}>
                              رحلة طويلة ({formatMinutesArabic(flightMetrics.totalMinutes)})
                            </Text>
                          </View>
                          <View style={styles.segmentedRow}>
                            <TouchableOpacity
                              onPress={() => setUseTransit(false)}
                              style={[styles.segBtn, !useTransit && styles.segBtnActive]}
                            >
                              <Text style={[styles.segText, !useTransit && styles.segTextActive]}>
                                مباشرة
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => setUseTransit(true)}
                              style={[styles.segBtn, useTransit && styles.segBtnActive]}
                            >
                              <Text style={[styles.segText, useTransit && styles.segTextActive]}>
                                ترانزيت ({transitLegs} محطات)
                              </Text>
                            </TouchableOpacity>
                          </View>
                          {useTransit && (
                            <View style={styles.legsRow}>
                              {[2, 3, 4, 5].map((count) => (
                                <TouchableOpacity
                                  key={count}
                                  onPress={() => setTransitLegs(count)}
                                  style={[styles.legPill, transitLegs === count && styles.legPillActive]}
                                >
                                  <Text
                                    style={[
                                      styles.legPillText,
                                      transitLegs === count && styles.legPillTextActive,
                                    ]}
                                  >
                                    {count}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          )}
                        </View>
                      )}

                      <View style={styles.compactSection}>
                        <StudySubjectPlanner plannedMinutes={flightMetrics.currentLegMinutes} />
                      </View>

                      <View style={styles.compactSection}>
                        <Text style={styles.sectionLabel}>نظام الاستراحات</Text>
                        <View style={styles.segmentedRow}>
                          {BREAK_PRESETS.map((preset) => {
                            const active = breakPreset === preset.id;
                            return (
                              <TouchableOpacity
                                key={preset.id}
                                onPress={() => {
                                  setBreakPreset(preset.id);
                                  void Haptics.selectionAsync();
                                }}
                                style={[styles.segBtn, active && styles.segBtnActive]}
                              >
                                <Text style={[styles.segText, active && styles.segTextActive]}>
                                  {preset.labelAr}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>

                      {!joinedManifest && (
                        <View style={styles.compactSection}>
                          <Text style={styles.sectionLabel}>نوع الطيارة / غرفة الدراسة</Text>
                          <View style={styles.segmentedRow}>
                            <TouchableOpacity
                              onPress={() => {
                                setRoomVisibility('public');
                                void Haptics.selectionAsync();
                              }}
                              style={[styles.segBtn, roomVisibility === 'public' && styles.segBtnActive]}
                            >
                              <Text
                                style={[
                                  styles.segText,
                                  roomVisibility === 'public' && styles.segTextActive,
                                ]}
                              >
                                غرفة دراسة عامة
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => {
                                setRoomVisibility('private');
                                void Haptics.selectionAsync();
                              }}
                              style={[styles.segBtn, roomVisibility === 'private' && styles.segBtnActive]}
                            >
                              <Text
                                style={[
                                  styles.segText,
                                  roomVisibility === 'private' && styles.segTextActive,
                                ]}
                              >
                                رحلة خاصة (بدعوة)
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      )}

                      <TouchableOpacity
                        activeOpacity={0.88}
                        disabled={launching}
                        onPress={() =>
                          launchFlightExecution({
                            country: selectedCountry,
                            distanceKm: flightMetrics.distanceKm,
                            totalFlightMinutes: flightMetrics.totalMinutes,
                            currentLegMinutes: flightMetrics.currentLegMinutes,
                            totalLegs: flightMetrics.legs,
                            currentLegIndex: 1,
                            legDurations: flightMetrics.legDurations,
                          })
                        }
                        style={styles.primaryCta}
                      >
                        {launching ? (
                          <ActivityIndicator color={COLORS.ctaText} />
                        ) : (
                          <>
                            <PlaneTakeoff color={COLORS.ctaText} size={19} strokeWidth={2} />
                            <Text style={styles.primaryCtaText}>
                              ابدأ الرحلة إلى {selectedCountry.nameAr}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </GlassCard>
                  ) : (
                    <GlassCard style={styles.idleCard}>
                      <Text style={styles.idleTitle}>اختر وجهة للبدء</Text>
                      <Text style={styles.idleDesc}>
                        المس أي دولة على الكوكب بالأعلى أو اختر مدة جلستك (`45 د`, `75 د`, `ساعتان`) لتصدر تذكرة رحلتك فوراً.
                      </Text>
                    </GlassCard>
                  )}
                </View>
              )}

              {cockpitTab === 'tools' && (
                <View style={styles.stackRightPane}>
                  <GlassCard style={styles.idleCard}>
                    <Text style={styles.idleTitle}>حظر التطبيقات وأدوات الطالب</Text>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => navigation.navigate('AppBlocker')}
                      style={styles.idleBlockerRow}
                    >
                      <View style={styles.settingRowLeft}>
                        <Shield color={COLORS.textSecondary} size={16} strokeWidth={1.8} />
                        <Text style={styles.settingRowTitle}>
                          {Platform.OS === 'web'
                            ? 'درع التركيز للكمبيوتر والمتصفح'
                            : 'إعدادات حظر التطبيقات'}
                        </Text>
                      </View>
                      <View style={styles.settingRowRight}>
                        <Text style={styles.settingRowVal}>
                          {Platform.OS === 'web' ? 'إشعارات وملء شاشة' : `${blockerCount} تطبيق`}
                        </Text>
                        <ChevronLeft color={COLORS.textMuted} size={16} />
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => navigation.navigate('Settings')}
                      style={styles.idleBlockerRow}
                    >
                      <View style={styles.settingRowLeft}>
                        <Settings color={COLORS.textSecondary} size={16} strokeWidth={1.8} />
                        <Text style={styles.settingRowTitle}>خيارات الإشعارات، الموقع، وإدارة الأدمن</Text>
                      </View>
                      <ChevronLeft color={COLORS.textMuted} size={16} />
                    </TouchableOpacity>
                  </GlassCard>

                  <SponsoredAdSlot placement="home_banner" />
                </View>
              )}

              {/* Google AdMob Bottom Banner */}
              <AdBanner />
            </View>
          </ScrollView>
        </ResponsiveContainer>

        {/* Interactive Airplane Seat Map Modal */}
        <Modal visible={seatModalVisible} animationType="slide" transparent>
          <View style={styles.modalBackdrop}>
            <GlassCard strong style={styles.seatModalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>اختر مقعدك</Text>
                <TouchableOpacity onPress={() => setSeatModalVisible(false)}>
                  <X color={COLORS.textSecondary} size={20} />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                <AircraftSeatMap
                  selectedSeat={selectedSeat}
                  onSelectSeat={setSelectedSeat}
                  passengers={joinedManifest?.passengers ?? []}
                  myUserId={profile?.id}
                  aircraftName={
                    flightMetrics?.plannedAircraftName ??
                    joinedManifest?.aircraft_name ??
                    'A350-900'
                  }
                />
              </ScrollView>

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => setSeatModalVisible(false)}
                style={styles.primaryCta}
              >
                <Text style={styles.primaryCtaText}>
                  تأكيد المقعد {selectedSeat}
                </Text>
              </TouchableOpacity>
            </GlassCard>
          </View>
        </Modal>

        {/* Country Search Modal */}
        <Modal visible={searchVisible} animationType="slide" transparent>
          <View style={styles.modalBackdrop}>
            <GlassCard strong style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>اختر وجهة</Text>
                <TouchableOpacity onPress={() => setSearchVisible(false)}>
                  <X color={COLORS.textSecondary} size={20} />
                </TouchableOpacity>
              </View>
              <TextInput
                nativeID="destination-search-input"
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="ابحث باسم الدولة أو المدينة..."
                placeholderTextColor={COLORS.textMuted}
                style={styles.modalInput}
                textAlign="right"
              />
              <FlatList
                data={filteredCountries}
                keyExtractor={(item) => item.code}
                style={{ maxHeight: 380 }}
                renderItem={({ item }) => {
                  const km = calculateHaversineKm(
                    originLat,
                    originLng,
                    item.lat,
                    item.lng
                  );
                  const mins = calculateFlightMinutes(km);
                  return (
                    <TouchableOpacity
                      style={styles.countryRow}
                      onPress={() => {
                        handleSelectCountry(item);
                        setSearchVisible(false);
                        setSearchQuery('');
                      }}
                    >
                      <View>
                        <Text style={styles.countryRowName}>
                          {item.nameAr} · {item.capitalAr}
                        </Text>
                        <Text style={styles.countryRowMeta}>
                          {item.iata} · {km.toLocaleString('en-US')} كم
                        </Text>
                      </View>
                      <Text style={styles.countryDuration}>
                        {formatMinutesArabic(mins)}
                      </Text>
                    </TouchableOpacity>
                  );
                }}
              />
            </GlassCard>
          </View>
        </Modal>

        {/* Join Shared Flight Modal */}
        <Modal visible={flightLinkModalVisible} animationType="slide" transparent>
          <View style={styles.modalBackdrop}>
            <GlassCard strong style={styles.seatModalSheet}>
              <View style={styles.modalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Users color={COLORS.gold} size={18} />
                  <Text style={styles.modalTitle}>غرف الدراسة والطيارات المباشرة</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setFlightLinkModalVisible(false)}
                >
                  <X color={COLORS.textSecondary} size={20} />
                </TouchableOpacity>
              </View>

              <View style={styles.joinRow}>
                <TextInput
                  value={roomCodeInput}
                  onChangeText={setRoomCodeInput}
                  placeholder="أدخل كود طيارة خاصة أو الصق رابط الدعوة..."
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="characters"
                  style={[styles.modalInput, { flex: 1, marginBottom: 0 }]}
                />
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={loadingManifest}
                  onPress={() => void openSharedAircraftByCode(roomCodeInput)}
                  style={styles.joinBtn}
                >
                  {loadingManifest ? (
                    <ActivityIndicator size="small" color={COLORS.ctaText} />
                  ) : (
                    <Text style={styles.joinBtnText}>عرض</Text>
                  )}
                </TouchableOpacity>
              </View>

              {joinedManifest ? (
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ gap: 12, paddingTop: 6 }}
                >
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setJoinedManifest(null)}
                    style={styles.backToRoomsBtn}
                  >
                    <Text style={styles.backToRoomsText}>
                      ← العودة لقائمة غرف الدراسة المباشرة
                    </Text>
                  </TouchableOpacity>
                  <View style={styles.manifestHeaderCard}>
                    <AvatarBadge
                      avatarId={joinedManifest.host_avatar_id}
                      size={42}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.manifestCaptain}>
                        رحلة {joinedManifest.host_name}
                      </Text>
                      <Text style={styles.manifestRoute}>
                        {joinedManifest.origin_city || originCity} ←{' '}
                        {joinedManifest.country_name} ·{' '}
                        {formatMinutesArabic(joinedManifest.total_minutes)}
                      </Text>
                      <Text style={styles.manifestCode}>
                        كود {joinedManifest.room_code} ·{' '}
                        {joinedManifest.passengers.length} طلاب على المتن
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() =>
                        void shareFlightRoomLink({
                          roomCode: joinedManifest.room_code,
                          pilotName:
                            profile?.full_name ?? joinedManifest.host_name,
                          originCity: joinedManifest.origin_city || originCity,
                          destinationName: joinedManifest.country_name,
                          seatNumber: selectedSeat,
                          durationMinutes: joinedManifest.total_minutes,
                          passportNumber: profile?.passport_number,
                        })
                      }
                      style={styles.iconBtn}
                    >
                      <Share2 color={COLORS.textPrimary} size={16} />
                    </TouchableOpacity>
                  </View>

                  <AircraftSeatMap
                    selectedSeat={selectedSeat}
                    onSelectSeat={setSelectedSeat}
                    passengers={joinedManifest.passengers}
                    myUserId={profile?.id}
                    aircraftName={joinedManifest.aircraft_name}
                  />

                  <TouchableOpacity
                    activeOpacity={0.88}
                    onPress={() => setFlightLinkModalVisible(false)}
                    style={styles.primaryCta}
                  >
                    <Text style={styles.primaryCtaText}>
                      حجز المقعد {selectedSeat} والمتابعة للرحلة
                    </Text>
                  </TouchableOpacity>
                </ScrollView>
              ) : (
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10, paddingTop: 4 }}
                >
                  <View style={styles.roomsSectionHead}>
                    <Text style={styles.roomsSectionTitle}>
                      طيارات وغرف دراسة أقلعت الآن (انضم وادرس معهم)
                    </Text>
                    <TouchableOpacity onPress={() => void loadPublicRooms()}>
                      <RefreshCw color={COLORS.textSecondary} size={14} />
                    </TouchableOpacity>
                  </View>

                  {loadingRooms ? (
                    <ActivityIndicator color={COLORS.skyCyan} style={{ marginVertical: 16 }} />
                  ) : (
                    publicRooms.map((room) => (
                      <TouchableOpacity
                        key={room.room_code}
                        activeOpacity={0.84}
                        onPress={() => void openSharedAircraftByCode(room.room_code)}
                        style={styles.publicRoomCard}
                      >
                        <View style={styles.publicRoomTop}>
                          <AvatarBadge avatarId={room.host_avatar_id} size={38} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.publicRoomTitle} numberOfLines={1}>
                              {room.origin_city || 'رحلة'} ← {room.country_name} ({room.room_code})
                            </Text>
                            <Text style={styles.publicRoomSub} numberOfLines={1}>
                              الكابتن: {room.host_name} · {room.study_subject}
                            </Text>
                          </View>
                          <View style={styles.roomSeatsPill}>
                            <Text style={styles.roomSeatsText}>
                              {room.active_count}/{room.max_seats}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.roomTelemetryRow}>
                          <Text style={[styles.telemetryDotPill, { color: COLORS.emerald }]}>
                            ● {room.studying_count} يدرسون
                          </Text>
                          {room.break_count > 0 && (
                            <Text style={[styles.telemetryDotPill, { color: COLORS.gold }]}>
                              ☕ {room.break_count} استراحة
                            </Text>
                          )}
                          {room.finished_count > 0 && (
                            <Text style={[styles.telemetryDotPill, { color: '#93C5FD' }]}>
                              ✓ {room.finished_count} أنهى
                            </Text>
                          )}
                          {room.stopped_count > 0 && (
                            <Text style={[styles.telemetryDotPill, { color: '#FCA5A5' }]}>
                              ■ {room.stopped_count} توقف
                            </Text>
                          )}
                        </View>
                      </TouchableOpacity>
                    ))
                  )}

                  <Text style={styles.modalSub}>
                    أو ابدأ رحلة خاصة من الخريطة وشارك رابطها لأصدقائك للانضمام معك.
                  </Text>
                </ScrollView>
              )}
            </GlassCard>
          </View>
        </Modal>

        {/* Smart Desktop App / Android / iOS Install Modal inside Web App */}
        <Modal visible={installModalVisible} animationType="fade" transparent>
          <View style={styles.modalBackdrop}>
            <GlassCard strong style={styles.seatModalSheet}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>تثبيت SkyDesk على جهازك</Text>
                  <Text style={styles.modalSub}>
                    يشتغل كتطبيق مستقل على جهازك مع الكوكب والأصوات بدون إنترنت
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setInstallModalVisible(false)}
                  accessibilityLabel="إغلاق نافذة التثبيت"
                >
                  <X color={COLORS.textSecondary} size={20} />
                </TouchableOpacity>
              </View>

              <View style={styles.installOsTabs}>
                {(
                  [
                    { id: 'desktop', label: 'الكمبيوتر (Win / Mac)' },
                    { id: 'android', label: 'أندرويد' },
                    { id: 'ios', label: 'آيفون / آيباد iOS' },
                  ] as const
                ).map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    activeOpacity={0.8}
                    onPress={() => setInstallTab(t.id)}
                    style={[
                      styles.installOsTab,
                      installTab === t.id && styles.installOsTabActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.installOsTabText,
                        installTab === t.id && styles.installOsTabTextActive,
                      ]}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.installStepsBox}>
                {(installTab === 'desktop'
                  ? [
                      'افتح SkyDesk عبر Chrome أو Edge (Windows) أو Safari / Chrome (Mac).',
                      'اضغط أيقونة التثبيت (⊕) في شريط العنوان أعلى المتصفح أو من القائمة اختر «تثبيت SkyDesk» (أو File ← Add to Dock في Safari).',
                      'يُثبّت التطبيق كبرنامج سطح مكتب مستقل بأيقونة خاصة ويعمل أوفلاين من جهازك.',
                    ]
                  : installTab === 'android'
                  ? [
                      'افتح التطبيق في متصفح Google Chrome على هاتفك الأندرويد.',
                      'من قائمة المتصفح (⋮) اختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية».',
                      'يفتح كأي تطبيق عادي بملء الشاشة ويعمل بالكامل على جهازك.',
                    ]
                  : [
                      'افتح SkyDesk داخل متصفح Safari على آيفون أو آيباد.',
                      'اضغط على زر المشاركة (⬆) في شريط Safari.',
                      'اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen) ثم «إضافة».',
                    ]
                ).map((stepText, idx) => (
                  <View key={idx} style={styles.installStepRow}>
                    <View style={styles.installStepBadge}>
                      <Text style={styles.installStepNum}>{idx + 1}</Text>
                    </View>
                    <Text style={styles.installStepText}>{stepText}</Text>
                  </View>
                ))}
              </View>

              {canInstallPwa && installTab !== 'ios' && (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => void triggerPwaInstall()}
                  style={styles.primaryCta}
                >
                  <Download color={COLORS.ctaText} size={17} />
                  <Text style={styles.primaryCtaText}>تثبيت تلقائي على الجهاز الآن</Text>
                </TouchableOpacity>
              )}
            </GlassCard>
          </View>
        </Modal>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgPrimary },
  safeArea: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    paddingBottom: 6,
    gap: 8,
  },
  upperBand: {
    backgroundColor: COLORS.bgSecondary,
    paddingBottom: 0,
    gap: 10,
  },
  lowerBand: {
    backgroundColor: COLORS.bgPrimary,
    paddingTop: 12,
    gap: 14,
  },
  dDayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#252830',
    borderRadius: 99,
    paddingHorizontal: 11,
    paddingVertical: 6,
    maxWidth: '42%',
  },
  dDayText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  dateCenterText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    flexShrink: 0,
  },
  miniActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridMenuBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  gridRedDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.danger,
  },
  heroClockWrap: {
    alignItems: 'center',
    paddingVertical: 6,
    gap: 3,
  },
  heroClockLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  heroClockText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.mono,
    fontSize: 42,
    letterSpacing: 1.5,
  },
  helpCircleBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSubReadout: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 12,
    textAlign: 'center',
  },
  clockTipText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 420,
  },
  underlineTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.04)',
    marginTop: 4,
  },
  underlineTabBtn: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  underlineTabBtnActive: {
    borderBottomColor: COLORS.textPrimary,
  },
  underlineTabText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.semiBold,
    fontSize: 13,
  },
  underlineTabTextActive: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
  },
  yptFeedWrap: {
    gap: 12,
  },
  compactLaunchStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#17191E',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  compactLaunchTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  compactLaunchSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  compactLaunchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  compactLaunchBtnText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.extraBold,
    fontSize: 12.5,
  },
  subjectList: {
    gap: 4,
  },
  yptSubjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  playCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yptSubjectLabelWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  yptSubjectName: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    textAlign: TEXT_ALIGN_START,
  },
  subjectActiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.skyCyan,
  },
  yptSubjectClock: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.mono,
    fontSize: 14,
  },
  yptMoreBtn: {
    padding: 4,
  },
  yptChallengeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  challengeCircleIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#135E4B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  yptChallengeMeta: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
  },
  yptStudyTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingStart: 7,
  },
  yptStudyTimeLabel: {
    flex: 1,
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  yptStudyTimeRight: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
  },
  editSubjectRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginTop: 2,
  },
  editSubjectPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#22252A',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  editSubjectText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pwaInstallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.ctaBg,
    paddingHorizontal: 9,
  },
  pwaInstallText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  scrollContent: {
    paddingBottom: 104,
  },
  transitCard: {
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  transitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  transitLabel: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 11,
    textAlign: TEXT_ALIGN_START,
  },
  transitTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  transitBtn: {
    backgroundColor: COLORS.ctaBg,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  transitBtnText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  stackCockpit: { gap: 12 },
  splitCockpit: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 20,
  },
  globePane: { gap: 10 },
  splitLeftPane: { flex: 1.15 },
  splitRightPane: { flex: 0.92, gap: 12 },
  stackRightPane: { gap: 12 },
  globeStage: {
    position: 'relative',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    backgroundColor: COLORS.bgSecondary,
  },
  globeHint: {
    position: 'absolute',
    bottom: 58,
    alignSelf: 'center',
    backgroundColor: 'rgba(11, 13, 18, 0.78)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
  },
  globeHintText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  globeFooterBar: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  globeActionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(17, 20, 27, 0.88)',
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  globeActionText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  quickLabel: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  quickPills: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  quickPill: {
    flex: 1,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 9,
    paddingVertical: 7,
    alignItems: 'center',
  },
  quickPillText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
  boardingCard: { gap: 14 },
  routeHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  routeKicker: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  destRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  destHeadline: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 22,
  },
  iataTag: {
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  iataText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.mono,
    fontSize: 11,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.glassLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingVertical: 11,
  },
  metricCell: { flex: 1, alignItems: 'center' },
  metricDivider: { width: 1, height: 28, backgroundColor: COLORS.divider },
  metricLabel: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
  },
  metricValue: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 16,
    marginTop: 1,
  },
  metricSubNote: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 10.5,
    marginTop: 1,
  },
  groupedRows: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingHorizontal: 12,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    gap: 8,
  },
  settingRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  settingRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  settingRowTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    textAlign: TEXT_ALIGN_START,
  },
  settingRowVal: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  rowSeparator: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
  remindIconBtn: {
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remindBtnText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 11,
  },
  transitBox: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 12,
    gap: 8,
  },
  transitBoxHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  transitBoxTitle: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  legsRow: { flexDirection: 'row', gap: 6 },
  legPill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
  },
  legPillActive: {
    backgroundColor: COLORS.ctaBg,
    borderColor: COLORS.ctaBg,
  },
  legPillText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  legPillTextActive: { color: COLORS.ctaText },
  compactSection: { gap: 7 },
  sectionLabel: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  chipsScroll: { gap: 6 },
  pillItem: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    backgroundColor: COLORS.bgPrimary,
  },
  pillItemActive: {
    backgroundColor: COLORS.ctaBg,
    borderColor: COLORS.ctaBg,
  },
  pillItemText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  pillItemTextActive: { color: COLORS.ctaText },
  segmentedRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 7,
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: COLORS.glassLight,
  },
  segText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  segTextActive: { color: COLORS.textPrimary },
  primaryCta: {
    height: 50,
    borderRadius: 13,
    backgroundColor: COLORS.ctaBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  primaryCtaText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
    fontSize: 15,
  },
  idleCard: { gap: 10 },
  idleTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 15.5,
    textAlign: TEXT_ALIGN_START,
  },
  idleDesc: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 20,
    textAlign: TEXT_ALIGN_START,
  },
  idleBlockerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    padding: 16,
  },
  modalSheet: { gap: 12 },
  seatModalSheet: { gap: 12, maxHeight: '88%' },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 16,
  },
  modalSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 20,
    textAlign: TEXT_ALIGN_START,
  },
  modalInput: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 10,
    color: COLORS.textPrimary,
    fontFamily: FONTS.medium,
    fontSize: 14,
    marginBottom: 4,
  },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  countryRowName: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14,
    textAlign: TEXT_ALIGN_START,
  },
  countryRowMeta: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  countryDuration: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
  },
  joinRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  joinBtn: {
    backgroundColor: COLORS.ctaBg,
    borderRadius: 11,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  joinBtnText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  manifestHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 12,
  },
  manifestCaptain: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14,
    textAlign: TEXT_ALIGN_START,
  },
  manifestRoute: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 12,
    textAlign: TEXT_ALIGN_START,
  },
  manifestCode: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 11,
    marginTop: 2,
    textAlign: TEXT_ALIGN_START,
  },
  backToRoomsBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  backToRoomsText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  roomsSectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  roomsSectionTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    textAlign: TEXT_ALIGN_START,
  },
  publicRoomCard: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 14,
    padding: 11,
    gap: 8,
  },
  publicRoomTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  publicRoomTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  publicRoomSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  roomSeatsPill: {
    backgroundColor: COLORS.goldSoft,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  roomSeatsText: {
    color: COLORS.gold,
    fontFamily: FONTS.mono,
    fontSize: 11,
  },
  roomTelemetryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  telemetryDotPill: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  installOsTabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  installOsTab: {
    flex: 1,
    minWidth: 96,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
  },
  installOsTabActive: {
    borderColor: COLORS.skyCyan,
    backgroundColor: COLORS.skyCyanSoft,
  },
  installOsTabText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 11,
    textAlign: 'center',
  },
  installOsTabTextActive: {
    color: COLORS.skyCyan,
  },
  installStepsBox: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  installStepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  installStepBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  installStepNum: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  installStepText: {
    flex: 1,
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 19,
    textAlign: TEXT_ALIGN_START,
  },
});
