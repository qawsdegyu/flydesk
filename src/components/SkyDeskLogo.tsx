import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS } from '../theme/theme';

const LOGO_ASSET = require('../../assets/icon.png');

interface SkyDeskLogoProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
}

/**
 * Official SkyDesk Brand Emblem — Uses the high-resolution generated cockpit logo
 * inside a glowing rounded aviation frame so App Icon, Splash, Mobile, iPad, and Web match 100%.
 */
export const SkyDeskLogo: React.FC<SkyDeskLogoProps> = ({
  size = 84,
  showWordmark = false,
  subtitle,
}) => {
  const radius = Math.round(size * 0.26);

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.outerHalo,
          {
            width: size + 12,
            height: size + 12,
            borderRadius: radius + 6,
          },
        ]}
      >
        <View
          style={[
            styles.frame,
            {
              width: size,
              height: size,
              borderRadius: radius,
            },
          ]}
        >
          <Image
            source={LOGO_ASSET}
            style={{ width: size, height: size, borderRadius: radius }}
            resizeMode="cover"
          />
        </View>
      </View>

      {showWordmark && (
        <View style={styles.wordmarkBox}>
          <Text style={styles.wordmarkEn}>SKYDESK AVIATION STUDY</Text>
          <Text style={styles.wordmarkAr}>سكاي ديسك</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  outerHalo: {
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.34)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#38BDF8',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 10,
  },
  frame: {
    overflow: 'hidden',
    borderWidth: 1.4,
    borderColor: 'rgba(245, 158, 11, 0.5)',
    backgroundColor: COLORS.bgPrimary,
  },
  wordmarkBox: {
    alignItems: 'center',
    marginTop: 12,
  },
  wordmarkEn: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.extraBold,
    fontSize: 12,
    letterSpacing: 2.6,
  },
  wordmarkAr: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 32,
    marginTop: 2,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    marginTop: 4,
    textAlign: 'center',
    lineHeight: 22,
  },
});
