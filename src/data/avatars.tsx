import React from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop, G, Polygon } from 'react-native-svg';

export interface AvatarDefinition {
  id: string;
  nameAr: string;
  roleAr: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  skin: string;
  outfit: string;
  accessory:
    | 'pilot_cap'
    | 'astro_helmet'
    | 'explorer_hat'
    | 'grad_cap'
    | 'headphones'
    | 'stethoscope'
    | 'captain_hat'
    | 'star_visor'
    | 'glasses'
    | 'hoodie'
    | 'turban'
    | 'aviator_goggles';
}

export const AVATARS: AvatarDefinition[] = [
  {
    id: 'pilot_01',
    nameAr: 'الكابتن طارق',
    roleAr: 'قائد طائرة',
    bgStart: '#0EA5E9',
    bgEnd: '#1E3A8A',
    accent: '#F59E0B',
    skin: '#F1C27D',
    outfit: '#0F172A',
    accessory: 'pilot_cap',
  },
  {
    id: 'astro_02',
    nameAr: 'رائد الفضاء',
    roleAr: 'مستكشف المجرة',
    bgStart: '#6366F1',
    bgEnd: '#1E1B4B',
    accent: '#38BDF8',
    skin: '#E0AC69',
    outfit: '#E2E8F0',
    accessory: 'astro_helmet',
  },
  {
    id: 'explorer_03',
    nameAr: 'المستكشفة ليلى',
    roleAr: 'رحّالة العالم',
    bgStart: '#10B981',
    bgEnd: '#064E3B',
    accent: '#FBBF24',
    skin: '#F4CBA0',
    outfit: '#78350F',
    accessory: 'explorer_hat',
  },
  {
    id: 'scholar_04',
    nameAr: 'الطالب المجتهد',
    roleAr: 'مرتبة الشرف',
    bgStart: '#8B5CF6',
    bgEnd: '#3B0764',
    accent: '#F59E0B',
    skin: '#E6B98A',
    outfit: '#1E293B',
    accessory: 'grad_cap',
  },
  {
    id: 'coder_05',
    nameAr: 'مهندس البرمجيات',
    roleAr: 'تركيز عميق',
    bgStart: '#06B6D4',
    bgEnd: '#164E63',
    accent: '#22D3EE',
    skin: '#D6A173',
    outfit: '#111827',
    accessory: 'headphones',
  },
  {
    id: 'doctor_06',
    nameAr: 'طبيب المستقبل',
    roleAr: 'علوم طبية',
    bgStart: '#14B8A6',
    bgEnd: '#134E4A',
    accent: '#38BDF8',
    skin: '#F3C99F',
    outfit: '#F8FAFC',
    accessory: 'stethoscope',
  },
  {
    id: 'captain_07',
    nameAr: 'الملاّح الذهبي',
    roleAr: 'خبير المسارات',
    bgStart: '#F59E0B',
    bgEnd: '#78350F',
    accent: '#FEF08A',
    skin: '#C68642',
    outfit: '#172554',
    accessory: 'captain_hat',
  },
  {
    id: 'astronomer_08',
    nameAr: 'عالمة الفلك',
    roleAr: 'راصدة النجوم',
    bgStart: '#EC4899',
    bgEnd: '#500724',
    accent: '#FDE047',
    skin: '#F5CBA7',
    outfit: '#312E81',
    accessory: 'star_visor',
  },
  {
    id: 'architect_09',
    nameAr: 'المعماري الذكي',
    roleAr: 'تصميم وهندسة',
    bgStart: '#F97316',
    bgEnd: '#7C2D12',
    accent: '#FED7AA',
    skin: '#E0AC69',
    outfit: '#334155',
    accessory: 'glasses',
  },
  {
    id: 'nightowl_10',
    nameAr: 'طيار الليل',
    roleAr: 'دراسة ليلية',
    bgStart: '#4F46E5',
    bgEnd: '#0F172A',
    accent: '#A78BFA',
    skin: '#F1C27D',
    outfit: '#1E1B4B',
    accessory: 'hoodie',
  },
  {
    id: 'nomad_11',
    nameAr: 'رحّالة الصحراء',
    roleAr: 'عزيمة لا تلين',
    bgStart: '#D97706',
    bgEnd: '#451A03',
    accent: '#FCD34D',
    skin: '#C68642',
    outfit: '#92400E',
    accessory: 'turban',
  },
  {
    id: 'skyace_12',
    nameAr: 'نجم السماء',
    roleAr: 'بطل الصدارة',
    bgStart: '#EF4444',
    bgEnd: '#7F1D1D',
    accent: '#FACC15',
    skin: '#F4CBA0',
    outfit: '#18181B',
    accessory: 'aviator_goggles',
  },
];

