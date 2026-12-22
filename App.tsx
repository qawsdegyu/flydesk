import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  I18nManager,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Linking from 'expo-linking';
import NetInfo from '@react-native-community/netinfo';
import {
  useFonts,
  Cairo_400Regular,
  Cairo_500Medium,
  Cairo_600SemiBold,
  Cairo_700Bold,
  Cairo_800ExtraBold,
} from '@expo-google-fonts/cairo';
import { IBMPlexSansArabic_600SemiBold } from '@expo-google-fonts/ibm-plex-sans-arabic';
import { COLORS } from './src/theme/theme';
import { isSupabaseConfigured, supabase } from './src/services/supabase';
import { configureGoogleSignIn } from './src/services/authService';
import { initializeAdMob } from './src/services/admobService';
import { initializeNotifications } from './src/services/notificationService';
import { refreshLocationIfTraveled } from './src/services/locationService';
import { parseIncomingSkyDeskUrl } from './src/services/shareService';
import { useAppStore } from './src/store/useAppStore';
import { AppNavigator } from './src/navigation/AppNavigator';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';

// Enforce full Arabic RTL layout across Android, iOS, and Web
if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);
}
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.dir = 'rtl';
  document.documentElement.lang = 'ar';
  document.title = 'SkyDesk';
}

void SplashScreen.preventAutoHideAsync();

export default function App() {
  const isInitializing = useAppStore((s) => s.isInitializing);
  const setInitializing = useAppStore((s) => s.setInitializing);
  const initializeGuestIfNeeded = useAppStore((s) => s.initializeGuestIfNeeded);
  const setSession = useAppStore((s) => s.setSession);
  const setIsOnline = useAppStore((s) => s.setIsOnline);
  const setHomeLocation = useAppStore((s) => s.setHomeLocation);
  const setPendingRoomCodeFromLink = useAppStore((s) => s.setPendingRoomCodeFromLink);
  const setPendingReferralPassport = useAppStore((s) => s.setPendingReferralPassport);
  const hydrateUserData = useAppStore((s) => s.hydrateUserData);
  const syncOfflineQueue = useAppStore((s) => s.syncOfflineQueue);

  const [fontsLoaded] = useFonts({
    Cairo_400Regular,
    Cairo_500Medium,
    Cairo_600SemiBold,
    Cairo_700Bold,
    Cairo_800ExtraBold,
    IBMPlexSansArabic_600SemiBold,
  });

  useEffect(() => {
    configureGoogleSignIn();
    void initializeAdMob();
    void initializeNotifications();

    let active = true;

    // 1. Instant entry: hydrate existing cloud session OR boot straight into Guest mode
    (async () => {
      try {
        if (isSupabaseConfigured) {
          const { data } = await supabase.auth.getSession();
          if (!active) return;
          if (data.session?.user.id) {
            setSession(data.session);
            await hydrateUserData(data.session.user.id);
            await syncOfflineQueue();
          } else {
            initializeGuestIfNeeded();
          }
        } else {
          initializeGuestIfNeeded();
        }

        // Silently update city if permission was already granted and student traveled > 25 km
        if (useAppStore.getState().studentPreferences.autoDetectLocationOnStart) {
          const currentHome = useAppStore.getState().homeLocation;
          const moved = await refreshLocationIfTraveled(currentHome);
          if (moved && active) {
            setHomeLocation(moved);
          }
        }
      } catch {
        initializeGuestIfNeeded();
      } finally {
        if (active) setInitializing(false);
      }
    })();

    // 2. Listen for Auth State changes when user connects Google later
    const authSub = isSupabaseConfigured
      ? supabase.auth.onAuthStateChange((_event, nextSession) => {
          if (nextSession?.user.id) {
            setSession(nextSession);
            void hydrateUserData(nextSession.user.id);
          }
        }).data.subscription
      : null;

    // 3. Offline -> Online automatic sync
    const unsubNet = NetInfo.addEventListener((state) => {
      const online = Boolean(
        state.isConnected && state.isInternetReachable !== false
      );
      setIsOnline(online);
      if (online && isSupabaseConfigured && useAppStore.getState().session?.user.id) {
        void syncOfflineQueue();
      }
    });

    // 4. Deep Links: Intercept shared Flight Links & App Invite Referral Links
    const handleIncomingUrl = (url: string | null) => {
      const parsed = parseIncomingSkyDeskUrl(url);
      if (parsed.flightRoomCode) {
        setPendingRoomCodeFromLink(parsed.flightRoomCode);
      }
      if (parsed.referralPassport) {
        setPendingReferralPassport(parsed.referralPassport);
      }
    };

    void Linking.getInitialURL().then(handleIncomingUrl);
    const linkSub = Linking.addEventListener('url', (event) => {
      handleIncomingUrl(event.url);
    });

    return () => {
      active = false;
      authSub?.unsubscribe();
      unsubNet();
      linkSub.remove();
    };
  }, [
    hydrateUserData,
    initializeGuestIfNeeded,
    setHomeLocation,
    setInitializing,
    setIsOnline,
    setPendingReferralPassport,
    setPendingRoomCodeFromLink,
    setSession,
    syncOfflineQueue,
  ]);

  useEffect(() => {
    if (fontsLoaded && !isInitializing) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, isInitializing]);

  if (!fontsLoaded || isInitializing) {
    return (
      <View style={styles.splash}>
        <StatusBar style="light" />
        <ActivityIndicator size="small" color={COLORS.textSecondary} />
      </View>
    );
  }

  return (
    <AppErrorBoundary>
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider>
          <StatusBar style="light" />
          <AppNavigator />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  splash: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
