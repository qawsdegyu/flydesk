import type { StudentPreferences } from '../types';

const activeTimerIds = new Set<number>();

function canFireWebNotification(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    window.Notification.permission === 'granted'
  );
}

function showBrowserNotification(title: string, body: string, tag?: string): void {
  if (!canFireWebNotification()) return;
  try {
    new window.Notification(title, {
      body,
      tag,
      icon: '/logo.png',
      dir: 'rtl',
      lang: 'ar',
    });
  } catch {
    // Graceful fallback if browser blocks notification outside gesture
  }
}

export async function initializeNotifications(): Promise<void> {}

export async function getNotificationPermissionStatus(): Promise<boolean> {
  if (typeof window !== 'undefined' && 'Notification' in window) {
    return window.Notification.permission === 'granted';
  }
  return false;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window !== 'undefined' && 'Notification' in window) {
    const res = await window.Notification.requestPermission();
    return res === 'granted';
  }
  return false;
}

export async function cancelActiveFlightNotifications(): Promise<void> {
  if (typeof window === 'undefined') return;
  activeTimerIds.forEach((id) => window.clearTimeout(id));
  activeTimerIds.clear();
}

/**
 * Schedules real desktop browser OS notifications for flight milestones & arrival.
 */
export async function scheduleInFlightMilestones(params: {
  destinationName: string;
  seatNumber: string;
  flightEndTimestamp: number;
  preferences: StudentPreferences;
}): Promise<number> {
  await cancelActiveFlightNotifications();
  if (
    typeof window === 'undefined' ||
    !params.preferences.notificationsEnabled ||
    !canFireWebNotification()
  ) {
    return 0;
  }

  const now = Date.now();
  const milestones: Array<{
    enabled: boolean;
    offsetBeforeEndMs: number;
    title: string;
    body: string;
    tag: string;
  }> = [
    {
      enabled: params.preferences.alertTwoHoursRemaining,
      offsetBeforeEndMs: 120 * 60_000,
      title: `باقي ساعتين على الهبوط في ${params.destinationName}`,
      body: `مقعدك ${params.seatNumber} — واصل تركيزك الممتاز.`,
      tag: 'skydesk-2h',
    },
    {
      enabled: params.preferences.alertOneHourRemaining,
      offsetBeforeEndMs: 60 * 60_000,
      title: `باقي ساعة واحدة على الوصول إلى ${params.destinationName}`,
      body: 'أنت في المرحلة الأخيرة من رحلتك الدراسية.',
      tag: 'skydesk-1h',
    },
    {
      enabled: params.preferences.alertThirtyMinutesRemaining,
      offsetBeforeEndMs: 30 * 60_000,
      title: `باقي 30 دقيقة للهبوط في ${params.destinationName}`,
      body: 'استعد لإتمام الجلسة والحصول على ختم الدولة.',
      tag: 'skydesk-30m',
    },
    {
      enabled: params.preferences.alertFifteenMinutesRemaining,
      offsetBeforeEndMs: 15 * 60_000,
      title: `باقي 15 دقيقة على الهبوط في ${params.destinationName}`,
      body: 'اربط حزام التركيز — الوصول وشيك.',
      tag: 'skydesk-15m',
    },
    {
      enabled: params.preferences.alertOnLanding,
      offsetBeforeEndMs: 0,
      title: `هبطت بسلامة في ${params.destinationName}`,
      body: 'تم طبع الختم في جواز سفرك الرقمي في SkyDesk.',
      tag: 'skydesk-landed',
    },
  ];

  let scheduled = 0;
  for (const item of milestones) {
    if (!item.enabled) continue;
    const delayMs = params.flightEndTimestamp - item.offsetBeforeEndMs - now;
    if (delayMs < 5_000) continue;
    const timerId = window.setTimeout(() => {
      activeTimerIds.delete(timerId);
      showBrowserNotification(item.title, item.body, item.tag);
    }, delayMs);
    activeTimerIds.add(timerId);
    scheduled++;
  }

  return scheduled;
}

export async function scheduleUpcomingFlightReminder(params: {
  countryName: string;
  hoursFromNow: number;
}): Promise<string[]> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    throw new Error('متصفحك الحالي لا يدعم إشعارات سطح المكتب.');
  }

  const granted = await requestNotificationPermission();
  if (!granted) {
    throw new Error('يرجى السماح بإشعارات المتصفح لتفعيل التذكيرات على الكمبيوتر.');
  }

  const delayMs = Math.max(60_000, Math.round(params.hoursFromNow * 3600_000));
  const timerId = window.setTimeout(() => {
    activeTimerIds.delete(timerId);
    showBrowserNotification(
      `حان موعد رحلتك إلى ${params.countryName}`,
      'افتح قمرة SkyDesk الآن للبدء في جلستك الدراسية.',
      'skydesk-departure'
    );
  }, delayMs);
  activeTimerIds.add(timerId);

  showBrowserNotification(
    `تم جدولة التذكير — ${params.countryName}`,
    `سيصلك تنبيه على سطح المكتب بعد ${params.hoursFromNow} ساعة.`,
    'skydesk-reminder-confirm'
  );

  return [`web-reminder-${timerId}`];
}

export async function syncDailyStreakReminder(_enabled: boolean): Promise<void> {}

export async function sendTestFlightNotification(): Promise<boolean> {
  if (typeof window !== 'undefined' && 'Notification' in window) {
    const granted = await requestNotificationPermission();
    if (granted) {
      showBrowserNotification(
        'باقي ساعتين على رحلتك إلى اليابان',
        'تنبيهات SkyDesk لسطح المكتب مفعّلة وجاهزة للعمل!',
        'skydesk-test'
      );
      return true;
    }
  }
  return false;
}

/**
 * Fires a calm desktop OS notification when the student leaves the study tab
 * during an active focus block on PC / Laptop / Chromebook.
 */
export function notifyTabLeaveDistraction(destinationName: string): void {
  showBrowserNotification(
    `غادرت رحلتك إلى ${destinationName}`,
    'عد إلى تبويب SkyDesk للحفاظ على درجة تركيزك وإتمام الجلسة.',
    'skydesk-tab-shield'
  );
}
