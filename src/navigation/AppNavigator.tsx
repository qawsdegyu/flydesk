import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  NavigationContainer,
  DarkTheme,
  type NavigatorScreenParams,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import {
  BarChart3,
  BookOpen,
  Globe,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react-native';
import { COLORS, FONTS } from '../theme/theme';
import { useAppStore } from '../store/useAppStore';
import { HomeGlobeScreen } from '../screens/HomeGlobeScreen';
import { AppBlockerScreen } from '../screens/AppBlockerScreen';
import { InFlightScreen } from '../screens/InFlightScreen';
import { LandingScreen } from '../screens/LandingScreen';
import { PassportScreen } from '../screens/PassportScreen';
import { LeaderboardScreen } from '../screens/LeaderboardScreen';
import { LogbookScreen } from '../screens/LogbookScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { AdminAdsScreen } from '../screens/AdminAdsScreen';
import { NativeAdModalCard } from '../components/NativeAdModalCard';
import { UsernameRequiredModal } from '../components/UsernameRequiredModal';

export type MainTabParamList = {
  GlobeTab: undefined;
  PassportTab: undefined;
  LeaderboardTab: undefined;
  LogbookTab: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  AppBlocker: undefined;
  Settings: undefined;
  AdminAds: undefined;
  InFlight: undefined;
  Landing: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const SkyDeskNavTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: COLORS.bgPrimary,
    card: COLORS.bgSecondary,
    text: COLORS.textPrimary,
    border: COLORS.glassBorder,
    primary: COLORS.textPrimary,
  },
};

const ROUTE_TITLES_AR: Record<string, string> = {
  GlobeTab: 'SkyDesk — الخريطة والرحلات',
  PassportTab: 'SkyDesk — جواز السفر الرقمي',
  LeaderboardTab: 'SkyDesk — لوحة الصدارة',
  LogbookTab: 'SkyDesk — سجل الطيران',
  AppBlocker: 'SkyDesk — حظر التطبيقات',
  Settings: 'SkyDesk — الإعدادات',
  AdminAds: 'SkyDesk — إدارة الإعلانات',
  InFlight: 'SkyDesk — رحلة قيد الطيران',
  Landing: 'SkyDesk — بطاقة الهبوط',
};

const TAB_META: Record<
  keyof MainTabParamList,
  { label: string; Icon: typeof Globe }
> = {
  GlobeTab: { label: 'الخريطة', Icon: Globe },
  PassportTab: { label: 'الجواز', Icon: BookOpen },
  LeaderboardTab: { label: 'الصدارة', Icon: Trophy },
  LogbookTab: { label: 'السجل', Icon: BarChart3 },
};

