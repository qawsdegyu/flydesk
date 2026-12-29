import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useKeepAwake } from 'expo-keep-awake';
import { useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import {
  AlertTriangle,
  Armchair,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  CloudRain,
  Coffee,
  Copy,
  ExternalLink,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  Plane,
  Plus,
  Radio,
  Share2,
  ShieldCheck,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  blurActiveElementWeb,
  COLORS,
  FONTS,
  ltrIsolate,
  TEXT_ALIGN_START,
} from '../theme/theme';
import { isSupabaseConfigured } from '../services/supabase';
import { Globe3D } from '../components/Globe3D';
import { GlassCard } from '../components/GlassCard';
import { AircraftSeatMap } from '../components/AircraftSeatMap';
import { CategorizedAppBlockerPanel } from '../components/CategorizedAppBlockerPanel';
import { StudySubjectPlanner } from '../components/StudySubjectPlanner';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { useResponsive } from '../hooks/useResponsive';
import { AvatarBadge } from '../data/avatars';
import { useAppStore } from '../store/useAppStore';
import { AppBlockerBridge } from '../native/AppBlockerBridge';
import {
  abortFlightSessionOnServer,
  completeFlightSessionRPC,
  fetchCoPilotParticipants,
  subscribeCoPilotRoom,
  updateFlightLiveStatusRPC,
} from '../services/flightService';
import {
  buildFlightRoomLinks,
  copyFlightRoomLink,
  shareFlightRoomLink,
} from '../services/shareService';
import {
  cancelActiveFlightNotifications,
  notifyTabLeaveDistraction,
} from '../services/notificationService';
import {
  enterWebFullscreen,
  isWebFullscreen,
  loadWebFocusShieldConfig,
  restoreBrowserTabTitle,
  subscribeWebFullscreenChange,
  toggleWebFullscreen,
  updateBrowserTabFlightTitle,
} from '../utils/webFocusShield';
import { openRouteInGoogleMaps } from '../services/mapsService';
import {
  canShowCalmMilestoneAd,
  markCalmMilestoneAdShown,
} from '../services/admobService';
import { formatTimerHMS, resolveActiveSegment } from '../utils/flightMath';
import type {
  AircraftPassenger,
  AmbientSoundId,
  CoPilotParticipant,
} from '../types';
import type { RootStackParamList } from '../navigation/AppNavigator';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

/** Plays a soft two-tone airline seatbelt chime on Web Audio API when permitted */
function playCabinChimeWeb() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playTone = (freq: number, startOffset: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.06, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur);
    };
    playTone(784, 0, 0.28);
    playTone(659.25, 0.24, 0.42);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Safe fallback if browser blocks WebAudio
  }
}

