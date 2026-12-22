import { Platform } from 'react-native';
import type { BreakPreset, PassportEditionTheme } from '../types';

/**
 * React Native Web renders CSS `text-align: left` as physical left even inside
 * `<html dir="rtl">`, whereas native Android/iOS flips `'left'` to RTL start.
 * Use TEXT_ALIGN_START everywhere for crisp Arabic start alignment across all platforms.
 */
export const TEXT_ALIGN_START: 'left' | 'right' =
  Platform.OS === 'web' ? 'right' : 'left';

/**
 * Wraps Latin/numeric tokens (room codes, +XP, IATA codes) in Unicode Left-to-Right
 * Isolate marks so punctuation never reverses inside Arabic RTL sentences.
 */
export function ltrIsolate(value: string): string {
  return `\u2066${value}\u2069`;
}

/**
 * Blurs active DOM element before opening/closing Modals on Web to prevent
 * React Native Web `aria-hidden` descendant focus accessibility warnings.
 */
export function blurActiveElementWeb(): void {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const active = document.activeElement as { blur?: () => void } | null;
    active?.blur?.();
  }
}

/**
 * Refined Dark Editorial Palette (Flighty / Linear / Apple Dark inspired).
 * Matte charcoal surfaces, crisp hairline borders, high-contrast ink,
 * and a single restrained accent — zero neon glow or artificial gradients.
 */
export const COLORS = {
  // Deep Matte Charcoal Hierarchy (YPT Dark Minimalist Inspired)
  bgPrimary: '#0E0F12',
  bgSecondary: '#191B1F',
  bgElevated: '#22252B',

  // Clean Matte Surfaces
  glass: '#17191E',
  glassStrong: '#1E2026',
  glassLight: '#262931',
  glassBorder: 'rgba(255, 255, 255, 0.06)',
  glassBorderAccent: 'rgba(255, 255, 255, 0.14)',

  // Restrained Semantic Accents
  skyCyan: '#3B82F6', // Primary aviation blue
  skyCyanSoft: 'rgba(59, 130, 246, 0.13)',
  indigoGlow: '#8B6CE8',
  gold: '#F4B942',
  goldSoft: 'rgba(244, 185, 66, 0.14)',
  emerald: '#45B69C',
  emeraldSoft: 'rgba(69, 182, 156, 0.14)',
  danger: '#E56B6F',
  dangerSoft: 'rgba(229, 107, 111, 0.14)',
  amber: '#F59E0B',

  // Typography Hierarchy
  textPrimary: '#F4F5F7',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',
  textDark: '#0E0F12',

  // Primary Solid Action
  ctaBg: '#F4F5F7',
  ctaText: '#0E0F12',

  // Hairline Dividers
  divider: 'rgba(255, 255, 255, 0.06)',
} as const;

export const FONTS = {
  regular: 'Cairo_400Regular',
  medium: 'Cairo_500Medium',
  semiBold: 'Cairo_600SemiBold',
  bold: 'Cairo_700Bold',
  extraBold: 'Cairo_800ExtraBold',
  mono: 'IBMPlexSansArabic_600SemiBold',
} as const;

export const BREAK_PRESETS: BreakPreset[] = [
  {
    id: '50_10',
    labelAr: '50 / 10',
    descriptionAr: '50 دقيقة دراسة + 10 دقائق استراحة',
    studyMinutes: 50,
    breakMinutes: 10,
  },
  {
    id: '25_5',
    labelAr: '25 / 5',
    descriptionAr: '25 دقيقة دراسة + 5 دقائق استراحة',
    studyMinutes: 25,
    breakMinutes: 5,
  },
  {
    id: 'continuous',
    labelAr: 'متواصل',
    descriptionAr: 'جلسة دراسة بدون استراحات',
    studyMinutes: 0,
    breakMinutes: 0,
  },
];

export function getPassportEditionTheme(edition: number): PassportEditionTheme {
  if (edition <= 1) {
    return {
      edition: 1,
      titleAr: 'الإصدار الكلاسيكي',
      subtitleAr: 'الإصدار 1',
      coverPrimary: '#152238',
      coverSecondary: '#0F1828',
      borderAccent: 'rgba(147, 197, 253, 0.35)',
      foilColor: '#93C5FD',
      badgeBg: 'rgba(59, 130, 246, 0.15)',
      badgeText: '#93C5FD',
    };
  }
  if (edition === 2) {
    return {
      edition: 2,
      titleAr: 'الإصدار الفضي',
      subtitleAr: 'الإصدار 2',
      coverPrimary: '#242936',
      coverSecondary: '#181C26',
      borderAccent: 'rgba(203, 213, 225, 0.35)',
      foilColor: '#E2E8F0',
      badgeBg: 'rgba(203, 213, 225, 0.14)',
      badgeText: '#E2E8F0',
    };
  }
  if (edition === 3) {
    return {
      edition: 3,
      titleAr: 'الإصدار الذهبي',
      subtitleAr: 'الإصدار 3',
      coverPrimary: '#2C2210',
      coverSecondary: '#1A1409',
      borderAccent: 'rgba(234, 179, 8, 0.4)',
      foilColor: '#FDE047',
      badgeBg: 'rgba(234, 179, 8, 0.16)',
      badgeText: '#FDE047',
    };
  }
  return {
    edition,
    titleAr: 'الإصدار الدبلوماسي',
    subtitleAr: `الإصدار ${edition}`,
    coverPrimary: '#141519',
    coverSecondary: '#0B0C0F',
    borderAccent: 'rgba(212, 175, 55, 0.45)',
    foilColor: '#E5C158',
    badgeBg: 'rgba(212, 175, 55, 0.16)',
    badgeText: '#E5C158',
  };
}

export const STAMPS_PER_PAGE = 6;
export const PAGES_PER_PASSPORT = 4;
export const STAMPS_PER_PASSPORT = STAMPS_PER_PAGE * PAGES_PER_PASSPORT; // 24
