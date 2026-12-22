import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Plane } from 'lucide-react-native';
import { COLORS, FONTS, TEXT_ALIGN_START } from '../theme/theme';
import { AvatarBadge } from '../data/avatars';
import type { AircraftPassenger } from '../types';

export const AIRCRAFT_ROWS = [1, 2, 3, 4, 5, 6] as const;
export const AIRCRAFT_COLS_LEFT = ['A', 'B'] as const;
export const AIRCRAFT_COLS_RIGHT = ['C', 'D'] as const;

export function getSeatMetadata(seatNumber: string): {
  isWindow: boolean;
  cabinClassAr: string;
  positionAr: string;
} {
  const row = parseInt(seatNumber.replace(/\D/g, ''), 10) || 1;
  const col = seatNumber.replace(/\d/g, '').toUpperCase();
  const isWindow = col === 'A' || col === 'D';
  const cabinClassAr = row <= 2 ? 'درجة الأعمال' : 'المقصورة الرئيسية';
  const positionAr = isWindow ? 'نافذة' : 'ممر';
  return { isWindow, cabinClassAr, positionAr };
}

export function pickFirstAvailableSeat(occupiedSeats: string[]): string {
  const taken = new Set(occupiedSeats.map((s) => s.toUpperCase()));
  for (const row of AIRCRAFT_ROWS) {
    for (const col of ['A', 'D', 'B', 'C']) {
      const code = `${row}${col}`;
      if (!taken.has(code)) return code;
    }
  }
  return '1A';
}

interface AircraftSeatMapProps {
  selectedSeat: string;
  onSelectSeat?: (seatNumber: string) => void;
  passengers?: AircraftPassenger[];
  myUserId?: string;
  selectable?: boolean;
  aircraftName?: string;
}

