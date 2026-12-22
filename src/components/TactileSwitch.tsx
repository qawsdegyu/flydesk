import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  View,
  type SwitchProps,
} from 'react-native';

interface TactileSwitchProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  activeTrackColor?: string;
  inactiveTrackColor?: string;
  thumbColor?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
}

/**
 * Cross-platform switch that prevents React Native Web's `<Switch>` thumb
 * displacement bug inside `<html dir="rtl">` while keeping native OS switches
 * on Android and iOS.
 */
export const TactileSwitch: React.FC<TactileSwitchProps> = ({
  value,
  onValueChange,
  activeTrackColor = '#3B82F6',
  inactiveTrackColor = 'rgba(100, 116, 139, 0.38)',
  thumbColor = '#F8FAFC',
  disabled = false,
  accessibilityLabel,
}) => {
  if (Platform.OS !== 'web') {
    const switchProps: SwitchProps = {
      value,
      onValueChange,
      disabled,
      accessibilityLabel,
      trackColor: { false: inactiveTrackColor, true: activeTrackColor },
      thumbColor,
    };
    return <Switch {...switchProps} />;
  }

  return (
    <Pressable
      role="switch"
      aria-checked={value}
      aria-label={accessibilityLabel}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[
        styles.track,
        {
          backgroundColor: value ? activeTrackColor : inactiveTrackColor,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.thumb,
          {
            backgroundColor: thumbColor,
            transform: [{ translateX: value ? 18 : 2 }],
          },
        ]}
      />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  track: {
    width: 44,
    height: 24,
    borderRadius: 99,
    justifyContent: 'center',
    direction: 'ltr',
  },
  thumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
  },
});
