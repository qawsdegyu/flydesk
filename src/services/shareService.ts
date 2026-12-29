import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { formatMinutesArabic } from '../utils/flightMath';

export const APP_WEB_BASE_URL =
  process.env.EXPO_PUBLIC_APP_WEB_URL?.trim() || 'https://flydesk-six.vercel.app';

export const APP_DOWNLOAD_URL =
  process.env.EXPO_PUBLIC_APP_DOWNLOAD_URL ??
  'https://play.google.com/store/apps/details?id=com.skydesk.app';

export function buildAppInviteUrl(passportNumber?: string): string {
  if (passportNumber) {
    return `${APP_WEB_BASE_URL}/invite?ref=${encodeURIComponent(passportNumber)}`;
  }
  return APP_DOWNLOAD_URL;
}

export function buildFlightRoomLinks(roomCode: string): {
  deepLink: string;
  webLink: string;
  downloadUrl: string;
} {
  const cleanCode = roomCode.trim().toUpperCase();
  return {
    deepLink: `skydesk://flight/${cleanCode}`,
    webLink: `${APP_WEB_BASE_URL}/flight/${cleanCode}`,
    downloadUrl: APP_DOWNLOAD_URL,
  };
}

/**
 * Shares the SkyDesk app download & registration invite link via native share sheet.
 */
export async function shareAppInviteLink(params?: {
  pilotName?: string;
  passportNumber?: string;
}): Promise<void> {
  const inviteUrl = buildAppInviteUrl(params?.passportNumber);
  const senderPrefix = params?.pilotName
    ? `يدعوك الطيار ${params.pilotName} للانضمام إليه في تطبيق SkyDesk!`
    : 'جرّب تطبيق SkyDesk للدراسة وحظر المشتتات!';

  const message = [
    `✈️ ${senderPrefix}`,
    'سافر حول العالم أثناء دراستك، احجز مقعدك على الطائرة، أقفل التطبيقات المشتتة، واجمع أختام الدول في جواز سفرك الرقمي 🌍',
    '',
    `📲 سجّل وحمّل التطبيق الآن:`,
    inviteUrl,
    inviteUrl !== APP_DOWNLOAD_URL ? `🔗 Google Play: ${APP_DOWNLOAD_URL}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  await Share.share({
    title: 'دعوة لتجربة تطبيق SkyDesk',
    message,
    url: inviteUrl,
  });
}

export async function copyAppInviteToClipboard(
  passportNumber?: string
): Promise<string> {
  const url = buildAppInviteUrl(passportNumber);
  await Clipboard.setStringAsync(url);
  return url;
}

/**
 * Shares a live Flight / Aircraft Room link so friends can view the plane
 * and book an empty seat next to the student.
 */
export async function shareFlightRoomLink(params: {
  roomCode: string;
  pilotName: string;
  originCity: string;
  destinationName: string;
  seatNumber: string;
  durationMinutes: number;
  passportNumber?: string;
}): Promise<void> {
  const { deepLink, webLink, downloadUrl } = buildFlightRoomLinks(params.roomCode);

  const message = [
    `✈️ أنا الآن على متن رحلة دراسية متجهة إلى ${params.destinationName} عبر SkyDesk!`,
    `🛫 من: ${params.originCity} ← ${params.destinationName}`,
    `💺 مقعدي في الطائرة: ${params.seatNumber} • المدة: ${formatMinutesArabic(params.durationMinutes)}`,
    `🔑 كود الطيارة / الغرفة: ${params.roomCode}`,
    '',
    `👀 شاهد الطيارة واحجز مقعداً بجانبي مباشرة:`,
    webLink,
    `⚡ فتح مباشر داخل التطبيق: ${deepLink}`,
    '',
    `📲 ما عندك التطبيق؟ حمّل SkyDesk وسجّل الآن:`,
    params.passportNumber ? buildAppInviteUrl(params.passportNumber) : downloadUrl,
  ].join('\n');

  await Share.share({
    title: `انضم لطيارتي نحو ${params.destinationName} — SkyDesk`,
    message,
    url: webLink,
  });
}

export async function copyFlightRoomLink(roomCode: string): Promise<string> {
  const { webLink } = buildFlightRoomLinks(roomCode);
  await Clipboard.setStringAsync(webLink);
  return webLink;
}

export interface ParsedSkyDeskUrl {
  flightRoomCode: string | null;
  referralPassport: string | null;
}

/**
 * Parses deep links (`skydesk://flight/ABC123`, `https://skydesk.app/flight/ABC123`,
 * `skydesk://invite?ref=SD-2026-XXXX`).
 */
export function parseIncomingSkyDeskUrl(url: string | null): ParsedSkyDeskUrl {
  if (!url) return { flightRoomCode: null, referralPassport: null };

  try {
    const parsed = Linking.parse(url);
    const rawPath = [parsed.hostname, parsed.path].filter(Boolean).join('/');
    const segments = rawPath.split('/').filter(Boolean);

    let flightRoomCode: string | null = null;
    const flightIdx = segments.findIndex(
      (s) => s.toLowerCase() === 'flight' || s.toLowerCase() === 'room'
    );
    if (flightIdx !== -1 && segments[flightIdx + 1]) {
      flightRoomCode = segments[flightIdx + 1].trim().toUpperCase();
    } else if (typeof parsed.queryParams?.room === 'string') {
      flightRoomCode = parsed.queryParams.room.trim().toUpperCase();
    } else if (typeof parsed.queryParams?.code === 'string') {
      flightRoomCode = parsed.queryParams.code.trim().toUpperCase();
    }

    const refParam = parsed.queryParams?.ref;
    const referralPassport =
      typeof refParam === 'string' && refParam.trim().length > 0
        ? refParam.trim().toUpperCase()
        : null;

    return { flightRoomCode, referralPassport };
  } catch {
    return { flightRoomCode: null, referralPassport: null };
  }
}
