import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ExternalLink, Info, Megaphone, X } from 'lucide-react-native';
import {
  NativeAdView,
  NativeAsset,
  NativeAssetType,
  NativeMediaView,
  useNativeAd,
} from 'react-native-google-mobile-ads';
import { COLORS, FONTS, TEXT_ALIGN_START } from '../theme/theme';
import { ADMOB_NATIVE_UNIT_ID, CLEAN_AD_REQUEST_OPTIONS } from '../services/admobService';
import {
  fetchActiveSponsoredAds,
  trackSponsoredAdClick,
  trackSponsoredAdImpression,
} from '../services/sponsoredAdsService';
import { useAppStore } from '../store/useAppStore';
import type { SponsoredAd } from '../types';

/**
 * YPT-Style Centered Modal Native Ad Card:
 * - Connects directly to Google AdMob Native Advanced (`ADMOB_NATIVE_UNIT_ID`)
 * - Falls back gracefully to active Admin Sponsored Ads if Google Native isn't filled yet
 * - Renders dimmed cockpit overlay + media frame with corner "AD" pill +
 *   headline & square icon row + vibrant coral/red "فتح ↗" CTA + "إغلاق ✕" below card.
 */
export const NativeAdModalCard: React.FC = () => {
  const visible = useAppStore((s) => s.nativeAdModalVisible);
  const setVisible = useAppStore((s) => s.setNativeAdModalVisible);
  const isDemoMode = useAppStore((s) => s.isDemoMode);

  const [fallbackAd, setFallbackAd] = useState<SponsoredAd | null>(null);

  const { nativeAd, status, retry } = useNativeAd({
    adUnitId: Platform.OS === 'web' ? null : ADMOB_NATIVE_UNIT_ID,
    requestOptions: CLEAN_AD_REQUEST_OPTIONS,
    autoLoad: Platform.OS !== 'web',
  });

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void fetchActiveSponsoredAds('home_banner', isDemoMode).then((rows) => {
      if (!active) return;
      const first = rows[0] ?? null;
      setFallbackAd(first);
      if (first && status !== 'loaded') {
        void trackSponsoredAdImpression(first.id, isDemoMode);
      }
    });
    if (status === 'error' || status === 'no-fill') {
      retry();
    }
    return () => {
      active = false;
    };
  }, [isDemoMode, retry, status, visible]);

  if (!visible) return null;

  const hasGoogleNative = status === 'loaded' && Boolean(nativeAd);
  if (!hasGoogleNative && !fallbackAd) return null;

  const handleClose = () => {
    setVisible(false);
  };

  const handleOpenFallback = async () => {
    if (!fallbackAd) return;
    void trackSponsoredAdClick(fallbackAd.id, isDemoMode);
    setVisible(false);
    try {
      await Linking.openURL(fallbackAd.target_url);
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
        {hasGoogleNative && nativeAd ? (
          <View style={styles.cardOuter}>
            <NativeAdView nativeAd={nativeAd} style={styles.card}>
              {/* Media Frame + Corner AD Badge */}
              <View style={styles.mediaBox}>
                {nativeAd.mediaContent ? (
                  <NativeMediaView
                    resizeMode="cover"
                    style={styles.nativeMedia}
                  />
                ) : nativeAd.images?.[0]?.url ? (
                  <NativeAsset assetType={NativeAssetType.IMAGE}>
                    <Image
                      source={{ uri: nativeAd.images[0].url }}
                      style={styles.mediaImage}
                      resizeMode="cover"
                    />
                  </NativeAsset>
                ) : (
                  <View style={styles.mediaFallback}>
                    <Megaphone color={COLORS.textMuted} size={32} />
                  </View>
                )}

                <View style={styles.adPill}>
                  <Text style={styles.adPillText}>AD</Text>
                </View>
              </View>

              {/* Headline + Body + Rounded Square Brand Icon Row */}
              <View style={styles.metaRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <NativeAsset assetType={NativeAssetType.HEADLINE}>
                    <Text style={styles.headline} numberOfLines={2}>
                      {nativeAd.headline}
                    </Text>
                  </NativeAsset>
                  <NativeAsset assetType={NativeAssetType.BODY}>
                    <Text style={styles.bodyText} numberOfLines={2}>
                      {nativeAd.body || nativeAd.advertiser || 'إعلان ممول'}
                    </Text>
                  </NativeAsset>
                </View>

                {nativeAd.icon?.url ? (
                  <NativeAsset assetType={NativeAssetType.ICON}>
                    <Image
                      source={{ uri: nativeAd.icon.url }}
                      style={styles.brandIcon}
                      resizeMode="cover"
                    />
                  </NativeAsset>
                ) : (
                  <View style={[styles.brandIcon, styles.brandIconFallback]}>
                    <Text style={styles.brandIconLetter}>AD</Text>
                  </View>
                )}
              </View>

              {/* High-Contrast Coral CTA Button */}
              <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
                <View style={styles.ctaButton}>
                  <Text style={styles.ctaText}>
                    {nativeAd.callToAction || 'فتح'}
                  </Text>
                  <ExternalLink color="#FFFFFF" size={16} strokeWidth={2.2} />
                </View>
              </NativeAsset>
            </NativeAdView>
          </View>
        ) : fallbackAd ? (
          <View style={styles.cardOuter}>
            <View style={styles.card}>
              <View style={styles.mediaBox}>
                {fallbackAd.image_url ? (
                  <Image
                    source={{ uri: fallbackAd.image_url }}
                    style={styles.mediaImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.mediaFallback}>
                    <View style={styles.mediaPromoBadge}>
                      <Megaphone color="#FF435B" size={26} />
                    </View>
                    <Text style={styles.mediaPromoTitle} numberOfLines={2}>
                      {fallbackAd.title}
                    </Text>
                    <Text style={styles.mediaPromoSub} numberOfLines={2}>
                      {fallbackAd.subtitle}
                    </Text>
                  </View>
                )}
                <View style={styles.adPill}>
                  <Text style={styles.adPillText}>AD</Text>
                </View>
              </View>

              <View style={styles.metaRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.headline} numberOfLines={2}>
                    {fallbackAd.title}
                  </Text>
                  {!!fallbackAd.subtitle && (
                    <Text style={styles.bodyText} numberOfLines={2}>
                      {fallbackAd.subtitle}
                    </Text>
                  )}
                </View>

                <View
                  style={[
                    styles.brandIcon,
                    styles.brandIconFallback,
                    { backgroundColor: fallbackAd.accent_color || '#FF6B00' },
                  ]}
                >
                  <Megaphone color="#FFFFFF" size={22} strokeWidth={2} />
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => void handleOpenFallback()}
                style={styles.ctaButton}
              >
                <Text style={styles.ctaText}>
                  {fallbackAd.cta_text || 'فتح'}
                </Text>
                <ExternalLink color="#FFFFFF" size={16} strokeWidth={2.2} />
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Centered Close Control Below Card */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={handleClose}
          accessibilityLabel="إغلاق الإعلان"
          style={styles.closeBelowBtn}
        >
          <Text style={styles.closeBelowText}>إغلاق</Text>
          <X color="#F4F5F7" size={18} strokeWidth={2.2} />
        </TouchableOpacity>

        {/* Bottom-Right Subtle Info Badge */}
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
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 16,
  },
  mediaBox: {
    width: '100%',
    height: 228,
    borderRadius: 16,
    backgroundColor: '#252830',
    overflow: 'hidden',
    position: 'relative',
  },
  nativeMedia: {
    width: '100%',
    height: '100%',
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
    backgroundColor: '#252830',
  },
  brandIconFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF6B00',
  },
  brandIconLetter: {
    color: '#FFFFFF',
    fontFamily: FONTS.extraBold,
    fontSize: 15,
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
