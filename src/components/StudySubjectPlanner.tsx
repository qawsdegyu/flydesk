import React, { useMemo, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { BookOpen, Check, Plus, X } from 'lucide-react-native';
import { COLORS, FONTS, TEXT_ALIGN_START } from '../theme/theme';
import { STUDY_SUBJECT_PRESETS } from '../utils/gamification';
import { useAppStore } from '../store/useAppStore';

interface StudySubjectPlannerProps {
  /** Total flight/session duration in minutes to calculate per-subject time split preview */
  plannedMinutes?: number;
  /** Optional custom callback when used inside an active flight to add & switch live */
  onPickOrAddInFlight?: (subjectName: string) => void;
  /** Compact layout hides the daily subject target selector when used mid-flight */
  inFlightMode?: boolean;
}

const DAILY_SUBJECT_COUNT_OPTIONS = [1, 2, 3, 4, 5, 6] as const;

/**
 * Flexible Multi-Subject Study Planner:
 * Lets the student choose how many subjects they want to tackle today (1-6+),
 * select multiple subjects simultaneously, reorder/move between them freely,
 * and save custom course names (e.g. Calculus II, Anatomy, Physics Lab).
 */
export const StudySubjectPlanner: React.FC<StudySubjectPlannerProps> = ({
  plannedMinutes = 0,
  onPickOrAddInFlight,
  inFlightMode = false,
}) => {
  const dailyGoalSubjects = useAppStore((s) => s.dailyGoalSubjects);
  const selectedSubjects = useAppStore((s) => s.selectedSubjects);
  const customSubjects = useAppStore((s) => s.customSubjects);
  const setDailyGoalSubjects = useAppStore((s) => s.setDailyGoalSubjects);
  const toggleSelectedSubject = useAppStore((s) => s.toggleSelectedSubject);
  const setSelectedSubjects = useAppStore((s) => s.setSelectedSubjects);
  const addCustomSubject = useAppStore((s) => s.addCustomSubject);
  const removeCustomSubject = useAppStore((s) => s.removeCustomSubject);
  const activeFlight = useAppStore((s) => s.activeFlight);

  const [showAddInput, setShowAddInput] = useState(false);
  const [customInput, setCustomInput] = useState('');

  const allSubjectLabels = useMemo(() => {
    const builtIn = STUDY_SUBJECT_PRESETS.map((s) => s.labelAr);
    const flightExtras = activeFlight?.studySubjects ?? [];
    return Array.from(new Set([...builtIn, ...customSubjects, ...flightExtras]));
  }, [activeFlight?.studySubjects, customSubjects]);

  const effectiveSelected = inFlightMode
    ? activeFlight?.studySubjects ?? selectedSubjects
    : selectedSubjects;

  const minutesPerSubject =
    plannedMinutes > 0 && effectiveSelected.length > 0
      ? Math.max(10, Math.round(plannedMinutes / effectiveSelected.length))
      : null;

  const handleTapSubject = (label: string) => {
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync();
    }
    if (onPickOrAddInFlight) {
      onPickOrAddInFlight(label);
      return;
    }
    toggleSelectedSubject(label);
  };

  const handleSubmitCustom = () => {
    const clean = customInput.trim();
    if (!clean) return;
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    if (onPickOrAddInFlight) {
      onPickOrAddInFlight(clean);
    } else {
      addCustomSubject(clean);
    }
    setCustomInput('');
    setShowAddInput(false);
  };

  const handleSelectDailyPreset = (count: number) => {
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync();
    }
    setDailyGoalSubjects(count);
    // Auto-expand selection to match desired subject count cleanly if student raises it
    if (!inFlightMode && selectedSubjects.length < count) {
      const pool = allSubjectLabels.filter((s) => s !== 'دراسة عامة');
      const next = [...selectedSubjects];
      for (const item of pool) {
        if (next.length >= count) break;
        if (!next.includes(item)) next.push(item);
      }
      setSelectedSubjects(next);
    }
  };

  return (
    <View style={styles.container}>
      {/* Daily Subject Count Target Row */}
      {!inFlightMode && (
        <View style={styles.goalRow}>
          <View style={styles.goalTitleWrap}>
            <BookOpen color={COLORS.skyCyan} size={14} strokeWidth={1.8} />
            <Text style={styles.goalLabel}>عدد مواد اليوم:</Text>
          </View>
          <View style={styles.countPills}>
            {DAILY_SUBJECT_COUNT_OPTIONS.map((num) => {
              const active = dailyGoalSubjects === num;
              return (
                <TouchableOpacity
                  key={num}
                  activeOpacity={0.8}
                  onPress={() => handleSelectDailyPreset(num)}
                  style={[styles.countChip, active && styles.countChipActive]}
                >
                  <Text
                    style={[
                      styles.countChipText,
                      active && styles.countChipTextActive,
                    ]}
                  >
                    {num === 6 ? '6+' : num}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Selected Summary + Quick Clear / Add Trigger */}
      <View style={styles.headerLine}>
        <Text style={styles.headerText}>
          {inFlightMode
            ? 'أضف أو اختر مادة للتبديل الفوري الآن:'
            : `مواد هذه الجلسة (${effectiveSelected.length} ${
                effectiveSelected.length === 1 ? 'مادة' : 'مواد'
              })`}
        </Text>

        <View style={styles.headerActions}>
          {!inFlightMode && effectiveSelected.length > 1 && (
            <TouchableOpacity
              onPress={() => setSelectedSubjects([effectiveSelected[0]])}
              style={styles.smallTextBtn}
            >
              <Text style={styles.smallTextBtnLabel}>مادة واحدة</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => setShowAddInput((v) => !v)}
            style={styles.addCustomBtn}
          >
            <Plus color={COLORS.skyCyan} size={13} strokeWidth={2.2} />
            <Text style={styles.addCustomText}>مادة جديدة</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Custom Course Name Input */}
      {showAddInput && (
        <View style={styles.customInputRow}>
          <TextInput
            value={customInput}
            onChangeText={setCustomInput}
            placeholder="اكتب اسم المادة (مثل: تفاضل 2، تشريح، IELTS)..."
            placeholderTextColor={COLORS.textMuted}
            onSubmitEditing={handleSubmitCustom}
            style={styles.customInput}
            textAlign="right"
          />
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleSubmitCustom}
            style={styles.customSaveBtn}
          >
            <Text style={styles.customSaveText}>إضافة</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Multi-Select Subject Chips */}
      <View style={styles.chipsWrap}>
        {allSubjectLabels.map((label) => {
          const isSelected = effectiveSelected.includes(label);
          const isCustom = customSubjects.includes(label);
          const isActiveNow =
            inFlightMode && activeFlight?.studySubject === label;

          return (
            <View
              key={label}
              style={[
                styles.subjectChipShell,
                isSelected && styles.subjectChipActive,
                isActiveNow && styles.subjectChipCurrentFlight,
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleTapSubject(label)}
                style={styles.subjectChipPress}
              >
                {isSelected && (
                  <Check
                    color={isActiveNow ? COLORS.ctaText : COLORS.ctaText}
                    size={12}
                    strokeWidth={2.6}
                  />
                )}
                <Text
                  style={[
                    styles.subjectChipText,
                    isSelected && styles.subjectChipTextActive,
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>

              {isCustom && !inFlightMode && (
                <TouchableOpacity
                  onPress={() => removeCustomSubject(label)}
                  accessibilityLabel={`حذف ${label}`}
                  style={styles.removeCustomBtn}
                >
                  <X
                    color={isSelected ? COLORS.ctaText : COLORS.textMuted}
                    size={11}
                  />
                </TouchableOpacity>
              )}
            </View>
          );
        })}
      </View>

      {/* Smart Per-Subject Split Hint */}
      {!inFlightMode && effectiveSelected.length > 1 && (
        <View style={styles.splitHintBox}>
          <Text style={styles.splitHintText}>
            اخترت {effectiveSelected.length} مواد —{' '}
            {minutesPerSubject
              ? `حوالي ${minutesPerSubject} دقيقة لكل مادة، أو بدّل بينها بحرية في أي لحظة داخل الطيارة.`
              : 'ستتمكن من التنقل بحرية بينها وتسجيل وقت كل مادة أثناء الرحلة.'}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  goalTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  goalLabel: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
  countPills: {
    flexDirection: 'row',
    gap: 5,
  },
  countChip: {
    minWidth: 28,
    height: 26,
    borderRadius: 7,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
  },
  countChipActive: {
    backgroundColor: COLORS.skyCyanSoft,
    borderColor: COLORS.skyCyan,
  },
  countChipText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  countChipTextActive: {
    color: COLORS.skyCyan,
  },
  headerLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  headerText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    textAlign: TEXT_ALIGN_START,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  smallTextBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  smallTextBtnLabel: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 10.5,
  },
  addCustomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.skyCyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.35)',
  },
  addCustomText: {
    color: COLORS.skyCyan,
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  customInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customInput: {
    flex: 1,
    height: 38,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    borderRadius: 10,
    paddingHorizontal: 11,
    color: COLORS.textPrimary,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
  },
  customSaveBtn: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: COLORS.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customSaveText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  subjectChipShell: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    backgroundColor: COLORS.bgPrimary,
  },
  subjectChipActive: {
    backgroundColor: COLORS.ctaBg,
    borderColor: COLORS.ctaBg,
  },
  subjectChipCurrentFlight: {
    backgroundColor: COLORS.emerald,
    borderColor: COLORS.emerald,
  },
  subjectChipPress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  subjectChipText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  subjectChipTextActive: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
  },
  removeCustomBtn: {
    paddingEnd: 7,
    paddingStart: 2,
    paddingVertical: 6,
  },
  splitHintBox: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  splitHintText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 11,
    lineHeight: 17,
    textAlign: TEXT_ALIGN_START,
  },
});
