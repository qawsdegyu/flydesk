import { LocalStorage } from '../storage/mmkv';
import { isSupabaseConfigured, supabase } from './supabase';

/**
 * Reserved system/brand handles + built-in demo pilots so uniqueness works cleanly
 * across live Supabase AND local/demo testing across Website & App.
 */
const SYSTEM_RESERVED_USERNAMES = new Set([
  'admin',
  'skydesk',
  'support',
  'system',
  'root',
  'moderator',
  'null',
  'undefined',
]);

export const DEMO_RESERVED_PILOT_USERNAMES: readonly string[] = [
  'sara_ahmad',
  'tariq_m',
  'yousef_pilot',
  'layan_o',
  'omar_dev',
  'noura_h',
  'faisal_s',
];

export interface UsernameCheckResult {
  valid: boolean;
  available: boolean;
  normalized: string;
  reason?: string;
}

export interface ClaimUsernameResult {
  success: boolean;
  username?: string;
  code?: 'INVALID_FORMAT' | 'RESERVED_USERNAME' | 'USERNAME_TAKEN' | 'ERROR';
  message?: string;
}

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeUsername(raw: string): string {
  let cleaned = (raw ?? '').trim().replace(/^@+/, '');
  cleaned = cleaned.replace(/[٠-٩]/g, (d) =>
    String(ARABIC_INDIC_DIGITS.indexOf(d))
  );
  return cleaned.toLowerCase();
}

export function formatUsernameHandle(username?: string | null): string {
  const norm = normalizeUsername(username ?? '');
  return norm ? `@${norm}` : '';
}

export function getOrCreateClientDeviceId(): string {
  const existing = LocalStorage.getClientDeviceId();
  if (existing && existing.length >= 8) return existing;

  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  LocalStorage.saveClientDeviceId(generated);
  return generated;
}

export function validateUsernameFormat(raw: string): {
  valid: boolean;
  normalized: string;
  reason?: string;
} {
  const normalized = normalizeUsername(raw);

  if (!normalized) {
    return {
      valid: false,
      normalized,
      reason: 'أدخل اسم المستخدم الخاص بك للمتابعة',
    };
  }

  if (normalized.length < 3 || normalized.length > 24) {
    return {
      valid: false,
      normalized,
      reason: 'يجب أن يكون اسم المستخدم بين 3 و 24 خانة',
    };
  }

  if (!/^[a-z0-9_]{3,24}$/.test(normalized) || !/[a-z0-9]/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'استخدم حروفاً إنجليزية (a-z) وأرقاماً و (_) فقط بدون مسافات',
    };
  }

  if (SYSTEM_RESERVED_USERNAMES.has(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'هذا الاسم محجوز للنظام، اختر اسماً مختلفاً',
    };
  }

  return { valid: true, normalized };
}

function getLocalReservedMap(): Record<string, string> {
  const stored = LocalStorage.getReservedUsernames();
  const merged: Record<string, string> = { ...stored };
  for (const demoHandle of DEMO_RESERVED_PILOT_USERNAMES) {
    if (!merged[demoHandle]) {
      merged[demoHandle] = `demo-${demoHandle}`;
    }
  }
  return merged;
}

function checkLocallyReserved(
  normalized: string,
  ownerKey: string
): UsernameCheckResult {
  const map = getLocalReservedMap();
  const owner = map[normalized];
  if (owner && owner !== ownerKey) {
    return {
      valid: true,
      available: false,
      normalized,
      reason: `اسم المستخدم \u2066@${normalized}\u2069 محجوز بالفعل لشخص آخر`,
    };
  }
  return { valid: true, available: true, normalized };
}

function reserveLocally(normalized: string, ownerKey: string): void {
  const stored = LocalStorage.getReservedUsernames();
  const next: Record<string, string> = {};
  for (const [k, v] of Object.entries(stored)) {
    if (v !== ownerKey || k === normalized) {
      next[k] = v;
    }
  }
  next[normalized] = ownerKey;
  LocalStorage.saveReservedUsernames(next);
}

/**
 * Checks global uniqueness across the entire app + website (Supabase profiles +
 * username_registry when configured, with local registry fallback in demo/offline).
 */
