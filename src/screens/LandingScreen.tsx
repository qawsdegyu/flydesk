import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Home,
  PlayCircle,
  Share2,
  Shield,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  COLORS,
  FONTS,
  ltrIsolate,
  TEXT_ALIGN_START,
} from '../theme/theme';
import { findNearestCountry } from '../data/countries';
import { GlassCard } from '../components/GlassCard';
import { AdBanner } from '../components/AdBanner';
import { BoardingPassCard } from '../components/BoardingPassCard';
import { InviteAppButton } from '../components/InviteAppButton';
import { SponsoredAdSlot } from '../components/SponsoredAdSlot';
import { SaveProgressGoogleCard } from '../components/SaveProgressGoogleCard';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import {
  TicketCapture,
  type TicketCaptureHandle,
} from '../components/TicketCapture';
import { useAppStore } from '../store/useAppStore';
import {
  canShowCalmMilestoneAd,
  markCalmMilestoneAdShown,
  showRewardedAd,
} from '../services/admobService';
import { claimRewardedAdBonusRPC } from '../services/flightService';
import type { RootStackParamList } from '../navigation/AppNavigator';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const LandingScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const profile = useAppStore((s) => s.profile);
  const homeLocation = useAppStore((s) => s.homeLocation);
  const isGuest = useAppStore((s) => s.isGuest);
  const summary = useAppStore((s) => s.lastLandingSummary);
  const hydrateUserData = useAppStore((s) => s.hydrateUserData);
  const setNativeAdModalVisible = useAppStore((s) => s.setNativeAdModalVisible);

  const ticketRef = useRef<TicketCaptureHandle>(null);
  const [sharing, setSharing] = useState(false);
  const [storyMode, setStoryMode] = useState(false);
  const [adLoading, setAdLoading] = useState(false);
  const [rewardClaimedLabel, setRewardClaimedLabel] = useState<string | null>(null);
  const [dismissedGooglePrompt, setDismissedGooglePrompt] = useState(false);

  if (!summary || !profile) {
    return null;
  }

  const originLat = homeLocation?.lat ?? profile.home_lat ?? 24.7136;
  const originLng = homeLocation?.lng ?? profile.home_lng ?? 46.6753;
  const originIata = findNearestCountry(originLat, originLng).iata;

  // Prompt Google Save Progress naturally after Flight #1 or Flight #2
  const showPostFlightGoogleSave =
    isGuest && !dismissedGooglePrompt && profile.total_flights >= 1;

  const googlePromptTitle =
    profile.total_flights === 1
      ? 'احفظ تقدمك عبر حساب Google'
      : `أتممت ${profile.total_flights} رحلات — احفظ تقدمك`;

  const googlePromptSub =
    profile.total_flights === 1
      ? 'لقد أتممت أول رحلة وحصلت على أول ختم في جوازك. اربط حساب Google حتى لا يضيع تقدمك.'
      : 'اربط حساب Google لمزامنة أختامك وساعات دراستك والانضمام إلى لوحة الصدارة.';

  const handleShareTicket = async () => {
    setSharing(true);
    try {
      await ticketRef.current?.captureAndShare(
        `بطاقة رحلتك إلى ${summary.country.nameAr}`
      );
    } catch (error) {
      Alert.alert(
        'تعذرت المشاركة',
        error instanceof Error
          ? error.message
          : 'حدث خطأ أثناء تجهيز صورة بطاقة الصعود.'
      );
    } finally {
      setSharing(false);
    }
  };

  const handleWatchRewardedAd = async (
    rewardType: 'double_xp' | 'streak_shield'
  ) => {
    if (!summary.synced || !summary.isFinalLeg) {
      Alert.alert(
        'متاح عند ربط الحساب',
        'اربط حساب Google واتصل بالإنترنت لمضاعفة النقاط أو تفعيل درع الـ Streak.'
      );
      return;
    }

    setAdLoading(true);
    try {
      const earned = await showRewardedAd();
      if (!earned) {
        Alert.alert('لم يكتمل الإعلان', 'شاهد الإعلان للنهاية للحصول على المكافأة.');
        return;
      }

      const res = await claimRewardedAdBonusRPC(summary.sessionId, rewardType);
      await hydrateUserData(profile.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      if (rewardType === 'double_xp') {
        setRewardClaimedLabel(`تمت إضافة +${res.bonus_xp} XP إضافية.`);
      } else {
        setRewardClaimedLabel('تم تفعيل حماية الـ Streak ليوم واحد.');
      }
    } catch (error) {
      Alert.alert(
        'تعذر تفعيل المكافأة',
        error instanceof Error ? error.message : 'حاول مجدداً لاحقاً.'
      );
    } finally {
      setAdLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ResponsiveContainer maxWidthOverride={680}>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Clean Arrival Header */}
            <View style={styles.hero}>
              <View style={styles.checkHalo}>
                <CheckCircle2 color={COLORS.emerald} size={34} strokeWidth={1.8} />
              </View>
              <Text style={styles.kicker}>
                {summary.isFinalLeg
                  ? 'تم الوصول وطبع الختم في الجواز'
                  : `اكتملت المحطة ${summary.currentLegIndex} من ${summary.totalLegs}`}
              </Text>
              <Text style={styles.headline}>وصلت إلى {summary.country.nameAr}</Text>
              <Text style={styles.subline}>
                أنجزت {summary.durationMinutes} دقيقة من التركيز وحصلت على{' '}
                {ltrIsolate(`+${summary.xpEarned} XP`)}
              </Text>
            </View>

            {/* Post-Flight Google Account Save Card (Shown after Flight #1 or #2 for Guests) */}
            {showPostFlightGoogleSave && (
              <SaveProgressGoogleCard
                title={googlePromptTitle}
                subtitle={googlePromptSub}
                onDismiss={() => setDismissedGooglePrompt(true)}
              />
            )}

            {/* Standard vs Story Mode Toggle */}
            <View style={styles.storyToggleRow}>
              <TouchableOpacity
                onPress={() => setStoryMode(false)}
                style={[styles.storyTab, !storyMode && styles.storyTabActive]}
              >
                <Text
                  style={[
                    styles.storyTabText,
                    !storyMode && styles.storyTabTextActive,
                  ]}
                >
                  بطاقة قياسية
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setStoryMode(true)}
                style={[styles.storyTab, storyMode && styles.storyTabActive]}
              >
                <Text
                  style={[
                    styles.storyTabText,
                    storyMode && styles.storyTabTextActive,
                  ]}
                >
                  قالب القصص (Story)
                </Text>
              </TouchableOpacity>
            </View>

            {/* Shareable Boarding Pass */}
            <TicketCapture ref={ticketRef}>
              <BoardingPassCard
                pilotName={profile.full_name}
                pilotUsername={profile.username}
                passportNumber={profile.passport_number}
                passportEdition={profile.passport_edition}
                originCity={summary.originCity}
                originIata={originIata}
                country={summary.country}
                distanceKm={summary.distanceKm}
                durationMinutes={summary.durationMinutes}
                landedAt={summary.landedAt}
                isFinalLeg={summary.isFinalLeg}
                currentLegIndex={summary.currentLegIndex}
                totalLegs={summary.totalLegs}
                seatNumber={summary.seatNumber}
                roomCode={summary.roomCode}
                studySubject={summary.studySubject}
                studySubjects={summary.studySubjects}
                subjectMinutes={summary.subjectMinutes}
                xpPoints={profile.xp_points}
                streakDays={profile.current_streak}
                storyMode={storyMode}
              />
            </TicketCapture>

            {/* Primary Share CTA */}
            <TouchableOpacity
              activeOpacity={0.88}
              disabled={sharing}
              onPress={handleShareTicket}
              style={styles.shareBtn}
            >
              {sharing ? (
                <ActivityIndicator color={COLORS.ctaText} />
              ) : (
                <>
                  <Share2 color={COLORS.ctaText} size={18} strokeWidth={2} />
                  <Text style={styles.shareBtnText}>مشاركة بطاقة الرحلة</Text>
                </>
              )}
            </TouchableOpacity>

            {/* Optional Rewarded Ad Bonus */}
            {summary.isFinalLeg && (
              <GlassCard style={styles.rewardCard}>
                <Text style={styles.rewardTitle}>مكافأة إضافية اختيارية</Text>
                {rewardClaimedLabel ? (
                  <View style={styles.claimedBox}>
                    <Award color={COLORS.emerald} size={18} />
                    <Text style={styles.claimedText}>{rewardClaimedLabel}</Text>
                  </View>
                ) : (
                  <>
                    <Text style={styles.rewardDesc}>
                      شاهد إعلاناً قصيراً لمضاعفة نقاط هذه الرحلة أو تفعيل حماية سلسلة
                      الأيام ({ltrIsolate('Streak')})
                    </Text>
                    <View style={styles.rewardBtnsRow}>
                      <TouchableOpacity
                        disabled={adLoading}
                        onPress={() => void handleWatchRewardedAd('double_xp')}
                        style={styles.rewardBtn}
                      >
                        {adLoading ? (
                          <ActivityIndicator size="small" color={COLORS.textPrimary} />
                        ) : (
                          <>
                            <PlayCircle color={COLORS.textPrimary} size={16} />
                            <Text style={styles.rewardBtnText}>مضاعفة XP</Text>
                          </>
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        disabled={adLoading}
                        onPress={() => void handleWatchRewardedAd('streak_shield')}
                        style={styles.rewardBtn}
                      >
                        {adLoading ? (
                          <ActivityIndicator size="small" color={COLORS.textPrimary} />
                        ) : (
                          <>
                            <Shield color={COLORS.textPrimary} size={16} />
                            <Text style={styles.rewardBtnText}>حماية Streak</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </GlassCard>
            )}

            {/* Post-Flight Quiet Ads (Only shown after completing a flight) */}
            <SponsoredAdSlot placement="landing_card" />
            <AdBanner />

            {/* Invite Friend */}
            <InviteAppButton variant="card" />

            {/* Bottom Navigation */}
            <View style={styles.footerNavRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() =>
                  navigation.reset({
                    index: 0,
                    routes: [{ name: 'MainTabs', params: { screen: 'PassportTab' } }],
                  })
                }
                style={styles.secondaryAction}
              >
                <BookOpen color={COLORS.textPrimary} size={17} strokeWidth={1.8} />
                <Text style={styles.secondaryActionText}>جواز السفر</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
                  if (!profile?.is_pro && canShowCalmMilestoneAd()) {
                    markCalmMilestoneAdShown(false);
                    setTimeout(() => setNativeAdModalVisible(true), 220);
                  }
                }}
                style={styles.secondaryAction}
              >
                <Home color={COLORS.textPrimary} size={17} strokeWidth={1.8} />
                <Text style={styles.secondaryActionText}>الرئيسية</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </ResponsiveContainer>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgPrimary },
  safeArea: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 34,
    gap: 14,
  },
  hero: { alignItems: 'center', gap: 5 },
  checkHalo: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: COLORS.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  kicker: {
    color: COLORS.emerald,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  headline: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 24,
  },
  subline: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 13,
    textAlign: 'center',
  },
  storyToggleRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.glass,
    borderRadius: 11,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  storyTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  storyTabActive: { backgroundColor: COLORS.glassLight },
  storyTabText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  storyTabTextActive: { color: COLORS.textPrimary },
  shareBtn: {
    height: 50,
    borderRadius: 13,
    backgroundColor: COLORS.ctaBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shareBtnText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
    fontSize: 14.5,
  },
  rewardCard: { gap: 10 },
  rewardTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14,
    textAlign: TEXT_ALIGN_START,
  },
  rewardDesc: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 19,
    textAlign: TEXT_ALIGN_START,
  },
  rewardBtnsRow: { flexDirection: 'row', gap: 8 },
  rewardBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    backgroundColor: COLORS.bgPrimary,
  },
  rewardBtnText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  claimedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.emeraldSoft,
    padding: 11,
    borderRadius: 10,
  },
  claimedText: {
    color: COLORS.emerald,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  footerNavRow: { flexDirection: 'row', gap: 10 },
  secondaryAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: 13,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  secondaryActionText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
});
