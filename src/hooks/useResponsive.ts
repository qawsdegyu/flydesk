import { useWindowDimensions } from 'react-native';

export interface ResponsiveMetrics {
  width: number;
  height: number;
  isPhone: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isLandscape: boolean;
  /** True on iPad / Tablet / Desktop when wide enough for dual-pane cockpit */
  useSplitCockpit: boolean;
  /** Centered max content width so iPad & Web never look stretched */
  maxContentWidth: number;
  /** Responsive horizontal screen padding */
  horizontalPadding: number;
  /** Ideal height for the 3D Interactive Globe */
  globeHeight: number;
  /** Dynamic columns for 12-avatar grid */
  avatarColumns: number;
  /** Dynamic columns for KPI summary tiles */
  kpiColumns: number;
  /** Dynamic columns for Passport stamps */
  stampColumns: number;
}

export function useResponsive(): ResponsiveMetrics {
  const { width, height } = useWindowDimensions();

  const isDesktop = width >= 1080;
  const isTablet = width >= 700 && width < 1080;
  const isPhone = width < 700;
  const isLandscape = width > height;
  const useSplitCockpit = width >= 840;

  const maxContentWidth = isDesktop ? 1140 : isTablet ? 860 : width;
  const horizontalPadding = isDesktop ? 28 : isTablet ? 24 : 16;

  const globeHeight = useSplitCockpit
    ? Math.max(420, Math.min(580, height - 190))
    : isTablet
    ? 430
    : Math.max(300, Math.min(365, Math.round(height * 0.42)));

  const avatarColumns = isDesktop ? 6 : isTablet ? 4 : 3;
  const kpiColumns = isTablet || isDesktop ? 4 : 2;
  const stampColumns = isTablet || isDesktop ? 3 : 2;

  return {
    width,
    height,
    isPhone,
    isTablet,
    isDesktop,
    isLandscape,
    useSplitCockpit,
    maxContentWidth,
    horizontalPadding,
    globeHeight,
    avatarColumns,
    kpiColumns,
    stampColumns,
  };
}
