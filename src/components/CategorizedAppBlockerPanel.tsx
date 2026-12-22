import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  BookOpen,
  Gamepad2,
  Globe,
  Grid,
  Lock,
  MessageCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Unlock,
  Video,
} from 'lucide-react-native';
import { COLORS, FONTS, TEXT_ALIGN_START } from '../theme/theme';
import { AppBlockerBridge } from '../native/AppBlockerBridge';
import { useAppStore } from '../store/useAppStore';
import { TactileSwitch } from './TactileSwitch';
import type { AppCategory, BlockerMode, InstalledApp } from '../types';

export type BlockerCategoryFilter = 'all' | AppCategory;

export const BLOCKER_CATEGORY_META: {
  id: BlockerCategoryFilter;
  labelAr: string;
}[] = [
  { id: 'all', labelAr: 'الكل' },
  { id: 'social', labelAr: 'تواصل اجتماعي' },
  { id: 'game', labelAr: 'ألعاب' },
  { id: 'video', labelAr: 'فيديو' },
  { id: 'study', labelAr: 'دراسة' },
  { id: 'other', labelAr: 'أخرى' },
];

function renderCategoryIcon(category: BlockerCategoryFilter, color: string, size = 15) {
  switch (category) {
    case 'social':
      return <MessageCircle color={color} size={size} />;
    case 'game':
      return <Gamepad2 color={color} size={size} />;
    case 'video':
      return <Video color={color} size={size} />;
    case 'study':
      return <BookOpen color={color} size={size} />;
    case 'other':
      return <Grid color={color} size={size} />;
    default:
      return <Smartphone color={color} size={size} />;
  }
}

interface CategorizedAppBlockerPanelProps {
  /** When true, updates apply live to the running flight and Android Foreground Service */
  liveInFlightMode?: boolean;
  /** Optional compact list max items or rendered directly inside ScrollView */
  headerSlot?: React.ReactNode;
}

