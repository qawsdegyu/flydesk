import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { StudentPreferences } from '../types';

const FLIGHT_ALERTS_CHANNEL_ID = 'skydesk_flight_milestones';
const DAILY_STREAK_ID = 'skydesk-daily-streak-reminder';
const FLIGHT_TAG_PREFIX = 'skydesk-flight-milestone-';

let handlerConfigured = false;

export async function initializeNotifications(): Promise<void> {
  if (!handlerConfigured) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    handlerConfigured = true;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(FLIGHT_ALERTS_CHANNEL_ID, {
      name: 'تنبيهات ومواعيد رحلات SkyDesk',
      description: 'إشعارات الوقت المتبقي للرحلة (ساعتين، ساعة، 30 دقيقة، والهبوط)',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 220, 140, 220],
      lightColor: '#38BDF8',
    });
  }
}

export async function getNotificationPermissionStatus(): Promise<boolean> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    return perms.granted;
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

export async function cancelActiveFlightNotifications(): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((req) => req.identifier.startsWith(FLIGHT_TAG_PREFIX))
        .map((req) =>
          Notifications.cancelScheduledNotificationAsync(req.identifier)
        )
    );
  } catch {
    // Graceful no-op
  }
}

/**
 * Schedules milestone notifications during an active study flight:
 * - "باقي ساعتين على رحلتك"
 * - "باقي ساعة واحدة على الهبوط"
 * - "باقي 30 دقيقة على الوصول"
 * - "باقي 15 دقيقة — اربط حزام الأمان"
 * - Landing arrival confirmation
 */
export async function scheduleInFlightMilestones(params: {
  destinationName: string;
  seatNumber: string;
  flightEndTimestamp: number;
  preferences: StudentPreferences;
}): Promise<number> {
  const { destinationName, seatNumber, flightEndTimestamp, preferences } = params;
  await cancelActiveFlightNotifications();

  if (!preferences.notificationsEnabled) return 0;
  const granted = await getNotificationPermissionStatus();
  if (!granted) return 0;

  const now = Date.now();
  const milestones: {
    id: string;
    enabled: boolean;
    offsetMs: number;
    title: string;
    body: string;
  }[] = [
    {
      id: `${FLIGHT_TAG_PREFIX}2h`,
      enabled: preferences.alertTwoHoursRemaining,
      offsetMs: 120 * 60 * 1000,
      title: `⏳ باقي ساعتين على رحلتك إلى ${destinationName}`,
      body: `أداء رائع! أنت في الجو الآن (مقعد ${seatNumber}) — استمر بالتركيز حتى الهبوط.`,
    },
    {
      id: `${FLIGHT_TAG_PREFIX}1h`,
      enabled: preferences.alertOneHourRemaining,
      offsetMs: 60 * 60 * 1000,
      title: `⏳ باقي ساعة واحدة على الوصول إلى ${destinationName}`,
      body: `اقتربت من خط الهبوط! حافظ على تركيزك لتحصل على ختم ${destinationName}.`,
    },
    {
      id: `${FLIGHT_TAG_PREFIX}30m`,
      enabled: preferences.alertThirtyMinutesRemaining,
      offsetMs: 30 * 60 * 1000,
      title: `✈️ باقي 30 دقيقة على رحلتك إلى ${destinationName}`,
      body: `المرحلة الأخيرة قبل الهبوط في ${destinationName} (مقعد ${seatNumber}).`,
    },
    {
      id: `${FLIGHT_TAG_PREFIX}15m`,
      enabled: preferences.alertFifteenMinutesRemaining,
      offsetMs: 15 * 60 * 1000,
      title: `💺 باقي 15 دقيقة — اربط حزام الأمان!`,
      body: `تستعد الطائرة للهبوط في ${destinationName} — بقي القليل فقط!`,
    },
    {
      id: `${FLIGHT_TAG_PREFIX}landed`,
      enabled: preferences.alertOnLanding,
      offsetMs: 0,
      title: `🛬 هبطت رحلتك في ${destinationName} بنجاح!`,
      body: `أحسنت يا كابتن! افتح SkyDesk الآن لطباعة ختم ${destinationName} في جواز سفرك الرقمي.`,
    },
  ];

  let scheduledCount = 0;
  for (const item of milestones) {
    if (!item.enabled) continue;
    const triggerMs = flightEndTimestamp - item.offsetMs;
    if (triggerMs <= now + 10_000) continue;

    try {
      await Notifications.scheduleNotificationAsync({
        identifier: item.id,
        content: {
          title: item.title,
          body: item.body,
          sound: true,
          color: '#38BDF8',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(triggerMs),
          channelId: FLIGHT_ALERTS_CHANNEL_ID,
        },
      });
      scheduledCount++;
    } catch {
      // Skip if OS rejects individual schedule
    }
  }

  return scheduledCount;
}

