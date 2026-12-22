import React from 'react';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { RefreshCw, ShieldAlert } from 'lucide-react-native';
import { COLORS, FONTS } from '../theme/theme';
import { SkyDeskLogo } from './SkyDeskLogo';

interface State {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Production Crash Recovery Boundary — Guarantees SkyDesk never white-screens
 * on unexpected runtime or low-end GPU issues.
 */
export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message ?? 'خطأ غير متوقع',
    };
  }

  handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <LinearGradient colors={['#050A14', '#0B162B', '#050A14']} style={styles.root}>
        <SafeAreaView style={styles.safe}>
          <View style={styles.card}>
            <SkyDeskLogo size={76} />
            <View style={styles.iconRow}>
              <ShieldAlert color={COLORS.gold} size={22} />
              <Text style={styles.title}>اضطراب جوي مؤقت في قمرة القيادة</Text>
            </View>
            <Text style={styles.desc}>
              تم تفعيل نظام الأمان التلقائي لحماية بيانات رحلتك وأختام جواز سفرك.
              اضغط بالأسفل لاستئناف التحليق بسلاسة.
            </Text>
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={this.handleRecover}
              style={styles.retryBtn}
            >
              <RefreshCw color={COLORS.textDark} size={18} />
              <Text style={styles.retryText}>استئناف قمرة القيادة الآن</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.glassStrong,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    padding: 24,
    alignItems: 'center',
    gap: 14,
  },
  iconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  title: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    textAlign: 'center',
  },
  desc: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 21,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.skyCyan,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 22,
    width: '100%',
    marginTop: 6,
  },
  retryText: {
    color: COLORS.textDark,
    fontFamily: FONTS.extraBold,
    fontSize: 14.5,
  },
});
