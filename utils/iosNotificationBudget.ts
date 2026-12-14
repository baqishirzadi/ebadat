import { Platform } from 'react-native';
import {
  IOS_NOTIFICATION_BUDGET_HEADROOM,
  IOS_PENDING_NOTIFICATION_LIMIT,
} from '@/utils/notificationBudget';

export const IOS_NOTIFICATION_BUDGET_SOFT_LIMIT =
  IOS_PENDING_NOTIFICATION_LIMIT - IOS_NOTIFICATION_BUDGET_HEADROOM;

type ScheduledNotification = {
  identifier?: string;
  trigger?: unknown;
  content?: { data?: { type?: string } };
};

function triggerMs(notification: ScheduledNotification): number {
  const trigger = notification.trigger as { date?: string | number; value?: string | number } | undefined;
  const raw = trigger?.date ?? trigger?.value;
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? Number.MAX_SAFE_INTEGER : parsed;
  }
  return Number.MAX_SAFE_INTEGER;
}

function priority(notification: ScheduledNotification): number {
  const id = String(notification.identifier || '');
  const type = String(notification.content?.data?.type || '');
  if (type === 'adhan' || (id.startsWith('adhan-') && !id.endsWith('-reminder'))) return 0;
  if (type === 'reminder' || id.endsWith('-reminder')) return 1;
  if (type === 'ahadith_daily' || id.startsWith('ahadith-daily-')) return 2;
  if (type === 'calendar_qamari' || id.startsWith('calendar-qamari-')) return 3;
  if (id.startsWith('adhan-system-test-') || type === 'adhan_test') return 4;
  return 5;
}

export async function enforceIosNotificationBudget(
  NotificationsModule: typeof import('expo-notifications'),
): Promise<{ pending: number; cancelled: number }> {
  if (Platform.OS !== 'ios') {
    return { pending: 0, cancelled: 0 };
  }

  const scheduled = await NotificationsModule.getAllScheduledNotificationsAsync();
  if (scheduled.length <= IOS_NOTIFICATION_BUDGET_SOFT_LIMIT) {
    return { pending: scheduled.length, cancelled: 0 };
  }

  const ranked = [...scheduled].sort((a, b) => {
    const priorityDelta = priority(b as ScheduledNotification) - priority(a as ScheduledNotification);
    if (priorityDelta !== 0) return priorityDelta;
    return triggerMs(b as ScheduledNotification) - triggerMs(a as ScheduledNotification);
  });

  const overflow = scheduled.length - IOS_NOTIFICATION_BUDGET_SOFT_LIMIT;
  const toCancel = ranked.slice(0, overflow);
  await Promise.allSettled(
    toCancel.map((notification) =>
      NotificationsModule.cancelScheduledNotificationAsync(String((notification as ScheduledNotification).identifier || '')),
    ),
  );

  const after = await NotificationsModule.getAllScheduledNotificationsAsync();
  return { pending: after.length, cancelled: toCancel.length };
}
