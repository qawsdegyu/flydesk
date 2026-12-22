import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  AlertCircle,
  AtSign,
  CheckCircle2,
  PlaneTakeoff,
  ShieldCheck,
} from 'lucide-react-native';
import {
  blurActiveElementWeb,
  COLORS,
  FONTS,
  ltrIsolate,
  TEXT_ALIGN_START,
} from '../theme/theme';
import { SkyDeskLogo } from './SkyDeskLogo';
import { GlassCard } from './GlassCard';
import {
  checkUsernameAvailability,
  normalizeUsername,
  suggestAvailableUsernames,
  validateUsernameFormat,
} from '../services/usernameService';
import { useAppStore } from '../store/useAppStore';

export const UsernameRequiredModal: React.FC = () => {
  const isInitializing = useAppStore((s) => s.isInitializing);
  const profile = useAppStore((s) => s.profile);
  const claimAndSaveUsername = useAppStore((s) => s.claimAndSaveUsername);

  const isDirectAdminUrl =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    (/^\/(?:app\/)?admin\/?$/i.test(window.location.pathname || '') ||
      new URLSearchParams(window.location.search || '').get('page') === 'admin' ||
      window.location.hash === '#/admin');

  const hasUsername = Boolean(profile?.username && profile.username.trim().length >= 3);
  const visible = !isInitializing && !hasUsername && !isDirectAdminUrl;

  const [usernameInput, setUsernameInput] = useState('');
  const [displayName, setDisplayName] = useState(() =>
    profile?.full_name && profile.full_name !== 'طيار ضيف' ? profile.full_name : ''
  );
  const [status, setStatus] = useState<'idle' | 'checking' | 'available' | 'error'>('idle');
  const [feedback, setFeedback] = useState<string>('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const checkSeq = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleUsernameChange = (nextRaw: string) => {
    const cleaned = nextRaw.replace(/\s+/g, '');
    setUsernameInput(cleaned);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const raw = cleaned.trim();
    if (!raw) {
      ++checkSeq.current;
      setStatus('idle');
      setFeedback('');
      setSuggestions([]);
      return;
    }

    const format = validateUsernameFormat(raw);
    if (!format.valid) {
      ++checkSeq.current;
      setStatus('error');
      setFeedback(format.reason ?? 'اسم مستخدم غير صالح');
      setSuggestions([]);
      return;
    }

    const currentSeq = ++checkSeq.current;
    setStatus('checking');
    setFeedback('جاري التحقق من عدم تطابقه في الموقع والتطبيق...');
    setSuggestions([]);

    timerRef.current = setTimeout(() => {
      void (async () => {
        const res = await checkUsernameAvailability(raw, profile?.id);
        if (checkSeq.current !== currentSeq) return;

        if (res.valid && res.available) {
          setStatus('available');
          setFeedback(`اسم المستخدم ${ltrIsolate(`@${res.normalized}`)} متاح لك وحدك`);
          setSuggestions([]);
        } else {
          setStatus('error');
          setFeedback(res.reason ?? 'هذا اليوزر نيم مستخدم بالفعل لشخص آخر');
          if (res.valid) {
            const alts = await suggestAvailableUsernames(raw, profile?.id);
            if (checkSeq.current === currentSeq) {
              setSuggestions(alts);
            }
          }
        }
      })();
    }, 260);
  };

  const handleConfirm = async () => {
    const cleanInput = usernameInput.trim();
    const format = validateUsernameFormat(cleanInput);
    if (!format.valid) {
      setStatus('error');
      setFeedback(format.reason ?? 'أدخل اسم مستخدم صالحاً');
      return;
    }

    setSubmitting(true);
    try {
      const res = await claimAndSaveUsername(cleanInput, displayName.trim() || undefined);
      if (!res.success) {
        setStatus('error');
        setFeedback(res.message ?? 'اسم المستخدم محجوز بالفعل لشخص آخر');
        const alts = await suggestAvailableUsernames(cleanInput, profile?.id);
        setSuggestions(alts);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }

      blurActiveElementWeb();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } finally {
      setSubmitting(false);
    }
  };

  if (!visible) return null;

  const canSubmit = status === 'available' && !submitting;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        // Non-dismissible: every user must claim a globally unique username before entering
      }}
    >
      <View style={styles.backdrop}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.kav}
        >
          <ScrollView
            contentContainerStyle={styles.scrollCenter}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <GlassCard style={styles.card} accentBorder={COLORS.glassBorderAccent}>
              <View style={styles.brandRow}>
                <SkyDeskLogo size={54} />
                <View style={{ flex: 1 }}>
                  <View style={styles.kickerPill}>
                    <ShieldCheck color={COLORS.skyCyan} size={13} />
                    <Text style={styles.kickerText}>هوية فريدة عبر الموقع والتطبيق</Text>
                  </View>
                  <Text style={styles.title}>اختر اسم المستخدم الخاص بك</Text>
                </View>
              </View>

              <Text style={styles.subtitle}>
                مطلوب اختيار يوزر نيم خاص بك للدخول؛ يتم التحقق تلقائياً أنه غير مستخدم لأي شخص آخر في التطبيق أو الموقع.
              </Text>

              {/* Username Input */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>اسم المستخدم (Username) *</Text>
                <View
                  style={[
                    styles.usernameInputWrap,
                    status === 'available' && styles.inputWrapValid,
                    status === 'error' && styles.inputWrapError,
                  ]}
                >
                  <TextInput
                    value={usernameInput}
                    onChangeText={handleUsernameChange}
                    placeholder="ahmad_99"
                    placeholderTextColor={COLORS.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoFocus={Platform.OS !== 'web'}
                    maxLength={24}
                    style={styles.usernameInput}
                    textAlign="left"
                    accessibilityLabel="اسم المستخدم"
                  />
                  <View style={styles.atBox}>
                    <AtSign
                      color={
                        status === 'available'
                          ? COLORS.emerald
                          : status === 'error'
                          ? COLORS.danger
                          : COLORS.skyCyan
                      }
                      size={17}
                    />
                  </View>
                </View>

                {/* Live Availability Status */}
                {status === 'idle' && (
                  <Text style={styles.hintText}>
                    3 إلى 24 خانة: أحرف إنجليزية (a-z) وأرقام و (_) فقط بدون مسافات.
                  </Text>
                )}

                {status === 'checking' && (
                  <View style={styles.statusRow}>
                    <ActivityIndicator size="small" color={COLORS.skyCyan} />
                    <Text style={[styles.statusText, { color: COLORS.skyCyan }]}>
                      {feedback}
                    </Text>
                  </View>
                )}

                {status === 'available' && (
                  <View style={[styles.statusBanner, styles.statusBannerOk]}>
                    <CheckCircle2 color={COLORS.emerald} size={16} />
                    <Text style={[styles.statusText, { color: COLORS.emerald }]}>
                      {feedback}
                    </Text>
                  </View>
                )}

                {status === 'error' && (
                  <View style={[styles.statusBanner, styles.statusBannerErr]}>
                    <AlertCircle color={COLORS.danger} size={16} />
                    <Text style={[styles.statusText, { color: COLORS.danger }]}>
                      {feedback}
                    </Text>
                  </View>
                )}

                {/* Suggestions when taken */}
                {suggestions.length > 0 && (
                  <View style={styles.suggestWrap}>
                    <Text style={styles.suggestLabel}>متاح حالياً ويمكنك اختياره:</Text>
                    <View style={styles.suggestRow}>
                      {suggestions.map((alt) => (
                        <TouchableOpacity
                          key={alt}
                          activeOpacity={0.8}
                          onPress={() => handleUsernameChange(normalizeUsername(alt))}
                          style={styles.suggestChip}
                        >
                          <Text style={styles.suggestChipText}>
                            {ltrIsolate(`@${alt}`)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}
              </View>

              {/* Optional Display Name */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>الاسم على بطاقة الصعود (اختياري)</Text>
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="مثال: أحمد الشهري (أو يُترك فارغاً لاستخدام اليوزر نيم)"
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={40}
                  style={styles.displayInput}
                  textAlign="right"
                />
              </View>

              <TouchableOpacity
                activeOpacity={0.88}
                disabled={!canSubmit}
                onPress={() => void handleConfirm()}
                style={[styles.submitBtn, !canSubmit && styles.submitBtnDisabled]}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color={COLORS.ctaText} />
                ) : (
                  <>
                    <PlaneTakeoff color={COLORS.ctaText} size={18} strokeWidth={2.2} />
                    <Text style={styles.submitBtnText}>دخول وتثبيت اسم المستخدم</Text>
                  </>
                )}
              </TouchableOpacity>
            </GlassCard>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 8, 14, 0.94)',
    paddingHorizontal: 18,
  },
  kav: {
    flex: 1,
    width: '100%',
  },
  scrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 24,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    gap: 14,
    padding: 20,
    backgroundColor: COLORS.bgSecondary,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  kickerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    backgroundColor: COLORS.skyCyanSoft,
    marginBottom: 4,
  },
  kickerText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  title: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 19,
    textAlign: TEXT_ALIGN_START,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 20,
    textAlign: TEXT_ALIGN_START,
  },
  fieldGroup: {
    gap: 7,
  },
  fieldLabel: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    textAlign: TEXT_ALIGN_START,
  },
  usernameInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 14,
    borderWidth: 1.4,
    borderColor: COLORS.glassBorderAccent,
    overflow: 'hidden',
  },
  inputWrapValid: {
    borderColor: COLORS.emerald,
  },
  inputWrapError: {
    borderColor: COLORS.danger,
  },
  atBox: {
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderStartWidth: 1,
    borderStartColor: COLORS.glassBorder,
  },
  usernameInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontFamily: FONTS.mono,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  displayInput: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    color: COLORS.textPrimary,
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  hintText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1,
  },
  statusBannerOk: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: 'rgba(34, 197, 94, 0.35)',
  },
  statusBannerErr: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  statusText: {
    flex: 1,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    textAlign: TEXT_ALIGN_START,
  },
  suggestWrap: {
    gap: 6,
    marginTop: 2,
  },
  suggestLabel: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  suggestRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  suggestChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: COLORS.skyCyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  suggestChipText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    backgroundColor: COLORS.ctaBg,
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 4,
  },
  submitBtnDisabled: {
    opacity: 0.45,
  },
  submitBtnText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.extraBold,
    fontSize: 14.5,
  },
});
