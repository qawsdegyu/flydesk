import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Clock, Crown, Flame, Medal, Star, Trophy } from 'lucide-react-native';
import {
  COLORS,
  FONTS,
  getPassportEditionTheme,
  ltrIsolate,
  TEXT_ALIGN_START,
} from '../theme/theme';
import { isSupabaseConfigured } from '../services/supabase';
import { GlassCard } from '../components/GlassCard';
import { AdBanner } from '../components/AdBanner';
import { InviteAppButton } from '../components/InviteAppButton';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { AvatarBadge } from '../data/avatars';
import { fetchLeaderboard } from '../services/flightService';
import { formatMinutesArabic, getUtcMidnightCountdown } from '../utils/flightMath';
import { useAppStore } from '../store/useAppStore';
import type { LeaderboardEntry, LeaderboardPeriod } from '../types';

const DEMO_LEADERBOARD_ENTRIES: LeaderboardEntry[] = [
  { rank: 1, user_id: 'demo-1', username: 'sara_ahmad', full_name: 'الكابتن سارة الأحمد', avatar_id: 'explorer_03', passport_edition: 3, minutes: 265, total_flights: 42, daily_ace_badges: 5, current_streak: 19 },
  { rank: 2, user_id: 'demo-2', username: 'tariq_m', full_name: 'طارق المنصور', avatar_id: 'astro_02', passport_edition: 2, minutes: 210, total_flights: 28, daily_ace_badges: 3, current_streak: 14 },
  { rank: 3, user_id: 'demo-pilot-skydesk', username: 'yousef_pilot', full_name: 'الكابتن يوسف', avatar_id: 'pilot_01', passport_edition: 1, minutes: 145, total_flights: 14, daily_ace_badges: 2, current_streak: 9 },
  { rank: 4, user_id: 'demo-4', username: 'layan_o', full_name: 'ليان العتيبي', avatar_id: 'scholar_04', passport_edition: 2, minutes: 120, total_flights: 19, daily_ace_badges: 1, current_streak: 7 },
  { rank: 5, user_id: 'demo-5', username: 'omar_dev', full_name: 'عمر الخالدي', avatar_id: 'coder_05', passport_edition: 1, minutes: 95, total_flights: 11, daily_ace_badges: 0, current_streak: 4 },
];

const PERIOD_TABS: { id: LeaderboardPeriod; labelAr: string }[] = [
  { id: 'daily', labelAr: 'سباق اليوم' },
  { id: 'weekly', labelAr: 'طيارو الأسبوع' },
  { id: 'all_time', labelAr: 'الترتيب العام' },
];

