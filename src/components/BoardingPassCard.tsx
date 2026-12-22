import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BookOpen, Plane, Stamp as StampIcon } from 'lucide-react-native';
import {
  COLORS,
  FONTS,
  getPassportEditionTheme,
  ltrIsolate,
  TEXT_ALIGN_START,
} from '../theme/theme';
import { formatMinutesArabic } from '../utils/flightMath';
import { resolvePilotRank } from '../utils/gamification';
import type { Country } from '../types';

interface BoardingPassCardProps {
  pilotName: string;
  pilotUsername?: string;
  passportNumber: string;
  passportEdition: number;
  originCity: string;
  originIata?: string;
  country: Country;
  distanceKm: number;
  durationMinutes: number;
  landedAt: number;
  isFinalLeg: boolean;
  currentLegIndex: number;
  totalLegs: number;
  seatNumber?: string;
  roomCode?: string;
  studySubject?: string;
  studySubjects?: string[];
  subjectMinutes?: Record<string, number>;
  xpPoints?: number;
  streakDays?: number;
  storyMode?: boolean;
}

export const BoardingPassCard: React.FC<BoardingPassCardProps> = ({
  pilotName,
  pilotUsername,
  passportNumber,
  passportEdition,
  originCity,
  originIata = 'DEP',
  country,
  distanceKm,
  durationMinutes,
  landedAt,
  isFinalLeg,
  currentLegIndex,
  totalLegs,
  seatNumber = '1A',
  roomCode,
  studySubject = 'دراسة عامة',
  studySubjects,
  subjectMinutes,
  xpPoints = 0,
  streakDays = 0,
  storyMode = false,
}) => {
  const editionTheme = getPassportEditionTheme(passportEdition);
  const { rank } = resolvePilotRank(xpPoints);
  const dateLabel = new Date(landedAt).toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <View style={[styles.ticket, storyMode && styles.storyTicket]}>
      {storyMode && (
        <View style={styles.storyBanner}>
          <Text style={styles.storyKicker}>ملخص جلسة الدراسة</Text>
          <Text style={styles.storyHeadline}>
            {formatMinutesArabic(durationMinutes)} تركيز متواصل
          </Text>
          {streakDays > 0 && (
            <Text style={styles.storyStreak}>
              التزام {streakDays} يوم · {rank.titleAr}
            </Text>
          )}
        </View>
      )}

      {/* Header */}
      <View style={styles.topRow}>
        <View style={styles.brandGroup}>
          <Plane color={COLORS.textPrimary} size={16} strokeWidth={1.8} />
          <Text style={styles.brandName}>BOARDING PASS</Text>
        </View>
        <View style={[styles.editionPill, { backgroundColor: editionTheme.badgeBg }]}>
          <Text style={[styles.editionText, { color: editionTheme.badgeText }]}>
            جواز #{passportEdition}
          </Text>
        </View>
      </View>

      {/* Route Banner */}
      <View style={styles.routeBanner}>
        <View style={[styles.portCol, { alignItems: 'flex-start' }]}>
          <Text style={[styles.portCode, { textAlign: TEXT_ALIGN_START }]}>
            {originIata}
          </Text>
          <Text
            style={[styles.portName, { textAlign: TEXT_ALIGN_START }]}
            numberOfLines={1}
          >
            {originCity}
          </Text>
        </View>

        <View style={styles.routeLineWrap}>
          <View style={styles.dashedLine} />
          <View style={styles.planeCircle}>
            <Plane color={COLORS.textPrimary} size={15} strokeWidth={1.8} />
          </View>
          <Text style={styles.kmCaption}>
            {distanceKm.toLocaleString('en-US')} كم
          </Text>
        </View>

        <View style={[styles.portCol, { alignItems: 'flex-end' }]}>
          <Text style={[styles.portCode, { color: COLORS.textPrimary }]}>
            {country.iata}
          </Text>
          <Text style={styles.portName} numberOfLines={1}>
            {country.nameAr}
          </Text>
        </View>
      </View>

      {/* Perforated Ticket Divider */}
      <View style={styles.tearRow}>
        <View style={styles.notchLeft} />
        <View style={styles.tearLine} />
        <View style={styles.notchRight} />
      </View>

      {/* Flight Specs */}
      <View style={styles.specsGrid}>
        <View style={styles.specItem}>
          <Text style={styles.specLabel}>المسافر</Text>
          <Text style={styles.specValue} numberOfLines={1}>
            {pilotName}
          </Text>
          {!!pilotUsername && (
            <Text style={styles.specDate} numberOfLines={1}>
              {ltrIsolate(`@${pilotUsername}`)}
            </Text>
          )}
        </View>
        <View style={styles.specItem}>
          <Text style={styles.specLabel}>المقعد · الرحلة</Text>
          <Text style={styles.specValue} numberOfLines={1}>
            {ltrIsolate(seatNumber)}
            {roomCode ? ` · ${ltrIsolate(roomCode)}` : ''}
          </Text>
        </View>
        <View style={styles.specItem}>
          <Text style={styles.specLabel}>مدة التركيز</Text>
          <Text style={[styles.specValue, { color: COLORS.emerald }]}>
            {formatMinutesArabic(durationMinutes)}
          </Text>
        </View>
        <View style={styles.specItem}>
          <Text style={styles.specLabel}>رقم الجواز · التاريخ</Text>
          <Text style={styles.specMono} numberOfLines={1}>
            {ltrIsolate(passportNumber)}
          </Text>
          <Text style={styles.specDate} numberOfLines={1}>
            {dateLabel}
          </Text>
        </View>
      </View>

      {/* Subject Mission */}
      <View style={styles.missionBar}>
        <BookOpen color={COLORS.textSecondary} size={14} strokeWidth={1.8} />
        <Text style={styles.missionText} numberOfLines={2}>
          {subjectMinutes && Object.keys(subjectMinutes).length > 1
            ? Object.entries(subjectMinutes)
                .map(([sub, mins]) => `${sub} (${mins} د)`)
                .join(' · ')
            : studySubjects && studySubjects.length > 1
            ? studySubjects.join(' · ')
            : studySubject}
        </Text>
        <Text style={styles.rankInline}>{rank.titleAr}</Text>
      </View>

      {/* Stamp Seal + Barcode */}
      <View style={styles.bottomRow}>
        <View
          style={[
            styles.stampSeal,
            {
              borderColor: isFinalLeg
                ? `${country.stampColor}88`
                : 'rgba(234, 179, 8, 0.45)',
            },
          ]}
        >
          <StampIcon
            color={isFinalLeg ? country.stampColor : COLORS.gold}
            size={15}
            strokeWidth={1.8}
          />
          <View>
            <Text
              style={[
                styles.stampTitle,
                { color: isFinalLeg ? country.stampColor : COLORS.gold },
              ]}
            >
              {isFinalLeg
                ? `ختم ${country.nameAr} · ${country.code}`
                : `محطة ${currentLegIndex}/${totalLegs}`}
            </Text>
            <Text style={styles.stampSub}>{country.capitalAr}</Text>
          </View>
        </View>

        <View style={styles.barcode}>
          {[3, 1, 2, 3, 1, 2, 2, 1, 3, 2, 1, 3, 2].map((w, idx) => (
            <View
              key={idx}
              style={{
                width: w,
                height: 26,
                backgroundColor:
                  idx % 2 === 0 ? '#E5E7EB' : 'rgba(255,255,255,0.22)',
                borderRadius: 1,
              }}
            />
          ))}
        </View>
      </View>

      <Text style={styles.shareBrandFoot}>skydesk.app</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  ticket: {
    backgroundColor: COLORS.glassStrong,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    padding: 18,
    overflow: 'hidden',
  },
  storyTicket: {
    paddingVertical: 26,
    paddingHorizontal: 22,
  },
  storyBanner: {
    alignItems: 'center',
    marginBottom: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
    gap: 4,
  },
  storyKicker: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  storyHeadline: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.extraBold,
    fontSize: 22,
  },
  storyStreak: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandName: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    letterSpacing: 1.5,
  },
  editionPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  editionText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  routeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    gap: 8,
  },
  portCol: { width: '30%' },
  portCode: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.extraBold,
    fontSize: 22,
    letterSpacing: 1,
  },
  portName: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    marginTop: 2,
  },
  routeLineWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashedLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 15,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  planeCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kmCaption: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    marginTop: 4,
  },
  tearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    marginHorizontal: -26,
  },
  notchLeft: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.bgPrimary,
  },
  tearLine: {
    flex: 1,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.divider,
    marginHorizontal: 8,
  },
  notchRight: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.bgPrimary,
  },
  specsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 12,
  },
  specItem: { width: '50%', paddingEnd: 10 },
  specLabel: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    textAlign: TEXT_ALIGN_START,
  },
  specValue: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    marginTop: 1,
    textAlign: TEXT_ALIGN_START,
  },
  specMono: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    marginTop: 1,
    textAlign: TEXT_ALIGN_START,
  },
  specDate: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    textAlign: TEXT_ALIGN_START,
  },
  missionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  missionText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    flex: 1,
    textAlign: TEXT_ALIGN_START,
  },
  rankInline: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 11,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    gap: 10,
  },
  stampSeal: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  stampTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    textAlign: TEXT_ALIGN_START,
  },
  stampSub: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    textAlign: TEXT_ALIGN_START,
  },
  barcode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
  },
  shareBrandFoot: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 10,
    textAlign: 'center',
    marginTop: 12,
  },
});
