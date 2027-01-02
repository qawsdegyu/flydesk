import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import {
  ArrowRight,
  BarChart2,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Laptop,
  Megaphone,
  MousePointerClick,
  Pencil,
  Plus,
  ShieldAlert,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS, FONTS, ltrIsolate, TEXT_ALIGN_START } from '../theme/theme';
import { isSupabaseConfigured } from '../services/supabase';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { GlassCard } from '../components/GlassCard';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { TactileSwitch } from '../components/TactileSwitch';
import { useResponsive } from '../hooks/useResponsive';
import { useAppStore } from '../store/useAppStore';
import {
  createSponsoredAd,
  deleteSponsoredAd,
  fetchAllSponsoredAdsForAdmin,
  updateSponsoredAd,
} from '../services/sponsoredAdsService';
import {
  createDownloadLink,
  deleteDownloadLink,
  fetchAllDownloadLinksForAdmin,
  updateDownloadLink,
} from '../services/downloadLinksService';
import type {
  AdPlacement,
  AppDownloadLink,
  DownloadActionType,
  DownloadPlatformKey,
  SponsoredAd,
} from '../types';

const PLACEMENT_OPTIONS: { id: AdPlacement; labelAr: string }[] = [
  { id: 'home_banner', labelAr: 'بطاقة الرئيسية' },
  { id: 'home_top', labelAr: 'أعلى الرئيسية' },
  { id: 'landing_card', labelAr: 'شاشة الهبوط' },
  { id: 'website_hero', labelAr: 'الموقع' },
  { id: 'all', labelAr: 'كل الأماكن' },
];

const ACCENT_COLORS = ['#F59E0B', '#38BDF8', '#10B981', '#A855F7', '#EF4444'];

const PLATFORM_OPTIONS: { id: DownloadPlatformKey; labelAr: string }[] = [
  { id: 'android', labelAr: 'أندرويد' },
  { id: 'windows', labelAr: 'كمبيوتر Windows' },
  { id: 'mac', labelAr: 'ماك بوك Mac' },
  { id: 'ios', labelAr: 'آيفون / App Store' },
  { id: 'tablet', labelAr: 'تابلت' },
  { id: 'custom', labelAr: 'مخصص' },
];