function formatClockHHMM(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

const AMBIENT_TRACKS: {
  id: AmbientSoundId;
  labelAr: string;
  asset: number | null;
}[] = [
  { id: 'none', labelAr: 'صامت', asset: null },
  { id: 'cabin', labelAr: 'مقصورة الطائرة', asset: require('../../assets/sounds/cabin.mp3') },
  { id: 'rain', labelAr: 'مطر هادئ', asset: require('../../assets/sounds/rain.mp3') },
  { id: 'white_noise', labelAr: 'ضوضاء ناعمة', asset: require('../../assets/sounds/white_noise.mp3') },
  { id: 'cafe', labelAr: 'مقهى دافئ', asset: require('../../assets/sounds/cafe.mp3') },
  { id: 'library', labelAr: 'مكتبة هادئة', asset: require('../../assets/sounds/library.mp3') },
];

export const InFlightScreen: React.FC = () => {
  useKeepAwake();
  const navigation = useNavigation<NavProp>();
  const { useSplitCockpit, horizontalPadding } = useResponsive();
  const isDemoMode = useAppStore((s) => s.isDemoMode);
  const [isGlobeDragging, setIsGlobeDragging] = useState(false);

  const activeFlight = useAppStore((s) => s.activeFlight);
  const profile = useAppStore((s) => s.profile);
  const isGuest = useAppStore((s) => s.isGuest);
  const transitFlights = useAppStore((s) => s.transitFlights);
  const setActiveFlight = useAppStore((s) => s.setActiveFlight);
  const setLastLandingSummary = useAppStore((s) => s.setLastLandingSummary);
  const upsertTransitFlight = useAppStore((s) => s.upsertTransitFlight);
  const removeTransitFlight = useAppStore((s) => s.removeTransitFlight);
  const hydrateUserData = useAppStore((s) => s.hydrateUserData);
  const applyLocalFlightCompletion = useAppStore((s) => s.applyLocalFlightCompletion);
  const switchActiveFlightSubject = useAppStore((s) => s.switchActiveFlightSubject);
  const addSubjectToActiveFlight = useAppStore((s) => s.addSubjectToActiveFlight);
  const recordActiveSubjectElapsed = useAppStore((s) => s.recordActiveSubjectElapsed);
  const setNativeAdModalVisible = useAppStore((s) => s.setNativeAdModalVisible);

  const [nowMs, setNowMs] = useState(Date.now());
  const [selectedSound, setSelectedSound] = useState<AmbientSoundId>('cabin');
  const [isMuted, setIsMuted] = useState(false);
  const [volumeLevel, setVolumeLevel] = useState<number>(0.65);
  const [audioNeedsUnlock, setAudioNeedsUnlock] = useState(false);
  const [coPilots, setCoPilots] = useState<CoPilotParticipant[]>([]);
  const [showCabinMap, setShowCabinMap] = useState(false);
  const [blockerModalVisible, setBlockerModalVisible] = useState(false);
  const [subjectModalVisible, setSubjectModalVisible] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => isWebFullscreen());
  const [tabSwitches, setTabSwitches] = useState(0);
  const [webShieldConfig] = useState(() => loadWebFocusShieldConfig());

  const finalizingRef = useRef(false);
  const lastBreakStateRef = useRef<boolean | null>(null);
  const lastSubjectTickRef = useRef<number>(Date.now());
  const autoStartedCabinRef = useRef(false);

  const flightSubjects = useMemo(() => {
    if (!activeFlight) return ['دراسة عامة'];
    const list = (activeFlight.studySubjects ?? [])
      .map((s) => s.trim())
      .filter(Boolean);
    return list.length > 0 ? list : [activeFlight.studySubject || 'دراسة عامة'];
  }, [activeFlight]);

  const activeSubjectIndex = activeFlight
    ? Math.min(Math.max(0, activeFlight.activeSubjectIndex ?? 0), flightSubjects.length - 1)
    : 0;
  const activeSubjectLabel = flightSubjects[activeSubjectIndex] || 'دراسة عامة';

  // Offline Ambient Audio Player (expo-audio)
  const audioPlayer = useAudioPlayer(null);

  useEffect(() => {
    audioPlayer.loop = true;
    audioPlayer.volume = isMuted ? 0 : volumeLevel;
  }, [audioPlayer, isMuted, volumeLevel]);

  // Auto-board with realistic Airplane Cabin sound immediately on entering the flight room
  useEffect(() => {
    if (!activeFlight || autoStartedCabinRef.current) return;
    autoStartedCabinRef.current = true;
    const cabinTrack = AMBIENT_TRACKS.find((t) => t.id === 'cabin');
    if (!cabinTrack?.asset) return;
    try {
      audioPlayer.replace(cabinTrack.asset);
      audioPlayer.loop = true;
      audioPlayer.volume = isMuted ? 0 : volumeLevel;
      audioPlayer.play();
      playCabinChimeWeb();
    } catch {
      if (Platform.OS === 'web') {
        setAudioNeedsUnlock(true);
      }
    }

    if (Platform.OS === 'web') {
      const checkTimer = setTimeout(() => {
        if (!audioPlayer.playing && !isMuted) {
          setAudioNeedsUnlock(true);
        }
      }, 450);
      return () => clearTimeout(checkTimer);
    }
  }, [activeFlight, audioPlayer, isMuted, volumeLevel]);

  const handleSelectAmbientSound = (id: AmbientSoundId) => {
    setSelectedSound(id);
    setAudioNeedsUnlock(false);
    void Haptics.selectionAsync();
    const track = AMBIENT_TRACKS.find((t) => t.id === id);
    if (!track || !track.asset) {
      audioPlayer.pause();
      return;
    }
    try {
      audioPlayer.replace(track.asset);
      audioPlayer.loop = true;
      audioPlayer.volume = isMuted ? 0 : volumeLevel;
      audioPlayer.play();
      playCabinChimeWeb();
    } catch {
      // Safe guard if audio focus denied
    }
  };

  const handleActivateCabinAudio = () => {
    setAudioNeedsUnlock(false);
    setIsMuted(false);
    const targetId = selectedSound === 'none' ? 'cabin' : selectedSound;
    handleSelectAmbientSound(targetId);
  };

  useEffect(() => {
    return () => {
      try {
        audioPlayer.pause();
      } catch {}
    };
  }, [audioPlayer]);

  // Disable Android hardware back press accidentally exiting flight
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  // Live Aircraft Room Passengers Realtime Subscription (Works in Cloud & Local Demo Rooms)
  useEffect(() => {
    if (!activeFlight?.roomCode) return;
    const roomCode = activeFlight.roomCode;
    const loadParticipants = () => {
      void fetchCoPilotParticipants(roomCode).then(setCoPilots);
    };
    loadParticipants();
    const channel = isSupabaseConfigured
      ? subscribeCoPilotRoom(roomCode, loadParticipants)
      : null;
    return () => {
      void channel?.unsubscribe();
    };
  }, [activeFlight?.roomCode]);

  // Merge current student + live friends into cabin passenger array
  const cabinPassengers = useMemo<AircraftPassenger[]>(() => {
    if (!activeFlight || !profile) return [];
    const list: AircraftPassenger[] = coPilots.map((p) => ({
      session_id: p.user_id,
      user_id: p.user_id,
      seat_number: p.seat_number,
      status: p.status,
      live_status:
        p.live_status ??
        (p.status === 'completed'
          ? 'completed'
          : p.status === 'aborted'
          ? 'aborted'
          : 'studying'),
      study_subject: p.study_subject ?? activeFlight.studySubject,
      completed_minutes: p.completed_minutes ?? 0,
      full_name: p.full_name,
      avatar_id: p.avatar_id,
      passport_edition: p.passport_edition,
      joined_at: p.joined_at ?? new Date(activeFlight.startedAt).toISOString(),
    }));

    const myElapsedMinutes = Math.max(
      0,
      Math.floor((nowMs - activeFlight.startedAt) / 60_000)
    );
    const myCurrentLiveStatus =
      activeFlight.segments.length > 0 &&
      resolveActiveSegment(
        activeFlight.segments,
        Math.max(0, Math.floor((nowMs - activeFlight.startedAt) / 1000))
      ).currentSegment.type === 'break'
        ? ('break' as const)
        : ('studying' as const);

    const existingIdx = list.findIndex((p) => p.user_id === profile.id);
    const myPassenger: AircraftPassenger = {
      session_id: activeFlight.sessionId,
      user_id: profile.id,
      seat_number: activeFlight.seatNumber || '1A',
      status: 'in_progress',
      live_status: myCurrentLiveStatus,
      study_subject: activeFlight.studySubject || 'دراسة عامة',
      completed_minutes: myElapsedMinutes,
      full_name: profile.full_name,
      avatar_id: profile.avatar_id,
      passport_edition: profile.passport_edition,
      joined_at: new Date(activeFlight.startedAt).toISOString(),
    };

    if (existingIdx >= 0) {
      list[existingIdx] = myPassenger;
    } else {
      list.unshift(myPassenger);
    }
    return list;
  }, [activeFlight, coPilots, nowMs, profile]);

  const roomTelemetry = useMemo(() => {
    let studying = 0;
    let onBreak = 0;
    let finished = 0;
    let stopped = 0;
    for (const p of cabinPassengers) {
      const ls = p.live_status ?? 'studying';
      if (ls === 'completed' || p.status === 'completed') finished++;
      else if (ls === 'aborted' || p.status === 'aborted') stopped++;
      else if (ls === 'break') onBreak++;
      else studying++;
    }
    return { studying, onBreak, finished, stopped };
  }, [cabinPassengers]);

  const handleShareAircraftLink = async () => {
    if (!activeFlight || !profile) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await shareFlightRoomLink({
        roomCode: activeFlight.roomCode,
        pilotName: profile.full_name,
        originCity: activeFlight.originCity,
        destinationName: activeFlight.country.nameAr,
        seatNumber: activeFlight.seatNumber || '1A',
        durationMinutes: activeFlight.currentLegMinutes,
        passportNumber: profile.passport_number,
      });
    } catch {
      Alert.alert('تعذرت المشاركة', 'حدث خطأ أثناء مشاركة رابط الطيارة.');
    }
  };

  const handleCopyAircraftLink = async () => {
    if (!activeFlight) return;
    await copyFlightRoomLink(activeFlight.roomCode);
    setCopiedLink(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  // Handle Emergency Abort triggered either from In-Flight UI or Native Kotlin Overlay
  const executeEmergencyLanding = useCallback(
    async (triggeredFromOverlay = false) => {
      if (finalizingRef.current || !activeFlight) return;
      finalizingRef.current = true;
      try {
        audioPlayer.pause();
      } catch {}
      await AppBlockerBridge.stopBlocking();
      await AppBlockerBridge.clearEmergencyAbortFlag();
      await cancelActiveFlightNotifications();
      void abortFlightSessionOnServer(activeFlight.sessionId);
      setActiveFlight(null);

      if (triggeredFromOverlay) {
        Alert.alert(
          'تم الهبوط الاضطراري',
          `تم إلغاء رحلتك إلى ${activeFlight.country.nameAr} وخسارة ختم الدولة.`
        );
      }
      navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
    },
    [activeFlight, audioPlayer, navigation, setActiveFlight]
  );

  // Listen for Native Kotlin Overlay Emergency Landing event + AppState resume check
  useEffect(() => {
    const sub = AppBlockerBridge.subscribeEmergencyLanding(() => {
      void executeEmergencyLanding(true);
    });

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void AppBlockerBridge.getBlockingStatus().then((status) => {
          if (status?.emergencyAborted) {
            void executeEmergencyLanding(true);
          }
        });
      }
    });

    return () => {
      sub?.remove();
      appStateSub.remove();
    };
  }, [executeEmergencyLanding]);

  // Build exact per-subject study minutes breakdown upon completion
  const computeFinalSubjectBreakdown = useCallback(
    (flushDeltaSeconds: number) => {
      const mergedSeconds: Record<string, number> = {
        ...(activeFlight?.subjectSeconds ?? {}),
      };
      if (flushDeltaSeconds > 0) {
        mergedSeconds[activeSubjectLabel] =
          (mergedSeconds[activeSubjectLabel] ?? 0) + flushDeltaSeconds;
      }

      const legMinutes = Math.max(1, activeFlight?.currentLegMinutes ?? 25);
      const totalRecordedSec = Object.values(mergedSeconds).reduce(
        (acc, val) => acc + Math.max(0, val),
        0
      );

      const subjectMinutes: Record<string, number> = {};
      if (totalRecordedSec >= 60) {
        for (const [subj, sec] of Object.entries(mergedSeconds)) {
          if (sec > 0) {
            subjectMinutes[subj] = Math.max(1, Math.round(sec / 60));
          }
        }
        // Keep unstarted planned subjects out only if they had 0 study, or ensure current exists
        if (Object.keys(subjectMinutes).length === 0) {
          subjectMinutes[activeSubjectLabel] = legMinutes;
        }
      } else {
        // Short test/demo session: distribute legMinutes proportionally across touched or planned subjects
        const activeEntries = Object.entries(mergedSeconds).filter(([, sec]) => sec > 0);
        if (activeEntries.length > 0 && totalRecordedSec > 0) {
          let assigned = 0;
          activeEntries.forEach(([subj, sec], idx) => {
            if (idx === activeEntries.length - 1) {
              subjectMinutes[subj] = Math.max(1, legMinutes - assigned);
            } else {
              const part = Math.max(1, Math.round((sec / totalRecordedSec) * legMinutes));
              subjectMinutes[subj] = part;
              assigned += part;
            }
          });
        } else if (flightSubjects.length > 1) {
          const base = Math.max(1, Math.floor(legMinutes / flightSubjects.length));
          let remainder = Math.max(0, legMinutes - base * flightSubjects.length);
          flightSubjects.forEach((subj) => {
            const extra = remainder > 0 ? 1 : 0;
            if (remainder > 0) remainder -= 1;
            subjectMinutes[subj] = base + extra;
          });
        } else {
          subjectMinutes[activeSubjectLabel] = legMinutes;
        }
      }

      const studiedList = Array.from(
        new Set([...flightSubjects, ...Object.keys(subjectMinutes)])
      );
      return { subjectMinutes, studiedList };
    },
    [activeFlight?.currentLegMinutes, activeFlight?.subjectSeconds, activeSubjectLabel, flightSubjects]
  );

  // Complete flight cleanly on landing
  const finalizeSuccessfulLanding = useCallback(async () => {
    if (finalizingRef.current || !activeFlight) return;
    finalizingRef.current = true;

    const now = Date.now();
    const unFlushedSec =
      lastBreakStateRef.current === true
        ? 0
        : Math.max(0, Math.floor((now - lastSubjectTickRef.current) / 1000));
    lastSubjectTickRef.current = now;
    if (unFlushedSec > 0) {
      recordActiveSubjectElapsed(activeSubjectLabel, unFlushedSec);
    }
    const { subjectMinutes, studiedList } = computeFinalSubjectBreakdown(unFlushedSec);
    const combinedSubjectSummary = studiedList.join(' + ');

    try {
      audioPlayer.pause();
    } catch {}
    await AppBlockerBridge.stopBlocking();
    await cancelActiveFlightNotifications();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const isFinalLeg = activeFlight.currentLegIndex >= activeFlight.totalLegs;

    // Update or clear local Multi-Leg Transit state
    if (activeFlight.totalLegs > 1) {
      const existingTransit = transitFlights.find(
        (t) => t.sessionId === activeFlight.sessionId
      );
      if (isFinalLeg) {
        removeTransitFlight(activeFlight.sessionId);
      } else if (existingTransit) {
        upsertTransitFlight({
          ...existingTransit,
          completedLegs: activeFlight.currentLegIndex,
          completedMinutes:
            existingTransit.completedMinutes + activeFlight.currentLegMinutes,
        });
      }
    }

    let synced = false;
    let result = null;

    if (!isGuest && isSupabaseConfigured) {
      const rpcRes = await completeFlightSessionRPC({
        sessionId: activeFlight.sessionId,
        countryCode: activeFlight.country.code,
        countryName: activeFlight.country.nameAr,
        totalMinutes: activeFlight.totalFlightMinutes,
        legMinutes: activeFlight.currentLegMinutes,
        distanceKm: activeFlight.distanceKm,
        totalLegs: activeFlight.totalLegs,
        isFinalLeg,
        roomCode: activeFlight.roomCode,
        studySubject: combinedSubjectSummary || activeSubjectLabel,
        subjectMinutes,
      });
      synced = rpcRes.synced;
      result = rpcRes.result;
    }

    if (synced && profile?.id) {
      await hydrateUserData(profile.id);
    } else {
      applyLocalFlightCompletion({
        country: activeFlight.country,
        durationMinutes: activeFlight.currentLegMinutes,
        distanceKm: activeFlight.distanceKm,
        isFinalLeg,
        studySubject: combinedSubjectSummary || activeSubjectLabel,
        subjectMinutes,
        seatNumber: activeFlight.seatNumber,
        roomCode: activeFlight.roomCode,
      });
    }

    const xpEarned =
      result?.xp_earned ??
      activeFlight.currentLegMinutes * 10 + (isFinalLeg ? 150 : 40);

    setLastLandingSummary({
      country: activeFlight.country,
      originCity: activeFlight.originCity,
      distanceKm: activeFlight.distanceKm,
      durationMinutes: activeFlight.currentLegMinutes,
      sessionId: result?.session_id ?? activeFlight.sessionId,
      roomCode: activeFlight.roomCode,
      seatNumber: activeFlight.seatNumber || '1A',
      studySubject: combinedSubjectSummary || activeSubjectLabel,
      studySubjects: studiedList,
      subjectMinutes,
      isFinalLeg,
      currentLegIndex: activeFlight.currentLegIndex,
      totalLegs: activeFlight.totalLegs,
      xpEarned,
      synced,
      completion: result,
      landedAt: Date.now(),
    });

    setActiveFlight(null);
    navigation.replace('Landing');
  }, [
    activeFlight,
    activeSubjectLabel,
    applyLocalFlightCompletion,
    audioPlayer,
    computeFinalSubjectBreakdown,
    hydrateUserData,
    isGuest,
    navigation,
    profile?.id,
    recordActiveSubjectElapsed,
    removeTransitFlight,
    setActiveFlight,
    setLastLandingSummary,
    transitFlights,
    upsertTransitFlight,
  ]);

  // 1-second flight clock tick
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const elapsedSeconds = activeFlight
    ? Math.max(0, Math.floor((nowMs - activeFlight.startedAt) / 1000))
    : 0;

  const progressState = activeFlight
    ? resolveActiveSegment(activeFlight.segments, elapsedSeconds)
    : null;

  const isBreakActive = progressState?.currentSegment.type === 'break';

  // Desktop Web Cockpit: Live Browser Tab Countdown, Fullscreen, Shortcuts & Tab-Leave Shield
  useEffect(() => {
    if (Platform.OS !== 'web' || !activeFlight || !progressState) return;
    updateBrowserTabFlightTitle({
      timerLabel: formatTimerHMS(progressState.segmentRemainingSeconds),
      isBreak: isBreakActive,
      originCity: activeFlight.originCity,
      destinationName: activeFlight.country.nameAr,
    });
  }, [activeFlight, isBreakActive, progressState]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    if (webShieldConfig.autoFullscreenOnTakeoff) {
      void enterWebFullscreen();
    }
    const unsubFs = subscribeWebFullscreenChange(setIsFullscreen);

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'f' || e.key === 'F') {
        void toggleWebFullscreen();
      } else if (e.key === 'm' || e.key === 'M') {
        setIsMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      unsubFs();
      window.removeEventListener('keydown', onKeyDown);
      restoreBrowserTabTitle();
    };
  }, [webShieldConfig.autoFullscreenOnTakeoff]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !activeFlight) return;
    const onVisibilityChange = () => {
      if (document.hidden && !isBreakActive) {
        setTabSwitches((prev) => prev + 1);
        if (webShieldConfig.tabSwitchAlerts) {
          notifyTabLeaveDistraction(activeFlight.country.nameAr);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [activeFlight, isBreakActive, webShieldConfig.tabSwitchAlerts]);

  const webFocusScore = Math.max(40, 100 - tabSwitches * 5);

  // Synchronize Break vs Study mode with Native Kotlin AppBlockerService & Live Peer Status
  useEffect(() => {
    if (!activeFlight || progressState === null) return;
    if (lastBreakStateRef.current !== isBreakActive) {
      if (isBreakActive && lastBreakStateRef.current === false) {
        const now = Date.now();
        const delta = Math.max(0, Math.floor((now - lastSubjectTickRef.current) / 1000));
        if (delta > 0) {
          recordActiveSubjectElapsed(activeSubjectLabel, delta);
        }
      }
      lastSubjectTickRef.current = Date.now();
      lastBreakStateRef.current = isBreakActive;
      void AppBlockerBridge.setBreakMode(
        isBreakActive,
        activeFlight.flightEndTimestamp
      );
      void updateFlightLiveStatusRPC(
        activeFlight.sessionId,
        isBreakActive ? 'break' : 'studying'
      );
      if (isBreakActive) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        // Only show a calm break-time ad if cooldown (>= 45 min) & daily cap (<= 3/day) allow
        if (!profile?.is_pro && canShowCalmMilestoneAd()) {
          markCalmMilestoneAdShown(false);
          setTimeout(() => setNativeAdModalVisible(true), 350);
        }
      } else {
        setNativeAdModalVisible(false);
        if (elapsedSeconds > 5) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }
      }
    }
  }, [
    activeFlight,
    activeSubjectLabel,
    elapsedSeconds,
    isBreakActive,
    profile?.is_pro,
    progressState,
    recordActiveSubjectElapsed,
    setNativeAdModalVisible,
  ]);

  // Flush elapsed study seconds into the current subject every 15s
  useEffect(() => {
    if (!activeFlight || isBreakActive || finalizingRef.current) return;
    const now = Date.now();
    const delta = Math.floor((now - lastSubjectTickRef.current) / 1000);
    if (delta >= 15) {
      lastSubjectTickRef.current = now;
      recordActiveSubjectElapsed(activeSubjectLabel, delta);
    }
  }, [activeFlight, activeSubjectLabel, isBreakActive, nowMs, recordActiveSubjectElapsed]);

  const flushCurrentSubjectElapsed = useCallback(() => {
    if (!activeFlight || isBreakActive || finalizingRef.current) {
      lastSubjectTickRef.current = Date.now();
      return;
    }
    const now = Date.now();
    const delta = Math.max(0, Math.floor((now - lastSubjectTickRef.current) / 1000));
    lastSubjectTickRef.current = now;
    if (delta > 0) {
      recordActiveSubjectElapsed(activeSubjectLabel, delta);
    }
  }, [activeFlight, activeSubjectLabel, isBreakActive, recordActiveSubjectElapsed]);

  const handleSwitchSubject = (targetIndex: number) => {
    if (targetIndex === activeSubjectIndex) return;
    flushCurrentSubjectElapsed();
    switchActiveFlightSubject(targetIndex);
    const nextSubject = flightSubjects[targetIndex];
    if (activeFlight && nextSubject) {
      void updateFlightLiveStatusRPC(
        activeFlight.sessionId,
        isBreakActive ? 'break' : 'studying',
        nextSubject
      );
    }
    void Haptics.selectionAsync();
  };

  const handleAdvanceNextSubject = () => {
    if (flightSubjects.length <= 1) return;
    const nextIdx = (activeSubjectIndex + 1) % flightSubjects.length;
    handleSwitchSubject(nextIdx);
  };

  const handleAddOrFocusSubjectInFlight = (subjectName: string) => {
    flushCurrentSubjectElapsed();
    addSubjectToActiveFlight(subjectName, true);
    if (activeFlight) {
      void updateFlightLiveStatusRPC(
        activeFlight.sessionId,
        isBreakActive ? 'break' : 'studying',
        subjectName
      );
    }
    void Haptics.selectionAsync();
    setSubjectModalVisible(false);
  };

  // Auto-trigger Landing once timer completes
  useEffect(() => {
    if (progressState?.isFinished && !finalizingRef.current) {
      void finalizeSuccessfulLanding();
    }
  }, [finalizeSuccessfulLanding, progressState?.isFinished]);

  if (!activeFlight || !progressState) {
    return null;
  }

  const distanceCovered = Math.round(
    activeFlight.distanceKm * progressState.overallProgress
  );
  const progressPct = Math.round(progressState.overallProgress * 100);
  const pRatio = progressState.overallProgress;
  const flightPhaseLabel =
    pRatio < 0.12
      ? 'إقلاع وصعود تدريجي'
      : pRatio <= 0.85
      ? 'تحليق مستقر في الأجواء'
      : 'اقتراب واستعداد للهبوط';
  const altitudeFt =
    pRatio < 0.12
      ? Math.round(6500 + (pRatio / 0.12) * 31500)
      : pRatio <= 0.85
      ? 38000
      : Math.max(2400, Math.round(38000 - ((pRatio - 0.85) / 0.15) * 35600));
  const speedKmh =
    pRatio < 0.12
      ? Math.round(540 + (pRatio / 0.12) * 305)
      : pRatio <= 0.85
      ? 845
      : Math.round(845 - ((pRatio - 0.85) / 0.15) * 415);
  const departureClock = formatClockHHMM(activeFlight.startedAt);
  const arrivalClock = formatClockHHMM(activeFlight.flightEndTimestamp);
  const activeSoundLabel =
    AMBIENT_TRACKS.find((t) => t.id === selectedSound)?.labelAr ?? 'مقصورة الطائرة';
  const flightLinks = buildFlightRoomLinks(activeFlight.roomCode);

  const confirmEmergencyPrompt = () => {
    Alert.alert(
      'تأكيد الهبوط الاضطراري',
      `هل أنت متأكد من إلغاء رحلتك إلى ${activeFlight.country.nameAr}؟ ستخسر ختم الدولة ولن تُحتسب هذه الجلسة.`,
      [
        { text: 'مواصلة الدراسة', style: 'cancel' },
        {
          text: 'هبوط اضطراري الآن',
          style: 'destructive',
          onPress: () => void executeEmergencyLanding(false),
        },
      ]
    );
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ResponsiveContainer>
        <ScrollView
          scrollEnabled={!isGlobeDragging}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: horizontalPadding },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Top Status Pill + Seat Badge */}
          <View style={styles.topStatusRow}>
            <View
              style={[
                styles.statusBadge,
                {
                  borderColor: isBreakActive ? COLORS.emerald : COLORS.skyCyan,
                  backgroundColor: isBreakActive
                    ? COLORS.emeraldSoft
                    : COLORS.skyCyanSoft,
                },
              ]}
            >
              <ShieldCheck
                color={isBreakActive ? COLORS.emerald : COLORS.skyCyan}
                size={15}
              />
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: isBreakActive ? COLORS.emerald : COLORS.skyCyan },
                ]}
              >
                {isBreakActive
                  ? 'استراحة • الحظر متوقف'
                  : activeFlight.blockerMode === 'WHITELIST'
                  ? 'تركيز صارم • نشط'
                  : 'حظر المشتتات • نشط'}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {Platform.OS === 'web' && (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => void toggleWebFullscreen()}
                  accessibilityLabel={isFullscreen ? 'إنهاء ملء الشاشة' : 'وضع ملء الشاشة'}
                  style={styles.webFsBtn}
                >
                  {isFullscreen ? (
                    <Minimize2 color={COLORS.textPrimary} size={14} />
                  ) : (
                    <Maximize2 color={COLORS.textPrimary} size={14} />
                  )}
                  <Text style={styles.webFsText}>
                    {isFullscreen ? 'تصغير' : 'ملء الشاشة'}
                  </Text>
                </TouchableOpacity>
              )}
              <View style={styles.seatTopBadge}>
                <Armchair color={COLORS.gold} size={14} />
                <Text style={styles.seatTopText}>
                  مقعد {activeFlight.seatNumber || '1A'}
                </Text>
              </View>
            </View>
          </View>

          {/* Route Headline */}
          <View style={styles.routeTitleBox}>
            <Text style={styles.routeHeading}>
              {activeFlight.originCity} ← {activeFlight.country.nameAr}
            </Text>
            <Text style={styles.routeSub}>
              الرحلة {ltrIsolate(`SD-${activeFlight.roomCode}`)} ·{' '}
              {ltrIsolate(activeFlight.aircraftName || 'SkyDesk A350')}
              {activeFlight.totalLegs > 1
                ? ` · محطة ${activeFlight.currentLegIndex}/${activeFlight.totalLegs}`
                : ''}
            </Text>
          </View>

          {/* Aviation Cabin Announcement & Seatbelt Sign Banner */}
          <GlassCard
            style={styles.cabinBannerCard}
            accentBorder={isBreakActive ? COLORS.emerald : COLORS.gold}
          >
            <View style={styles.cabinBannerTop}>
              <View style={styles.cabinCrewBadge}>
                <Plane color={COLORS.gold} size={14} />
                <Text style={styles.cabinCrewTitle}>
                  مقصورة الطيران · {flightPhaseLabel}
                </Text>
              </View>
              <View
                style={[
                  styles.seatbeltPill,
                  isBreakActive ? styles.seatbeltPillOff : styles.seatbeltPillOn,
                ]}
              >
                <Text
                  style={[
                    styles.seatbeltText,
                    { color: isBreakActive ? COLORS.emerald : COLORS.gold },
                  ]}
                >
                  {isBreakActive ? 'الحزام مفكوك • استراحة' : 'حزام التركيز مُضاء'}
                </Text>
              </View>
            </View>

            <Text style={styles.captainIntercomText}>
              {isBreakActive
                ? `نداء الطاقم: حان وقت الاستراحة القصيرة على متن رحلة ${activeFlight.country.nameAr}. يمكنك استخدام الهاتف حتى عودة مؤشر التركيز.`
                : `نداء الكابتن: أهلاً بك في مقعدك (${activeFlight.seatNumber || '1A'}) متجهاً إلى ${activeFlight.country.nameAr} (${activeFlight.country.iata}). الارتفاع الحالي ${altitudeFt.toLocaleString('en-US')} قدم بسرعة ${speedKmh} كم/س.`}
            </Text>

            <View style={styles.cabinIntercomFooter}>
              {audioNeedsUnlock ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleActivateCabinAudio}
                  style={styles.unlockAudioBtn}
                >
                  <Volume2 color={COLORS.ctaText} size={14} />
                  <Text style={styles.unlockAudioText}>
                    تشغيل صوت مقصورة الطائرة والطاقم الآن
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.audioLivePill}>
                  <Volume2
                    color={isMuted || selectedSound === 'none' ? COLORS.textMuted : COLORS.emerald}
                    size={13}
                  />
                  <Text style={styles.audioLiveText}>
                    {isMuted || selectedSound === 'none'
                      ? 'صوت المقصورة صامت حالياً'
                      : `صوت المقصورة نشط: ${activeSoundLabel}`}
                  </Text>
                </View>
              )}

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleShareAircraftLink}
                style={styles.cabinQuickShareBtn}
              >
                <Share2 color={COLORS.skyCyan} size={13} />
                <Text style={styles.cabinQuickShareText}>مشاركة الطيارة</Text>
              </TouchableOpacity>
            </View>
          </GlassCard>

          {/* Interactive Mid-Flight Multi-Subject Deck */}
          <GlassCard style={styles.subjectDeckCard}>
            <View style={styles.subjectDeckTop}>
              <View style={styles.subjectDeckTitleRow}>
                <BookOpen color={COLORS.skyCyan} size={14} />
                <Text style={styles.subjectDeckLabel} numberOfLines={1}>
                  تدرس الآن: <Text style={{ color: COLORS.skyCyan }}>{activeSubjectLabel}</Text>
                </Text>
                <View style={styles.subjectDeckCountBadge}>
                  <Text style={styles.subjectDeckCountText}>
                    {activeSubjectIndex + 1}/{flightSubjects.length}
                  </Text>
                </View>
              </View>

              <View style={styles.subjectDeckActions}>
                {flightSubjects.length > 1 && (
                  <TouchableOpacity
                    activeOpacity={0.82}
                    onPress={handleAdvanceNextSubject}
                    style={styles.subjectNextBtn}
                    accessibilityLabel="الانتقال للمادة التالية"
                  >
                    <Text style={styles.subjectNextText}>التالية</Text>
                    <ChevronLeft color={COLORS.skyCyan} size={13} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => {
                    blurActiveElementWeb();
                    setSubjectModalVisible(true);
                  }}
                  style={styles.subjectAddBtn}
                  accessibilityLabel="إضافة أو تعديل المواد الدراسية"
                >
                  <Plus color={COLORS.gold} size={13} />
                  <Text style={styles.subjectAddText}>إضافة / تغيير</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.subjectPillsRow}>
              {flightSubjects.map((subj, idx) => {
                const isSelected = idx === activeSubjectIndex;
                const livePendingDelta =
                  isSelected && !isBreakActive
                    ? Math.max(0, Math.floor((nowMs - lastSubjectTickRef.current) / 1000))
                    : 0;
                const subjSeconds = (activeFlight.subjectSeconds?.[subj] ?? 0) + livePendingDelta;
                const subjMins = Math.floor(subjSeconds / 60);
                return (
                  <TouchableOpacity
                    key={subj}
                    activeOpacity={0.8}
                    onPress={() => handleSwitchSubject(idx)}
                    style={[
                      styles.subjectPill,
                      isSelected && styles.subjectPillActive,
                    ]}
                  >
                    <View
                      style={[
                        styles.subjectPillDot,
                        {
                          backgroundColor: isSelected
                            ? isBreakActive
                              ? COLORS.emerald
                              : COLORS.skyCyan
                            : COLORS.textMuted,
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.subjectPillText,
                        isSelected && styles.subjectPillTextActive,
                      ]}
                    >
                      {subj}
                    </Text>
                    <Text
                      style={[
                        styles.subjectPillMin,
                        isSelected && styles.subjectPillMinActive,
                      ]}
                    >
                      {subjMins} د
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </GlassCard>

          <View style={useSplitCockpit ? styles.splitInFlight : styles.stackInFlight}>
          <View style={useSplitCockpit ? styles.splitCol : styles.stackCol}>
          {/* Live 3D Globe Tracking Plane Progress */}
          <View style={styles.globeFrame}>
            <Globe3D
              originLat={activeFlight.originLat}
              originLng={activeFlight.originLng}
              originCity={activeFlight.originCity}
              selectedCountry={activeFlight.country}
              onSelectCountry={() => {}}
              flightProgress={progressState.overallProgress}
              interactivePick={false}
              followPlane
              onSharePress={() => void handleShareAircraftLink()}
              onInteractionChange={setIsGlobeDragging}
              height={useSplitCockpit ? 268 : 230}
            />
          </View>

          {/* Digital Cockpit Countdown & Gradual Flight Radar Card */}
          <GlassCard
            strong
            style={styles.timerCard}
            accentBorder={isBreakActive ? COLORS.emerald : COLORS.glassBorderAccent}
          >
            <Text style={styles.segmentKicker}>
              {isBreakActive
                ? 'استراحة قصيرة — تنفس واستعد للمرحلة التالية'
                : 'الوقت المتبقي للجلسة الحالية'}
            </Text>
            <Text
              style={[
                styles.mainTimer,
                isBreakActive ? { color: COLORS.emerald } : null,
              ]}
            >
              {formatTimerHMS(progressState.segmentRemainingSeconds)}
            </Text>

            {/* Visual Gradual Origin -> Moving Plane -> Destination Corridor */}
            <View style={styles.corridorTimelineBox}>
              <View style={styles.corridorEndpointsRow}>
                <View style={styles.corridorEndpoint}>
                  <Text style={styles.corridorCity}>{activeFlight.originCity}</Text>
                  <Text style={styles.corridorClock}>إقلاع {ltrIsolate(departureClock)}</Text>
                </View>
                <Text style={styles.corridorPhaseTag}>{flightPhaseLabel}</Text>
                <View style={[styles.corridorEndpoint, { alignItems: 'flex-end' }]}>
                  <Text style={styles.corridorCity}>{activeFlight.country.nameAr}</Text>
                  <Text style={styles.corridorClock}>وصول {ltrIsolate(arrivalClock)}</Text>
                </View>
              </View>

              <View style={styles.corridorTrackWrap}>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${Math.max(3, progressPct)}%`,
                        backgroundColor: COLORS.gold,
                      },
                    ]}
                  />
                </View>
                <View style={styles.corridorOverlayRow} pointerEvents="none">
                  <View
                    style={{
                      width: `${Math.min(97, Math.max(4, progressPct))}%`,
                      alignItems: 'flex-end',
                    }}
                  >
                    <View style={styles.corridorPlaneMarker}>
                      <Plane color={COLORS.gold} size={12} />
                    </View>
                  </View>
                </View>
              </View>
            </View>

            <View style={styles.telemetryRow}>
              <View style={styles.telemetryCell}>
                <Text style={styles.telemetryLabel}>متبقي للهبوط</Text>
                <Text style={styles.telemetryValue}>
                  {formatTimerHMS(progressState.totalRemainingSeconds)}
                </Text>
              </View>
              <View style={styles.telemetryCell}>
                <Text style={styles.telemetryLabel}>الارتفاع · السرعة</Text>
                <Text style={styles.telemetryValue}>
                  {altitudeFt.toLocaleString('en-US')} قدم · {speedKmh} كم/س
                </Text>
              </View>
              <View style={styles.telemetryCell}>
                <Text style={styles.telemetryLabel}>المسافة ({progressPct}%)</Text>
                <Text style={[styles.telemetryValue, { color: COLORS.gold }]}>
                  {distanceCovered.toLocaleString('en-US')} /{' '}
                  {activeFlight.distanceKm.toLocaleString('en-US')} كم
                </Text>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() =>
                void openRouteInGoogleMaps(
                  activeFlight.originLat,
                  activeFlight.originLng,
                  activeFlight.country.lat,
                  activeFlight.country.lng
                )
              }
              style={styles.inFlightMapsBtn}
            >
              <ExternalLink color={COLORS.emerald} size={14} />
              <Text style={styles.inFlightMapsText}>
                عرض المسافة بين موقعك و{activeFlight.country.nameAr} على Google Maps
              </Text>
            </TouchableOpacity>

            {Platform.OS === 'web' && (
              <View style={styles.webShieldBar}>
                <View style={styles.webShieldLeft}>
                  <Monitor color={COLORS.skyCyan} size={14} />
                  <Text style={styles.webShieldText}>
                    {tabSwitches === 0
                      ? 'درع التركيز للكمبيوتر نشط · لم تغادر التبويب'
                      : `غادرت تبويب الدراسة ${tabSwitches} مرة`}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.webShieldScore,
                    {
                      color:
                        webFocusScore >= 90
                          ? COLORS.emerald
                          : webFocusScore >= 70
                          ? COLORS.gold
                          : COLORS.danger,
                    },
                  ]}
                >
                  تركيز {webFocusScore}%
                </Text>
              </View>
            )}
          </GlassCard>
          </View>

          <View style={useSplitCockpit ? styles.splitCol : styles.stackCol}>
          {/* Live Aircraft Room / Shared Study Room & Real-Time Peer Statuses */}
          <GlassCard style={styles.cabinCard} accentBorder={COLORS.gold}>
            <View style={styles.cabinHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Users color={COLORS.gold} size={18} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.cabinTitle}>
                    {activeFlight.roomVisibility === 'private'
                      ? 'رحلة خاصة · ادعُ أصدقاءك'
                      : 'غرفة دراسة وطيارة حية'}{' '}
                    · {ltrIsolate(activeFlight.roomCode)}
                  </Text>
                  <Text style={styles.cabinSub} numberOfLines={1}>
                    {flightLinks.webLink}
                  </Text>
                </View>
              </View>
              <View style={styles.onboardPill}>
                <Text style={styles.onboardText}>{cabinPassengers.length}/24</Text>
              </View>
            </View>

            {/* Live Room Telemetry Strip: Who is Studying / Break / Finished / Stopped */}
            <View style={styles.peerSummaryStrip}>
              <View style={[styles.peerStatBadge, { backgroundColor: COLORS.emeraldSoft }]}>
                <Text style={[styles.peerStatText, { color: COLORS.emerald }]}>
                  ● {roomTelemetry.studying} يدرس الآن
                </Text>
              </View>
              {roomTelemetry.onBreak > 0 && (
                <View style={[styles.peerStatBadge, { backgroundColor: COLORS.goldSoft }]}>
                  <Text style={[styles.peerStatText, { color: COLORS.gold }]}>
                    ☕ {roomTelemetry.onBreak} استراحة
                  </Text>
                </View>
              )}
              {roomTelemetry.finished > 0 && (
                <View style={[styles.peerStatBadge, { backgroundColor: COLORS.skyCyanSoft }]}>
                  <Text style={[styles.peerStatText, { color: '#93C5FD' }]}>
                    ✓ {roomTelemetry.finished} أنهى
                  </Text>
                </View>
              )}
              {roomTelemetry.stopped > 0 && (
                <View style={[styles.peerStatBadge, { backgroundColor: COLORS.dangerSoft }]}>
                  <Text style={[styles.peerStatText, { color: '#FCA5A5' }]}>
                    ■ {roomTelemetry.stopped} توقف
                  </Text>
                </View>
              )}
            </View>

            {/* Share Flight Room Link + Copy Link */}
            <View style={styles.shareLinkRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleShareAircraftLink}
                style={styles.shareFlightBtn}
              >
                <Share2 color={COLORS.textDark} size={16} />
                <Text style={styles.shareFlightText}>دعوة الأصدقاء للغرفة</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleCopyAircraftLink}
                style={styles.copyFlightBtn}
              >
                {copiedLink ? (
                  <Check color={COLORS.emerald} size={16} />
                ) : (
                  <Copy color={COLORS.textPrimary} size={16} />
                )}
                <Text
                  style={[
                    styles.copyFlightText,
                    copiedLink && { color: COLORS.emerald },
                  ]}
                >
                  {copiedLink ? 'نُسخ' : 'نسخ'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Detailed Live Peer Study Feed */}
            <View style={styles.peerRosterList}>
              {cabinPassengers.map((p) => {
                const ls = p.live_status ?? 'studying';
                const isMe = p.user_id === profile?.id;
                const badgeCfg =
                  ls === 'completed' || p.status === 'completed'
                    ? { label: 'أنهى الدراسة', color: '#93C5FD', bg: COLORS.skyCyanSoft }
                    : ls === 'aborted' || p.status === 'aborted'
                    ? { label: 'أوقف الدراسة', color: '#FCA5A5', bg: COLORS.dangerSoft }
                    : ls === 'break'
                    ? { label: 'في استراحة', color: COLORS.gold, bg: COLORS.goldSoft }
                    : { label: 'يدرس الآن', color: COLORS.emerald, bg: COLORS.emeraldSoft };

                return (
                  <View
                    key={p.user_id}
                    style={[styles.peerRow, isMe && styles.peerRowMe]}
                  >
                    <AvatarBadge avatarId={p.avatar_id} size={30} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.peerRowName} numberOfLines={1}>
                        {p.full_name} {isMe ? '(أنت)' : ''}
                      </Text>
                      <Text style={styles.peerRowMeta} numberOfLines={1}>
                        مقعد {p.seat_number ?? '1A'} · {p.study_subject ?? 'دراسة عامة'} ·{' '}
                        {p.completed_minutes ?? 0} د
                      </Text>
                    </View>
                    <View style={[styles.peerStatusPill, { backgroundColor: badgeCfg.bg }]}>
                      <Text style={[styles.peerStatusText, { color: badgeCfg.color }]}>
                        {badgeCfg.label}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Expandable Live Cabin Seat Map */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setShowCabinMap((v) => !v)}
              style={styles.toggleCabinBtn}
            >
              <Text style={styles.toggleCabinText}>
                {showCabinMap
                  ? 'إخفاء خريطة مقاعد الطائرة'
                  : 'عرض خريطة مقاعد الطائرة الحية'}
              </Text>
              {showCabinMap ? (
                <ChevronUp color={COLORS.skyCyan} size={16} />
              ) : (
                <ChevronDown color={COLORS.skyCyan} size={16} />
              )}
            </TouchableOpacity>

            {showCabinMap && (
              <AircraftSeatMap
                selectedSeat={activeFlight.seatNumber || '1A'}
                passengers={cabinPassengers}
                myUserId={profile?.id}
                selectable={false}
                aircraftName={activeFlight.aircraftName || 'SkyDesk A350'}
              />
            )}
          </GlassCard>

          {/* Offline Ambient Sound Mixer */}
          <GlassCard style={styles.soundCard}>
            <View style={styles.soundHeader}>
              <View style={styles.soundTitleRow}>
                <Radio color={COLORS.skyCyan} size={17} />
                <Text style={styles.soundTitle}>الأصوات المحيطية (أوفلاين)</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsMuted((m) => !m)}
                accessibilityLabel={isMuted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
                style={styles.muteBtn}
              >
                {isMuted ? (
                  <VolumeX color={COLORS.textMuted} size={18} />
                ) : (
                  <Volume2 color={COLORS.skyCyan} size={18} />
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.volumeRow}>
              <Text style={styles.volumeLabel}>مستوى الصوت</Text>
              <View style={styles.volumeChipsRow}>
                {[
                  { label: 'هادئ', val: 0.3 },
                  { label: 'متوسط', val: 0.65 },
                  { label: 'عالٍ', val: 1.0 },
                ].map((lvl) => (
                  <TouchableOpacity
                    key={lvl.label}
                    onPress={() => {
                      setIsMuted(false);
                      setVolumeLevel(lvl.val);
                    }}
                    style={[
                      styles.volChip,
                      !isMuted && volumeLevel === lvl.val && styles.volChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.volChipText,
                        !isMuted && volumeLevel === lvl.val && { color: COLORS.skyCyan },
                      ]}
                    >
                      {lvl.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.soundGrid}>
              {AMBIENT_TRACKS.map((track) => {
                const active = selectedSound === track.id;
                return (
                  <TouchableOpacity
                    key={track.id}
                    activeOpacity={0.8}
                    onPress={() => handleSelectAmbientSound(track.id)}
                    style={[styles.soundChip, active && styles.soundChipActive]}
                  >
                    {track.id === 'cabin' && (
                      <Plane color={active ? COLORS.skyCyan : COLORS.textMuted} size={15} />
                    )}
                    {track.id === 'rain' && (
                      <CloudRain color={active ? COLORS.skyCyan : COLORS.textMuted} size={15} />
                    )}
                    {track.id === 'white_noise' && (
                      <Wind color={active ? COLORS.skyCyan : COLORS.textMuted} size={15} />
                    )}
                    {track.id === 'cafe' && (
                      <Coffee color={active ? COLORS.skyCyan : COLORS.textMuted} size={15} />
                    )}
                    {track.id === 'library' && (
                      <BookOpen color={active ? COLORS.skyCyan : COLORS.textMuted} size={15} />
                    )}
                    <Text
                      style={[
                        styles.soundChipText,
                        active && styles.soundChipTextActive,
                      ]}
                    >
                      {track.labelAr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </GlassCard>

          {!isSupabaseConfigured && (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => void finalizeSuccessfulLanding()}
              style={styles.demoLandBtn}
            >
              <Text style={styles.demoLandText}>
                إنهاء الرحلة الآن (معاينة الهبوط)
              </Text>
            </TouchableOpacity>
          )}

          {/* Emergency Landing Action */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={confirmEmergencyPrompt}
            style={styles.emergencyBtn}
          >
            <AlertTriangle color={COLORS.danger} size={17} strokeWidth={1.8} />
            <Text style={styles.emergencyText}>
              إنهاء اضطراري وإلغاء الرحلة
            </Text>
          </TouchableOpacity>
          </View>
          </View>
        </ScrollView>
        </ResponsiveContainer>

        {/* Bottom-Right Floating `+` Button inside the Airplane to Block/Unblock Apps Live */}
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => {
            blurActiveElementWeb();
            setBlockerModalVisible(true);
          }}
          accessibilityLabel="تعديل حظر التطبيقات وفك الحظر"
          style={styles.inFlightFab}
        >
          <View style={styles.inFlightFabBadge}>
            <Lock color={COLORS.ctaBg} size={10} />
            <Text style={styles.inFlightFabBadgeText}>
              {activeFlight.blockerPackages.length}
            </Text>
          </View>
          <Plus color={COLORS.ctaText} size={26} strokeWidth={2.5} />
        </TouchableOpacity>

        {/* In-Flight Live App Blocker & Categorized Unblock Modal */}
        <Modal visible={blockerModalVisible} animationType="slide" transparent>
          <View style={styles.modalBackdrop}>
            <GlassCard strong style={styles.blockerModalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <Lock color={COLORS.skyCyan} size={18} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalTitle}>حظر وفك حظر التطبيقات الآن</Text>
                    <Text style={styles.modalSub}>
                      أضف تطبيقاً للحظر أو فك الحظر عن تطبيق تحتاجه دون إيقاف الرحلة
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => setBlockerModalVisible(false)}
                  accessibilityLabel="إغلاق نافذة الحظر"
                >
                  <X color={COLORS.textSecondary} size={20} />
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 8 }}
              >
                <CategorizedAppBlockerPanel liveInFlightMode />
              </ScrollView>

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => setBlockerModalVisible(false)}
                style={styles.modalDoneBtn}
              >
                <Text style={styles.modalDoneText}>حفظ ومتابعة الدراسة</Text>
              </TouchableOpacity>
            </GlassCard>
          </View>
        </Modal>

        {/* Mid-Flight Live Subject Switcher & Add Course Modal */}
        <Modal visible={subjectModalVisible} animationType="slide" transparent>
          <View style={styles.modalBackdrop}>
            <GlassCard strong style={styles.blockerModalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <BookOpen color={COLORS.gold} size={18} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalTitle}>إدارة وتبديل المواد داخل الرحلة</Text>
                    <Text style={styles.modalSub}>
                      أضف مادة جديدة أو بدّل مسار دراستك فوراً مع احتساب وقت كل مادة تلقائياً
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => setSubjectModalVisible(false)}
                  accessibilityLabel="إغلاق نافذة المواد"
                >
                  <X color={COLORS.textSecondary} size={20} />
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 8 }}
              >
                <StudySubjectPlanner
                  inFlightMode
                  plannedMinutes={activeFlight.currentLegMinutes}
                  onPickOrAddInFlight={handleAddOrFocusSubjectInFlight}
                />
              </ScrollView>

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => setSubjectModalVisible(false)}
                style={styles.modalDoneBtn}
              >
                <Text style={styles.modalDoneText}>إغلاق ومتابعة الرحلة</Text>
              </TouchableOpacity>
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
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 14,
  },
  topStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  seatTopBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.goldSoft,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 99,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  seatTopText: {
    color: COLORS.gold,
    fontFamily: FONTS.extraBold,
    fontSize: 12,
  },
  routeTitleBox: {
    alignItems: 'center',
  },
  routeHeading: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 21,
  },
  routeSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 12,
    marginTop: 2,
  },
  globeFrame: {
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.2)',
    backgroundColor: 'rgba(5, 10, 20, 0.7)',
  },
  timerCard: {
    alignItems: 'center',
    gap: 10,
  },
  segmentKicker: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  mainTimer: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 44,
    letterSpacing: 1.5,
  },
  progressTrack: {
    width: '100%',
    height: 7,
    borderRadius: 99,
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: COLORS.skyCyan,
  },
  telemetryRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  telemetryCell: {
    alignItems: 'center',
    flex: 1,
  },
  telemetryLabel: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 10.5,
  },
  telemetryValue: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    marginTop: 2,
  },
  cabinCard: {
    gap: 12,
  },
  cabinHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cabinTitle: {
    color: COLORS.gold,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  cabinSub: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    textAlign: TEXT_ALIGN_START,
  },
  onboardPill: {
    backgroundColor: COLORS.goldSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  onboardText: {
    color: COLORS.gold,
    fontFamily: FONTS.extraBold,
    fontSize: 11.5,
  },
  shareLinkRow: {
    flexDirection: 'row',
    gap: 8,
  },
  shareFlightBtn: {
    flex: 1.8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.ctaBg,
    borderRadius: 11,
    paddingVertical: 11,
  },
  shareFlightText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  copyFlightBtn: {
    flex: 0.8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 12,
    paddingVertical: 11,
  },
  copyFlightText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  coPilotList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  coPilotChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  coPilotName: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    maxWidth: 110,
  },
  coPilotSeat: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.mono,
    fontSize: 11,
  },
  toggleCabinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
  },
  toggleCabinText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  soundCard: {
    gap: 12,
  },
  soundHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  volumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  volumeLabel: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  volumeChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  soundTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  soundTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  muteBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(2, 6, 23, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  soundGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  soundChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  soundChipActive: {
    borderColor: COLORS.skyCyan,
    backgroundColor: COLORS.skyCyanSoft,
  },
  soundChipText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  soundChipTextActive: {
    color: COLORS.skyCyan,
  },
  emergencyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.45)',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
  },
  emergencyText: {
    color: '#FCA5A5',
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  splitInFlight: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 18,
  },
  stackInFlight: {
    gap: 14,
  },
  splitCol: {
    flex: 1,
    gap: 14,
  },
  stackCol: {
    gap: 14,
  },
  demoLandBtn: {
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.emerald,
    backgroundColor: COLORS.emeraldSoft,
    alignItems: 'center',
  },
  demoLandText: {
    color: COLORS.emerald,
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  inFlightMapsBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    borderRadius: 12,
    paddingVertical: 9,
    marginTop: 4,
  },
  inFlightMapsText: {
    color: COLORS.emerald,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  missionPillInFlight: {
    marginTop: 6,
    backgroundColor: COLORS.skyCyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.32)',
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  missionPillInFlightText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  volChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(2, 6, 23, 0.6)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  volChipActive: {
    borderColor: COLORS.skyCyan,
    backgroundColor: COLORS.skyCyanSoft,
  },
  volChipText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  webFsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  webFsText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
  webShieldBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  webShieldLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  webShieldText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  webShieldScore: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  peerSummaryStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  peerStatBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  peerStatText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  peerRosterList: {
    gap: 7,
  },
  peerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  peerRowMe: {
    borderColor: 'rgba(59, 130, 246, 0.45)',
    backgroundColor: 'rgba(59, 130, 246, 0.08)',
  },
  peerRowName: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    textAlign: TEXT_ALIGN_START,
  },
  peerRowMeta: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    textAlign: TEXT_ALIGN_START,
  },
  peerStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 0,
  },
  peerStatusText: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  inFlightFab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.ctaBg,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 10,
  },
  inFlightFabBadge: {
    position: 'absolute',
    top: -4,
    left: -4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: COLORS.skyCyan,
    borderRadius: 99,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1.5,
    borderColor: COLORS.bgPrimary,
  },
  inFlightFabBadgeText: {
    color: COLORS.ctaBg,
    fontFamily: FONTS.extraBold,
    fontSize: 9.5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    padding: 16,
  },
  blockerModalCard: {
    maxHeight: '88%',
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 15.5,
    textAlign: TEXT_ALIGN_START,
  },
  modalSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  modalDoneBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: COLORS.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDoneText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
    fontSize: 14,
  },
  subjectDeckCard: {
    paddingVertical: 11,
    paddingHorizontal: 13,
    gap: 10,
  },
  subjectDeckTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  subjectDeckTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 160,
  },
  subjectDeckLabel: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    flexShrink: 1,
    textAlign: TEXT_ALIGN_START,
  },
  subjectDeckCountBadge: {
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 99,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  subjectDeckCountText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.mono,
    fontSize: 10,
  },
  subjectDeckActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subjectNextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.skyCyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  subjectNextText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  subjectAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.goldSoft,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.38)',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  subjectAddText: {
    color: COLORS.gold,
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  subjectPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  subjectPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  subjectPillActive: {
    borderColor: COLORS.skyCyan,
    backgroundColor: COLORS.skyCyanSoft,
  },
  subjectPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  subjectPillText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  subjectPillTextActive: {
    color: COLORS.textPrimary,
  },
  subjectPillMin: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 10.5,
  },
  subjectPillMinActive: {
    color: COLORS.skyCyan,
  },
  cabinBannerCard: {
    paddingVertical: 11,
    paddingHorizontal: 13,
    gap: 8,
  },
  cabinBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  cabinCrewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cabinCrewTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  seatbeltPill: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  seatbeltPillOn: {
    backgroundColor: COLORS.goldSoft,
    borderColor: 'rgba(250, 204, 21, 0.45)',
  },
  seatbeltPillOff: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: 'rgba(16, 185, 129, 0.45)',
  },
  seatbeltText: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  captainIntercomText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    lineHeight: 18,
    textAlign: TEXT_ALIGN_START,
  },
  cabinIntercomFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  unlockAudioBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.gold,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  unlockAudioText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  audioLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  audioLiveText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 11,
  },
  cabinQuickShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.skyCyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.38)',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  cabinQuickShareText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  corridorTimelineBox: {
    width: '100%',
    gap: 6,
    marginTop: 2,
  },
  corridorEndpointsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  corridorEndpoint: {
    minWidth: 72,
  },
  corridorCity: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  corridorClock: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 9.5,
  },
  corridorPhaseTag: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  corridorTrackWrap: {
    width: '100%',
    justifyContent: 'center',
    position: 'relative',
    paddingVertical: 8,
  },
  corridorOverlayRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  corridorPlaneMarker: {
    marginHorizontal: -10,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
