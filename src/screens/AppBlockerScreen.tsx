import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ArrowRight,
  BatteryCharging,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Globe,
  Lock,
  Maximize2,
  Monitor,
  ShieldCheck,
  Smartphone,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { COLORS, FONTS, TEXT_ALIGN_START } from '../theme/theme';
import { GlassCard } from '../components/GlassCard';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { TactileSwitch } from '../components/TactileSwitch';
import { CategorizedAppBlockerPanel } from '../components/CategorizedAppBlockerPanel';
import {
  AppBlockerBridge,
  type BlockerPermissionSnapshot,
} from '../native/AppBlockerBridge';
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
} from '../services/notificationService';
import {
  copyBlockedSitesForExtension,
  loadWebFocusShieldConfig,
  saveWebFocusShieldConfig,
  WEB_DISTRACTING_SITES,
  type WebFocusShieldConfig,
} from '../utils/webFocusShield';

export const AppBlockerScreen: React.FC = () => {
  const navigation = useNavigation();
  const [webShield, setWebShield] = useState<WebFocusShieldConfig>(() =>
    loadWebFocusShieldConfig()
  );
  const [webNotifGranted, setWebNotifGranted] = useState(false);
  const [copiedDomains, setCopiedDomains] = useState(false);
  const [perms, setPerms] = useState<BlockerPermissionSnapshot>({
    usageStats: false,
    overlay: false,
    batteryOptimizedIgnored: false,
    isNativeAvailable: false,
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    void getNotificationPermissionStatus().then(setWebNotifGranted);
  }, []);

  const refreshPermissions = useCallback(async () => {
    const snapshot = await AppBlockerBridge.checkAllPermissions();
    setPerms(snapshot);
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void refreshPermissions();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshPermissions();
      }
    });
    return () => sub.remove();
  }, [refreshPermissions]);

  const updateWebShield = (patch: Partial<WebFocusShieldConfig>) => {
    setWebShield((prev) => {
      const next = { ...prev, ...patch };
      saveWebFocusShieldConfig(next);
      return next;
    });
  };

  const toggleWebDomain = (domain: string) => {
    const exists = webShield.blockedDomains.includes(domain);
    const nextDomains = exists
      ? webShield.blockedDomains.filter((d) => d !== domain)
      : [...webShield.blockedDomains, domain];
    updateWebShield({ blockedDomains: nextDomains });
  };

  const handleCopyDomains = async () => {
    await copyBlockedSitesForExtension(webShield.blockedDomains);
    setCopiedDomains(true);
    setTimeout(() => setCopiedDomains(false), 2200);
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ResponsiveContainer maxWidthOverride={860}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backBtn}
              accessibilityLabel="العودة"
            >
              <ArrowRight color={COLORS.textPrimary} size={22} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>
                {Platform.OS === 'web'
                  ? 'حظر التطبيقات ودرع الكمبيوتر'
                  : 'نظام حظر التطبيقات الذكي'}
              </Text>
              <Text style={styles.headerSub}>
                سحب وتصنيف كل التطبيقات (ألعاب، تواصل، فيديو، دراسة) مع خيار قفل الكل وفك المسموح
              </Text>
            </View>
          </View>

          <ScrollView
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Native Android Permissions Card OR Desktop Web Focus Shield */}
            {Platform.OS === 'web' ? (
              <GlassCard style={styles.permCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Monitor color={COLORS.skyCyan} size={18} />
                  <Text style={styles.sectionTitle}>درع التركيز للكمبيوتر والمتصفح</Text>
                </View>

                <PermissionRow
                  icon={<Bell color={COLORS.skyCyan} size={18} />}
                  title="إشعارات سطح المكتب (تنبيهات الوصول ومغادرة التبويب)"
                  granted={webNotifGranted}
                  onPress={() =>
                    void requestNotificationPermission().then(setWebNotifGranted)
                  }
                />

                <View style={styles.permRow}>
                  <View style={styles.permLeft}>
                    <ShieldCheck color={COLORS.emerald} size={18} />
                    <Text style={styles.permTitle}>
                      كاشف مغادرة تبويب الدراسة وحساب درجة التركيز
                    </Text>
                  </View>
                  <TactileSwitch
                    value={webShield.tabSwitchAlerts}
                    onValueChange={(v) => updateWebShield({ tabSwitchAlerts: v })}
                    activeTrackColor={COLORS.emerald}
                  />
                </View>

                <View style={styles.permRow}>
                  <View style={styles.permLeft}>
                    <Maximize2 color={COLORS.gold} size={18} />
                    <Text style={styles.permTitle}>
                      الدخول التلقائي لوضع ملء الشاشة عند بدء الرحلة (اختصار F)
                    </Text>
                  </View>
                  <TactileSwitch
                    value={webShield.autoFullscreenOnTakeoff}
                    onValueChange={(v) =>
                      updateWebShield({ autoFullscreenOnTakeoff: v })
                    }
                    activeTrackColor={COLORS.skyCyan}
                  />
                </View>

                <View style={styles.webSitesHead}>
                  <Text style={styles.webSitesTitle}>
                    مواقع التشتيت على المتصفح ({webShield.blockedDomains.length})
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => void handleCopyDomains()}
                    style={styles.copyDomainsBtn}
                  >
                    {copiedDomains ? (
                      <Check color={COLORS.emerald} size={14} />
                    ) : (
                      <Copy color={COLORS.textPrimary} size={14} />
                    )}
                    <Text
                      style={[
                        styles.copyDomainsText,
                        copiedDomains && { color: COLORS.emerald },
                      ]}
                    >
                      {copiedDomains ? 'تم النسخ' : 'نسخ القائمة لإضافات المتصفح'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.webDomainsChips}>
                  {WEB_DISTRACTING_SITES.map((site) => {
                    const selected = webShield.blockedDomains.includes(site.domain);
                    return (
                      <TouchableOpacity
                        key={site.domain}
                        onPress={() => toggleWebDomain(site.domain)}
                        style={[
                          styles.webDomainChip,
                          selected && styles.webDomainChipBlocked,
                        ]}
                      >
                        <Globe
                          color={selected ? COLORS.danger : COLORS.textMuted}
                          size={13}
                        />
                        <Text
                          style={[
                            styles.webDomainText,
                            selected && { color: '#FCA5A5' },
                          ]}
                        >
                          {site.labelAr}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </GlassCard>
            ) : (
              <GlassCard style={styles.permCard}>
                <Text style={styles.sectionTitle}>
                  صلاحيات محرك الحظر في الخلفية (Android)
                </Text>

                <PermissionRow
                  icon={<Eye color={COLORS.skyCyan} size={18} />}
                  title="الوصول لإحصائيات الاستخدام (UsageStats)"
                  granted={perms.usageStats}
                  onPress={() =>
                    void AppBlockerBridge.requestUsageStatsPermission()
                  }
                />
                <PermissionRow
                  icon={<Lock color={COLORS.gold} size={18} />}
                  title="الظهور فوق التطبيقات (System Overlay)"
                  granted={perms.overlay}
                  onPress={() =>
                    void AppBlockerBridge.requestOverlayPermission()
                  }
                />
                <PermissionRow
                  icon={<BatteryCharging color={COLORS.emerald} size={18} />}
                  title="تعطيل تحسين البطارية لضمان ثبات الخدمة"
                  granted={perms.batteryOptimizedIgnored}
                  onPress={() =>
                    void AppBlockerBridge.requestIgnoreBatteryOptimizations()
                  }
                />
              </GlassCard>
            )}

            {/* Categorized Phone Apps Discovery & Lock/Unlock Rules */}
            <GlassCard style={styles.permCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Smartphone color={COLORS.gold} size={18} />
                <Text style={styles.sectionTitle}>
                  تصنيفات تطبيقات الهاتف (قفل شامل / حظر مخصص)
                </Text>
              </View>
              <CategorizedAppBlockerPanel />
            </GlassCard>
          </ScrollView>
        </ResponsiveContainer>
      </SafeAreaView>
    </View>
  );
};

const PermissionRow: React.FC<{
  icon: React.ReactNode;
  title: string;
  granted: boolean;
  onPress: () => void;
}> = ({ icon, title, granted, onPress }) => (
  <View style={styles.permRow}>
    <View style={styles.permLeft}>
      {icon}
      <Text style={styles.permTitle} numberOfLines={2}>
        {title}
      </Text>
    </View>
    {granted ? (
      <View style={styles.permGrantedBadge}>
        <CheckCircle2 color={COLORS.emerald} size={15} />
        <Text style={styles.permGrantedText}>مفعّلة</Text>
      </View>
    ) : (
      <TouchableOpacity onPress={onPress} style={styles.permEnableBtn}>
        <Text style={styles.permEnableText}>تفعيل</Text>
      </TouchableOpacity>
    )}
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgPrimary },
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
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
    fontSize: 18,
    textAlign: TEXT_ALIGN_START,
  },
  headerSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 34,
    gap: 12,
  },
  permCard: {
    gap: 10,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 4,
  },
  permLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  permTitle: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 12,
    flex: 1,
    textAlign: TEXT_ALIGN_START,
  },
  permGrantedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.emeraldSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  permGrantedText: {
    color: COLORS.emerald,
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  permEnableBtn: {
    backgroundColor: COLORS.skyCyan,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  permEnableText: {
    color: COLORS.textDark,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  webSitesHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  webSitesTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  copyDomainsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  copyDomainsText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
  webDomainsChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  webDomainChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  webDomainChipBlocked: {
    borderColor: 'rgba(239, 68, 68, 0.45)',
    backgroundColor: COLORS.dangerSoft,
  },
  webDomainText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
});
