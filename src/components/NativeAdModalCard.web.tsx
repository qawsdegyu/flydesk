import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ExternalLink, Info, Megaphone, X } from 'lucide-react-native';
import { COLORS, FONTS, TEXT_ALIGN_START } from '../theme/theme';
import {
  fetchActiveSponsoredAds,
  trackSponsoredAdClick,
  trackSponsoredAdImpression,
} from '../services/sponsoredAdsService';
import { useAppStore } from '../store/useAppStore';
import type { SponsoredAd } from '../types';

/**
 * Web & Desktop Mirror of NativeAdModalCard:
 * Renders the exact YPT-style centered modal card (dimmed overlay + media frame
 * with corner "AD" pill + headline & icon row + coral "فتح ↗" CTA + "إغلاق ✕")
 * for post-flight Sponsored / Google AdSense previews and Admin modal previews.
 */
export const NativeAdModalCard: React.FC = () => {
  const visible = useAppStore((s) => s.nativeAdModalVisible);
  const setVisible = useAppStore((s) => s.setNativeAdModalVisible);
  const isDemoMode = useAppStore((s) => s.isDemoMode);

  const [ad, setAd] = useState<SponsoredAd | null>(null);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void fetchActiveSponsoredAds('home_banner', isDemoMode).then((rows) => {
      if (!active) return;
      const first = rows[0] ?? null;
      setAd(first);
      if (first) {
        void trackSponsoredAdImpression(first.id, isDemoMode);
      }
    });
    return () => {
      active = false;
    };
  }, [isDemoMode, visible]);

  if (!visible || !ad) return null;

  const handleClose = () => setVisible(false);

  const handleOpen = async () => {
    void trackSponsoredAdClick(ad.id, isDemoMode);
    setVisible(false);
    try {
      await Linking.openURL(ad.target_url);
    } catch {
      // Ignore malformed URL gracefully
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.cardOuter}>
          <View style={styles.card}>
            {/* Top Media Frame + Corner AD Badge */}
            <View style={styles.mediaBox}>
              {ad.image_url ? (
                <Image
                  source={{ uri: ad.image_url }}
                  style={styles.mediaImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.mediaFallback}>
                  <View style={styles.mediaPromoBadge}>
                    <Megaphone color="#FF435B" size={28} />
                  </View>
                  <Text style={styles.mediaPromoTitle} numberOfLines={2}>
                    {ad.title}
                  </Text>
                  {!!ad.subtitle && (
                    <Text style={styles.mediaPromoSub} numberOfLines={3}>
                      {ad.subtitle}
                    </Text>
                  )}
                </View>
              )}

              <View style={styles.adPill}>
                <Text style={styles.adPillText}>AD</Text>
              </View>
            </View>

            {/* Headline + Subtitle + Rounded Square Brand Icon Row */}
            <View style={styles.metaRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.headline} numberOfLines={2}>
                  {ad.title}
                </Text>
                {!!ad.subtitle && (
                  <Text style={styles.bodyText} numberOfLines={2}>
                    {ad.subtitle}
                  </Text>
                )}
              </View>

              <View
                style={[
                  styles.brandIcon,
                  { backgroundColor: ad.accent_color || '#FF6B00' },
                ]}
              >
                <Megaphone color="#FFFFFF" size={22} strokeWidth={2} />
              </View>
            </View>

            {/* High-Contrast Coral Action Button */}
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => void handleOpen()}
              style={styles.ctaButton}
            >
              <Text style={styles.ctaText}>{ad.cta_text || 'فتح'}</Text>
              <ExternalLink color="#FFFFFF" size={16} strokeWidth={2.2} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Centered Close Button Below Card */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={handleClose}
          accessibilityLabel="إغلاق الإعلان"
          style={styles.closeBelowBtn}
        >
          <Text style={styles.closeBelowText}>إغلاق</Text>
          <X color="#F4F5F7" size={18} strokeWidth={2.2} />
        </TouchableOpacity>

        <View style={styles.adChoicesCorner}>
          <Info color={COLORS.skyCyan} size={14} />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 6, 9, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  cardOuter: {
    width: '100%',
    maxWidth: 380,
  },
  card: {
    width: '100%',
    backgroundColor: '#1B1D22',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  mediaBox: {
    width: '100%',
    height: 228,
    borderRadius: 16,
    backgroundColor: '#252830',
    overflow: 'hidden',
    position: 'relative',
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  mediaFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
    backgroundColor: '#22252D',
  },
  mediaPromoBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 67, 91, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaPromoTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    textAlign: 'center',
  },
  mediaPromoSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 19,
  },
  adPill: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(20, 22, 28, 0.72)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  adPillText: {
    color: '#F4F5F7',
    fontFamily: FONTS.bold,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 14,
  },
  headline: {
    color: '#F4F5F7',
    fontFamily: FONTS.extraBold,
    fontSize: 15.5,
    textAlign: TEXT_ALIGN_START,
  },
  bodyText: {
    color: '#9CA3AF',
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: TEXT_ALIGN_START,
  },
  brandIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaButton: {
    marginTop: 14,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#FF435B',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    color: '#FFFFFF',
    fontFamily: FONTS.extraBold,
    fontSize: 15,
  },
  closeBelowBtn: {
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 99,
  },
  closeBelowText: {
    color: '#F4F5F7',
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
  adChoicesCorner: {
    position: 'absolute',
    bottom: 14,
    right: 14,
    opacity: 0.85,
  },
});
