import React, { useMemo, useState } from 'react';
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
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Plane,
  RefreshCw,
  Sparkles,
  Stamp as StampIcon,
} from 'lucide-react-native';
import { COLORS, FONTS, getPassportEditionTheme, ltrIsolate, PAGES_PER_PASSPORT, STAMPS_PER_PAGE, STAMPS_PER_PASSPORT, TEXT_ALIGN_START } from '../theme/theme';
import { AvatarBadge } from '../data/avatars';
import { findCountryByCode } from '../data/countries';
import { GlassCard } from '../components/GlassCard';
import { InviteAppButton } from '../components/InviteAppButton';
import { SaveProgressGoogleCard } from '../components/SaveProgressGoogleCard';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { useResponsive } from '../hooks/useResponsive';
import { useAppStore } from '../store/useAppStore';
import { renewPassportRPC } from '../services/flightService';
import type { Stamp } from '../types';

export const PassportScreen: React.FC = () => {
  const { stampColumns, horizontalPadding } = useResponsive();
  const profile = useAppStore((s) => s.profile);
  const stamps = useAppStore((s) => s.stamps);
  const hydrateUserData = useAppStore((s) => s.hydrateUserData);

  const currentEdition = profile?.passport_edition ?? 1;
  const [viewedEdition, setViewedEdition] = useState(currentEdition);
  const [pageIndex, setPageIndex] = useState(0); // 0..3 (4 pages x 6 stamps = 24)
  const [renewing, setRenewing] = useState(false);

  // 3D Page Flip Reanimated driver
  const flipProgress = useSharedValue(0);

  const editionStamps = useMemo(
    () => stamps.filter((s) => s.passport_edition === viewedEdition),
    [stamps, viewedEdition]
  );

  const activeEditionStampsCount = useMemo(
    () => stamps.filter((s) => s.passport_edition === currentEdition).length,
    [stamps, currentEdition]
  );

  const canRenew =
    viewedEdition === currentEdition &&
    activeEditionStampsCount >= STAMPS_PER_PASSPORT;

  const editionTheme = getPassportEditionTheme(viewedEdition);

  const pageSlots: (Stamp | null)[] = useMemo(() => {
    const start = pageIndex * STAMPS_PER_PAGE;
    const slots: (Stamp | null)[] = [];
    for (let i = 0; i < STAMPS_PER_PAGE; i++) {
      slots.push(editionStamps[start + i] ?? null);
    }
    return slots;
  }, [editionStamps, pageIndex]);

  const animatePageTurn = (nextPage: number, direction: 1 | -1) => {
    if (nextPage < 0 || nextPage >= PAGES_PER_PASSPORT) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    flipProgress.value = withSequence(
      withTiming(direction * 0.5, { duration: 155 }, () => {
        runOnJS(setPageIndex)(nextPage);
      }),
      withTiming(0, { duration: 195 })
    );
  };

  const pageFlipStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(flipProgress.value, [-0.5, 0, 0.5], [-26, 0, 26]);
    const scale = interpolate(Math.abs(flipProgress.value), [0, 0.5], [1, 0.94]);
    const opacity = interpolate(Math.abs(flipProgress.value), [0, 0.5], [1, 0.65]);
    return {
      transform: [{ perspective: 1100 }, { rotateY: `${rotateY}deg` }, { scale }],
      opacity,
    };
  });

  const handleRenewPassport = () => {
    if (!profile) return;
    const nextEdition = currentEdition + 1;
    const nextTheme = getPassportEditionTheme(nextEdition);

    Alert.alert(
      'تجديد جواز سفر SkyDesk',
      `سيتم نقل جوازك المكتمل (#${currentEdition}) إلى أرشيف الجوازات السابقة، وإصدار "${nextTheme.titleAr}" (#${nextEdition}) مع مكافأة +${nextEdition * 500} نقطة XP!`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'تجديد الآن ✨',
          onPress: async () => {
            setRenewing(true);
            try {
              const res = await renewPassportRPC();
              await hydrateUserData(profile.id);
              setViewedEdition(res.new_edition);
              setPageIndex(0);
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              Alert.alert(
                'مبروك الترقية! 🎉',
                `تم إصدار جواز السفر رقم (${res.new_edition}) وحصلت على +${res.bonus_xp} نقطة XP إضافية.`
              );
            } catch (error) {
              Alert.alert(
                'تعذر التجديد',
                error instanceof Error ? error.message : 'تحقق من اتصالك بالإنترنت.'
              );
            } finally {
              setRenewing(false);
            }
          },
        },
      ]
    );
  };

  const allEditions = useMemo(() => {
    const arr: number[] = [];
    for (let e = currentEdition; e >= 1; e--) {
      arr.push(e);
    }
    return arr;
  }, [currentEdition]);

  const slotWidth = stampColumns === 3 ? '31.5%' : '48%';

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ResponsiveContainer maxWidthOverride={820}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: horizontalPadding },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Screen Title */}
          <View style={styles.topHeader}>
            <View style={{ flex: 1, minWidth: 160 }}>
              <Text style={styles.screenTitle}>جواز السفر الرقمي</Text>
              <Text style={styles.screenSub}>
                24 ختماً لكل إصدار · أختامك محفوظة للأبد في الأرشيف
              </Text>
            </View>
            <View style={styles.headerPills}>
              <InviteAppButton variant="pill" label="دعوة صديق" />
              <View style={styles.totalStampsPill}>
                <StampIcon color={COLORS.gold} size={14} />
                <Text style={styles.totalStampsText}>{stamps.length} ختم</Text>
              </View>
            </View>
          </View>

          {/* Past Editions Archive Switcher */}
          {allEditions.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.archiveRow}
            >
              {allEditions.map((ed) => {
                const edTheme = getPassportEditionTheme(ed);
                const selected = ed === viewedEdition;
                const isArchived = ed < currentEdition;
                return (
                  <TouchableOpacity
                    key={ed}
                    onPress={() => {
                      setViewedEdition(ed);
                      setPageIndex(0);
                    }}
                    style={[
                      styles.archiveChip,
                      selected && {
                        borderColor: edTheme.borderAccent,
                        backgroundColor: edTheme.badgeBg,
                      },
                    ]}
                  >
                    {isArchived && <Archive color={edTheme.badgeText} size={13} />}
                    <Text
                      style={[
                        styles.archiveChipText,
                        selected && { color: edTheme.badgeText },
                      ]}
                    >
                      {isArchived ? `أرشيف #${ed}` : `الجواز الحالي #${ed}`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Luxury Passport Cover Identity Card */}
          <LinearGradient
            colors={[editionTheme.coverPrimary, editionTheme.coverSecondary]}
            style={[styles.coverCard, { borderColor: editionTheme.borderAccent }]}
          >
            <View style={styles.coverTopRow}>
              <View style={styles.coverBrand}>
                <Plane color={editionTheme.foilColor} size={17} />
                <Text style={[styles.coverBrandText, { color: editionTheme.foilColor }]}>
                  SKYDESK DIGITAL PASSPORT
                </Text>
              </View>
              <View style={[styles.editionBadge, { backgroundColor: editionTheme.badgeBg }]}>
                <Text style={[styles.editionBadgeText, { color: editionTheme.badgeText }]}>
                  {editionTheme.titleAr}
                </Text>
              </View>
            </View>

            <View style={styles.coverMainRow}>
              <AvatarBadge
                avatarId={profile?.avatar_id ?? 'pilot_01'}
                size={68}
                ringColor={editionTheme.borderAccent}
              />
              <View style={styles.coverMeta}>
                <Text style={styles.pilotName} numberOfLines={1}>
                  {profile?.full_name ?? 'طيار SkyDesk'}
                </Text>
                {!!profile?.username && (
                  <Text
                    style={{
                      color: COLORS.skyCyan,
                      fontFamily: FONTS.mono,
                      fontSize: 12,
                      textAlign: TEXT_ALIGN_START,
                    }}
                    numberOfLines={1}
                  >
                    {ltrIsolate(`@${profile.username}`)}
                  </Text>
                )}
                <Text style={[styles.passportNumber, { color: editionTheme.foilColor }]}>
                  {profile?.passport_number ?? 'SD-2026-0000'}
                </Text>
                <Text style={styles.editionSub}>{editionTheme.subtitleAr}</Text>
              </View>
            </View>

            {/* Progress toward 24 stamps */}
            <View style={styles.progressSection}>
              <View style={styles.progressLabelRow}>
                <Text style={styles.progressLabel}>امتلاء صفحات الجواز</Text>
                <Text style={[styles.progressCount, { color: editionTheme.foilColor }]}>
                  {Math.min(editionStamps.length, STAMPS_PER_PASSPORT)} / {STAMPS_PER_PASSPORT} ختم
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(
                        100,
                        (editionStamps.length / STAMPS_PER_PASSPORT) * 100
                      )}%`,
                      backgroundColor: editionTheme.borderAccent,
                    },
                  ]}
                />
              </View>
            </View>
          </LinearGradient>

          {/* Renew Passport CTA (Unlocked at 24 stamps) */}
          {canRenew && (
            <TouchableOpacity
              activeOpacity={0.9}
              disabled={renewing}
              onPress={handleRenewPassport}
              style={styles.renewWrap}
            >
              <LinearGradient
                colors={['#F59E0B', '#D97706']}
                style={styles.renewBtn}
              >
                {renewing ? (
                  <ActivityIndicator color={COLORS.textDark} />
                ) : (
                  <>
                    <Sparkles color={COLORS.textDark} size={20} />
                    <Text style={styles.renewBtnText}>
                      تجديد جواز السفر الآن (ترقية إلى الإصدار #{currentEdition + 1})
                    </Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          )}

          {/* Animated 3D Page-Flip Stamp Book (4 Pages x 6 Stamps) */}
          <Animated.View style={pageFlipStyle}>
            <GlassCard
              strong
              style={styles.pageBook}
              accentBorder={editionTheme.borderAccent}
            >
              <View style={styles.pageHeader}>
                <Text style={styles.pageNumber}>
                  صفحة الأختام {pageIndex + 1} من {PAGES_PER_PASSPORT}
                </Text>
                <Text style={styles.pageRange}>
                  الخانات {pageIndex * STAMPS_PER_PAGE + 1} –{' '}
                  {(pageIndex + 1) * STAMPS_PER_PAGE}
                </Text>
              </View>

              <View style={styles.stampsGrid}>
                {pageSlots.map((stamp, idx) => {
                  const slotNumber = pageIndex * STAMPS_PER_PAGE + idx + 1;
                  if (!stamp) {
                    return (
                      <View
                        key={`empty-${slotNumber}`}
                        style={[styles.emptySlot, { width: slotWidth }]}
                      >
                        <View style={styles.emptyRing}>
                          <Text style={styles.emptySlotNum}>{slotNumber}</Text>
                        </View>
                        <Text style={styles.emptySlotHint}>وجهة قادمة</Text>
                      </View>
                    );
                  }

                  const countryMeta = findCountryByCode(stamp.country_code);
                  const ink = countryMeta?.stampColor ?? COLORS.skyCyan;
                  const tilt = idx % 2 === 0 ? '-4deg' : '4deg';
                  const earnedDate = new Date(stamp.earned_at).toLocaleDateString(
                    'ar-EG',
                    { month: 'short', day: 'numeric' }
                  );

                  return (
                    <View
                      key={stamp.id}
                      style={[
                        styles.stampSlot,
                        {
                          width: slotWidth,
                          borderColor: `${ink}99`,
                          backgroundColor: `${ink}14`,
                          transform: [{ rotate: tilt }],
                        },
                      ]}
                    >
                      <Text style={[styles.stampCode, { color: ink }]}>
                        {stamp.country_code}
                      </Text>
                      <Text style={styles.stampCountry} numberOfLines={1}>
                        {stamp.country_name}
                      </Text>
                      <Text style={styles.stampMeta}>
                        {stamp.duration_minutes} د • {earnedDate}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {/* Page Flip Controls */}
              <View style={styles.flipControls}>
                <TouchableOpacity
                  disabled={pageIndex === 0}
                  onPress={() => animatePageTurn(pageIndex - 1, -1)}
                  style={[
                    styles.flipBtn,
                    pageIndex === 0 && styles.flipBtnDisabled,
                  ]}
                >
                  <ChevronRight color={COLORS.textPrimary} size={18} />
                  <Text style={styles.flipBtnText}>الصفحة السابقة</Text>
                </TouchableOpacity>

                <View style={styles.dotsRow}>
                  {Array.from({ length: PAGES_PER_PASSPORT }).map((_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.dot,
                        i === pageIndex && {
                          width: 18,
                          backgroundColor: editionTheme.borderAccent,
                        },
                      ]}
                    />
                  ))}
                </View>

                <TouchableOpacity
                  disabled={pageIndex === PAGES_PER_PASSPORT - 1}
                  onPress={() => animatePageTurn(pageIndex + 1, 1)}
                  style={[
                    styles.flipBtn,
                    pageIndex === PAGES_PER_PASSPORT - 1 && styles.flipBtnDisabled,
                  ]}
                >
                  <Text style={styles.flipBtnText}>الصفحة التالية</Text>
                  <ChevronLeft color={COLORS.textPrimary} size={18} />
                </TouchableOpacity>
              </View>
            </GlassCard>
          </Animated.View>

          {/* Calm Google Save Progress Prompt for Guests */}
          <SaveProgressGoogleCard compact />

          {/* Renewal Tiers Legend */}
          <GlassCard style={styles.tiersCard}>
            <View style={styles.tiersHeader}>
              <RefreshCw color={COLORS.skyCyan} size={16} />
              <Text style={styles.tiersTitle}>درجات ترقية جواز سفر SkyDesk</Text>
            </View>
            <View style={styles.tiersGrid}>
              {[1, 2, 3, 4].map((ed) => {
                const t = getPassportEditionTheme(ed);
                const unlocked = currentEdition >= ed;
                return (
                  <View
                    key={ed}
                    style={[
                      styles.tierPill,
                      {
                        borderColor: unlocked ? t.borderAccent : COLORS.glassBorder,
                        opacity: unlocked ? 1 : 0.45,
                      },
                    ]}
                  >
                    <View
                      style={[styles.tierSwatch, { backgroundColor: t.borderAccent }]}
                    />
                    <Text style={styles.tierLabel} numberOfLines={1}>
                      {ed === 4 ? '4+: دبلوماسي أسود' : `#${ed}: ${t.titleAr}`}
                    </Text>
                  </View>
                );
              })}
            </View>
          </GlassCard>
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
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 104,
    gap: 14,
  },
  topHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  screenTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 21,
    textAlign: TEXT_ALIGN_START,
  },
  screenSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  totalStampsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.goldSoft,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  totalStampsText: {
    color: COLORS.gold,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  archiveRow: {
    gap: 8,
  },
  archiveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  archiveChipText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  coverCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 18,
    gap: 14,
  },
  coverTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  coverBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  coverBrandText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    letterSpacing: 1.4,
  },
  editionBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  editionBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  coverMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  coverMeta: {
    flex: 1,
    gap: 2,
  },
  pilotName: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 19,
    textAlign: TEXT_ALIGN_START,
  },
  passportNumber: {
    fontFamily: FONTS.mono,
    fontSize: 13,
    textAlign: TEXT_ALIGN_START,
  },
  editionSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  progressSection: {
    gap: 6,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressLabel: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  progressCount: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  progressTrack: {
    height: 7,
    borderRadius: 99,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
  },
  renewWrap: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  renewBtn: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  renewBtnText: {
    color: COLORS.textDark,
    fontFamily: FONTS.extraBold,
    fontSize: 14,
  },
  pageBook: {
    gap: 14,
  },
  pageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pageNumber: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14,
  },
  pageRange: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  stampsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  emptySlot: {
    width: '48%',
    height: 108,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(148, 163, 184, 0.22)',
    backgroundColor: 'rgba(2, 6, 23, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyRing: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySlotNum: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  emptySlotHint: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
  },
  stampSlot: {
    width: '48%',
    height: 108,
    borderRadius: 18,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    gap: 2,
  },
  stampCode: {
    fontFamily: FONTS.extraBold,
    fontSize: 22,
    letterSpacing: 2,
  },
  stampCountry: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  stampMeta: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 10.5,
  },
  flipControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  flipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  flipBtnDisabled: {
    opacity: 0.35,
  },
  flipBtnText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(148, 163, 184, 0.35)',
  },
  tiersCard: {
    gap: 10,
  },
  tiersHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  tiersTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  tiersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tierPill: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: 'rgba(2, 6, 23, 0.5)',
  },
  tierSwatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  tierLabel: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    flex: 1,
    textAlign: TEXT_ALIGN_START,
  },
});
