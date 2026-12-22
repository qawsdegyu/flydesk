import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, Copy, Share2, UserPlus } from 'lucide-react-native';
import { COLORS, FONTS, TEXT_ALIGN_START } from '../theme/theme';
import { GlassCard } from './GlassCard';
import { useAppStore } from '../store/useAppStore';
import {
  copyAppInviteToClipboard,
  shareAppInviteLink,
} from '../services/shareService';

interface InviteAppButtonProps {
  variant?: 'icon' | 'pill' | 'card';
  label?: string;
}

export const InviteAppButton: React.FC<InviteAppButtonProps> = ({
  variant = 'pill',
  label = 'مشاركة التطبيق',
}) => {
  const profile = useAppStore((s) => s.profile);
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await shareAppInviteLink({
        pilotName: profile?.full_name,
        passportNumber: profile?.passport_number,
      });
    } catch {
      Alert.alert('تعذرت المشاركة', 'حدث خطأ أثناء فتح قائمة المشاركة.');
    }
  };

  const handleCopy = async () => {
    await copyAppInviteToClipboard(profile?.passport_number);
    setCopied(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => setCopied(false), 2200);
  };

  if (variant === 'icon') {
    return (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={handleShare}
        accessibilityLabel="مشاركة رابط التطبيق"
        style={styles.iconBtn}
      >
        <UserPlus color={COLORS.textPrimary} size={17} strokeWidth={1.8} />
      </TouchableOpacity>
    );
  }

  if (variant === 'pill') {
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={handleShare}
        style={styles.pillBtn}
      >
        <Share2 color={COLORS.textPrimary} size={14} strokeWidth={1.8} />
        <Text style={styles.pillText}>{label}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <GlassCard style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardIcon}>
          <Share2 color={COLORS.textPrimary} size={17} strokeWidth={1.8} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>شارك التطبيق مع أصدقائك</Text>
          <Text style={styles.cardSub}>
            أرسل رابط التسجيل ليدرسوا معك على نفس الرحلة ويحجزوا مقاعد بجانبك.
          </Text>
        </View>
      </View>

      <View style={styles.cardActions}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleShare}
          style={styles.sharePrimaryBtn}
        >
          <Text style={styles.sharePrimaryText}>إرسال الرابط</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleCopy}
          style={styles.copySecondaryBtn}
        >
          {copied ? (
            <>
              <Check color={COLORS.emerald} size={15} />
              <Text style={[styles.copySecondaryText, { color: COLORS.emerald }]}>
                تم النسخ
              </Text>
            </>
          ) : (
            <>
              <Copy color={COLORS.textSecondary} size={15} />
              <Text style={styles.copySecondaryText}>نسخ الرابط</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
  },
  pillText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  card: {
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: COLORS.glassLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 14,
    textAlign: TEXT_ALIGN_START,
  },
  cardSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12,
    marginTop: 2,
    textAlign: TEXT_ALIGN_START,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
  },
  sharePrimaryBtn: {
    flex: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.ctaBg,
    borderRadius: 11,
    paddingVertical: 10,
  },
  sharePrimaryText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  copySecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 11,
    paddingVertical: 10,
  },
  copySecondaryText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
  },
});