export function getAvatarById(id: string): AvatarDefinition {
  return AVATARS.find((a) => a.id === id) ?? AVATARS[0];
}

interface AvatarBadgeProps {
  avatarId: string;
  size?: number;
  ringColor?: string;
}

export const AvatarBadge: React.FC<AvatarBadgeProps> = ({
  avatarId,
  size = 56,
  ringColor,
}) => {
  const avatar = getAvatarById(avatarId);
  const gradId = `av_grad_${avatar.id}_${size}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor={avatar.bgStart} />
          <Stop offset="100%" stopColor={avatar.bgEnd} />
        </LinearGradient>
      </Defs>

      {/* Circular Badge Background */}
      <Circle cx="50" cy="50" r="48" fill={`url(#${gradId})`} />
      <Circle
        cx="50"
        cy="50"
        r="46.5"
        fill="none"
        stroke={ringColor ?? 'rgba(255,255,255,0.28)'}
        strokeWidth="3"
      />

      {/* Subtle cockpit star glow */}
      <Circle cx="24" cy="24" r="2" fill="rgba(255,255,255,0.55)" />
      <Circle cx="78" cy="28" r="1.5" fill="rgba(255,255,255,0.45)" />

      {/* Shoulders / Uniform */}
      <Path
        d="M18 92 C22 72, 34 66, 50 66 C66 66, 78 72, 82 92 Z"
        fill={avatar.outfit}
      />
      {/* Collar / Accent Tie */}
      <Path d="M44 66 L50 78 L56 66 Z" fill={avatar.accent} />

      {/* Neck & Face */}
      <Rect x="44" y="56" width="12" height="12" rx="5" fill={avatar.skin} />
      <Circle cx="50" cy="45" r="18" fill={avatar.skin} />

      {/* Eyes & Smile */}
      <Circle cx="43.5" cy="45" r="2.2" fill="#0F172A" />
      <Circle cx="56.5" cy="45" r="2.2" fill="#0F172A" />
      <Path
        d="M44 53 Q50 57.5 56 53"
        stroke="#7C2D12"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />

      {/* Character-Specific Accessories */}
      {avatar.accessory === 'pilot_cap' && (
        <G>
          <Path d="M30 37 Q50 22 70 37 L67 41 Q50 34 33 41 Z" fill="#0F172A" />
          <Rect x="34" y="34" width="32" height="3.5" rx="1.5" fill={avatar.accent} />
          <Polygon points="50,27 52,32 48,32" fill={avatar.accent} />
        </G>
      )}

      {avatar.accessory === 'astro_helmet' && (
        <G>
          <Circle cx="50" cy="46" r="24" fill="none" stroke="#E2E8F0" strokeWidth="4.5" />
          <Path
            d="M34 40 Q50 32 66 40 Q65 54 50 56 Q35 54 34 40 Z"
            fill="rgba(56, 189, 248, 0.32)"
            stroke="#38BDF8"
            strokeWidth="1.5"
          />
        </G>
      )}

      {avatar.accessory === 'explorer_hat' && (
        <G>
          <Path d="M24 37 Q50 30 76 37 Q50 42 24 37 Z" fill="#92400E" />
          <Path d="M35 35 C37 22, 63 22, 65 35 Z" fill="#B45309" />
          <Rect x="36" y="31" width="28" height="3.5" fill={avatar.accent} />
        </G>
      )}

      {avatar.accessory === 'grad_cap' && (
        <G>
          <Polygon points="50,20 76,30 50,38 24,30" fill="#0F172A" />
          <Path d="M72 31 L72 44" stroke={avatar.accent} strokeWidth="2.2" />
          <Circle cx="72" cy="45" r="2.6" fill={avatar.accent} />
        </G>
      )}

      {avatar.accessory === 'headphones' && (
        <G>
          <Path d="M31 44 C31 24, 69 24, 69 44" fill="none" stroke="#22D3EE" strokeWidth="4" />
          <Rect x="27" y="39" width="7" height="14" rx="3.5" fill="#0F172A" stroke="#22D3EE" strokeWidth="1.5" />
          <Rect x="66" y="39" width="7" height="14" rx="3.5" fill="#0F172A" stroke="#22D3EE" strokeWidth="1.5" />
        </G>
      )}

      {avatar.accessory === 'stethoscope' && (
        <G>
          <Path d="M38 66 C38 80, 62 80, 62 66" fill="none" stroke="#38BDF8" strokeWidth="3" />
          <Circle cx="50" cy="80" r="4" fill="#0284C7" stroke="#E2E8F0" strokeWidth="1.5" />
        </G>
      )}

      {avatar.accessory === 'captain_hat' && (
        <G>
          <Path d="M31 35 L35 23 L65 23 L69 35 Z" fill="#F8FAFC" />
          <Rect x="31" y="33" width="38" height="4.5" rx="2" fill="#0F172A" />
          <Circle cx="50" cy="29" r="3.2" fill={avatar.accent} />
        </G>
      )}

      {avatar.accessory === 'star_visor' && (
        <G>
          <Rect x="34" y="39" width="32" height="10" rx="5" fill="rgba(253, 224, 71, 0.25)" stroke="#FDE047" strokeWidth="2" />
          <Polygon points="50,21 52,27 58,27 53,30 55,36 50,32 45,36 47,30 42,27 48,27" fill="#FDE047" />
        </G>
      )}

      {avatar.accessory === 'glasses' && (
        <G>
          <Rect x="35" y="40" width="12" height="9" rx="3" fill="rgba(56,189,248,0.2)" stroke="#F8FAFC" strokeWidth="2" />
          <Rect x="53" y="40" width="12" height="9" rx="3" fill="rgba(56,189,248,0.2)" stroke="#F8FAFC" strokeWidth="2" />
          <Path d="M47 44.5 L53 44.5" stroke="#F8FAFC" strokeWidth="2" />
        </G>
      )}

      {avatar.accessory === 'hoodie' && (
        <Path
          d="M27 58 C24 30, 36 22, 50 22 C64 22, 76 30, 73 58 C70 40, 62 32, 50 32 C38 32, 30 40, 27 58 Z"
          fill="#312E81"
          stroke="#818CF8"
          strokeWidth="1.5"
        />
      )}

      {avatar.accessory === 'turban' && (
        <G>
          <Path d="M30 39 C30 22, 70 22, 70 39 Q50 33 30 39 Z" fill="#FEF3C7" />
          <Path d="M33 33 Q50 28 67 33" stroke="#D97706" strokeWidth="2.5" fill="none" />
          <Circle cx="50" cy="28" r="2.8" fill="#D97706" />
        </G>
      )}

      {avatar.accessory === 'aviator_goggles' && (
        <G>
          <Path d="M31 35 Q50 26 69 35" stroke="#78350F" strokeWidth="6" fill="none" />
          <Circle cx="42" cy="34" r="6" fill="#38BDF8" stroke="#FACC15" strokeWidth="2" />
          <Circle cx="58" cy="34" r="6" fill="#38BDF8" stroke="#FACC15" strokeWidth="2" />
        </G>
      )}
    </Svg>
  );
};
