import React, { useState } from 'react';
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
import {
  Armchair,
  Award,
  Globe,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native';
import { COLORS, FONTS } from '../theme/theme';
import { GlassCard } from '../components/GlassCard';
import { InviteAppButton } from '../components/InviteAppButton';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SkyDeskLogo } from '../components/SkyDeskLogo';
import { useResponsive } from '../hooks/useResponsive';
import { signInWithGoogle } from '../services/authService';
import { isSupabaseConfigured } from '../services/supabase';
import { useAppStore } from '../store/useAppStore';

export const LoginScreen: React.FC = () => {
  const { useSplitCockpit, horizontalPadding } = useResponsive();
  const [loading, setLoading] = useState(false);
  const linkAccountWithGoogle = useAppStore((s) => s.linkAccountWithGoogle);

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const result = await linkAccountWithGoogle();
      if (result.cancelled) return;
      if (!result.success && result.message) {
        Alert.alert('مزامنة الحساب', result.message);
      }
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'تعذر تسجيل الدخول عبر Google. حاول مجدداً.';
      Alert.alert('خطأ في المصادقة', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient
      colors={['#050A14', '#0A162C', '#050A14']}
      style={styles.root}
    >
      <SafeAreaView style={styles.safeArea}>
        <ResponsiveContainer>
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { paddingHorizontal: horizontalPadding },
              useSplitCockpit && styles.splitScrollContent,
            ]}
            showsVerticalScrollIndicator={false}
          >
            <View style={useSplitCockpit ? styles.splitLayout : styles.stackLayout}>
              {/* Brand Hero Column */}
              <View
                style={[
                  styles.heroSection,
                  useSplitCockpit && styles.heroSplit,
                ]}
              >
                <SkyDeskLogo
                  size={useSplitCockpit ? 116 : 94}
                  showWordmark
                  subtitle="حوّل جلسات دراستك إلى رحلات جوية حول العالم. المس أي دولة على الكوكب، احجز مقعدك على الطائرة، أقفل المشتتات، واجمع أختام جواز سفرك الرقمي."
                />

                {/* Exclusive Google OAuth Action (placed in hero on iPad/Web) */}
                {useSplitCockpit && (
                  <View style={styles.authActionBlock}>
                    <TouchableOpacity
                      activeOpacity={0.88}
                      disabled={loading}
                      onPress={handleGoogleLogin}
                      style={styles.googleButton}
                    >
                      {loading ? (
                        <ActivityIndicator color={COLORS.textDark} />
                      ) : (
                        <>
                          <View style={styles.googleBadge}>
                            <Text style={styles.googleG}>G</Text>
                          </View>
                          <Text style={styles.googleButtonText}>
                            المتابعة عبر حساب Google
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>

                    <View style={styles.shareRow}>
                      <InviteAppButton
                        variant="pill"
                        label="شارك رابط التطبيق مع صديق"
                      />
                    </View>
                  </View>
                )}
              </View>

              {/* Feature Cards Column */}
              <View
                style={[
                  styles.featuresWrap,
                  useSplitCockpit && styles.featuresSplit,
                ]}
              >
                <GlassCard style={styles.featureCard}>
                  <View style={styles.featureRow}>
                    <View
                      style={[
                        styles.iconPill,
                        { backgroundColor: COLORS.skyCyanSoft },
                      ]}
                    >
                      <Globe color={COLORS.skyCyan} size={22} />
                    </View>
                    <View style={styles.featureText}>
                      <Text style={styles.featureTitle}>
                        كوكب تفاعلي باللمس ثلاثي الأبعاد
                      </Text>
                      <Text style={styles.featureDesc}>
                        المس أي دولة على الأرض ليحسب التطبيق المسافة ومدة الطيران من مدينتك تلقائياً.
                      </Text>
                    </View>
                  </View>
                </GlassCard>

                <GlassCard style={styles.featureCard}>
                  <View style={styles.featureRow}>
                    <View
                      style={[
                        styles.iconPill,
                        { backgroundColor: COLORS.goldSoft },
                      ]}
                    >
                      <Armchair color={COLORS.gold} size={22} />
                    </View>
                    <View style={styles.featureText}>
                      <Text style={styles.featureTitle}>
                        حجز مقاعد الطائرة ومشاركة رابط الرحلة
                      </Text>
                      <Text style={styles.featureDesc}>
                        تُفتح طيارة وغرفة خاصة مع كل رحلة لتشارك رابطها مع أصدقائك ويحجزوا مقاعد بجانبك.
                      </Text>
                    </View>
                  </View>
                </GlassCard>

                <GlassCard style={styles.featureCard}>
                  <View style={styles.featureRow}>
                    <View
                      style={[
                        styles.iconPill,
                        { backgroundColor: COLORS.emeraldSoft },
                      ]}
                    >
                      <ShieldCheck color={COLORS.emerald} size={22} />
                    </View>
                    <View style={styles.featureText}>
                      <Text style={styles.featureTitle}>
                        حظر مزدوج صارم للمشتتات (Android Kotlin)
                      </Text>
                      <Text style={styles.featureDesc}>
                        وضع التركيز الصارم (المسموح فقط) أو حظر المشتتات يعملان في الخلفية بفعالية عالية.
                      </Text>
                    </View>
                  </View>
                </GlassCard>

                <GlassCard style={styles.featureCard}>
                  <View style={styles.featureRow}>
                    <View
                      style={[
                        styles.iconPill,
                        { backgroundColor: 'rgba(168, 85, 247, 0.16)' },
                      ]}
                    >
                      <Award color="#C084FC" size={22} />
                    </View>
                    <View style={styles.featureText}>
                      <Text style={styles.featureTitle}>
                        جواز سفر رقمي قابل للتجديد وسباق يومي
                      </Text>
                      <Text style={styles.featureDesc}>
                        اجمع 24 ختماً لترقية جوازك وتنافس يومياً على شارة «نجم اليوم».
                      </Text>
                    </View>
                  </View>
                </GlassCard>
              </View>
            </View>

            {/* Phone Footer Actions */}
            {!useSplitCockpit && (
              <View style={styles.footer}>
                <TouchableOpacity
                  activeOpacity={0.88}
                  disabled={loading}
                  onPress={handleGoogleLogin}
                  style={styles.googleButton}
                >
                  {loading ? (
                    <ActivityIndicator color={COLORS.textDark} />
                  ) : (
                    <>
                      <View style={styles.googleBadge}>
                        <Text style={styles.googleG}>G</Text>
                      </View>
                      <Text style={styles.googleButtonText}>
                        المتابعة عبر حساب Google
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                <Text style={styles.legalHint}>
                  المصادقة محمية حصرياً عبر Google OAuth لمزامنة جواز سفرك وإحصائياتك بأمان.
                </Text>

                <View style={styles.shareRow}>
                  <InviteAppButton
                    variant="pill"
                    label="شارك رابط التطبيق مع صديق"
                  />
                </View>
              </View>
            )}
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
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingVertical: 22,
    gap: 18,
  },
  splitScrollContent: {
    justifyContent: 'center',
  },
  stackLayout: {
    gap: 18,
  },
  splitLayout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 32,
  },
  heroSection: {
    alignItems: 'center',
    paddingTop: 8,
  },
  heroSplit: {
    flex: 1,
    paddingHorizontal: 12,
  },
  authActionBlock: {
    width: '100%',
    maxWidth: 420,
    gap: 12,
    marginTop: 22,
  },
  featuresWrap: {
    gap: 10,
  },
  featuresSplit: {
    flex: 1,
    gap: 12,
  },
  featureCard: {
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconPill: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    flex: 1,
  },
  featureTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14,
    textAlign: 'left',
  },
  featureDesc: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12,
    marginTop: 2,
    lineHeight: 19,
    textAlign: 'left',
  },
  footer: {
    gap: 10,
    marginTop: 6,
  },
  googleButton: {
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    shadowColor: '#38BDF8',
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 6,
  },
  googleBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleG: {
    color: '#38BDF8',
    fontFamily: FONTS.extraBold,
    fontSize: 16,
  },
  googleButtonText: {
    color: COLORS.textDark,
    fontFamily: FONTS.bold,
    fontSize: 16,
  },
  demoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.5)',
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
  },
  demoBtnText: {
    color: COLORS.gold,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  legalHint: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  shareRow: {
    alignItems: 'center',
    marginTop: 2,
  },
});