export const LeaderboardScreen: React.FC = () => {
  const profile = useAppStore((s) => s.profile);
  const myUserId = profile?.id;
  const isDemoMode = useAppStore((s) => s.isDemoMode);
  const [period, setPeriod] = useState<LeaderboardPeriod>('daily');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [countdown, setCountdown] = useState(getUtcMidnightCountdown());

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown(getUtcMidnightCountdown());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const loadLeaderboard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      if (isDemoMode || !isSupabaseConfigured) {
        const multiplier = period === 'daily' ? 1 : period === 'weekly' ? 4 : 12;
        const baseList: LeaderboardEntry[] = DEMO_LEADERBOARD_ENTRIES.map((e) => ({
          ...e,
          minutes: e.minutes * multiplier,
        }));

        // Merge current local/guest pilot's live stats so completed flights rank immediately
        if (profile) {
          const myMinutes =
            period === 'daily'
              ? profile.daily_minutes
              : period === 'weekly'
              ? Math.max(profile.daily_minutes, profile.total_minutes)
              : profile.total_minutes;
          const existingIdx = baseList.findIndex((e) => e.user_id === profile.id);
          const myEntry: LeaderboardEntry = {
            rank: 0,
            user_id: profile.id,
            username: profile.username,
            full_name: profile.full_name,
            avatar_id: profile.avatar_id,
            passport_edition: profile.passport_edition,
            minutes: myMinutes,
            total_flights: profile.total_flights,
            daily_ace_badges: profile.daily_ace_badges,
            current_streak: profile.current_streak,
          };
          if (existingIdx >= 0) {
            baseList[existingIdx] = myEntry;
          } else {
            baseList.push(myEntry);
          }
        }

        const ranked = baseList
          .sort((a, b) => b.minutes - a.minutes)
          .map((e, idx) => ({ ...e, rank: idx + 1 }));

        setEntries(ranked);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const data = await fetchLeaderboard(period, 50);
        setEntries(data);
      } catch {
        setEntries([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isDemoMode, period, profile]
  );

  useEffect(() => {
    void loadLeaderboard(false);
  }, [loadLeaderboard]);

  const topThree = entries.slice(0, 3);
  const restEntries = entries.slice(3);

  const renderRow = ({ item }: { item: LeaderboardEntry }) => {
    const isMe = item.user_id === myUserId;
    const editionTheme = getPassportEditionTheme(item.passport_edition);

    return (
      <View style={[styles.rowCard, isMe && styles.rowCardMe]}>
        <Text style={[styles.rankNum, isMe && { color: COLORS.skyCyan }]}>
          #{item.rank}
        </Text>
        <AvatarBadge
          avatarId={item.avatar_id}
          size={42}
          ringColor={editionTheme.borderAccent}
        />
        <View style={styles.rowMeta}>
          <View style={styles.rowNameLine}>
            <Text style={styles.rowName} numberOfLines={1}>
              {item.full_name} {isMe ? '(أنت)' : ''}
            </Text>
            {!!item.username && (
              <Text
                style={{
                  color: COLORS.skyCyan,
                  fontFamily: FONTS.mono,
                  fontSize: 11,
                }}
                numberOfLines={1}
              >
                {ltrIsolate(`@${item.username}`)}
              </Text>
            )}
            {item.daily_ace_badges > 0 && (
              <View style={styles.aceChip}>
                <Star color={COLORS.gold} size={11} fill={COLORS.gold} />
                <Text style={styles.aceChipText}>{item.daily_ace_badges}</Text>
              </View>
            )}
          </View>
          <View style={styles.rowSubLine}>
            <View
              style={[
                styles.editionDot,
                { backgroundColor: editionTheme.borderAccent },
              ]}
            />
            <Text style={styles.rowSubText}>{editionTheme.titleAr}</Text>
            <Flame color={COLORS.gold} size={12} />
            <Text style={styles.rowSubText}>{item.current_streak} يوم</Text>
          </View>
        </View>
        <View style={styles.minutesCol}>
          <Text style={styles.minutesVal}>{formatMinutesArabic(item.minutes)}</Text>
          <Text style={styles.flightsVal}>{item.total_flights} رحلة</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ResponsiveContainer maxWidthOverride={820}>
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title}>لوحة صدارة الطيارين</Text>
            <Text style={styles.subtitle}>
              يتجدد ترتيب اليوم تلقائياً كل 24 ساعة مع شارة «نجم اليوم» للأوائل
            </Text>
          </View>
          <View style={styles.headerActions}>
            <InviteAppButton variant="pill" label="تحدَّ صديقاً" />
            <Trophy color={COLORS.gold} size={22} />
          </View>
        </View>

        {/* Live UTC Midnight Daily Countdown Banner */}
        <GlassCard style={styles.countdownBanner} accentBorder={COLORS.gold}>
          <View style={styles.countdownLeft}>
            <Clock color={COLORS.gold} size={18} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.countdownLabel}>الوقت المتبقي لنهاية سباق اليوم</Text>
              <Text style={styles.countdownHint}>
                يحصل أفضل 3 طلاب عند منتصف الليل (00:00 UTC) على شارة نجم اليوم
              </Text>
            </View>
          </View>
          <View style={styles.countdownPill}>
            <Text style={styles.countdownTimer}>{countdown}</Text>
          </View>
        </GlassCard>

        {/* Period Switcher Tabs */}
        <View style={styles.tabsWrap}>
          {PERIOD_TABS.map((tab) => {
            const active = period === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                activeOpacity={0.85}
                onPress={() => setPeriod(tab.id)}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {tab.labelAr}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={COLORS.skyCyan} />
            <Text style={styles.loadingText}>جاري تحديث سباق الصدارة...</Text>
          </View>
        ) : (
          <FlatList
            data={restEntries}
            keyExtractor={(item) => item.user_id}
            renderItem={renderRow}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                tintColor={COLORS.skyCyan}
                onRefresh={() => {
                  setRefreshing(true);
                  void loadLeaderboard(true);
                }}
              />
            }
            ListHeaderComponent={
              topThree.length > 0 ? (
                <View style={styles.podiumRow}>
                  {/* #2 Silver */}
                  {topThree[1] ? (
                    <PodiumCard entry={topThree[1]} place={2} />
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                  {/* #1 Gold */}
                  {topThree[0] && <PodiumCard entry={topThree[0]} place={1} />}
                  {/* #3 Bronze */}
                  {topThree[2] ? (
                    <PodiumCard entry={topThree[2]} place={3} />
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              topThree.length === 0 ? (
                <GlassCard style={styles.emptyCard}>
                  <Medal color={COLORS.skyCyan} size={34} />
                  <Text style={styles.emptyTitle}>السباق مفتوح الآن!</Text>
                  <Text style={styles.emptyDesc}>
                    كن أول طيار ينطلق اليوم ويحجز المركز الأول وشارة «نجم اليوم».
                  </Text>
                </GlassCard>
              ) : undefined
            }
          />
        )}

        <AdBanner />
        </ResponsiveContainer>
      </SafeAreaView>
    </View>
  );
};

const PodiumCard: React.FC<{ entry: LeaderboardEntry; place: 1 | 2 | 3 }> = ({
  entry,
  place,
}) => {
  const editionTheme = getPassportEditionTheme(entry.passport_edition);
  const accent =
    place === 1 ? '#F59E0B' : place === 2 ? '#CBD5E1' : '#FB923C';
  const isFirst = place === 1;

  return (
    <View
      style={[
        styles.podiumCard,
        {
          borderColor: accent,
          marginTop: isFirst ? 0 : 22,
          backgroundColor: isFirst
            ? 'rgba(245, 158, 11, 0.14)'
            : COLORS.glass,
        },
      ]}
    >
      <View style={[styles.placePill, { backgroundColor: accent }]}>
        {isFirst && <Crown color={COLORS.textDark} size={12} />}
        <Text style={styles.placePillText}>#{place}</Text>
      </View>

      <AvatarBadge
        avatarId={entry.avatar_id}
        size={isFirst ? 60 : 48}
        ringColor={editionTheme.borderAccent}
      />

      <Text style={styles.podiumName} numberOfLines={1}>
        {entry.full_name}
      </Text>
      {!!entry.username && (
        <Text
          style={{
            color: COLORS.skyCyan,
            fontFamily: FONTS.mono,
            fontSize: 10.5,
            marginTop: -2,
          }}
          numberOfLines={1}
        >
          {ltrIsolate(`@${entry.username}`)}
        </Text>
      )}
      <Text style={[styles.podiumMinutes, { color: accent }]}>
        {formatMinutesArabic(entry.minutes)}
      </Text>

      <View style={styles.podiumBadges}>
        <Star color={COLORS.gold} size={11} fill={COLORS.gold} />
        <Text style={styles.podiumAceCount}>{entry.daily_ace_badges}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgPrimary },
  safeArea: { flex: 1, paddingHorizontal: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  title: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 20,
    textAlign: TEXT_ALIGN_START,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  countdownBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 12,
    gap: 10,
  },
  countdownLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  countdownLabel: {
    color: COLORS.gold,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    textAlign: TEXT_ALIGN_START,
  },
  countdownHint: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    textAlign: TEXT_ALIGN_START,
  },
  countdownPill: {
    flexShrink: 0,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.5)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  countdownTimer: {
    color: COLORS.gold,
    fontFamily: FONTS.mono,
    fontSize: 15,
  },
  tabsWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.glass,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    marginBottom: 12,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: COLORS.ctaBg,
  },
  tabText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  tabTextActive: {
    color: COLORS.textDark,
  },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  listContent: {
    paddingBottom: 104,
    gap: 10,
  },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  podiumCard: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1.3,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 6,
  },
  placePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 99,
  },
  placePillText: {
    color: COLORS.textDark,
    fontFamily: FONTS.extraBold,
    fontSize: 11,
  },
  podiumName: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  podiumMinutes: {
    fontFamily: FONTS.extraBold,
    fontSize: 13,
  },
  podiumBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  podiumAceCount: {
    color: COLORS.gold,
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowCardMe: {
    borderColor: COLORS.skyCyan,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  rankNum: {
    width: 30,
    color: COLORS.textSecondary,
    fontFamily: FONTS.extraBold,
    fontSize: 13.5,
    textAlign: 'center',
  },
  rowMeta: {
    flex: 1,
    gap: 3,
  },
  rowNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowName: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14,
    textAlign: TEXT_ALIGN_START,
  },
  aceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.goldSoft,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 99,
  },
  aceChipText: {
    color: COLORS.gold,
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  rowSubLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  editionDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  rowSubText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
  },
  minutesCol: {
    alignItems: 'flex-end',
  },
  minutesVal: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.extraBold,
    fontSize: 13.5,
  },
  flightsVal: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 10.5,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 30,
    gap: 8,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 17,
  },
  emptyDesc: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 13,
    textAlign: 'center',
  },
});