const FloatingCockpitTabBar: React.FC<BottomTabBarProps> = ({
  state,
  navigation,
}) => {
  return (
    <View style={styles.floatingDockOuter} pointerEvents="box-none">
      <View style={styles.floatingDockRow} pointerEvents="box-none">
        {/* Main 4-Tab Floating Capsule Pill */}
        <View style={styles.floatingPillBar}>
          {state.routes.map((route, index) => {
            const focused = state.index === index;
            const meta =
              TAB_META[route.name as keyof MainTabParamList] ?? TAB_META.GlobeTab;
            const IconComp = meta.Icon;

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };

            return (
              <TouchableOpacity
                key={route.key}
                activeOpacity={0.82}
                onPress={onPress}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                style={[styles.pillTabBtn, focused && styles.pillTabBtnActive]}
              >
                <IconComp
                  color={focused ? COLORS.textPrimary : COLORS.textSecondary}
                  size={19}
                  strokeWidth={focused ? 2.1 : 1.7}
                />
                <Text
                  style={[
                    styles.pillTabLabel,
                    focused && styles.pillTabLabelActive,
                  ]}
                  numberOfLines={1}
                >
                  {meta.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Detached Circular Side Action Button -> Opens App Blocker / Focus Tools */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => {
            const parent = navigation.getParent();
            if (parent) {
              parent.navigate('AppBlocker');
            }
          }}
          accessibilityLabel="إعدادات حظر التطبيقات والتركيز"
          style={styles.detachedCircleBtn}
        >
          <SlidersHorizontal
            color={COLORS.textPrimary}
            size={21}
            strokeWidth={1.8}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const MainTabs: React.FC = () => {
  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingCockpitTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tab.Screen
        name="GlobeTab"
        component={HomeGlobeScreen}
        options={{
          title: 'الخريطة',
          tabBarLabel: 'الخريطة',
          tabBarIcon: ({ color }) => (
            <Globe color={color} size={20} strokeWidth={1.8} />
          ),
        }}
      />
      <Tab.Screen
        name="PassportTab"
        component={PassportScreen}
        options={{
          title: 'الجواز',
          tabBarLabel: 'الجواز',
          tabBarIcon: ({ color }) => (
            <BookOpen color={color} size={20} strokeWidth={1.8} />
          ),
        }}
      />
      <Tab.Screen
        name="LeaderboardTab"
        component={LeaderboardScreen}
        options={{
          title: 'الصدارة',
          tabBarLabel: 'الصدارة',
          tabBarIcon: ({ color }) => (
            <Trophy color={color} size={20} strokeWidth={1.8} />
          ),
        }}
      />
      <Tab.Screen
        name="LogbookTab"
        component={LogbookScreen}
        options={{
          title: 'السجل',
          tabBarLabel: 'السجل',
          tabBarIcon: ({ color }) => (
            <BarChart3 color={color} size={20} strokeWidth={1.8} />
          ),
        }}
      />
    </Tab.Navigator>
  );
};

/**
 * Direct-to-App Navigation: Opens straight into the interactive Globe & Tabs
 * with zero blocking login/onboarding screens. Google sign-in is offered
 * naturally after completing flight #1 or #2.
 */
function isDirectAdminWebRoute(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.location) {
    return false;
  }
  const path = window.location.pathname || '';
  const params = new URLSearchParams(window.location.search || '');
  return (
    /^\/(?:app\/)?admin\/?$/i.test(path) ||
    params.get('page') === 'admin' ||
    window.location.hash === '#/admin'
  );
}

const WEB_LINKING = {
  prefixes: [
    Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://www.flydesk.site',
    'https://flydesk.site',
    'skydesk://',
  ],
  config: {
    screens: {
      MainTabs: {
        path: 'app',
      },
      AdminAds: {
        path: 'admin',
      },
      Settings: {
        path: 'settings',
      },
      AppBlocker: {
        path: 'blocker',
      },
    },
  },
};

export const AppNavigator: React.FC = () => {
  const activeFlight = useAppStore((s) => s.activeFlight);
  const openAdminDirectly = isDirectAdminWebRoute();

  return (
    <NavigationContainer
      theme={SkyDeskNavTheme}
      linking={Platform.OS === 'web' ? WEB_LINKING : undefined}
      documentTitle={{
        formatter: (options, route) =>
          (route?.name && ROUTE_TITLES_AR[route.name]) ||
          (typeof options?.title === 'string'
            ? `SkyDesk — ${options.title}`
            : 'SkyDesk — سكاي ديسك'),
      }}
    >
      <Stack.Navigator
        initialRouteName={openAdminDirectly ? 'AdminAds' : 'MainTabs'}
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: COLORS.bgPrimary },
        }}
      >
        {activeFlight ? (
          <Stack.Screen
            name="InFlight"
            component={InFlightScreen}
            options={{ gestureEnabled: false }}
          />
        ) : null}
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen
          name="AppBlocker"
          component={AppBlockerScreen}
          options={{ animation: 'slide_from_bottom' }}
        />
        <Stack.Screen
          name="Settings"
          component={SettingsScreen}
          options={{ animation: 'slide_from_bottom' }}
        />
        <Stack.Screen
          name="AdminAds"
          component={AdminAdsScreen}
          options={{ animation: 'slide_from_bottom' }}
        />
        {!activeFlight ? (
          <Stack.Screen
            name="InFlight"
            component={InFlightScreen}
            options={{ gestureEnabled: false }}
          />
        ) : null}
        <Stack.Screen
          name="Landing"
          component={LandingScreen}
          options={{ gestureEnabled: false }}
        />
      </Stack.Navigator>
      <NativeAdModalCard />
      <UsernameRequiredModal />
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  floatingDockOuter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: Platform.OS === 'web' ? 14 : 18,
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  floatingDockRow: {
    width: '100%',
    maxWidth: 640,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  floatingPillBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E2025',
    borderRadius: 34,
    height: 62,
    padding: 5,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  pillTabBtn: {
    flex: 1,
    height: '100%',
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  pillTabBtnActive: {
    backgroundColor: '#2E3139',
  },
  pillTabLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 10.5,
    color: COLORS.textSecondary,
  },
  pillTabLabelActive: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
  },
  detachedCircleBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#1E2025',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
});
