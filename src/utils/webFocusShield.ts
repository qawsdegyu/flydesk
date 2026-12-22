import { Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';

export interface WebDistractingSite {
  domain: string;
  labelAr: string;
  category: 'social' | 'video' | 'game';
}

export const WEB_DISTRACTING_SITES: WebDistractingSite[] = [
  { domain: 'instagram.com', labelAr: 'Instagram', category: 'social' },
  { domain: 'tiktok.com', labelAr: 'TikTok', category: 'video' },
  { domain: 'youtube.com', labelAr: 'YouTube', category: 'video' },
  { domain: 'x.com', labelAr: 'X (Twitter)', category: 'social' },
  { domain: 'facebook.com', labelAr: 'Facebook', category: 'social' },
  { domain: 'reddit.com', labelAr: 'Reddit', category: 'social' },
  { domain: 'twitch.tv', labelAr: 'Twitch', category: 'game' },
  { domain: 'netflix.com', labelAr: 'Netflix', category: 'video' },
  { domain: 'discord.com', labelAr: 'Discord', category: 'game' },
  { domain: 'snapchat.com', labelAr: 'Snapchat', category: 'social' },
];

export const DEFAULT_WEB_BLOCKED_DOMAINS = [
  'instagram.com',
  'tiktok.com',
  'x.com',
  'facebook.com',
];

const WEB_SHIELD_STORAGE_KEY = 'skydesk.web_focus_shield.v1';

export interface WebFocusShieldConfig {
  tabSwitchAlerts: boolean;
  autoFullscreenOnTakeoff: boolean;
  blockedDomains: string[];
}

const DEFAULT_CONFIG: WebFocusShieldConfig = {
  tabSwitchAlerts: true,
  autoFullscreenOnTakeoff: false,
  blockedDomains: DEFAULT_WEB_BLOCKED_DOMAINS,
};

export function loadWebFocusShieldConfig(): WebFocusShieldConfig {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return DEFAULT_CONFIG;
  }
  try {
    const raw = window.localStorage.getItem(WEB_SHIELD_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<WebFocusShieldConfig>;
    return {
      tabSwitchAlerts: parsed.tabSwitchAlerts ?? true,
      autoFullscreenOnTakeoff: parsed.autoFullscreenOnTakeoff ?? false,
      blockedDomains: Array.isArray(parsed.blockedDomains)
        ? parsed.blockedDomains
        : DEFAULT_WEB_BLOCKED_DOMAINS,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveWebFocusShieldConfig(config: WebFocusShieldConfig): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WEB_SHIELD_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore private-mode quota error
  }
}

export async function copyBlockedSitesForExtension(domains: string[]): Promise<void> {
  const formatted = domains.join('\n');
  await Clipboard.setStringAsync(formatted);
}

/**
 * Fullscreen Desktop Cockpit helpers (Web only)
 */
export function isWebFullscreen(): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  return Boolean(document.fullscreenElement);
}

export async function enterWebFullscreen(): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
      return true;
    }
  } catch {
    // Fullscreen can be denied if not triggered by user gesture
  }
  return false;
}

export async function toggleWebFullscreen(): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return false;
    }
    if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
      return true;
    }
  } catch {
    // Ignore rejection
  }
  return isWebFullscreen();
}

export function subscribeWebFullscreenChange(
  listener: (isFullscreen: boolean) => void
): () => void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return () => {};
  }
  const handler = () => listener(Boolean(document.fullscreenElement));
  document.addEventListener('fullscreenchange', handler);
  return () => document.removeEventListener('fullscreenchange', handler);
}

/**
 * Live Browser Tab Countdown Title so PC/Mac/Chromebook students see remaining
 * focus time even when studying PDFs or lectures in another window.
 */
export function updateBrowserTabFlightTitle(params: {
  timerLabel: string;
  isBreak: boolean;
  originCity: string;
  destinationName: string;
}): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  document.title = params.isBreak
    ? `استراحة ${params.timerLabel} · SkyDesk`
    : `${params.timerLabel} · ${params.originCity} ← ${params.destinationName} | SkyDesk`;
}

export function restoreBrowserTabTitle(): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  document.title = 'SkyDesk — سكاي ديسك';
}

/**
 * Desktop / Mobile PWA Install Prompt Manager (`beforeinstallprompt`)
 */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPwaPrompt: BeforeInstallPromptEvent | null = null;
const pwaListeners = new Set<(available: boolean) => void>();

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPwaPrompt = e as BeforeInstallPromptEvent;
    pwaListeners.forEach((fn) => fn(true));
  });
  window.addEventListener('appinstalled', () => {
    deferredPwaPrompt = null;
    pwaListeners.forEach((fn) => fn(false));
  });
}

export function isRunningStandalonePwa(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
    nav.standalone === true
  );
}

export function detectWebPlatformOS(): 'ios' | 'android' | 'desktop' {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ) {
    return 'ios';
  }
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export function isPwaInstallAvailable(): boolean {
  return deferredPwaPrompt !== null;
}

export function subscribePwaInstallAvailability(
  listener: (available: boolean) => void
): () => void {
  pwaListeners.add(listener);
  listener(deferredPwaPrompt !== null);
  return () => {
    pwaListeners.delete(listener);
  };
}

export async function triggerPwaInstall(): Promise<boolean> {
  if (!deferredPwaPrompt) return false;
  try {
    await deferredPwaPrompt.prompt();
    const choice = await deferredPwaPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      deferredPwaPrompt = null;
      pwaListeners.forEach((fn) => fn(false));
      return true;
    }
  } catch {
    // Ignore install prompt cancellation
  }
  return false;
}

