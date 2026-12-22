import React, { useMemo, useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient as SvgGrad, Rect, Stop, Text as SvgText } from 'react-native-svg';
import {
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  CloudUpload,
  Compass,
  Flame,
  Gift,
  LogOut,
  MapPin,
  Settings,
  Shield,
  Star,
  Target,
  XCircle,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS, FONTS, ltrIsolate, TEXT_ALIGN_START } from '../theme/theme';
import { GlassCard } from '../components/GlassCard';
import { InviteAppButton } from '../components/InviteAppButton';
import { SaveProgressGoogleCard } from '../components/SaveProgressGoogleCard';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { useResponsive } from '../hooks/useResponsive';
import { useAppStore } from '../store/useAppStore';
import { formatMinutesArabic } from '../utils/flightMath';
import { buildDailyQuests, resolvePilotRank } from '../utils/gamification';
import { signOutFromSkyDesk } from '../services/authService';
import { detectCurrentHomeLocation } from '../services/locationService';
import type { RootStackParamList } from '../navigation/AppNavigator';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

const DAY_LABELS_AR = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

export const LogbookScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { kpiColumns, horizontalPadding } = useResponsive();
  const profile = useAppStore((s) => s.profile);
  const isGuest = useAppStore((s) => s.isGuest);
  const flightHistory = useAppStore((s) => s.flightHistory);
  const pendingSyncCount = useAppStore((s) => s.pendingSyncCount);
  const claimedQuestIdsToday = useAppStore((s) => s.claimedQuestIdsToday);
  const claimDailyQuestLocal = useAppStore((s) => s.claimDailyQuestLocal);
  const syncOfflineQueue = useAppStore((s) => s.syncOfflineQueue);
  const setHomeLocation = useAppStore((s) => s.setHomeLocation);
  const resetOnSignOut = useAppStore((s) => s.resetOnSignOut);

  const [syncing, setSyncing] = useState(false);

  // Build 7-day study minutes analytics array from flight_sessions
  const weeklyChartData = useMemo(() => {
    const today = new Date();
    const buckets: { key: string; label: string; minutes: number }[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = d.toISOString().slice(0, 10);
      buckets.push({
        key,
        label: DAY_LABELS_AR[d.getDay()],
        minutes: 0,
      });
    }

    const bucketMap = new Map(buckets.map((b) => [b.key, b]));
    for (const session of flightHistory) {
      if (session.status === 'aborted') continue;
      const dayKey = (session.completed_at ?? session.created_at).slice(0, 10);
      const bucket = bucketMap.get(dayKey);
      if (bucket) {
        bucket.minutes += session.completed_minutes;
      }
    }

    return buckets;
  }, [flightHistory]);

  const maxChartMinutes = Math.max(
    60,
    ...weeklyChartData.map((d) => d.minutes)
  );

  const completionRate = useMemo(() => {
    const finalized = flightHistory.filter(
      (f) => f.status === 'completed' || f.status === 'aborted'
    );
    if (finalized.length === 0) return 100;
    const completed = finalized.filter((f) => f.status === 'completed').length;
    return Math.round((completed / finalized.length) * 100);
  }, [flightHistory]);

  const subjectBreakdown = useMemo(() => {
    const totals = new Map<string, number>();
    for (const f of flightHistory) {
      if (f.status === 'aborted') continue;
      if (f.subject_minutes && Object.keys(f.subject_minutes).length > 0) {
        for (const [subj, mins] of Object.entries(f.subject_minutes)) {
          if (mins > 0) {
            totals.set(subj, (totals.get(subj) ?? 0) + mins);
          }
        }
      } else {
        const key = f.study_subject || 'دراسة عامة';
        totals.set(key, (totals.get(key) ?? 0) + f.completed_minutes);
      }
    }
    return Array.from(totals.entries())
      .map(([subject, minutes]) => ({ subject, minutes }))
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 8);
  }, [flightHistory]);

  const pilotRankInfo = resolvePilotRank(profile?.xp_points ?? 0);
  const dailyQuests = buildDailyQuests({
    dailyMinutes: profile?.daily_minutes ?? 0,
    dailyGoalMinutes: profile?.daily_goal_minutes ?? 120,
  });

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const count = await syncOfflineQueue();
      Alert.alert(
        'مزامنة البيانات',
        count > 0
          ? `تمت مزامنة ${count} رحلة محفوظة أوفلاين مع خادم SkyDesk بنجاح!`
          : 'جميع رحلاتك متزامنة حالياً أو لا يوجد اتصال بالإنترنت.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleUpdateGps = async () => {
    try {
      const loc = await detectCurrentHomeLocation();
      setHomeLocation(loc);
      Alert.alert('تم تحديث موقع الانطلاق', `مدينتك الحالية الآن: ${loc.city}`);
    } catch (error) {
      Alert.alert(
        'تعذر التحديث',
        error instanceof Error ? error.message : 'تحقق من تفعيل GPS.'
      );
    }
  };

  const handleSignOut = () => {
    Alert.alert('تسجيل الخروج', 'هل تريد تسجيل الخروج من حساب SkyDesk؟', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'خروج',
        style: 'destructive',
        onPress: async () => {
          await signOutFromSkyDesk();
          resetOnSignOut();
        },
      },
    ]);
  };

  const kpiWidth = kpiColumns === 4 ? '23.8%' : '48.5%';

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ResponsiveContainer maxWidthOverride={880}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: horizontalPadding },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>سجل الطيران والإحصائيات</Text>
              <Text style={styles.subtitle}>
                تحليلات أدائك الدراسي والمسافات المقطوعة حول العالم
              </Text>
            </View>
            <BarChart3 color={COLORS.skyCyan} size={25} />
          </View>

          {/* 4 KPI Stat Tiles */}
          <View style={styles.kpiGrid}>
            <GlassCard style={[styles.kpiCard, { width: kpiWidth }]}>
              <Clock color={COLORS.skyCyan} size={20} />
              <Text style={styles.kpiValue}>
                {formatMinutesArabic(profile?.total_minutes ?? 0)}
              </Text>
              <Text style={styles.kpiLabel}>إجمالي ساعات الدراسة</Text>
            </GlassCard>

            <GlassCard style={[styles.kpiCard, { width: kpiWidth }]}>
              <Compass color={COLORS.emerald} size={20} />
              <Text style={styles.kpiValue}>
                {(profile?.total_km ?? 0).toLocaleString('en-US')} كم
              </Text>
              <Text style={styles.kpiLabel}>إجمالي الكيلومترات</Text>
            </GlassCard>

            <GlassCard style={[styles.kpiCard, { width: kpiWidth }]}>
              <Flame color={COLORS.gold} size={20} />
              <Text style={styles.kpiValue}>
                {profile?.current_streak ?? 0} يوم
                {profile?.streak_shield_active ? ' 🛡️' : ''}
              </Text>
              <Text style={styles.kpiLabel}>سلسلة الالتزام (Streak)</Text>
            </GlassCard>

            <GlassCard style={[styles.kpiCard, { width: kpiWidth }]}>
              <Award color="#A855F7" size={20} />
              <Text style={styles.kpiValue}>{completionRate}%</Text>
              <Text style={styles.kpiLabel}>نسبة إتمام الرحلات</Text>
            </GlassCard>
          </View>

          {/* XP & Daily Ace Summary Strip */}
          <GlassCard style={styles.xpStrip}>
            <View style={styles.xpCell}>
              <Text style={styles.xpLabel}>نقاط الخبرة (XP)</Text>
              <Text style={[styles.xpVal, { color: COLORS.skyCyan }]}>
                {(profile?.xp_points ?? 0).toLocaleString('en-US')}
              </Text>
            </View>
            <View style={styles.xpDivider} />
            <View style={styles.xpCell}>
              <Text style={styles.xpLabel}>الرحلات المكتملة</Text>
              <Text style={styles.xpVal}>{profile?.total_flights ?? 0}</Text>
            </View>
            <View style={styles.xpDivider} />
            <View style={styles.xpCell}>
              <View style={styles.aceLabelRow}>
                <Star color={COLORS.gold} size={12} fill={COLORS.gold} />
                <Text style={styles.xpLabel}>نجم اليوم</Text>
              </View>
              <Text style={[styles.xpVal, { color: COLORS.gold }]}>
                {profile?.daily_ace_badges ?? 0}
              </Text>
            </View>
          </GlassCard>

          {/* Pilot Rank Progression Card */}
          <GlassCard style={styles.rankCard} accentBorder={pilotRankInfo.rank.color}>
            <View style={styles.rankTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rankKicker}>رتبتك الحالية</Text>
                <Text style={styles.rankTitle}>
                  {pilotRankInfo.rank.titleAr} (المستوى {pilotRankInfo.rank.level})
                </Text>
              </View>
            </View>
            <View style={styles.rankProgressTrack}>
              <View
                style={[
                  styles.rankProgressFill,
                  {
                    width: `${pilotRankInfo.progressPercent}%`,
                    backgroundColor: pilotRankInfo.rank.color,
                  },
                ]}
              />
            </View>
            <Text style={styles.rankMetaText}>
              {pilotRankInfo.xpToNext > 0
                ? `متبقي ${pilotRankInfo.xpToNext.toLocaleString('en-US')} XP للترقية إلى الرتبة التالية`
                : 'وصلت إلى أعلى رتبة أسطورية في SkyDesk 👑'}
            </Text>
          </GlassCard>

          {/* Daily Quests Card (Retention Loop) */}
          <GlassCard style={styles.questsCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Target color={COLORS.gold} size={18} />
              <Text style={styles.sectionTitle}>مهام اليوم (Daily Quests)</Text>
            </View>
            {dailyQuests.map((q) => {
              const claimed = claimedQuestIdsToday.includes(q.id);
              return (
                <View key={q.id} style={styles.questRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.questTitle}>{q.titleAr}</Text>
                    <Text style={styles.questProgress}>
                      {q.current} / {q.target} · مكافأة{' '}
                      {ltrIsolate(`+${q.rewardXp} XP`)}
                    </Text>
                  </View>
                  {claimed ? (
                    <View style={styles.questClaimedPill}>
                      <Text style={styles.questClaimedText}>تم الاستلام ✓</Text>
                    </View>
                  ) : q.completed ? (
                    <TouchableOpacity
                      onPress={() => claimDailyQuestLocal(q.id, q.rewardXp)}
                      style={styles.questClaimBtn}
                    >
                      <Gift color={COLORS.textDark} size={13} />
                      <Text style={styles.questClaimBtnText}>+{q.rewardXp} XP</Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.questPendingText}>قيد التنفيذ</Text>
                  )}
                </View>
              );
            })}
          </GlassCard>

          {/* Study Subject Breakdown Analytics */}
          {subjectBreakdown.length > 0 && (
            <GlassCard style={styles.subjectsCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <BookOpen color={COLORS.skyCyan} size={18} />
                <Text style={styles.sectionTitle}>توزيع ساعات الدراسة حسب المادة</Text>
              </View>
              {subjectBreakdown.map((item) => {
                const maxSubj = subjectBreakdown[0].minutes || 1;
                const pct = Math.max(12, Math.round((item.minutes / maxSubj) * 100));
                return (
                  <View key={item.subject} style={styles.subjectRow}>
                    <View style={styles.subjectLabelLine}>
                      <Text style={styles.subjectName}>{item.subject}</Text>
                      <Text style={styles.subjectMinutes}>
                        {formatMinutesArabic(item.minutes)}
                      </Text>
                    </View>
                    <View style={styles.subjectTrack}>
                      <View style={[styles.subjectFill, { width: `${pct}%` }]} />
                    </View>
                  </View>
                );
              })}
            </GlassCard>
          )}

          {/* 7-Day Daily Study Bar Chart (SVG) */}
          <GlassCard style={styles.chartCard}>
            <Text style={styles.sectionTitle}>دقائق الدراسة خلال آخر 7 أيام</Text>
            <View style={styles.svgWrap}>
              <Svg width="100%" height={170} viewBox="0 0 320 170">
                <Defs>
                  <SvgGrad id="barGrad" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0%" stopColor="#38BDF8" />
                    <Stop offset="100%" stopColor="#1D4ED8" />
                  </SvgGrad>
                </Defs>
                {weeklyChartData.map((item, idx) => {
                  const barWidth = 26;
                  const gap = 18;
                  const x = 14 + idx * (barWidth + gap);
                  const barMaxHeight = 112;
                  const barHeight = Math.max(
                    6,
                    Math.round((item.minutes / maxChartMinutes) * barMaxHeight)
                  );
                  const y = 132 - barHeight;

                  return (
                    <React.Fragment key={item.key}>
                      <Rect
                        x={x}
                        y={20}
                        width={barWidth}
                        height={barMaxHeight}
                        rx={8}
                        fill="rgba(148, 163, 184, 0.09)"
                      />
                      <Rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx={8}
                        fill={item.minutes > 0 ? 'url(#barGrad)' : 'rgba(100,116,139,0.28)'}
                      />
                      {item.minutes > 0 && (
                        <SvgText
                          x={x + barWidth / 2}
                          y={y - 5}
                          fontSize="9"
                          fill="#94A3B8"
                          textAnchor="middle"
                        >
                          {item.minutes}د
                        </SvgText>
                      )}
                      <SvgText
                        x={x + barWidth / 2}
                        y={154}
                        fontSize="10"
                        fill="#CBD5E1"
                        textAnchor="middle"
                      >
                        {item.label}
                      </SvgText>
                    </React.Fragment>
                  );
                })}
              </Svg>
            </View>
          </GlassCard>

          {/* Recent Flight Log */}
          <GlassCard style={styles.historyCard}>
            <Text style={styles.sectionTitle}>آخر الرحلات المسجلة</Text>
            {flightHistory.length === 0 ? (
              <Text style={styles.emptyLog}>
                لم تنطلق في أي رحلة بعد. افتح الكوكب واختر وجهتك الأولى!
              </Text>
            ) : (
              flightHistory.slice(0, 8).map((flight) => {
                const isCompleted = flight.status === 'completed';
                const isAborted = flight.status === 'aborted';
                return (
                  <View key={flight.id} style={styles.logRow}>
                    {isCompleted ? (
                      <CheckCircle2 color={COLORS.emerald} size={18} />
                    ) : isAborted ? (
                      <XCircle color={COLORS.danger} size={18} />
                    ) : (
                      <Clock color={COLORS.gold} size={18} />
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.logDest}>
                        {flight.country_name || flight.country_code}
                      </Text>
                      <Text style={styles.logMeta}>
                        {flight.completed_minutes} دقيقة •{' '}
                        {flight.distance_km.toLocaleString('en-US')} كم
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.logStatus,
                        {
                          color: isCompleted
                            ? COLORS.emerald
                            : isAborted
                            ? COLORS.danger
                            : COLORS.gold,
                        },
                      ]}
                    >
                      {isCompleted
                        ? 'مكتملة'
                        : isAborted
                        ? 'هبوط اضطراري'
                        : 'ترانزيت'}
                    </Text>
                  </View>
                );
              })
            )}
          </GlassCard>

          {/* Optional Google Sync Card if still Guest */}
          <SaveProgressGoogleCard compact />

          {/* Share SkyDesk App Link Referral Card */}
          <InviteAppButton variant="card" />

          {/* Quick Settings & Account Controls */}
          <GlassCard style={styles.actionsCard}>
            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => navigation.navigate('Settings')}
            >
              <Settings color={COLORS.emerald} size={18} />
              <Text style={styles.actionText}>
                خيارات الإشعارات، المؤقت الثابت، والموقع (Google Maps)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => navigation.navigate('AppBlocker')}
            >
              <Shield color={COLORS.skyCyan} size={18} />
              <Text style={styles.actionText}>إعدادات حظر التطبيقات المزدوج</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionRow} onPress={handleUpdateGps}>
              <MapPin color={COLORS.gold} size={18} />
              <Text style={styles.actionText}>
                تحديث مطار الانطلاق (GPS: {profile?.home_city || 'غير محدد'})
              </Text>
            </TouchableOpacity>

            {pendingSyncCount > 0 && (
              <TouchableOpacity
                style={styles.actionRow}
                disabled={syncing}
                onPress={handleManualSync}
              >
                <CloudUpload color={COLORS.emerald} size={18} />
                <Text style={[styles.actionText, { color: COLORS.emerald }]}>
                  مزامنة {pendingSyncCount} رحلة محفوظة أوفلاين الآن
                </Text>
              </TouchableOpacity>
            )}

            {!isGuest && (
              <TouchableOpacity style={styles.actionRow} onPress={handleSignOut}>
                <LogOut color={COLORS.danger} size={18} />
                <Text style={[styles.actionText, { color: '#FCA5A5' }]}>
                  تسجيل الخروج
                </Text>
              </TouchableOpacity>
            )}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 22,
    textAlign: TEXT_ALIGN_START,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  kpiCard: {
    width: '48.5%',
    gap: 6,
    paddingVertical: 14,
  },
  kpiValue: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    textAlign: TEXT_ALIGN_START,
  },
  kpiLabel: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  xpStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  xpCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  xpDivider: {
    width: 1,
    height: 30,
    backgroundColor: COLORS.divider,
  },
  aceLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  xpLabel: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
  },
  xpVal: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 16,
  },
  chartCard: {
    gap: 8,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14.5,
    textAlign: TEXT_ALIGN_START,
  },
  svgWrap: {
    width: '100%',
    alignItems: 'center',
  },
  historyCard: {
    gap: 10,
  },
  emptyLog: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    textAlign: 'center',
    paddingVertical: 16,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  logDest: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  logMeta: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
    textAlign: TEXT_ALIGN_START,
  },
  logStatus: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  actionsCard: {
    gap: 4,
    paddingVertical: 8,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  actionText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    flex: 1,
    textAlign: TEXT_ALIGN_START,
  },
  rankCard: {
    gap: 8,
  },
  rankTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rankKicker: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
    textAlign: TEXT_ALIGN_START,
  },
  rankTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    textAlign: TEXT_ALIGN_START,
  },
  rankProgressTrack: {
    height: 7,
    borderRadius: 99,
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
    overflow: 'hidden',
  },
  rankProgressFill: {
    height: '100%',
    borderRadius: 99,
  },
  rankMetaText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  questsCard: {
    gap: 10,
  },
  questRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  questTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13,
    textAlign: TEXT_ALIGN_START,
  },
  questProgress: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
    textAlign: TEXT_ALIGN_START,
  },
  questClaimBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  questClaimBtnText: {
    color: COLORS.textDark,
    fontFamily: FONTS.extraBold,
    fontSize: 11.5,
  },
  questClaimedPill: {
    backgroundColor: COLORS.emeraldSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  questClaimedText: {
    color: COLORS.emerald,
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  questPendingText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 11,
  },
  subjectsCard: {
    gap: 10,
  },
  subjectRow: {
    gap: 4,
  },
  subjectLabelLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  subjectName: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  subjectMinutes: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  subjectTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: 'rgba(148, 163, 184, 0.15)',
    overflow: 'hidden',
  },
  subjectFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: COLORS.skyCyan,
  },
});