export async function checkUsernameAvailability(
  rawUsername: string,
  currentUserId?: string | null
): Promise<UsernameCheckResult> {
  const format = validateUsernameFormat(rawUsername);
  if (!format.valid) {
    return {
      valid: false,
      available: false,
      normalized: format.normalized,
      reason: format.reason,
    };
  }

  const deviceId = getOrCreateClientDeviceId();
  const ownerKey =
    currentUserId && currentUserId !== 'guest-local' ? currentUserId : deviceId;

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.rpc('check_username_available', {
        p_username: format.normalized,
        p_client_device_id: deviceId,
      });

      if (!error && data && typeof data === 'object') {
        const res = data as {
          valid?: boolean;
          available?: boolean;
          normalized?: string;
          reason?: string;
        };
        return {
          valid: Boolean(res.valid ?? true),
          available: Boolean(res.available),
          normalized: res.normalized ?? format.normalized,
          reason: res.reason,
        };
      }
    } catch {
      // Fall through to local registry check if network/RPC is temporarily offline
    }
  }

  return checkLocallyReserved(format.normalized, ownerKey);
}

/**
 * Atomically claims a globally unique @username for the current user/device so no
 * other student across the app or website can ever hold the same handle.
 */
export async function claimUniqueUsername(params: {
  username: string;
  fullName?: string;
  currentUserId?: string | null;
}): Promise<ClaimUsernameResult> {
  const format = validateUsernameFormat(params.username);
  if (!format.valid) {
    return {
      success: false,
      code: 'INVALID_FORMAT',
      message: format.reason,
    };
  }

  const deviceId = getOrCreateClientDeviceId();
  const ownerKey =
    params.currentUserId && params.currentUserId !== 'guest-local'
      ? params.currentUserId
      : deviceId;

  // Guard locally against known demo/local handles first
  const localCheck = checkLocallyReserved(format.normalized, ownerKey);
  if (!localCheck.available) {
    return {
      success: false,
      code: 'USERNAME_TAKEN',
      message: localCheck.reason,
    };
  }

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.rpc('claim_username', {
        p_username: format.normalized,
        p_client_device_id: deviceId,
        p_full_name: params.fullName?.trim() || null,
      });

      if (error) {
        if (
          error.code === '23505' ||
          error.message.includes('USERNAME_TAKEN')
        ) {
          return {
            success: false,
            code: 'USERNAME_TAKEN',
            message: `اسم المستخدم \u2066@${format.normalized}\u2069 مستخدم بالفعل لشخص آخر`,
          };
        }
        return {
          success: false,
          code: 'ERROR',
          message: 'تعذر التحقق من الخادم الآن، حاول مرة أخرى.',
        };
      }

      const res = data as {
        success?: boolean;
        username?: string;
        code?: ClaimUsernameResult['code'];
        message?: string;
      };

      if (!res?.success) {
        return {
          success: false,
          code: res?.code ?? 'USERNAME_TAKEN',
          message:
            res?.message ??
            `اسم المستخدم \u2066@${format.normalized}\u2069 محجوز بالفعل لشخص آخر`,
        };
      }

      reserveLocally(res.username ?? format.normalized, ownerKey);
      return {
        success: true,
        username: res.username ?? format.normalized,
      };
    } catch {
      return {
        success: false,
        code: 'ERROR',
        message: 'تحقق من اتصالك بالإنترنت لتأكيد تفرد اسم المستخدم عالمياً.',
      };
    }
  }

  reserveLocally(format.normalized, ownerKey);
  return {
    success: true,
    username: format.normalized,
  };
}

/**
 * Generates clean available username suggestions if a user's first choice is taken.
 */
export async function suggestAvailableUsernames(
  baseRaw: string,
  currentUserId?: string | null
): Promise<string[]> {
  const norm = normalizeUsername(baseRaw).replace(/[^a-z0-9_]/g, '') || 'pilot';
  const trimmedBase = norm.slice(0, 17);
  const candidates = [
    `${trimmedBase}_1`,
    `${trimmedBase}_26`,
    `${trimmedBase}_fly`,
    `sky_${trimmedBase}`.slice(0, 24),
  ];

  const validCandidates: string[] = [];
  for (const c of candidates) {
    const check = await checkUsernameAvailability(c, currentUserId);
    if (check.valid && check.available) {
      validCandidates.push(check.normalized);
    }
    if (validCandidates.length >= 3) break;
  }
  return validCandidates;
}
