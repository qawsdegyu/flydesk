import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useResponsive } from '../hooks/useResponsive';

interface ResponsiveContainerProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  maxWidthOverride?: number;
}

/**
 * Centers screen content elegantly on iPad, Android Tablets, and Web Desktop
 * while remaining full-width on mobile phones.
 */
export const ResponsiveContainer: React.FC<ResponsiveContainerProps> = ({
  children,
  style,
  maxWidthOverride,
}) => {
  const { maxContentWidth, isPhone } = useResponsive();
  const limit = maxWidthOverride ?? maxContentWidth;

  return (
    <View
      style={[
        styles.wrapper,
        !isPhone && { maxWidth: limit, alignSelf: 'center' },
        style,
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    flex: 1,
  },
});
