import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import {
  ArrowRight,
  AtSign,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  MapPin,
  Megaphone,
  Navigation,
  Shield,
  Timer,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS, FONTS, ltrIsolate, TEXT_ALIGN_START } from '../theme/theme';
import { GlassCard } from '../components/GlassCard';
import { InviteAppButton } from '../components/InviteAppButton';
import { SaveProgressGoogleCard } from '../components/SaveProgressGoogleCard';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { TactileSwitch } from '../components/TactileSwitch';
import { useResponsive } from '../hooks/useResponsive';
import { COUNTRIES } from '../data/countries';
import { useAppStore } from '../store/useAppStore';
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
  scheduleUpcomingFlightReminder,
  sendTestFlightNotification,
  syncDailyStreakReminder,
} from '../services/notificationService';
import {
  computeGoogleMapsRouteSummary,
  getLocationConsentStatus,
  openMyLocationInGoogleMaps,
  openRouteInGoogleMaps,
  type LocationConsentState,
} from '../services/mapsService';
import { detectCurrentHomeLocation } from '../services/locationService';
import {
  checkUsernameAvailability,
  normalizeUsername,
  validateUsernameFormat,
} from '../services/usernameService';
import { formatMinutesArabic } from '../utils/flightMath';
import type { StudentPreferences } from '../types';
import type { RootStackParamList } from '../navigation/AppNavigator';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