export const AircraftSeatMap: React.FC<AircraftSeatMapProps> = ({
  selectedSeat,
  onSelectSeat,
  passengers = [],
  myUserId,
  selectable = true,
  aircraftName = 'A350',
}) => {
  const [inspectedPassenger, setInspectedPassenger] =
    useState<AircraftPassenger | null>(null);

  const seatMap = useMemo(() => {
    const map = new Map<string, AircraftPassenger>();
    for (const p of passengers) {
      if (p.seat_number) {
        map.set(p.seat_number.toUpperCase(), p);
      }
    }
    return map;
  }, [passengers]);

  const selectedMeta = getSeatMetadata(selectedSeat);

  const handleSeatPress = (seatCode: string) => {
    const occupant = seatMap.get(seatCode);
    if (occupant && occupant.user_id !== myUserId) {
      setInspectedPassenger(occupant);
      void Haptics.selectionAsync();
      return;
    }
    setInspectedPassenger(null);
    if (selectable && onSelectSeat) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onSelectSeat(seatCode);
    }
  };

  const renderSeat = (seatCode: string, isBusiness: boolean) => {
    const occupant = seatMap.get(seatCode);
    const isMine =
      seatCode.toUpperCase() === selectedSeat.toUpperCase() ||
      (occupant != null && occupant.user_id === myUserId);
    const isOccupiedByOther = occupant != null && occupant.user_id !== myUserId;

    return (
      <TouchableOpacity
        key={seatCode}
        activeOpacity={0.78}
        onPress={() => handleSeatPress(seatCode)}
        style={[
          styles.seatBox,
          isBusiness && styles.seatBusiness,
          isMine && styles.seatSelected,
          isOccupiedByOther && styles.seatOccupied,
        ]}
      >
        {isOccupiedByOther && occupant ? (
          <View style={styles.occupantWrap}>
            <AvatarBadge avatarId={occupant.avatar_id} size={24} />
            <Text style={styles.seatCodeOccupied}>{seatCode}</Text>
          </View>
        ) : (
          <>
            <View
              style={[
                styles.seatTopBar,
                isMine
                  ? { backgroundColor: COLORS.bgPrimary }
                  : isBusiness
                  ? { backgroundColor: 'rgba(234, 179, 8, 0.55)' }
                  : { backgroundColor: 'rgba(255, 255, 255, 0.14)' },
              ]}
            />
            <Text
              style={[
                styles.seatCode,
                isBusiness && !isMine && { color: '#E5C158' },
                isMine && styles.seatCodeSelected,
              ]}
            >
              {seatCode}
            </Text>
          </>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* Cabin Top Header */}
      <View style={styles.cabinHead}>
        <View style={styles.aircraftRow}>
          <Plane color={COLORS.textSecondary} size={14} strokeWidth={1.8} />
          <Text style={styles.aircraftLabel}>{aircraftName}</Text>
        </View>
        <Text style={styles.cabinCount}>{passengers.length} / 24 مقعد مشغول</Text>
      </View>

      {/* Subtle Legend */}
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.ctaBg }]} />
          <Text style={styles.legendText}>مقعدك</Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.legendDot,
              {
                backgroundColor: COLORS.glassLight,
                borderWidth: 1,
                borderColor: COLORS.glassBorderAccent,
              },
            ]}
          />
          <Text style={styles.legendText}>متاح</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: 'rgba(234, 179, 8, 0.55)' }]} />
          <Text style={styles.legendText}>درجة الأعمال</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.skyCyan }]} />
          <Text style={styles.legendText}>محجوز</Text>
        </View>
      </View>

      {/* Fuselage Seat Grid */}
      <View style={styles.fuselage}>
        {/* Column Headers aligned identically to seat pairs */}
        <View style={styles.colHeaderRow}>
          <View style={styles.colPair}>
            <Text style={styles.colLabel}>A</Text>
            <Text style={styles.colLabel}>B</Text>
          </View>
          <Text style={styles.aisleLabel}>ممر</Text>
          <View style={styles.colPair}>
            <Text style={styles.colLabel}>C</Text>
            <Text style={styles.colLabel}>D</Text>
          </View>
        </View>

        {AIRCRAFT_ROWS.map((row) => {
          const isBusiness = row <= 2;
          return (
            <React.Fragment key={row}>
              {row === 3 && (
                <View style={styles.cabinDivider}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>المقصورة الرئيسية</Text>
                  <View style={styles.dividerLine} />
                </View>
              )}
              <View style={styles.seatRow}>
                <View style={styles.seatPair}>
                  {AIRCRAFT_COLS_LEFT.map((col) =>
                    renderSeat(`${row}${col}`, isBusiness)
                  )}
                </View>
                <View style={styles.rowNumCol}>
                  <Text style={styles.rowNumText}>{row}</Text>
                </View>
                <View style={styles.seatPair}>
                  {AIRCRAFT_COLS_RIGHT.map((col) =>
                    renderSeat(`${row}${col}`, isBusiness)
                  )}
                </View>
              </View>
            </React.Fragment>
          );
        })}
      </View>

      {/* Footer Info Bar */}
      {inspectedPassenger ? (
        <View style={styles.infoFooter}>
          <AvatarBadge avatarId={inspectedPassenger.avatar_id} size={28} />
          <View style={{ flex: 1 }}>
            <Text style={styles.infoTitle}>
              المقعد {inspectedPassenger.seat_number} محجوز لـ {inspectedPassenger.full_name}
            </Text>
            <Text style={styles.infoSub}>اختر مقعداً فارغاً بجانبه للانضمام لنفس الرحلة.</Text>
          </View>
        </View>
      ) : (
        <View style={styles.infoFooter}>
          <View style={styles.selectedPill}>
            <Text style={styles.selectedPillText}>{selectedSeat}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.infoTitle}>
              {selectedMeta.cabinClassAr} · {selectedMeta.positionAr}
            </Text>
            <Text style={styles.infoSub}>يُطبع رقم مقعدك على بطاقة الصعود.</Text>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 10 },
  cabinHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  aircraftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  aircraftLabel: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  cabinCount: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 3,
  },
  legendText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.medium,
    fontSize: 11,
  },
  colHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  colPair: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  colLabel: {
    flex: 1,
    textAlign: 'center',
    color: COLORS.textMuted,
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  aisleLabel: {
    width: 30,
    textAlign: 'center',
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 10,
  },
  fuselage: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingVertical: 12,
    paddingHorizontal: 10,
    gap: 8,
  },
  cabinDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.divider,
  },
  dividerText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.medium,
    fontSize: 10.5,
  },
  seatRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  seatPair: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  rowNumCol: {
    width: 30,
    alignItems: 'center',
  },
  rowNumText: {
    color: COLORS.textMuted,
    fontFamily: FONTS.mono,
    fontSize: 11,
  },
  seatBox: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 3,
    gap: 3,
  },
  seatBusiness: {
    borderColor: 'rgba(234, 179, 8, 0.3)',
  },
  seatSelected: {
    backgroundColor: COLORS.ctaBg,
    borderColor: COLORS.ctaBg,
  },
  seatOccupied: {
    backgroundColor: COLORS.skyCyanSoft,
    borderColor: 'rgba(59, 130, 246, 0.38)',
    paddingTop: 0,
  },
  seatTopBar: {
    width: 20,
    height: 3,
    borderRadius: 99,
  },
  seatCode: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  seatCodeSelected: {
    color: COLORS.ctaText,
    fontFamily: FONTS.extraBold,
  },
  occupantWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatCodeOccupied: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.bold,
    fontSize: 9,
    marginTop: -2,
  },
  infoFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectedPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.ctaBg,
  },
  selectedPillText: {
    color: COLORS.ctaText,
    fontFamily: FONTS.extraBold,
    fontSize: 12.5,
  },
  infoTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    textAlign: TEXT_ALIGN_START,
  },
  infoSub: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 11,
    textAlign: TEXT_ALIGN_START,
  },
});
