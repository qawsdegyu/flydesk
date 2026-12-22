import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ExternalLink, Megaphone } from 'lucide-react-native';
import { COLORS, FONTS, TEXT_ALIGN_START } from '../theme/theme';
import { useAppStore } from '../store/useAppStore';
import {
  fetchActiveSponsoredAds,
  subscribeSponsoredAdsChanges,
  trackSponsoredAdClick,
  trackSponsoredAdImpression,
} from '../services/sponsoredAdsService';
import type { AdPlacement, SponsoredAd } from '../types';

interface SponsoredAdSlotProps {
  placement: AdPlacement;
}

/**
 * Renders live custom Sponsored Ads pulled directly from Supabase (`sponsored_ads`)
 * managed from the owner's Admin Panel, with automatic real-time updates,
 * impression counting, click tracking, and Pro-user respect.
 */
export const SponsoredAdSlot: React.FC<SponsoredAdSlotProps> = ({
  placement,
}) => {
  const isDemoMode = useAppStore((s) => s.isDemoMode);

  const [ads, setAds] = useState<SponsoredAd[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const trackedImpressionsRef = useRef(new Set<string>());

  const loadAds = useCallback(async () => {
    const list = await fetchActiveSponsoredAds(placement, isDemoMode);
    setAds(list);
    setActiveIdx(0);
  }, [isDemoMode, placement]);

  useEffect(() => {
    void loadAds();
    const unsub = subscribeSponsoredAdsChanges(() => {
      void loadAds();
    }, isDemoMode);
    return unsub;
  }, [isDemoMode, loadAds]);

  // Rotate if multiple sponsored campaigns share the same placement
  useEffect(() => {
    if (ads.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIdx((i) => (i + 1) % ads.length);
    }, 10_000);
    return () => clearInterval(timer);
  }, [ads.length]);

  const currentAd = ads[activeIdx];

  useEffect(() => {
    if (!currentAd) return;
    if (!trackedImpressionsRef.current.has(currentAd.id)) {
      trackedImpressionsRef.current.add(currentAd.id);
      void trackSponsoredAdImpression(currentAd.id, isDemoMode);
    }
  }, [currentAd, isDemoMode]);

  if (!currentAd) return null;

  const accent = currentAd.accent_color || COLORS.gold;

  const handleOpenAd = async () => {
    void trackSponsoredAdClick(currentAd.id, isDemoMode);
    try {
      await Linking.openURL(currentAd.target_url);
    } catch {
      // Ignore malformed URL gracefully
    }
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={handleOpenAd}
      style={styles.card}
    >
      {currentAd.image_url ? (
        <Image
          source={{ uri: currentAd.image_url }}
          style={styles.bannerImage}
          resizeMode="cover"
        />
      ) : null}

      <View style={styles.body}>
        <View style={styles.topRow}>
          <View style={styles.badge}>
            <Megaphone color={COLORS.textMuted} size={11} strokeWidth={1.8} />
            <Text style={styles.badgeText}>
              {currentAd.badge_label || 'إعلان ممول'}
            </Text>
          </View>
          {ads.length > 1 && (
            <View style={styles.dotsRow}>
              {ads.map((a, idx) => (
                <View
                  key={a.id}
                  style={[
                    styles.dot,
                    idx === activeIdx && { backgroundColor: COLORS.textPrimary, width: 12 },
                  ]}
                />
              ))}
            </View>
          )}
        </View>

        <View style={styles.contentRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={2}>
              {currentAd.title}
            </Text>
            {currentAd.subtitle ? (
              <Text style={styles.subtitle} numberOfLines={2}>
                {currentAd.subtitle}
              </Text>
            ) : null}
          </View>

          <View style={styles.ctaPill}>
            <Text style={styles.ctaText}>{currentAd.cta_text || 'تصفح'}</Text>
            <ExternalLink color={COLORS.textPrimary} size={13} strokeWidth={1.8} />
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    backgroundColor: COLORS.glass,
    overflow: 'hidden',
  },
  bannerImage: {
    width: '100%',
    height: 112,
    backgroundColor: COLORS.bgSecondary,
  },
  body: {
    padding: 13,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: COLORS.glassLight,
  },
  badgeText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.semiBold,
    fontSize: 10.5,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    textAlign: TEXT_ALIGN_START,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    marginTop: 2,
    textAlign: TEXT_ALIGN_START,
  },
  ctaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
  },
  ctaText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
});