/**
 * Schedules a pre-departure reminder for a planned upcoming study flight
 * (e.g., "باقي ساعتين على موعد إقلاع رحلتك إلى اليابان!").
 */
export async function scheduleUpcomingFlightReminder(params: {
  countryName: string;
  hoursFromNow: number;
}): Promise<string[]> {
  const granted = await requestNotificationPermission();
  if (!granted) {
    throw new Error('يرجى تفعيل إذن الإشعارات أولاً لتلقي تنبيهات الرحلة القادمة.');
  }

  const departureMs = Date.now() + params.hoursFromNow * 3600 * 1000;
  const ids: string[] = [];

  // Reminder 2 hours before departure if scheduled >= 3 hours ahead
  if (params.hoursFromNow >= 3) {
    const id2h = await Notifications.scheduleNotificationAsync({
      content: {
        title: `⏰ باقي ساعتين على رحلتك إلى ${params.countryName}!`,
        body: 'جهّز مكتبك وملخصاتك — الإقلاع بعد ساعتين عبر SkyDesk ✈️',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(departureMs - 2 * 3600 * 1000),
        channelId: FLIGHT_ALERTS_CHANNEL_ID,
      },
    });
    ids.push(id2h);
  }

  // Reminder 30 minutes before departure if scheduled >= 1 hour ahead
  if (params.hoursFromNow >= 1) {
    const id30m = await Notifications.scheduleNotificationAsync({
      content: {
        title: `🛫 باقي 30 دقيقة على إقلاع رحلتك إلى ${params.countryName}`,
        body: 'بوابة الصعود تفتح قريباً! استعد لحجز مقعدك والبدء بالدراسة.',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(departureMs - 30 * 60 * 1000),
        channelId: FLIGHT_ALERTS_CHANNEL_ID,
      },
    });
    ids.push(id30m);
  }

  // Exact takeoff time notification
  const idTakeoff = await Notifications.scheduleNotificationAsync({
    content: {
      title: `✈️ حان وقت الإقلاع نحو ${params.countryName}!`,
      body: 'افتح SkyDesk الآن لتبدأ جلسة التركيز وتجمع ختمك الجديد.',
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(departureMs),
      channelId: FLIGHT_ALERTS_CHANNEL_ID,
    },
  });
  ids.push(idTakeoff);

  return ids;
}

export async function syncDailyStreakReminder(enabled: boolean): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(DAILY_STREAK_ID);
  } catch {}

  if (!enabled) return;
  const granted = await getNotificationPermissionStatus();
  if (!granted) return;

  try {
    await Notifications.scheduleNotificationAsync({
      identifier: DAILY_STREAK_ID,
      content: {
        title: '🔥 حافظ على سلسلة دراستك في SkyDesk!',
        body: 'لم تقلع اليوم بعد — اختر وجهتك على الكوكب واحجز مقعدك للحفاظ على الـ Streak ✈️',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 20,
        minute: 0,
        channelId: FLIGHT_ALERTS_CHANNEL_ID,
      },
    });
  } catch {
    // Graceful no-op
  }
}

export async function sendTestFlightNotification(): Promise<boolean> {
  const granted = await requestNotificationPermission();
  if (!granted) return false;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: '⏳ باقي ساعتين على رحلتك إلى اليابان ✈️',
      body: 'مثال تنبيه SkyDesk: الإشعار الثابت بمؤقت تنازلي (-02:00:00) وتنبيهات الرحلات مفعّلة بنجاح!',
      sound: true,
      color: '#38BDF8',
    },
    trigger: null,
  });
  return true;
}

export function notifyTabLeaveDistraction(_destinationName: string): void {
  // Handled by native Android AppBlockerService overlay on mobile; browser alert on Web.
}