export const CategorizedAppBlockerPanel: React.FC<CategorizedAppBlockerPanelProps> = ({
  liveInFlightMode = false,
  headerSlot,
}) => {
  const profileId = useAppStore((s) => s.profile?.id);
  const blockerSettings = useAppStore((s) => s.blockerSettings);
  const activeFlight = useAppStore((s) => s.activeFlight);
  const setBlockerPackagesForMode = useAppStore((s) => s.setBlockerPackagesForMode);
  const updateActiveFlightBlockerRules = useAppStore(
    (s) => s.updateActiveFlightBlockerRules
  );

  const activeMode: BlockerMode = liveInFlightMode
    ? activeFlight?.blockerMode ?? blockerSettings.mode
    : blockerSettings.mode;

  const activePackages: string[] = useMemo(() => {
    if (liveInFlightMode && activeFlight) {
      return activeFlight.blockerPackages;
    }
    return activeMode === 'WHITELIST'
      ? blockerSettings.whitelistPackages
      : blockerSettings.blacklistPackages;
  }, [
    activeFlight,
    activeMode,
    blockerSettings.blacklistPackages,
    blockerSettings.whitelistPackages,
    liveInFlightMode,
  ]);

  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<BlockerCategoryFilter>('all');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const list = await AppBlockerBridge.getInstalledApps(profileId);
        if (mounted) setApps(list);
      } finally {
        if (mounted) setLoadingApps(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [profileId]);

  const selectedSet = useMemo(() => new Set(activePackages), [activePackages]);

  const isAppBlocked = (pkg: string): boolean => {
    return activeMode === 'WHITELIST'
      ? !selectedSet.has(pkg)
      : selectedSet.has(pkg);
  };

  const commitRules = (nextMode: BlockerMode, nextPackages: string[]) => {
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync();
    }
    if (liveInFlightMode) {
      updateActiveFlightBlockerRules(nextMode, nextPackages);
      void AppBlockerBridge.updateBlockingRules(nextMode, nextPackages);
    } else {
      setBlockerPackagesForMode(nextMode, nextPackages);
    }
  };

  const handleSwitchMode = (nextMode: BlockerMode) => {
    if (nextMode === activeMode) return;
    const nextPackages =
      nextMode === 'WHITELIST'
        ? blockerSettings.whitelistPackages
        : blockerSettings.blacklistPackages;
    commitRules(nextMode, nextPackages);
  };

  const handleToggleSingleApp = (pkg: string) => {
    const exists = selectedSet.has(pkg);
    const nextPackages = exists
      ? activePackages.filter((p) => p !== pkg)
      : [...activePackages, pkg];
    commitRules(activeMode, nextPackages);
  };

  // Filtered list by category & instant search
  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps.filter((app) => {
      const catMatch = category === 'all' || app.category === category;
      const searchMatch =
        !q ||
        app.appName.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q);
      return catMatch && searchMatch;
    });
  }, [apps, category, search]);

  // Count total & blocked per category
  const categoryStats = useMemo(() => {
    const counts: Record<
      BlockerCategoryFilter,
      { total: number; blocked: number }
    > = {
      all: { total: apps.length, blocked: 0 },
      social: { total: 0, blocked: 0 },
      game: { total: 0, blocked: 0 },
      video: { total: 0, blocked: 0 },
      study: { total: 0, blocked: 0 },
      other: { total: 0, blocked: 0 },
    };

    for (const app of apps) {
      const blocked =
        activeMode === 'WHITELIST'
          ? !selectedSet.has(app.packageName)
          : selectedSet.has(app.packageName);
      counts[app.category].total += 1;
      if (blocked) {
        counts[app.category].blocked += 1;
        counts.all.blocked += 1;
      }
    }
    return counts;
  }, [activeMode, apps, selectedSet]);

  // 1-Tap Bulk Actions: "حظر كل الكل / التصنيف" OR "فك حظر الكل / التصنيف"
  const targetAppsForBulk = category === 'all' ? apps : filteredApps;

  const handleBlockAllInScope = () => {
    const scopePkgs = new Set(targetAppsForBulk.map((a) => a.packageName));
    if (activeMode === 'WHITELIST') {
      // In Whitelist, blocking scope means removing them from allowed list
      const nextAllowed = activePackages.filter((p) => !scopePkgs.has(p));
      commitRules('WHITELIST', nextAllowed);
    } else {
      const nextBlocked = Array.from(new Set([...activePackages, ...scopePkgs]));
      commitRules('BLACKLIST', nextBlocked);
    }
  };

  const handleUnblockAllInScope = () => {
    const scopePkgs = targetAppsForBulk.map((a) => a.packageName);
    const scopeSet = new Set(scopePkgs);
    if (activeMode === 'WHITELIST') {
      const nextAllowed = Array.from(new Set([...activePackages, ...scopePkgs]));
      commitRules('WHITELIST', nextAllowed);
    } else {
      const nextBlocked = activePackages.filter((p) => !scopeSet.has(p));
      commitRules('BLACKLIST', nextBlocked);
    }
  };

  const handleLockAllExceptStudy = () => {
    const studyPkgs = apps
      .filter((a) => a.category === 'study')
      .map((a) => a.packageName);
    commitRules('WHITELIST', studyPkgs);
  };

  const activeCategoryLabel =
    BLOCKER_CATEGORY_META.find((c) => c.id === category)?.labelAr ?? 'الكل';

  return (
    <View style={styles.wrap}>
      {headerSlot}

      {/* Dual-Mode Switcher: Lock Everything (Whitelist) vs Selective Blocklist */}
      <View style={styles.modeGrid}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => handleSwitchMode('WHITELIST')}
          style={[
            styles.modeCard,
            activeMode === 'WHITELIST' && styles.modeCardWhitelist,
          ]}
        >
          <View style={styles.modeTop}>
            <ShieldCheck
              color={activeMode === 'WHITELIST' ? COLORS.emerald : COLORS.textMuted}
              size={20}
            />
            {activeMode === 'WHITELIST' && (
              <Text style={styles.modeActiveTag}>مُفعّل</Text>
            )}
          </View>
          <Text style={styles.modeTitle}>الكل محظور (فك المسموح فقط)</Text>
          <Text style={styles.modeDesc}>
            يقفل كل تطبيقات الهاتف، وتفك الحظر فقط عن تطبيقات الدراسة التي تحتاجها.
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => handleSwitchMode('BLACKLIST')}
          style={[
            styles.modeCard,
            activeMode === 'BLACKLIST' && styles.modeCardBlacklist,
          ]}
        >
          <View style={styles.modeTop}>
            <ShieldAlert
              color={activeMode === 'BLACKLIST' ? COLORS.danger : COLORS.textMuted}
              size={20}
            />
            {activeMode === 'BLACKLIST' && (
              <Text style={[styles.modeActiveTag, { color: COLORS.danger }]}>
                مُفعّل
              </Text>
            )}
          </View>
          <Text style={styles.modeTitle}>حظر تطبيقات وتصنيفات</Text>
          <Text style={styles.modeDesc}>
            تختار المشتتات أو تحظر تصنيف الألعاب والتواصل الاجتماعي بضغطة زر.
          </Text>
        </TouchableOpacity>
      </View>

      {/* Quick Global Presets Bar */}
      <View style={styles.quickPresetsBar}>
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => commitRules('WHITELIST', [])}
          style={styles.presetChipDanger}
        >
          <Lock color="#FCA5A5" size={13} />
          <Text style={styles.presetChipDangerText}>قفل الكل (0 مسموح)</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.82}
          onPress={handleLockAllExceptStudy}
          style={styles.presetChipSuccess}
        >
          <BookOpen color={COLORS.emerald} size={13} />
          <Text style={styles.presetChipSuccessText}>حظر الكل ما عدا الدراسة</Text>
        </TouchableOpacity>
      </View>

      {/* Live Status Summary Strip */}
      <View style={styles.summaryStrip}>
        <Text style={styles.summaryText}>
          {activeMode === 'WHITELIST'
            ? `الوضع الصارم: ${categoryStats.all.blocked} تطبيق محظور · ${activePackages.length} مفكوك حظره`
            : `المحظور حالياً: ${categoryStats.all.blocked} من ${categoryStats.all.total} تطبيق`}
          {Platform.OS === 'web'
            ? ' · (كتالوج تطبيقات هاتفك المصنّفة)'
            : ' · المكالمات والإعدادات مستثناة تلقائياً'}
        </Text>
      </View>

      {/* Search Bar */}
      <View style={styles.searchBox}>
        <Search color={COLORS.textMuted} size={17} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="ابحث باسم التطبيق أو التصنيف..."
          placeholderTextColor={COLORS.textMuted}
          style={styles.searchInput}
          textAlign="right"
        />
      </View>

      {/* Categorized Filter Pills with Live App & Block Counts */}
      <View style={styles.categoryWrap}>
        {BLOCKER_CATEGORY_META.map((cat) => {
          const active = category === cat.id;
          const stat = categoryStats[cat.id];
          return (
            <TouchableOpacity
              key={cat.id}
              activeOpacity={0.8}
              onPress={() => setCategory(cat.id)}
              style={[styles.catChip, active && styles.catChipActive]}
            >
              {renderCategoryIcon(
                cat.id,
                active ? COLORS.ctaText : COLORS.textSecondary,
                13
              )}
              <Text
                style={[styles.catChipText, active && styles.catChipTextActive]}
              >
                {cat.labelAr}
              </Text>
              <Text
                style={[
                  styles.catCountText,
                  active && styles.catCountTextActive,
                ]}
              >
                ({stat.blocked}/{stat.total})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 1-Tap Category Block / Unblock Actions */}
      {targetAppsForBulk.length > 0 && (
        <View style={styles.bulkRow}>
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={handleBlockAllInScope}
            style={styles.bulkBtnBlock}
          >
            <Lock color="#FCA5A5" size={13} />
            <Text style={styles.bulkBtnBlockText}>
              حظر {category === 'all' ? 'جميع التطبيقات' : `كل ${activeCategoryLabel}`}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.82}
            onPress={handleUnblockAllInScope}
            style={styles.bulkBtnUnblock}
          >
            <Unlock color={COLORS.emerald} size={13} />
            <Text style={styles.bulkBtnUnblockText}>
              فك حظر {category === 'all' ? 'الكل' : activeCategoryLabel}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Apps List */}
      {loadingApps ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={COLORS.skyCyan} />
          <Text style={styles.loadingText}>جاري سحب وتصنيف تطبيقات الهاتف...</Text>
        </View>
      ) : filteredApps.length === 0 ? (
        <Text style={styles.emptyText}>لا توجد تطبيقات مطابقة في هذا التصنيف.</Text>
      ) : (
        <View style={styles.appsList}>
          {filteredApps.map((item) => {
            const blocked = isAppBlocked(item.packageName);
            const catMeta = BLOCKER_CATEGORY_META.find((c) => c.id === item.category);
            return (
              <TouchableOpacity
                key={item.packageName}
                activeOpacity={0.82}
                onPress={() => handleToggleSingleApp(item.packageName)}
                style={[
                  styles.appRow,
                  blocked ? styles.appRowBlocked : styles.appRowAllowed,
                ]}
              >
                <View style={styles.appLeft}>
                  {item.iconBase64 ? (
                    <Image
                      source={{ uri: item.iconBase64 }}
                      style={styles.appIcon}
                    />
                  ) : (
                    <View
                      style={[
                        styles.appIconPlaceholder,
                        blocked
                          ? { backgroundColor: COLORS.dangerSoft }
                          : { backgroundColor: COLORS.emeraldSoft },
                      ]}
                    >
                      {renderCategoryIcon(
                        item.category,
                        blocked ? COLORS.danger : COLORS.emerald,
                        18
                      )}
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.appTitleRow}>
                      <Text style={styles.appName} numberOfLines={1}>
                        {item.appName}
                      </Text>
                      <View style={styles.catBadge}>
                        <Text style={styles.catBadgeText}>
                          {catMeta?.labelAr ?? 'أخرى'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.appPkg} numberOfLines={1}>
                      {item.packageName}
                    </Text>
                  </View>
                </View>

                <View style={styles.appRightControls}>
                  <View
                    style={[
                      styles.statePill,
                      blocked ? styles.statePillBlocked : styles.statePillAllowed,
                    ]}
                  >
                    {blocked ? (
                      <Lock color="#FCA5A5" size={11} />
                    ) : (
                      <Unlock color={COLORS.emerald} size={11} />
                    )}
                    <Text
                      style={[
                        styles.statePillText,
                        { color: blocked ? '#FCA5A5' : COLORS.emerald },
                      ]}
                    >
                      {blocked ? 'محظور' : 'مسموح'}
                    </Text>
                  </View>

                  <TactileSwitch
                    value={blocked}
                    onValueChange={() => handleToggleSingleApp(item.packageName)}
                    activeTrackColor={COLORS.danger}
                    inactiveTrackColor={COLORS.emeraldSoft}
                    accessibilityLabel={
                      blocked ? `فك حظر ${item.appName}` : `حظر ${item.appName}`
                    }
                  />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    gap: 12,
  },
  modeGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  modeCard: {
    flex: 1,
    backgroundColor: COLORS.glass,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.glassBorder,
    padding: 12,
    gap: 5,
  },
  modeCardWhitelist: {
    borderColor: COLORS.emerald,
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
  },
  modeCardBlacklist: {
    borderColor: COLORS.danger,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
  },
  modeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modeActiveTag: {
    color: COLORS.emerald,
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  modeTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    textAlign: TEXT_ALIGN_START,
  },
  modeDesc: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11,
    lineHeight: 16.5,
    textAlign: TEXT_ALIGN_START,
  },
  quickPresetsBar: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  presetChipDanger: {
    flex: 1,
    minWidth: 145,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    backgroundColor: COLORS.dangerSoft,
  },
  presetChipDangerText: {
    color: '#FCA5A5',
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  presetChipSuccess: {
    flex: 1,
    minWidth: 145,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.35)',
    backgroundColor: COLORS.emeraldSoft,
  },
  presetChipSuccessText: {
    color: COLORS.emerald,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  summaryStrip: {
    backgroundColor: COLORS.skyCyanSoft,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.28)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  summaryText: {
    color: '#93C5FD',
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontFamily: FONTS.medium,
    fontSize: 13.5,
  },
  categoryWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  catChipActive: {
    backgroundColor: COLORS.ctaBg,
    borderColor: COLORS.ctaBg,
  },
  catChipText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  catChipTextActive: {
    color: COLORS.ctaText,
  },
  catCountText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 10.5,
  },
  catCountTextActive: {
    color: COLORS.ctaText,
  },
  bulkRow: {
    flexDirection: 'row',
    gap: 8,
  },
  bulkBtnBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.32)',
  },
  bulkBtnBlockText: {
    color: '#FCA5A5',
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  bulkBtnUnblock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.32)',
  },
  bulkBtnUnblockText: {
    color: COLORS.emerald,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  appsList: {
    gap: 8,
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.glass,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 8,
  },
  appRowBlocked: {
    borderColor: 'rgba(239, 68, 68, 0.4)',
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
  },
  appRowAllowed: {
    borderColor: 'rgba(34, 197, 94, 0.25)',
  },
  appLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
    minWidth: 0,
  },
  appIcon: {
    width: 36,
    height: 36,
    borderRadius: 9,
  },
  appIconPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  appName: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  catBadge: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  catBadgeText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 9.5,
  },
  appPkg: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 10,
    textAlign: TEXT_ALIGN_START,
  },
  appRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexShrink: 0,
  },
  statePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 99,
  },
  statePillBlocked: {
    backgroundColor: COLORS.dangerSoft,
  },
  statePillAllowed: {
    backgroundColor: COLORS.emeraldSoft,
  },
  statePillText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
  },
  loadingWrap: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 26,
  },
});