export const AdminAdsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { horizontalPadding } = useResponsive();
  const profile = useAppStore((s) => s.profile);
  const isDemoMode = useAppStore((s) => s.isDemoMode);
  const linkAccountWithGoogle = useAppStore((s) => s.linkAccountWithGoogle);

  const isAdmin = Boolean(profile?.is_admin || isDemoMode);
  const [signingInAdmin, setSigningInAdmin] = useState(false);
  const [copiedAdminUrl, setCopiedAdminUrl] = useState(false);

  const chromeAdminUrl =
    Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/admin`
      : 'https://www.flydesk.site/admin';

  const handleGoBackOrApp = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate('MainTabs');
  };

  const handleCopyChromeAdminUrl = async () => {
    await Clipboard.setStringAsync(chromeAdminUrl);
    setCopiedAdminUrl(true);
    setTimeout(() => setCopiedAdminUrl(false), 2000);
  };

  const handleAdminGoogleSignIn = async () => {
    setSigningInAdmin(true);
    try {
      const res = await linkAccountWithGoogle();
      if (res.message && !res.success) {
        Alert.alert('تسجيل الدخول', res.message);
      }
    } finally {
      setSigningInAdmin(false);
    }
  };

  const [adminTab, setAdminTab] = useState<'ads' | 'downloads'>('downloads');
  const [ads, setAds] = useState<SponsoredAd[]>([]);
  const [downloadLinks, setDownloadLinks] = useState<AppDownloadLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // New Ad Form State
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [ctaText, setCtaText] = useState('تصفح العرض');
  const [targetUrl, setTargetUrl] = useState('https://');
  const [placement, setPlacement] = useState<AdPlacement>('home_banner');
  const [accentColor, setAccentColor] = useState('#F59E0B');

  // Website Download Slots Form State
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [dlPlatform, setDlPlatform] = useState<DownloadPlatformKey>('ios');
  const [dlTitle, setDlTitle] = useState('');
  const [dlSubtitle, setDlSubtitle] = useState('');
  const [dlBadge, setDlBadge] = useState('');
  const [dlActionType, setDlActionType] = useState<DownloadActionType>('external_url');
  const [dlUrl, setDlUrl] = useState('https://');
  const [dlSortOrder, setDlSortOrder] = useState('4');
  const [savingDownload, setSavingDownload] = useState(false);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [adsList, linksList] = await Promise.all([
        fetchAllSponsoredAdsForAdmin(isDemoMode),
        fetchAllDownloadLinksForAdmin(isDemoMode),
      ]);
      setAds(adsList);
      setDownloadLinks(linksList);
    } catch (error) {
      Alert.alert(
        'تعذر جلب البيانات',
        error instanceof Error ? error.message : 'تحقق من صلاحية الأدمن في Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (isAdmin) {
        void loadAdminData();
      } else {
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [isAdmin, loadAdminData]);

  const applyPresetTemplate = (preset: DownloadPlatformKey) => {
    setEditingLinkId(null);
    setDlPlatform(preset);
    if (preset === 'ios') {
      setDlTitle('تنزيل للآيفون والآيباد (App Store)');
      setDlSubtitle('متوفر الآن عبر متجر Apple App Store');
      setDlBadge('iOS');
      setDlActionType('external_url');
      setDlUrl('https://apps.apple.com/app/skydesk');
      setDlSortOrder('4');
    } else if (preset === 'windows') {
      setDlTitle('تطبيق الكمبيوتر (Microsoft Windows)');
      setDlSubtitle('تثبيت مباشر للابتوب والكمبيوتر — يعمل أوفلاين');
      setDlBadge('Windows 10/11');
      setDlActionType('desktop_app');
      setDlUrl('/app/');
      setDlSortOrder('2');
    } else if (preset === 'mac') {
      setDlTitle('تطبيق ماك بوك (MacBook)');
      setDlSubtitle('تشغيل وإضافة إلى شريط Dock على أجهزة Mac');
      setDlBadge('macOS');
      setDlActionType('desktop_app');
      setDlUrl('/app/');
      setDlSortOrder('3');
    } else if (preset === 'tablet') {
      setDlTitle('نسخة التابلت والأجهزة اللوحية');
      setDlSubtitle('واجهة مقسمة للأجهزة اللوحية');
      setDlBadge('Tablet');
      setDlActionType('external_url');
      setDlUrl('https://play.google.com/store/apps/details?id=com.skydesk.app');
      setDlSortOrder('5');
    } else {
      setDlTitle('تنزيل للأندرويد (Google Play / APK)');
      setDlSubtitle('النسخة الكاملة لهواتف أندرويد');
      setDlBadge('متاح الآن');
      setDlActionType('external_url');
      setDlUrl('https://play.google.com/store/apps/details?id=com.skydesk.app');
      setDlSortOrder('1');
    }
  };

  const resetDownloadForm = () => {
    setEditingLinkId(null);
    setDlTitle('');
    setDlSubtitle('');
    setDlBadge('');
    setDlUrl('https://');
    setDlSortOrder('10');
  };

  const handleSaveDownloadLink = async () => {
    if (dlTitle.trim().length < 2) {
      Alert.alert('العنوان مطلوب', 'اكتب اسم الزر أو المنصة أولاً.');
      return;
    }
    if (dlActionType === 'external_url' && !dlUrl.trim()) {
      Alert.alert('الرابط مطلوب', 'أدخل رابط المتجر أو التحميل المباشر.');
      return;
    }

    setSavingDownload(true);
    try {
      const orderNum = Math.max(1, parseInt(dlSortOrder, 10) || 10);
      if (editingLinkId) {
        await updateDownloadLink(
          editingLinkId,
          {
            platform_key: dlPlatform,
            title: dlTitle,
            subtitle: dlSubtitle,
            badge_text: dlBadge,
            action_type: dlActionType,
            download_url: dlUrl,
            sort_order: orderNum,
          },
          isDemoMode
        );
      } else {
        await createDownloadLink(
          {
            platform_key: dlPlatform,
            title: dlTitle,
            subtitle: dlSubtitle,
            badge_text: dlBadge,
            action_type: dlActionType,
            download_url: dlUrl,
            is_enabled: true,
            sort_order: orderNum,
          },
          isDemoMode
        );
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      resetDownloadForm();
      await loadAdminData();
      Alert.alert(
        'تم الحفظ بنجاح',
        'تم تحديث أزرار التنزيل التي تظهر للعملاء على الموقع فوراً.'
      );
    } catch (error) {
      Alert.alert(
        'تعذر الحفظ',
        error instanceof Error ? error.message : 'تحقق من صلاحيات الأدمن.'
      );
    } finally {
      setSavingDownload(false);
    }
  };

  const handleToggleDownloadEnabled = async (item: AppDownloadLink) => {
    const nextState = !item.is_enabled;
    setDownloadLinks((prev) =>
      prev.map((d) => (d.id === item.id ? { ...d, is_enabled: nextState } : d))
    );
    try {
      await updateDownloadLink(item.id, { is_enabled: nextState }, isDemoMode);
    } catch {
      void loadAdminData();
    }
  };

  const handleEditDownloadItem = (item: AppDownloadLink) => {
    setEditingLinkId(item.id);
    setDlPlatform(item.platform_key);
    setDlTitle(item.title);
    setDlSubtitle(item.subtitle);
    setDlBadge(item.badge_text);
    setDlActionType(item.action_type);
    setDlUrl(item.download_url);
    setDlSortOrder(String(item.sort_order));
  };

  const handleDeleteDownloadItem = (item: AppDownloadLink) => {
    Alert.alert('حذف زر التنزيل', `هل تريد حذف "${item.title}" من الموقع؟`, [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          await deleteDownloadLink(item.id, isDemoMode);
          await loadAdminData();
        },
      },
    ]);
  };

  const handlePublishAd = async () => {
    if (title.trim().length < 2) {
      Alert.alert('العنوان مطلوب', 'اكتب عنوان الإعلان أولاً.');
      return;
    }
    if (!/^https?:\/\//i.test(targetUrl.trim())) {
      Alert.alert('رابط غير صالح', 'يجب أن يبدأ الرابط المستهدف بـ https:// أو http://');
      return;
    }

    setSaving(true);
    try {
      await createSponsoredAd(
        {
          title,
          subtitle,
          image_url: imageUrl,
          cta_text: ctaText,
          target_url: targetUrl,
          placement,
          accent_color: accentColor,
          priority: 50,
          is_active: true,
        },
        profile?.id,
        isDemoMode
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTitle('');
      setSubtitle('');
      setImageUrl('');
      setTargetUrl('https://');
      await loadAdminData();
      Alert.alert(
        'تم نشر الإعلان بنجاح',
        'سيظهر الإعلان فوراً للطلاب في الموضع المختار (ومباشرة عبر Supabase Realtime)!'
      );
    } catch (error) {
      Alert.alert(
        'تعذر النشر',
        error instanceof Error ? error.message : 'تأكد من تفعيل is_admin لحسابك في Supabase.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (ad: SponsoredAd) => {
    const nextState = !ad.is_active;
    setAds((prev) =>
      prev.map((item) =>
        item.id === ad.id ? { ...item, is_active: nextState } : item
      )
    );
    try {
      await updateSponsoredAd(ad.id, { is_active: nextState }, isDemoMode);
    } catch {
      void loadAdminData();
    }
  };

  const handleDelete = (ad: SponsoredAd) => {
    Alert.alert('حذف الإعلان', `هل تريد حذف الحملة "${ad.title}" نهائياً؟`, [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          await deleteSponsoredAd(ad.id, isDemoMode);
          await loadAdminData();
        },
      },
    ]);
  };

  const totalImpressions = ads.reduce((acc, a) => acc + a.impressions_count, 0);
  const totalClicks = ads.reduce((acc, a) => acc + a.clicks_count, 0);
  const avgCtr =
    totalImpressions > 0
      ? ((totalClicks / totalImpressions) * 100).toFixed(1)
      : '0.0';

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ResponsiveContainer maxWidthOverride={820}>
          {/* Header */}
          <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
            <TouchableOpacity
              onPress={handleGoBackOrApp}
              accessibilityLabel="العودة للتطبيق"
              style={styles.backBtn}
            >
              <ArrowRight color={COLORS.textPrimary} size={22} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>لوحة تحكم الأدمن الشاملة</Text>
              <Text style={styles.headerSub}>
                إدارة أزرار تنزيل الموقع (Windows / Mac / Android / iOS) وإعلاناتك الممولة
              </Text>
            </View>
            {Platform.OS === 'web' && (
              <TouchableOpacity
                onPress={() => void Linking.openURL('/')}
                style={styles.webSiteBtn}
              >
                <Globe color={COLORS.skyCyan} size={14} />
                <Text style={styles.webSiteBtnText}>الموقع</Text>
              </TouchableOpacity>
            )}
          </View>

          {!isAdmin ? (
            <View style={styles.deniedBox}>
              <ShieldAlert color={COLORS.danger} size={42} />
              <Text style={styles.deniedTitle}>صلاحية الأدمن مطلوبة</Text>
              <Text style={styles.deniedSub}>
                هذه اللوحة مخصصة لمالك التطبيق فقط. سجّل دخولك بحساب Google المفعّل له{' '}
                `is_admin = true` داخل جدول `profiles`.
              </Text>
              {isSupabaseConfigured && (
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={signingInAdmin}
                  onPress={() => void handleAdminGoogleSignIn()}
                  style={styles.googleAdminSignInBtn}
                >
                  {signingInAdmin ? (
                    <ActivityIndicator size="small" color={COLORS.ctaText} />
                  ) : (
                    <Text style={styles.googleAdminSignInText}>
                      تسجيل الدخول كأدمن عبر Google
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={[
                styles.scrollContent,
                { paddingHorizontal: horizontalPadding },
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Direct Chrome Admin URL Quick Bar */}
              <View style={styles.chromeUrlBar}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.chromeUrlLabel}>رابط لوحة الأدمن المباشر في Chrome</Text>
                  <Text style={styles.chromeUrlMono} numberOfLines={1}>
                    {ltrIsolate(chromeAdminUrl)}
                  </Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => void handleCopyChromeAdminUrl()}
                  style={styles.chromeCopyBtn}
                >
                  {copiedAdminUrl ? (
                    <Check color={COLORS.emerald} size={14} />
                  ) : (
                    <Copy color={COLORS.skyCyan} size={14} />
                  )}
                  <Text style={styles.chromeCopyText}>
                    {copiedAdminUrl ? 'تم النسخ' : 'نسخ الرابط'}
                  </Text>
                </TouchableOpacity>
                {Platform.OS !== 'web' && (
                  <TouchableOpacity
                    activeOpacity={0.82}
                    onPress={() => void Linking.openURL(chromeAdminUrl)}
                    style={styles.chromeCopyBtn}
                  >
                    <ExternalLink color={COLORS.skyCyan} size={14} />
                    <Text style={styles.chromeCopyText}>فتح</Text>
                  </TouchableOpacity>
                )}
              </View>
              {/* Top Admin Section Switcher */}
              <View style={styles.adminTabsRow}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setAdminTab('downloads')}
                  style={[
                    styles.adminTabBtn,
                    adminTab === 'downloads' && styles.adminTabBtnActive,
                  ]}
                >
                  <Download
                    color={adminTab === 'downloads' ? COLORS.ctaText : COLORS.textSecondary}
                    size={15}
                  />
                  <Text
                    style={[
                      styles.adminTabText,
                      adminTab === 'downloads' && styles.adminTabTextActive,
                    ]}
                  >
                    أزرار التنزيل بالموقع ({downloadLinks.filter((d) => d.is_enabled).length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setAdminTab('ads')}
                  style={[
                    styles.adminTabBtn,
                    adminTab === 'ads' && styles.adminTabBtnActive,
                  ]}
                >
                  <Megaphone
                    color={adminTab === 'ads' ? COLORS.ctaText : COLORS.textSecondary}
                    size={15}
                  />
                  <Text
                    style={[
                      styles.adminTabText,
                      adminTab === 'ads' && styles.adminTabTextActive,
                    ]}
                  >
                    إعلاناتك الممولة ({ads.length})
                  </Text>
                </TouchableOpacity>
              </View>

              {adminTab === 'downloads' ? (
                <>
                  {/* Quick-Add Platform Templates */}
                  <GlassCard style={styles.formCard} accentBorder={COLORS.skyCyan}>
                    <View style={styles.formHeader}>
                      <Download color={COLORS.skyCyan} size={18} />
                      <Text style={styles.sectionTitle}>
                        {editingLinkId
                          ? 'تعديل خانة تنزيل في الموقع'
                          : 'إضافة خانة منصة أو رابط تنزيل للموقع'}
                      </Text>
                    </View>
                    <Text style={styles.helperSub}>
                      أضف أو فعّل خانة iOS / App Store أو Windows أو MacBook أو APK في أي وقت، وسيظهر الزر فوراً على موقع الويب.
                    </Text>

                    <Text style={styles.label}>تعبئة سريعة:</Text>
                    <View style={styles.chipsRow}>
                      <TouchableOpacity
                        onPress={() => applyPresetTemplate('ios')}
                        style={styles.presetPill}
                      >
                        <Smartphone color={COLORS.skyCyan} size={13} />
                        <Text style={styles.presetPillText}>+ خانة iOS / App Store</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => applyPresetTemplate('windows')}
                        style={styles.presetPill}
                      >
                        <Laptop color={COLORS.skyCyan} size={13} />
                        <Text style={styles.presetPillText}>+ Windows</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => applyPresetTemplate('mac')}
                        style={styles.presetPill}
                      >
                        <Laptop color={COLORS.skyCyan} size={13} />
                        <Text style={styles.presetPillText}>+ MacBook</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => applyPresetTemplate('tablet')}
                        style={styles.presetPill}
                      >
                        <Tablet color={COLORS.skyCyan} size={13} />
                        <Text style={styles.presetPillText}>+ تابلت</Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.label}>المنصة:</Text>
                    <View style={styles.chipsRow}>
                      {PLATFORM_OPTIONS.map((opt) => {
                        const active = dlPlatform === opt.id;
                        return (
                          <TouchableOpacity
                            key={opt.id}
                            onPress={() => setDlPlatform(opt.id)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                active && styles.chipTextActive,
                              ]}
                            >
                              {opt.labelAr}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <TextInput
                      value={dlTitle}
                      onChangeText={setDlTitle}
                      placeholder="عنوان الزر (مثال: تنزيل للآيفون والآيباد App Store)"
                      placeholderTextColor={COLORS.textMuted}
                      style={styles.input}
                      textAlign="right"
                    />

                    <TextInput
                      value={dlSubtitle}
                      onChangeText={setDlSubtitle}
                      placeholder="وصف مختصر (مثال: متوفر عبر متجر Apple App Store)"
                      placeholderTextColor={COLORS.textMuted}
                      style={styles.input}
                      textAlign="right"
                    />

                    <TextInput
                      value={dlUrl}
                      onChangeText={setDlUrl}
                      placeholder="رابط التحميل أو المتجر (https://apps.apple.com/... أو /app/)"
                      placeholderTextColor={COLORS.textMuted}
                      autoCapitalize="none"
                      keyboardType="url"
                      style={styles.input}
                    />

                    <View style={styles.twoInputsRow}>
                      <TextInput
                        value={dlBadge}
                        onChangeText={setDlBadge}
                        placeholder="شارة (مثل iOS / متاح)"
                        placeholderTextColor={COLORS.textMuted}
                        style={[styles.input, { flex: 1.4 }]}
                        textAlign="right"
                      />
                      <TextInput
                        value={dlSortOrder}
                        onChangeText={setDlSortOrder}
                        placeholder="الترتيب (1..10)"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="numeric"
                        style={[styles.input, { flex: 1 }]}
                      />
                    </View>

                    <Text style={styles.label}>سلوك الزر عند الضغط:</Text>
                    <View style={styles.chipsRow}>
                      <TouchableOpacity
                        onPress={() => setDlActionType('external_url')}
                        style={[
                          styles.chip,
                          dlActionType === 'external_url' && styles.chipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            dlActionType === 'external_url' && styles.chipTextActive,
                          ]}
                        >
                          رابط تحميل / متجر مباشر
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setDlActionType('desktop_app')}
                        style={[
                          styles.chip,
                          dlActionType === 'desktop_app' && styles.chipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            dlActionType === 'desktop_app' && styles.chipTextActive,
                          ]}
                        >
                          تثبيت تطبيق الكمبيوتر / الماك
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.twoInputsRow}>
                      {editingLinkId && (
                        <TouchableOpacity
                          onPress={resetDownloadForm}
                          style={styles.cancelEditBtn}
                        >
                          <X color={COLORS.textSecondary} size={16} />
                          <Text style={styles.cancelEditText}>إلغاء</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        activeOpacity={0.9}
                        disabled={savingDownload}
                        onPress={() => void handleSaveDownloadLink()}
                        style={[styles.publishBtn, { flex: 1 }]}
                      >
                        {savingDownload ? (
                          <ActivityIndicator color={COLORS.textDark} />
                        ) : (
                          <>
                            <Check color={COLORS.textDark} size={18} />
                            <Text style={styles.publishBtnText}>
                              {editingLinkId ? 'حفظ التعديل' : 'إضافة الزر إلى الموقع'}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </GlassCard>

                  {/* Active & Disabled Download Slots List */}
                  <GlassCard style={styles.listCard}>
                    <Text style={styles.sectionTitle}>
                      خانات التنزيل المتحكَّم بها ({downloadLinks.length})
                    </Text>

                    {loading ? (
                      <ActivityIndicator color={COLORS.skyCyan} />
                    ) : (
                      downloadLinks.map((item) => (
                        <View key={item.id} style={styles.adItem}>
                          <View style={styles.adItemTop}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.adItemTitle}>
                                {item.title}{' '}
                                <Text
                                  style={{
                                    color: item.is_enabled ? COLORS.emerald : COLORS.textMuted,
                                    fontSize: 11,
                                  }}
                                >
                                  ({item.is_enabled ? 'ظاهر بالموقع' : 'مخفي'})
                                </Text>
                              </Text>
                              <Text style={styles.adItemMeta} numberOfLines={1}>
                                {item.platform_key.toUpperCase()} · {item.download_url}
                              </Text>
                            </View>
                            <TouchableOpacity
                              onPress={() => handleEditDownloadItem(item)}
                              style={styles.editIconBtn}
                              accessibilityLabel="تعديل الرابط"
                            >
                              <Pencil color={COLORS.skyCyan} size={15} />
                            </TouchableOpacity>
                            <TactileSwitch
                              value={item.is_enabled}
                              onValueChange={() => void handleToggleDownloadEnabled(item)}
                              activeTrackColor={COLORS.emerald}
                            />
                            <TouchableOpacity
                              onPress={() => handleDeleteDownloadItem(item)}
                              style={styles.deleteBtn}
                            >
                              <Trash2 color={COLORS.danger} size={15} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      ))
                    )}
                  </GlassCard>
                </>
              ) : (
                <>
              {/* Campaign KPI Summary */}
              <GlassCard style={styles.statsStrip} accentBorder={COLORS.gold}>
                <View style={styles.statCol}>
                  <Eye color={COLORS.skyCyan} size={16} />
                  <Text style={styles.statVal}>
                    {totalImpressions.toLocaleString('en-US')}
                  </Text>
                  <Text style={styles.statLbl}>مشاهدة</Text>
                </View>
                <View style={styles.statDiv} />
                <View style={styles.statCol}>
                  <MousePointerClick color={COLORS.emerald} size={16} />
                  <Text style={styles.statVal}>
                    {totalClicks.toLocaleString('en-US')}
                  </Text>
                  <Text style={styles.statLbl}>نقرة</Text>
                </View>
                <View style={styles.statDiv} />
                <View style={styles.statCol}>
                  <BarChart2 color={COLORS.gold} size={16} />
                  <Text style={[styles.statVal, { color: COLORS.gold }]}>
                    {avgCtr}%
                  </Text>
                  <Text style={styles.statLbl}>معدل النقر CTR</Text>
                </View>
              </GlassCard>

              {/* Preview Exact YPT Modal Native Ad Format (Google AdMob Native + Admin Ads) */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => useAppStore.getState().setNativeAdModalVisible(true)}
                style={styles.previewModalBtn}
              >
                <Eye color={COLORS.textPrimary} size={17} strokeWidth={2} />
                <Text style={styles.previewModalBtnText}>
                  معاينة الإعلان المنبثق (نمط Google Native / AD)
                </Text>
              </TouchableOpacity>

              {/* Create New Sponsored Ad Form */}
              <GlassCard style={styles.formCard}>
                <View style={styles.formHeader}>
                  <Plus color={COLORS.skyCyan} size={18} />
                  <Text style={styles.sectionTitle}>إضافة إعلان جديد (Supabase)</Text>
                </View>

                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="عنوان الإعلان (مثال: خصم 30% على دورة البرمجة الشاملة)"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                  textAlign="right"
                />

                <TextInput
                  value={subtitle}
                  onChangeText={setSubtitle}
                  placeholder="وصف قصير وجذاب (اختياري)"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                  textAlign="right"
                />

                <TextInput
                  value={targetUrl}
                  onChangeText={setTargetUrl}
                  placeholder="الرابط عند الضغط (https://...)"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="none"
                  keyboardType="url"
                  style={styles.input}
                />

                <View style={styles.twoInputsRow}>
                  <TextInput
                    value={ctaText}
                    onChangeText={setCtaText}
                    placeholder="نص الزر"
                    placeholderTextColor={COLORS.textMuted}
                    style={[styles.input, { flex: 1 }]}
                    textAlign="right"
                  />
                  <TextInput
                    value={imageUrl}
                    onChangeText={setImageUrl}
                    placeholder="رابط صورة البانر (اختياري)"
                    placeholderTextColor={COLORS.textMuted}
                    autoCapitalize="none"
                    style={[styles.input, { flex: 1.5 }]}
                  />
                </View>

                <Text style={styles.label}>مكان عرض الإعلان:</Text>
                <View style={styles.chipsRow}>
                  {PLACEMENT_OPTIONS.map((opt) => {
                    const active = placement === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        onPress={() => setPlacement(opt.id)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            active && styles.chipTextActive,
                          ]}
                        >
                          {opt.labelAr}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.label}>لون التمييز:</Text>
                <View style={styles.colorsRow}>
                  {ACCENT_COLORS.map((c) => (
                    <TouchableOpacity
                      key={c}
                      onPress={() => setAccentColor(c)}
                      style={[
                        styles.colorDot,
                        { backgroundColor: c },
                        accentColor === c && styles.colorDotSelected,
                      ]}
                    />
                  ))}
                </View>

                <TouchableOpacity
                  activeOpacity={0.9}
                  disabled={saving}
                  onPress={handlePublishAd}
                  style={styles.publishBtn}
                >
                  {saving ? (
                    <ActivityIndicator color={COLORS.textDark} />
                  ) : (
                    <>
                      <Megaphone color={COLORS.textDark} size={18} />
                      <Text style={styles.publishBtnText}>
                        نشر الإعلان الآن عبر Supabase
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </GlassCard>

              {/* Active & Paused Campaigns List */}
              <GlassCard style={styles.listCard}>
                <Text style={styles.sectionTitle}>
                  حملاتك الإعلانية المسجلة ({ads.length})
                </Text>

                {loading ? (
                  <ActivityIndicator color={COLORS.skyCyan} />
                ) : ads.length === 0 ? (
                  <Text style={styles.emptyText}>
                    لا توجد إعلانات مضافة بعد. أضف أول إعلان لك من النموذج أعلاه!
                  </Text>
                ) : (
                  ads.map((ad) => {
                    const ctr =
                      ad.impressions_count > 0
                        ? ((ad.clicks_count / ad.impressions_count) * 100).toFixed(1)
                        : '0.0';
                    return (
                      <View key={ad.id} style={styles.adItem}>
                        <View style={styles.adItemTop}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.adItemTitle}>{ad.title}</Text>
                            <Text style={styles.adItemMeta}>
                              الموضع: {ad.placement} • 👁️ {ad.impressions_count} • 👆{' '}
                              {ad.clicks_count} ({ctr}%)
                            </Text>
                          </View>
                          <TactileSwitch
                            value={ad.is_active}
                            onValueChange={() => void handleToggleActive(ad)}
                            activeTrackColor={COLORS.emerald}
                          />
                          <TouchableOpacity
                            onPress={() => handleDelete(ad)}
                            style={styles.deleteBtn}
                          >
                            <Trash2 color={COLORS.danger} size={16} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
                )}
              </GlassCard>
                </>
              )}
            </ScrollView>
          )}
        </ResponsiveContainer>
      </SafeAreaView>
    </View>
  );
};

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
    fontSize: 18,
    textAlign: TEXT_ALIGN_START,
  },
  headerSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  webSiteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: COLORS.skyCyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.3)',
  },
  webSiteBtnText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  googleAdminSignInBtn: {
    marginTop: 8,
    backgroundColor: COLORS.ctaBg,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  googleAdminSignInText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.extraBold,
    fontSize: 13.5,
  },
  chromeUrlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  chromeUrlLabel: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 11,
    textAlign: TEXT_ALIGN_START,
  },
  chromeUrlMono: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.mono,
    fontSize: 12,
    textAlign: TEXT_ALIGN_START,
    marginTop: 2,
  },
  chromeCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.skyCyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.28)',
  },
  chromeCopyText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  deniedBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
    gap: 10,
  },
  deniedTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 18,
  },
  deniedSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 21,
  },
  scrollContent: {
    paddingBottom: 34,
    gap: 14,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDiv: {
    width: 1,
    height: 32,
    backgroundColor: COLORS.divider,
  },
  statVal: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 17,
  },
  statLbl: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
  },
  previewModalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FF435B',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  previewModalBtnText: {
    color: '#FFFFFF',
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  formCard: {
    gap: 10,
  },
  formHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 15,
    textAlign: TEXT_ALIGN_START,
  },
  input: {
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 13,
    paddingHorizontal: 13,
    paddingVertical: 10,
    color: COLORS.textPrimary,
    fontFamily: FONTS.medium,
    fontSize: 13.5,
  },
  twoInputsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  label: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 12,
    textAlign: TEXT_ALIGN_START,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(2, 6, 23, 0.6)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  chipActive: {
    borderColor: COLORS.skyCyan,
    backgroundColor: COLORS.skyCyanSoft,
  },
  chipText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  chipTextActive: {
    color: COLORS.skyCyan,
  },
  colorsRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  colorDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  publishBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.skyCyan,
    borderRadius: 14,
    paddingVertical: 13,
    marginTop: 4,
  },
  publishBtnText: {
    color: COLORS.textDark,
    fontFamily: FONTS.extraBold,
    fontSize: 14.5,
  },
  listCard: {
    gap: 10,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    textAlign: 'center',
    paddingVertical: 14,
  },
  adItem: {
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: 10,
  },
  adItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  adItemTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  adItemMeta: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
    textAlign: TEXT_ALIGN_START,
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminTabsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  adminTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  adminTabBtnActive: {
    backgroundColor: COLORS.ctaBg,
    borderColor: COLORS.ctaBg,
  },
  adminTabText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  adminTabTextActive: {
    color: COLORS.ctaText,
  },
  helperSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 19,
    textAlign: TEXT_ALIGN_START,
  },
  presetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.skyCyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  presetPillText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  editIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.skyCyanSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    marginTop: 4,
  },
  cancelEditText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
});
