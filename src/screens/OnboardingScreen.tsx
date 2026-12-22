import React, { useEffect, useState } from 'react';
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
import { Check, Compass, MapPin, Plane, Sparkles } from 'lucide-react-native';
import { COLORS, FONTS, getPassportEditionTheme } from '../theme/theme';
import { AVATARS, AvatarBadge } from '../data/avatars';
import { GlassCard } from '../components/GlassCard';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { useResponsive } from '../hooks/useResponsive';
import { detectCurrentHomeLocation } from '../services/locationService';
import { createPassportProfile } from '../services/authService';
import { useAppStore } from '../store/useAppStore';
import type { HomeLocation } from '../types';

export const OnboardingScreen: React.FC = () => {
  const { avatarColumns, horizontalPadding } = useResponsive();
  const session = useAppStore((s) => s.session);
  const suggestedGoogleName = useAppStore((s) => s.suggestedGoogleName);
  const pendingReferralPassport = useAppStore((s) => s.pendingReferralPassport);
  const setProfile = useAppStore((s) => s.setProfile);

  const [fullName, setFullName] = useState(suggestedGoogleName ?? '');
  const [selectedAvatarId, setSelectedAvatarId] = useState(AVATARS[0].id);
  const [location, setLocation] = useState<HomeLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const editionTheme = getPassportEditionTheme(1);

  const handleDetectLocation = async () => {
    setLocating(true);
    try {
      const detected = await detectCurrentHomeLocation();
      setLocation(detected);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      Alert.alert(
        'تحديد الموقع التلقائي',
        error instanceof Error
          ? error.message
          : 'تعذر قراءة إحداثيات GPS. يرجى تفعيل خدمة الموقع والمحاولة مجدداً.'
      );
    } finally {
      setLocating(false);
    }
  };

  useEffect(() => {
    // Automatically prompt GPS capture on onboarding entry
    void handleDetectLocation();
  }, []);

  const handleIssuePassport = async () => {
    if (!session?.user.id) return;

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      Alert.alert('الاسم مطلوب', 'يرجى إدخال اسمك الكامل لطباعته على جواز سفر SkyDesk.');
      return;
    }

    if (!location) {
      Alert.alert(
        'موقع الانطلاق مطلوب',
        'اضغط على "تحديد موقعي تلقائياً" ليحسب SkyDesk مدة رحلاتك الدراسية بدقة من مدينتك.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const profile = await createPassportProfile({
        userId: session.user.id,
        fullName: trimmedName,
        avatarId: selectedAvatarId,
        location,
        referredByPassport: pendingReferralPassport,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setProfile(profile);
    } catch (error) {
      Alert.alert(
        'تعذر إصدار الجواز',
        error instanceof Error ? error.message : 'حدث خطأ أثناء الاتصال بالخادم.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const avatarCellWidth =
    avatarColumns === 6 ? '15.5%' : avatarColumns === 4 ? '23.5%' : '31.5%';

  return (
    <LinearGradient colors={['#050A14', '#091529', '#050A14']} style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ResponsiveContainer maxWidthOverride={760}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: horizontalPadding },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.kickerRow}>
              <Sparkles color={COLORS.gold} size={16} />
              <Text style={styles.kicker}>إصدار جواز السفر الرقمي</Text>
            </View>
            <Text style={styles.heading}>أهلاً بك على متن SkyDesk</Text>
            <Text style={styles.subheading}>
              أكمل بياناتك لإصدار جواز سفرك الدراسي رقم (1) وتحديد مطار انطلاقك.
            </Text>
          </View>

          {/* Live SkyDesk Passport #1 Preview */}
          <LinearGradient
            colors={[editionTheme.coverPrimary, editionTheme.coverSecondary]}
            style={[styles.passportPreview, { borderColor: editionTheme.borderAccent }]}
          >
            <View style={styles.passportTopRow}>
              <View style={styles.passportBrand}>
                <Plane color={editionTheme.foilColor} size={18} />
                <Text style={[styles.passportBrandText, { color: editionTheme.foilColor }]}>
                  SKYDESK PASSPORT
                </Text>
              </View>
              <View style={[styles.editionBadge, { backgroundColor: editionTheme.badgeBg }]}>
                <Text style={[styles.editionBadgeText, { color: editionTheme.badgeText }]}>
                  الإصدار #1
                </Text>
              </View>
            </View>

            <View style={styles.passportBody}>
              <AvatarBadge
                avatarId={selectedAvatarId}
                size={72}
                ringColor={editionTheme.borderAccent}
              />
              <View style={styles.passportMeta}>
                <Text style={styles.metaLabel}>اسم الطيار</Text>
                <Text style={styles.metaName} numberOfLines={1}>
                  {fullName.trim() || 'اسمك الكامل هنا'}
                </Text>

                <View style={styles.metaRow}>
                  <View>
                    <Text style={styles.metaLabel}>رقم الجواز</Text>
                    <Text style={styles.metaMono}>SD-2026-AUTO</Text>
                  </View>
                  <View>
                    <Text style={styles.metaLabel}>مطار الانطلاق</Text>
                    <Text style={styles.metaCity} numberOfLines={1}>
                      {location ? location.city : 'جاري التحديد...'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </LinearGradient>

          {/* Step 1: Full Name */}
          <GlassCard style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>1. الاسم الكامل (يظهر على الجواز ولوحة الصدارة)</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              placeholder="مثال: أحمد محمد العلي"
              placeholderTextColor={COLORS.textMuted}
              style={styles.textInput}
              maxLength={48}
              textAlign="right"
            />
          </GlassCard>

          {/* Step 2: 12 Built-in Vector Avatars */}
          <GlassCard style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>2. اختر شخصيتك الرمزية (12 شخصية مدمجة)</Text>
            <View style={styles.avatarGrid}>
              {AVATARS.map((item) => {
                const selected = item.id === selectedAvatarId;
                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.8}
                    onPress={() => {
                      setSelectedAvatarId(item.id);
                      void Haptics.selectionAsync();
                    }}
                    style={[
                      styles.avatarCell,
                      { width: avatarCellWidth },
                      selected && styles.avatarCellSelected,
                    ]}
                  >
                    <AvatarBadge
                      avatarId={item.id}
                      size={52}
                      ringColor={selected ? COLORS.skyCyan : undefined}
                    />
                    <Text style={styles.avatarName} numberOfLines={1}>
                      {item.nameAr}
                    </Text>
                    <Text style={styles.avatarRole} numberOfLines={1}>
                      {item.roleAr}
                    </Text>
                    {selected && (
                      <View style={styles.avatarCheck}>
                        <Check color={COLORS.textDark} size={11} strokeWidth={3} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </GlassCard>

          {/* Step 3: Auto GPS Location */}
          <GlassCard style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>3. مطار الانطلاق التلقائي (GPS)</Text>
            <Text style={styles.sectionDesc}>
              يلتقط SkyDesk موقعك الحالي واسم مدينتك تلقائياً لحساب المسافات ومدة الطيران الدراسية بدقة.
            </Text>

            <View style={styles.locationBox}>
              <View style={styles.locationInfo}>
                <View style={styles.locationIconWrap}>
                  <MapPin color={location ? COLORS.emerald : COLORS.skyCyan} size={20} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.locationCity}>
                    {location ? location.city : 'لم يتم تحديد الموقع بعد'}
                  </Text>
                  <Text style={styles.locationCoords}>
                    {location
                      ? `${location.lat.toFixed(4)}° N, ${location.lng.toFixed(4)}° E`
                      : 'اضغط على الزر لتفعيل GPS تلقائياً'}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleDetectLocation}
                disabled={locating}
                style={styles.locateBtn}
              >
                {locating ? (
                  <ActivityIndicator size="small" color={COLORS.textDark} />
                ) : (
                  <>
                    <Compass color={COLORS.textDark} size={16} />
                    <Text style={styles.locateBtnText}>
                      {location ? 'تحديث' : 'تحديد تلقائي'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </GlassCard>

          {/* Submit CTA */}
          <TouchableOpacity
            activeOpacity={0.9}
            disabled={submitting}
            onPress={handleIssuePassport}
            style={styles.issueButtonWrap}
          >
            <LinearGradient
              colors={['#38BDF8', '#2563EB']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.issueButton}
            >
              {submitting ? (
                <ActivityIndicator color={COLORS.textDark} />
              ) : (
                <>
                  <Plane color={COLORS.textDark} size={20} />
                  <Text style={styles.issueButtonText}>إصدار جواز السفر والانطلاق</Text>
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </ScrollView>
        </ResponsiveContainer>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  safeArea: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 42,
    gap: 16,
  },
  header: {
    alignItems: 'center',
    marginBottom: 4,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  kicker: {
    color: COLORS.gold,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  heading: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 25,
    marginTop: 4,
  },
  subheading: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  passportPreview: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 18,
    gap: 16,
  },
  passportTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  passportBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  passportBrandText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 1.5,
  },
  editionBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 99,
  },
  editionBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  passportBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  passportMeta: {
    flex: 1,
    gap: 4,
  },
  metaLabel: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    textAlign: 'left',
  },
  metaName: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 18,
    textAlign: 'left',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 12,
  },
  metaMono: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.mono,
    fontSize: 12,
    textAlign: 'left',
  },
  metaCity: {
    color: COLORS.gold,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    textAlign: 'left',
  },
  sectionCard: {
    gap: 10,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14,
    textAlign: 'left',
  },
  sectionDesc: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'left',
  },
  textInput: {
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.textPrimary,
    fontFamily: FONTS.medium,
    fontSize: 15,
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  avatarCell: {
    width: '31.5%',
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    position: 'relative',
  },
  avatarCellSelected: {
    borderColor: COLORS.skyCyan,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
  },
  avatarName: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 11,
    marginTop: 6,
  },
  avatarRole: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 9.5,
  },
  avatarCheck: {
    position: 'absolute',
    top: 6,
    end: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.skyCyan,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 12,
    gap: 10,
  },
  locationInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  locationIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationCity: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14,
    textAlign: 'left',
  },
  locationCoords: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 11,
    textAlign: 'left',
  },
  locateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.skyCyan,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  locateBtnText: {
    color: COLORS.textDark,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  issueButtonWrap: {
    marginTop: 4,
    borderRadius: 18,
    overflow: 'hidden',
  },
  issueButton: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  issueButtonText: {
    color: COLORS.textDark,
    fontFamily: FONTS.extraBold,
    fontSize: 16,
  },
});