const SAMPLE_DEST_CODES = ['JP', 'GB', 'FR', 'AE', 'US'];

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { horizontalPadding } = useResponsive();

  const profile = useAppStore((s) => s.profile);
  const homeLocation = useAppStore((s) => s.homeLocation);
  const prefs = useAppStore((s) => s.studentPreferences);
  const updatePreferences = useAppStore((s) => s.updateStudentPreferences);
  const setHomeLocation = useAppStore((s) => s.setHomeLocation);

  const [notifGranted, setNotifGranted] = useState(false);
  const [locationConsent, setLocationConsent] =
    useState<LocationConsentState>('undetermined');
  const [locating, setLocating] = useState(false);
  const [schedulingPreset, setSchedulingPreset] = useState<number | null>(null);
  const [editingUsername, setEditingUsername] = useState(false);
  const [usernameDraft, setUsernameDraft] = useState(profile?.username ?? '');
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameError, setUsernameError] = useState('');
  const claimAndSaveUsername = useAppStore((s) => s.claimAndSaveUsername);

  const originLat = homeLocation?.lat ?? profile?.home_lat ?? 24.7136;
  const originLng = homeLocation?.lng ?? profile?.home_lng ?? 46.6753;
  const originCity = homeLocation?.city ?? profile?.home_city ?? 'مدينتك الحالية';

  const refreshPermissionStates = useCallback(async () => {
    const [notifOk, locStatus] = await Promise.all([
      getNotificationPermissionStatus(),
      getLocationConsentStatus(),
    ]);
    setNotifGranted(notifOk);
    setLocationConsent(locStatus);
  }, []);

  useEffect(() => {
    void refreshPermissionStates();
  }, [refreshPermissionStates]);

  const handleTogglePreference = async (
    key: keyof StudentPreferences,
    value: boolean
  ) => {
    void Haptics.selectionAsync();

    if (
      value &&
      (key === 'notificationsEnabled' ||
        key === 'persistentCountdownNotification' ||
        key === 'dailyStreakReminder')
    ) {
      const granted = await requestNotificationPermission();
      setNotifGranted(granted);
      if (!granted) {
        Alert.alert(
          'إذن الإشعارات غير مفعّل',
          'يرجى السماح بالإشعارات من إعدادات الجهاز لتصلك تنبيهات «باقي ساعتين على رحلتك» والمؤقت الثابت.'
        );
      }
    }

    updatePreferences({ [key]: value });

    if (key === 'dailyStreakReminder') {
      await syncDailyStreakReminder(value);
    }
  };

  const handleGrantLocationConsent = async () => {
    setLocating(true);
    try {
      const detected = await detectCurrentHomeLocation();
      setHomeLocation(detected);
      setLocationConsent('granted');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'تم تفعيل الموقع و Google Maps ✅',
        `موقعك الحالي: ${detected.city}\n(${detected.lat.toFixed(4)}°, ${detected.lng.toFixed(4)}°)\nسيتم حساب المسافة بين موقعك وأي دولة تسافر إليها بدقة تلقائياً.`
      );
    } catch (error) {
      Alert.alert(
        'موافقة الموقع مطلوبة',
        error instanceof Error
          ? error.message
          : 'تعذر الحصول على إذن الموقع. فعّل GPS من إعدادات الهاتف.'
      );
    } finally {
      setLocating(false);
    }
  };

  const handleTestNotification = async () => {
    const sent = await sendTestFlightNotification();
    setNotifGranted(sent);
    if (!sent) {
      Alert.alert(
        'لم يتم منح إذن الإشعارات',
        'اسمح لتطبيق SkyDesk بإرسال الإشعارات من إعدادات الهاتف.'
      );
    }
  };

  const handleScheduleQuickReminder = async (hoursFromNow: number) => {
    setSchedulingPreset(hoursFromNow);
    try {
      await scheduleUpcomingFlightReminder({
        countryName: 'وجهتك الدراسية القادمة',
        hoursFromNow,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'تمت جدولة تنبيه الرحلة ✈️',
        hoursFromNow >= 3
          ? `سيصلك إشعار "باقي ساعتين على رحلتك" وإشعار قبل الإقلاع بـ 30 دقيقة وعند موعد الإقلاع بعد ${hoursFromNow} ساعات.`
          : `سيصلك تنبيه قبل الإقلاع بـ 30 دقيقة وعند موعد رحلتك بعد ${hoursFromNow} ساعة.`
      );
    } catch (error) {
      Alert.alert(
        'تعذرت الجدولة',
        error instanceof Error ? error.message : 'تحقق من تفعيل إذن الإشعارات.'
      );
    } finally {
      setSchedulingPreset(null);
    }
  };

  const handleSaveUsernameChange = async () => {
    const norm = normalizeUsername(usernameDraft);
    const fmt = validateUsernameFormat(norm);
    if (!fmt.valid) {
      setUsernameError(fmt.reason ?? 'اسم مستخدم غير صالح');
      return;
    }

    setUsernameChecking(true);
    setUsernameError('');
    try {
      const check = await checkUsernameAvailability(norm, profile?.id);
      if (!check.available) {
        setUsernameError(check.reason ?? 'اسم المستخدم محجوز بالفعل لشخص آخر');
        return;
      }
      const res = await claimAndSaveUsername(norm);
      if (!res.success) {
        setUsernameError(res.message ?? 'اسم المستخدم محجوز بالفعل لشخص آخر');
        return;
      }
      setEditingUsername(false);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'تم تحديث اسم المستخدم ✅',
        `هويتك الفريدة الآن: @${res.username}`
      );
    } finally {
      setUsernameChecking(false);
    }
  };

  const sampleDestinations = COUNTRIES.filter((c) =>
    SAMPLE_DEST_CODES.includes(c.code)
  );

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ResponsiveContainer maxWidthOverride={820}>
          {/* Header */}
          <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backBtn}
            >
              <ArrowRight color={COLORS.textPrimary} size={22} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>خيارات وإعدادات الطالب</Text>
              <Text style={styles.headerSub}>
                إدارة الإشعارات، المؤقت التنازلي الثابت، وموافقة الموقع و Google Maps
              </Text>
            </View>
          </View>

          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { paddingHorizontal: horizontalPadding },
            ]}
            showsVerticalScrollIndicator={false}
          >
            {/* Pilot Unique @username Card */}
            <GlassCard style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <View style={[styles.iconBox, { backgroundColor: COLORS.skyCyanSoft }]}>
                  <AtSign color={COLORS.skyCyan} size={20} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>اسم المستخدم الفريد (@username)</Text>
                  <Text style={styles.sectionSub}>
                    لا يتشابه مع أي شخص آخر في التطبيق أو الموقع
                  </Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    setUsernameDraft(profile?.username ?? '');
                    setUsernameError('');
                    setEditingUsername((v) => !v);
                  }}
                  style={styles.editHandleBtn}
                >
                  <Text style={styles.editHandleBtnText}>
                    {editingUsername ? 'إلغاء' : 'تعديل'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.handleReadoutRow}>
                <Text style={styles.handleReadoutMono}>
                  {ltrIsolate(`@${profile?.username ?? 'غير_محدد'}`)}
                </Text>
                <Text style={styles.handleReadoutMeta}>
                  {profile?.full_name ?? 'طيار SkyDesk'}
                </Text>
              </View>

              {editingUsername && (
                <View style={{ gap: 8 }}>
                  <View style={styles.handleEditRow}>
                    <TextInput
                      value={usernameDraft}
                      onChangeText={(txt) => {
                        setUsernameDraft(txt.replace(/\s+/g, ''));
                        setUsernameError('');
                      }}
                      placeholder="username_new"
                      placeholderTextColor={COLORS.textMuted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      maxLength={24}
                      style={styles.handleInput}
                      textAlign="left"
                    />
                    <TouchableOpacity
                      activeOpacity={0.85}
                      disabled={usernameChecking}
                      onPress={() => void handleSaveUsernameChange()}
                      style={styles.handleSaveBtn}
                    >
                      {usernameChecking ? (
                        <ActivityIndicator size="small" color={COLORS.ctaText} />
                      ) : (
                        <Text style={styles.handleSaveBtnText}>حفظ</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                  {!!usernameError && (
                    <Text style={styles.handleErrorText}>{usernameError}</Text>
                  )}
                </View>
              )}
            </GlassCard>

            {/* Account Sync (for Guest Users) */}
            <SaveProgressGoogleCard compact />

            {/* =============================================================== */}
            {/* Section 1: Notifications & Pinned Reverse Countdown Notification */}
            {/* =============================================================== */}
            <GlassCard style={styles.sectionCard} accentBorder={COLORS.glassBorderAccent}>
              <View style={styles.sectionHeader}>
                <View style={[styles.iconBox, { backgroundColor: COLORS.skyCyanSoft }]}>
                  <BellRing color={COLORS.skyCyan} size={20} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>إشعارات الرحلات والمؤقت الثابت</Text>
                  <Text style={styles.sectionSub}>
                    تحكم بالتنبيهات التلقائية مثل «باقي ساعتين على رحلتك» والإشعار التنازلي الثابت
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: notifGranted
                        ? COLORS.emeraldSoft
                        : COLORS.goldSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      { color: notifGranted ? COLORS.emerald : COLORS.gold },
                    ]}
                  >
                    {notifGranted ? 'مفعّل' : 'بانتظار الإذن'}
                  </Text>
                </View>
              </View>

              {/* Visual Live Preview of the Persistent Reverse Countdown Notification */}
              <View style={styles.notifPreviewBox}>
                <View style={styles.notifPreviewTop}>
                  <Text style={styles.notifPreviewApp}>✈️ SkyDesk • إشعار ثابت في الشريط</Text>
                  <Text style={styles.notifPreviewMinus}>-01:59:42</Text>
                </View>
                <Text style={styles.notifPreviewTitle}>
                  {originCity} ← اليابان • مقعد 2D
                </Text>
                <Text style={styles.notifPreviewBody}>
                  مؤقت تنازلي حي بالسالب حتى الوصول إلى وجهتك (8,689 كم)
                </Text>
                <View style={styles.notifProgressTrack}>
                  <View style={styles.notifProgressFill} />
                </View>
              </View>

              <PreferenceRow
                title="تفعيل إشعارات التطبيق"
                subtitle="السماح باستقبال تنبيهات الرحلات والهبوط"
                value={prefs.notificationsEnabled}
                onChange={(v) => void handleTogglePreference('notificationsEnabled', v)}
              />

              <PreferenceRow
                title="إشعار ثابت بمؤقت تنازلي بالسالب (-HH:MM:SS)"
                subtitle="يبقى مثبتاً أعلى الشاشة وشاشة القفل يعد تنازلياً حتى الوصول"
                value={prefs.persistentCountdownNotification}
                onChange={(v) =>
                  void handleTogglePreference('persistentCountdownNotification', v)
                }
              />

              <PreferenceRow
                title="تنبيه «باقي ساعتين على رحلتك»"
                subtitle="إشعار تحفيزي تلقائي عندما يتبقى ساعتان على الوصول"
                value={prefs.alertTwoHoursRemaining}
                onChange={(v) =>
                  void handleTogglePreference('alertTwoHoursRemaining', v)
                }
              />

              <PreferenceRow
                title="تنبيه «باقي ساعة واحدة على الهبوط»"
                subtitle="إشعار قبل الهبوط بـ 60 دقيقة"
                value={prefs.alertOneHourRemaining}
                onChange={(v) =>
                  void handleTogglePreference('alertOneHourRemaining', v)
                }
              />

              <PreferenceRow
                title="تنبيهات قبل الوصول (30 دقيقة و 15 دقيقة)"
                subtitle="تذكير بربط حزام الأمان واقتراب الهبوط"
                value={prefs.alertThirtyMinutesRemaining}
                onChange={(v) => {
                  void handleTogglePreference('alertThirtyMinutesRemaining', v);
                  updatePreferences({ alertFifteenMinutesRemaining: v });
                }}
              />

              <PreferenceRow
                title="إشعار لحظة الهبوط وطباعة الختم"
                subtitle="ينبهك فور انتهاء الرحلة لحفظ ختم الدولة في جوازك"
                value={prefs.alertOnLanding}
                onChange={(v) => void handleTogglePreference('alertOnLanding', v)}
              />

              <PreferenceRow
                title="تذكير يومي للحفاظ على الـ Streak (8:00 م)"
                subtitle="تذكير لطيف لتسجيل رحلتك الدراسية اليومية"
                value={prefs.dailyStreakReminder}
                onChange={(v) => void handleTogglePreference('dailyStreakReminder', v)}
              />

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleTestNotification}
                style={styles.testNotifBtn}
              >
                <Bell color={COLORS.skyCyan} size={16} />
                <Text style={styles.testNotifText}>
                  تجربة وصول إشعار «باقي ساعتين على رحلتك» الآن
                </Text>
              </TouchableOpacity>
            </GlassCard>

            {/* =============================================================== */}
            {/* Section 2: Quick Upcoming Flight Reminder Scheduler              */}
            {/* =============================================================== */}
            <GlassCard style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <View style={[styles.iconBox, { backgroundColor: COLORS.goldSoft }]}>
                  <Timer color={COLORS.gold} size={20} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>جدولة تذكير لرحلة دراسية قادمة</Text>
                  <Text style={styles.sectionSub}>
                    حدد موعد جلستك القادمة ليصلك إشعار «باقي ساعتين على رحلتك» قبل الإقلاع
                  </Text>
                </View>
              </View>

              <View style={styles.scheduleChipsRow}>
                {[
                  { hours: 2, label: 'بعد ساعتين' },
                  { hours: 3, label: 'بعد 3 ساعات' },
                  { hours: 5, label: 'بعد 5 ساعات' },
                ].map((opt) => (
                  <TouchableOpacity
                    key={opt.hours}
                    activeOpacity={0.85}
                    disabled={schedulingPreset !== null}
                    onPress={() => void handleScheduleQuickReminder(opt.hours)}
                    style={styles.scheduleChip}
                  >
                    {schedulingPreset === opt.hours ? (
                      <ActivityIndicator size="small" color={COLORS.gold} />
                    ) : (
                      <>
                        <Clock color={COLORS.gold} size={15} />
                        <Text style={styles.scheduleChipText}>{opt.label}</Text>
                      </>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            </GlassCard>

            {/* =============================================================== */}
            {/* Section 3: Location Consent & Google Maps Distance Integration  */}
            {/* =============================================================== */}
            <GlassCard style={styles.sectionCard} accentBorder={COLORS.emerald}>
              <View style={styles.sectionHeader}>
                <View style={[styles.iconBox, { backgroundColor: COLORS.emeraldSoft }]}>
                  <MapPin color={COLORS.emerald} size={20} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>موافقة الموقع و Google Maps</Text>
                  <Text style={styles.sectionSub}>
                    لتحديد موقعك بدقة وحساب المسافة الحقيقية بين مكانك والوجهة التي سافرت إليها
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor:
                        locationConsent === 'granted'
                          ? COLORS.emeraldSoft
                          : COLORS.goldSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      {
                        color:
                          locationConsent === 'granted'
                            ? COLORS.emerald
                            : COLORS.gold,
                      },
                    ]}
                  >
                    {locationConsent === 'granted' ? 'موافق عليه' : 'غير مفعل'}
                  </Text>
                </View>
              </View>

              {/* Current GPS Coordinates Box */}
              <View style={styles.gpsBox}>
                <View style={styles.gpsInfo}>
                  <CheckCircle2
                    color={
                      locationConsent === 'granted' ? COLORS.emerald : COLORS.textMuted
                    }
                    size={18}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.gpsCity}>{originCity}</Text>
                    <Text style={styles.gpsCoords}>
                      إحداثياتك: {originLat.toFixed(4)}° N, {originLng.toFixed(4)}° E
                    </Text>
                  </View>
                </View>

                <View style={styles.gpsBtnsRow}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={locating}
                    onPress={handleGrantLocationConsent}
                    style={styles.gpsPrimaryBtn}
                  >
                    {locating ? (
                      <ActivityIndicator size="small" color={COLORS.textDark} />
                    ) : (
                      <>
                        <Compass color={COLORS.textDark} size={16} />
                        <Text style={styles.gpsPrimaryText}>
                          {locationConsent === 'granted'
                            ? 'تحديث موقعي (GPS)'
                            : 'الموافقة وتحديد موقعي'}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => void openMyLocationInGoogleMaps(originLat, originLng)}
                    style={styles.gpsSecondaryBtn}
                  >
                    <ExternalLink color={COLORS.skyCyan} size={15} />
                    <Text style={styles.gpsSecondaryText}>Google Maps</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <PreferenceRow
                title="تفعيل حساب المسافة وعرض المسار في Google Maps"
                subtitle="يظهر زر فتح المسار والمسافة الحقيقية على بطاقة الصعود وأثناء الطيران"
                value={prefs.googleMapsEnabled}
                onChange={(v) => void handleTogglePreference('googleMapsEnabled', v)}
              />

              <PreferenceRow
                title="تحديث مدينتي تلقائياً عند السفر"
                subtitle="يعيد حساب المسافات تلقائياً إذا انتقلت لمدينة أخرى (+25 كم)"
                value={prefs.autoDetectLocationOnStart}
                onChange={(v) =>
                  void handleTogglePreference('autoDetectLocationOnStart', v)
                }
              />

              {/* Live Distance Calculator to Iconic Destinations via Google Maps */}
              <Text style={styles.miniHeading}>
                المسافة من موقعك الحالي ({originCity}) عبر Google Maps:
              </Text>
              <View style={styles.mapsRoutesList}>
                {sampleDestinations.map((country) => {
                  const summary = computeGoogleMapsRouteSummary(
                    originLat,
                    originLng,
                    country
                  );
                  return (
                    <TouchableOpacity
                      key={country.code}
                      activeOpacity={0.8}
                      onPress={() =>
                        void openRouteInGoogleMaps(
                          originLat,
                          originLng,
                          country.lat,
                          country.lng
                        )
                      }
                      style={styles.mapsRouteRow}
                    >
                      <Navigation color={COLORS.skyCyan} size={15} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.mapsRouteDest}>
                          {country.nameAr} ({country.capitalAr})
                        </Text>
                        <Text style={styles.mapsRouteMeta}>
                          {summary.distanceKm.toLocaleString('en-US')} كم •{' '}
                          {summary.directionAr} •{' '}
                          {formatMinutesArabic(summary.estimatedFlightMinutes)}
                        </Text>
                      </View>
                      <View style={styles.openMapPill}>
                        <Text style={styles.openMapPillText}>فتح الخريطة</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </GlassCard>

            {/* Owner Admin Panel Shortcut (Visible to Admin accounts & Demo Preview) */}
            {(profile?.is_admin || useAppStore.getState().isDemoMode) && (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigation.navigate('AdminAds')}
                style={[
                  styles.blockerShortcut,
                  {
                    borderColor: COLORS.gold,
                    backgroundColor: 'rgba(245, 158, 11, 0.12)',
                  },
                ]}
              >
                <Megaphone color={COLORS.gold} size={20} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.blockerShortcutTitle, { color: COLORS.gold }]}>
                    لوحة تحكم الأدمن — أزرار التنزيل والإعلانات
                  </Text>
                  <Text style={styles.blockerShortcutSub}>
                    إضافة وتعديل أزرار المنصات بالموقع (iOS / Windows / Mac / Android) وإدارة الإعلانات
                  </Text>
                </View>
              </TouchableOpacity>
            )}

            {/* Quick Blocker Shortcut + App Invite Card */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => navigation.navigate('AppBlocker')}
              style={styles.blockerShortcut}
            >
              <Shield color={COLORS.skyCyan} size={20} />
              <View style={{ flex: 1 }}>
                <Text style={styles.blockerShortcutTitle}>
                  إعدادات حظر التطبيقات المزدوج (Whitelist / Blacklist)
                </Text>
                <Text style={styles.blockerShortcutSub}>
                  تخصيص التطبيقات المسموحة أو المحظورة وصلاحيات أندرويد
                </Text>
              </View>
            </TouchableOpacity>

            <InviteAppButton variant="card" />
          </ScrollView>
        </ResponsiveContainer>
      </SafeAreaView>
    </View>
  );
};

const PreferenceRow: React.FC<{
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (val: boolean) => void;
}> = ({ title, subtitle, value, onChange }) => (
  <View style={styles.prefRow}>
    <View style={{ flex: 1 }}>
      <Text style={styles.prefTitle}>{title}</Text>
      <Text style={styles.prefSub}>{subtitle}</Text>
    </View>
    <TactileSwitch
      value={value}
      onValueChange={onChange}
      activeTrackColor={COLORS.skyCyan}
    />
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgPrimary },
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 19,
    textAlign: TEXT_ALIGN_START,
  },
  headerSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  scrollContent: {
    paddingBottom: 34,
    gap: 14,
  },
  sectionCard: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 15,
    textAlign: TEXT_ALIGN_START,
  },
  sectionSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  statusPillText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  notifPreviewBox: {
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    padding: 12,
    gap: 4,
  },
  notifPreviewTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  notifPreviewApp: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  notifPreviewMinus: {
    color: COLORS.gold,
    fontFamily: FONTS.mono,
    fontSize: 13,
  },
  notifPreviewTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  notifPreviewBody: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  notifProgressTrack: {
    height: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
    marginTop: 6,
    overflow: 'hidden',
  },
  notifProgressFill: {
    width: '62%',
    height: '100%',
    backgroundColor: COLORS.skyCyan,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  prefTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13,
    textAlign: TEXT_ALIGN_START,
  },
  prefSub: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
    textAlign: TEXT_ALIGN_START,
  },
  testNotifBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.skyCyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 2,
  },
  testNotifText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  scheduleChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  scheduleChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.38)',
    borderRadius: 12,
    paddingVertical: 11,
  },
  scheduleChipText: {
    color: COLORS.gold,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  gpsBox: {
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 12,
    gap: 10,
  },
  gpsInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  gpsCity: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14.5,
    textAlign: TEXT_ALIGN_START,
  },
  gpsCoords: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 11,
    textAlign: TEXT_ALIGN_START,
  },
  gpsBtnsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  gpsPrimaryBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.emerald,
    borderRadius: 12,
    paddingVertical: 10,
  },
  gpsPrimaryText: {
    color: COLORS.textDark,
    fontFamily: FONTS.extraBold,
    fontSize: 12.5,
  },
  gpsSecondaryBtn: {
    flex: 0.9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 12,
    paddingVertical: 10,
  },
  gpsSecondaryText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  miniHeading: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 12,
    marginTop: 2,
    textAlign: TEXT_ALIGN_START,
  },
  mapsRoutesList: {
    gap: 8,
  },
  mapsRouteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  mapsRouteDest: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13,
    textAlign: TEXT_ALIGN_START,
  },
  mapsRouteMeta: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
    textAlign: TEXT_ALIGN_START,
  },
  openMapPill: {
    backgroundColor: COLORS.skyCyanSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
  },
  openMapPillText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  blockerShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.glass,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 14,
  },
  blockerShortcutTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  blockerShortcutSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  editHandleBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: COLORS.skyCyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  editHandleBtnText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  handleReadoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  handleReadoutMono: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.mono,
    fontSize: 14.5,
  },
  handleReadoutMeta: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  handleEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  handleInput: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    color: COLORS.textPrimary,
    fontFamily: FONTS.mono,
    fontSize: 13.5,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  handleSaveBtn: {
    backgroundColor: COLORS.ctaBg,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleSaveBtnText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.extraBold,
    fontSize: 12.5,
  },
  handleErrorText: {
    color: COLORS.danger,
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
});
