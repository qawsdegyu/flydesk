import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Cloud } from 'lucide-react-native';
import { COLORS, FONTS, TEXT_ALIGN_START } from '../theme/theme';
import { GlassCard } from './GlassCard';
import { useAppStore } from '../store/useAppStore';

interface SaveProgressGoogleCardProps {
  title?: string;
  subtitle?: string;
  onDismiss?: () => void;
  compact?: boolean;
}

/**
 * Natural, non-intrusive Google Account Save Prompt shown AFTER the student
 * completes their 1st or 2nd flight (or calmly inside Passport / Settings).
 */
export const SaveProgressGoogleCard: React.FC<SaveProgressGoogleCardProps> = ({
  title = 'احفظ تقدمك عبر حساب Google',
  subtitle = 'اربط حسابك لحفظ أختامك وساعات دراستك ومزامنتها تلقائياً على أي جهاز.',
  onDismiss,
  compact = false,
}) => {
  const isGuest = useAppStore((s) => s.isGuest);
  const linkAccountWithGoogle = useAppStore((s) => s.linkAccountWithGoogle);
  const [busy, setBusy] = useState(false);

  if (!isGuest) return null;

  const handleLink = async () => {
    setBusy(true);
    try {
      const res = await linkAccountWithGoogle();
      if (res.cancelled) return;
      if (res.success) {
        Alert.alert('تم حفظ تقدمك', 'تم ربط حساب Google ومزامنة رحلاتك بنجاح.');
      } else if (res.message) {
        Alert.alert('مزامنة الحساب', res.message);
      }
    } catch (err) {
      Alert.alert(
        'تعذر الربط',
        err instanceof Error ? err.message : 'حاول مجدداً لاحقاً.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassCard style={[styles.card, compact && styles.cardCompact]}>
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <Cloud color={COLORS.skyCyan} size={18} strokeWidth={1.8} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          activeOpacity={0.85}
          disabled={busy}
          onPress={handleLink}
          style={styles.googleBtn}
        >
          {busy ? (
            <ActivityIndicator size="small" color={COLORS.ctaText} />
          ) : (
            <>
              <View style={styles.gMark}>
                <Text style={styles.gMarkText}>G</Text>
              </View>
              <Text style={styles.googleBtnText}>المتابعة عبر Google</Text>
            </>
          )}
        </TouchableOpacity>

        {onDismiss && (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onDismiss}
            style={styles.dismissBtn}
          >
            <Text style={styles.dismissText}>لاحقاً</Text>
          </TouchableOpacity>
        )}
      </View>
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: 12,
    borderColor: COLORS.glassBorderAccent,
  },
  cardCompact: {
    padding: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: COLORS.skyCyanSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14.5,
    textAlign: TEXT_ALIGN_START,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 2,
    textAlign: TEXT_ALIGN_START,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  googleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    backgroundColor: COLORS.ctaBg,
    borderRadius: 11,
    height: 44,
  },
  gMark: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.bgPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gMarkText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 13,
  },
  googleBtnText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  dismissBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  dismissText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.semiBold,
    fontSize: 13,
  },
});
