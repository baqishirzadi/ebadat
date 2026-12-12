/**
 * Dua Request Notifications
 * Handles push notifications for request responses using Supabase
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';
import * as Device from 'expo-device';
import type { DuaRequest } from '@/types/dua';
import * as duaStorage from './duaStorage';
import { registerPushToken, syncUserPushMetadata } from './duaService';
import { isAppLanguage } from '@/utils/i18n/languages';

let Notifications: typeof import('expo-notifications') | null = null;

const DUA_REPLIES_CHANNEL = 'dua-replies';
const DEFAULT_ENSURE_TIMEOUT_MS = 10_000;
const LOCAL_NOTIFIED_KEY = '@ebadat/dua_reply_local_notified_v1';

const DEFAULT_REPLY_COPY = {
  title: 'پاسخ به درخواست شما',
  body: 'پاسخ به درخواست شما آماده است. برای مشاهده پاسخ، اینجا را بزنید.',
};

export type DuaPushEnsureResult =
  | { ok: true; token: string }
  | { ok: false; reason: 'web' | 'expo_go' | 'simulator' | 'no_project' | 'permission' | 'token' | 'timeout' | 'error'; message?: string };

const isExpoGo = (): boolean => {
  try {
    return (
      Constants.appOwnership === 'expo' ||
      Constants.executionEnvironment === Constants.ExecutionEnvironment?.StoreClient
    );
  } catch {
    return false;
  }
};

function getProjectId(): string {
  return (
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
    Constants.expoConfig?.extra?.eas?.projectId ||
    (Constants as any).manifest?.extra?.eas?.projectId ||
    ''
  );
}

async function loadNotifications(): Promise<typeof import('expo-notifications') | null> {
  if (Notifications) return Notifications;
  try {
    Notifications = await import('expo-notifications');
    return Notifications;
  } catch (error) {
    console.error('Failed to load expo-notifications:', error);
    return null;
  }
}

async function readAppLanguage(): Promise<string | undefined> {
  try {
    const raw = await AsyncStorage.getItem('@ebadat/preferences');
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { appLanguage?: unknown };
    return isAppLanguage(parsed.appLanguage) ? parsed.appLanguage : undefined;
  } catch {
    return undefined;
  }
}

/** Create/update the Android channel so reply pushes heads-up like adhan. */
export async function ensureDuaRepliesChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const mod = await loadNotifications();
  if (!mod) return;
  try {
    await mod.setNotificationChannelAsync(DUA_REPLIES_CHANNEL, {
      name: 'Dua replies',
      importance: mod.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
      enableVibrate: true,
      lockscreenVisibility: mod.AndroidNotificationVisibility.PUBLIC,
    });
  } catch (error) {
    console.warn('[DuaNotifications] dua-replies channel failed:', error);
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('DUA_PUSH_ENSURE_TIMEOUT')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Register device token for dua reply notifications.
 * Optionally prompts once when permission is not yet granted.
 */
export async function registerDeviceToken(
  clientToken: string,
  options?: { promptForPermission?: boolean },
): Promise<DuaPushEnsureResult> {
  if (Platform.OS === 'web') {
    return { ok: false, reason: 'web' };
  }

  if (isExpoGo()) {
    console.log('Skipping notification registration: Expo Go detected (no remote push)');
    return { ok: false, reason: 'expo_go' };
  }

  if (!Device.isDevice) {
    console.log('Skipping notification registration: simulator detected (remote push requires a real device)');
    return { ok: false, reason: 'simulator' };
  }

  const mod = await loadNotifications();
  if (!mod) {
    return { ok: false, reason: 'error', message: 'expo-notifications unavailable' };
  }

  try {
    let permission = await mod.getPermissionsAsync();
    if (permission.status !== 'granted' && options?.promptForPermission) {
      permission = await mod.requestPermissionsAsync();
    }
    if (permission.status !== 'granted') {
      console.log('Notification permission not granted; skipping device token registration');
      return { ok: false, reason: 'permission' };
    }

    const projectId = getProjectId();
    if (!projectId || projectId === 'your-project-id') {
      console.log('Skipping notification registration: Invalid or missing projectId');
      return { ok: false, reason: 'no_project' };
    }

    // Always ensure the high-priority channel, even when the token is unchanged.
    await ensureDuaRepliesChannel();

    let token;
    try {
      token = await mod.getExpoPushTokenAsync({ projectId });
    } catch (pushTokenError: any) {
      const errorMsg = pushTokenError?.message || String(pushTokenError);
      console.log('Skipping notification registration: push token unavailable', errorMsg);
      return { ok: false, reason: 'token', message: errorMsg };
    }

    const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null;
    if (!platform) return { ok: false, reason: 'error', message: 'unsupported platform' };

    const appLanguage = await readAppLanguage();
    const previous = await duaStorage.getDeviceToken();

    // Keep user_metadata in sync for admin senders (same as pushRegistry).
    let metadataSynced = false;
    try {
      await syncUserPushMetadata(clientToken, token.data, true, appLanguage);
      metadataSynced = true;
    } catch (error) {
      console.warn('[DuaNotifications] syncUserPushMetadata failed:', error);
    }

    try {
      if (previous !== token.data || !metadataSynced) {
        await registerPushToken(clientToken, token.data, platform, appLanguage);
      }
    } catch (error) {
      console.warn('[DuaNotifications] registerPushToken failed:', error);
      if (!metadataSynced) {
        return {
          ok: false,
          reason: 'error',
          message: error instanceof Error ? error.message : String(error),
        };
      }
    }

    await duaStorage.saveDeviceToken(token.data);
    return { ok: true, token: token.data };
  } catch (error: any) {
    console.error('Failed to register device token:', error);
    return {
      ok: false,
      reason: 'error',
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Ensure push registration without blocking dua create forever.
 * Caps FCM hangs with a timeout (default 10s).
 */
export async function ensureDuaPushRegistration(
  clientToken: string,
  options?: { promptForPermission?: boolean; timeoutMs?: number },
): Promise<DuaPushEnsureResult> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_ENSURE_TIMEOUT_MS;
  try {
    return await withTimeout(
      registerDeviceToken(clientToken, {
        promptForPermission: options?.promptForPermission,
      }),
      timeoutMs,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === 'DUA_PUSH_ENSURE_TIMEOUT') {
      console.warn('[DuaNotifications] ensure timed out');
      return { ok: false, reason: 'timeout' };
    }
    return { ok: false, reason: 'error', message };
  }
}

export async function openSystemNotificationSettings(): Promise<void> {
  try {
    await Linking.openSettings();
  } catch (error) {
    console.warn('[DuaNotifications] openSettings failed:', error);
  }
}

async function readLocalNotifiedIds(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(LOCAL_NOTIFIED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

async function writeLocalNotifiedIds(ids: Set<string>): Promise<void> {
  const trimmed = Array.from(ids).slice(-200);
  await AsyncStorage.setItem(LOCAL_NOTIFIED_KEY, JSON.stringify(trimmed));
}

/**
 * Heads-up local notification (same channel as remote push) so replies are
 * noticeable like prayer alerts even when Expo/FCM token registration fails.
 */
export async function presentDuaReplyLocalNotification(
  requestId: string,
  copy: { title: string; body: string } = DEFAULT_REPLY_COPY,
): Promise<void> {
  if (Platform.OS === 'web' || isExpoGo()) return;
  const mod = await loadNotifications();
  if (!mod) return;

  await ensureDuaRepliesChannel();
  await mod.scheduleNotificationAsync({
    content: {
      title: copy.title,
      body: copy.body,
      sound: 'default',
      priority: mod.AndroidNotificationPriority.MAX,
      data: {
        type: 'dua_reply',
        id: String(requestId),
        requestId: String(requestId),
        playSound: true,
      },
      ...(Platform.OS === 'android' ? { channelId: DUA_REPLIES_CHANNEL } : null),
    },
    trigger: null,
  });
}

/**
 * When sync/refresh finds newly answered requests the user has not seen,
 * fire a local MAX-importance notification (adhan-like salience).
 */
export async function notifyUnseenDuaReplies(
  requests: DuaRequest[],
  seenIds: Set<string>,
  copy: { title: string; body: string } = DEFAULT_REPLY_COPY,
): Promise<void> {
  const answered = requests.filter(
    (request) => request.status === 'answered' && !!request.response && !seenIds.has(request.id),
  );
  if (answered.length === 0) return;

  const notified = await readLocalNotifiedIds();
  let changed = false;
  for (const request of answered) {
    if (notified.has(request.id)) continue;
    try {
      await presentDuaReplyLocalNotification(request.id, copy);
      notified.add(request.id);
      changed = true;
    } catch (error) {
      console.warn('[DuaNotifications] local reply notify failed:', error);
    }
  }
  if (changed) await writeLocalNotifiedIds(notified);
}

/**
 * Setup notification listener for response notifications
 */
export async function setupNotificationListener(
  onNotificationReceived: (requestId: string) => void
): Promise<() => void> {
  if (Platform.OS === 'web') {
    return () => {};
  }

  if (isExpoGo()) {
    console.log('Skipping notification listeners: Expo Go detected (no remote push)');
    return () => {};
  }

  const mod = await loadNotifications();
  if (!mod) {
    return () => {};
  }

  await ensureDuaRepliesChannel();

  const openDuaRequest = async (requestId: string) => {
    onNotificationReceived(String(requestId));
    try {
      const { router } = await import('expo-router');
      router.push(`/dua-request/${requestId}` as never);
    } catch (navError) {
      console.warn('Failed to deep-link dua notification:', navError);
    }
  };

  const getReplyRequestId = (data: Record<string, unknown> | undefined): string | null => {
    if (data?.type === 'dua_reply' && data.id) return String(data.id);
    if (data?.type === 'dua_response' && data.requestId) return String(data.requestId);
    return null;
  };

  const receivedSubscription = mod.addNotificationReceivedListener((notification) => {
    const requestId = getReplyRequestId(notification.request.content.data || undefined);
    if (requestId) void openDuaRequest(requestId);
  });

  const responseSubscription = mod.addNotificationResponseReceivedListener((response) => {
    const requestId = getReplyRequestId(response.notification.request.content.data || undefined);
    if (requestId) void openDuaRequest(requestId);
  });

  try {
    const last = await mod.getLastNotificationResponseAsync();
    const data = last?.notification?.request?.content?.data;
    const requestId = getReplyRequestId(data || undefined);
    if (requestId) void openDuaRequest(requestId);
  } catch {
    // ignore
  }

  return () => {
    receivedSubscription.remove();
    responseSubscription.remove();
  };
}
