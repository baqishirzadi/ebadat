/**
 * Dua Request Notifications
 * Handles push notifications for request responses using Supabase
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as duaStorage from './duaStorage';
import { registerPushToken } from './duaService';
import { isAppLanguage } from '@/utils/i18n/languages';

// Conditional import - only load on native platforms, not in Expo Go
// We also need to completely skip ALL notification logic in Expo Go (SDK 53+),
// because remote push is not supported there and calling expo-notifications APIs
// like getExpoPushTokenAsync will crash the app.
let Notifications: typeof import('expo-notifications') | null = null;

// Runtime detection for Expo Go using appOwnership and executionEnvironment.
// This is synchronous so we can guard all notification calls at runtime.
const isExpoGo = (): boolean => {
  try {
    const Constants = require('expo-constants').default;
    return (
      Constants.appOwnership === 'expo' ||
      Constants.executionEnvironment === Constants.ExecutionEnvironment?.StoreClient
    );
  } catch {
    return false;
  }
};

/**
 * Register device token for notifications
 */
export async function registerDeviceToken(clientToken: string): Promise<void> {
  if (Platform.OS === 'web') {
    return; // Notifications not supported on web
  }

  // Skip ALL registration logic in Expo Go – remote push is not supported there
  if (isExpoGo()) {
    console.log('Skipping notification registration: Expo Go detected (no remote push)');
    return;
  }

  if (!Device.isDevice) {
    console.log('Skipping notification registration: simulator detected (remote push requires a real device)');
    return;
  }

  // Load Notifications module if not already loaded
  if (!Notifications) {
    try {
      Notifications = await import('expo-notifications');
    } catch (error) {
      console.error('Failed to load expo-notifications:', error);
      return;
    }
  }

  if (!Notifications) {
    return;
  }

  try {
    // Never prompt from background registration; only proceed when already granted.
    const current = await Notifications.getPermissionsAsync();
    if (current.status !== 'granted') {
      console.log('Notification permission not granted; skipping device token registration');
      return;
    }

    // Get projectId from Constants or environment variable
    let projectId: string | undefined;
    try {
      const Constants = await import('expo-constants');
      projectId = Constants.default.expoConfig?.extra?.eas?.projectId;
    } catch (error) {
      // Silently handle Constants import errors
    }

    if (!projectId) {
      // Try to get from Supabase URL (extract project ref)
      const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
      if (supabaseUrl) {
        // Supabase URL format: https://<project-ref>.supabase.co
        const match = supabaseUrl.match(/https:\/\/([^.]+)\.supabase\.co/);
        if (match) {
          // Use Supabase project ref as fallback (though Expo Push needs EAS projectId)
          console.log('Using Supabase project ref, but Expo Push requires EAS projectId');
        }
      }
    }

    if (!projectId || projectId === 'your-project-id') {
      console.log('Skipping notification registration: Invalid or missing projectId');
      return;
    }

    // getExpoPushTokenAsync can crash/throw when permission or push setup is incomplete.
    // Never rethrow — deny/skip must leave the app running.
    let token;
    try {
      token = await Notifications.getExpoPushTokenAsync({
        projectId,
      });
    } catch (pushTokenError: any) {
      const errorMsg = pushTokenError?.message || String(pushTokenError);
      console.log('Skipping notification registration: push token unavailable', errorMsg);
      return;
    }

    const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null;
    if (!platform) return;

    if (platform === 'android' && Notifications) {
      try {
        await Notifications.setNotificationChannelAsync('dua-replies', {
          name: 'Dua replies',
          importance: Notifications.AndroidImportance.HIGH,
          sound: 'default',
          vibrationPattern: [0, 250, 250, 250],
        });
      } catch {
        // Channel setup is best-effort.
      }
    }

    let appLanguage: string | undefined;
    try {
      const raw = await AsyncStorage.getItem('@ebadat/preferences');
      if (raw) {
        const parsed = JSON.parse(raw) as { appLanguage?: unknown };
        if (isAppLanguage(parsed.appLanguage)) appLanguage = parsed.appLanguage;
      }
    } catch {
      // Language is optional for push registration.
    }

    if ((await duaStorage.getDeviceToken()) === token.data) return;
    await registerPushToken(clientToken, token.data, platform, appLanguage);
    await duaStorage.saveDeviceToken(token.data);
  } catch (error: any) {
    console.error('Failed to register device token:', error);
  }
}

/**
 * Setup notification listener for response notifications
 */
export async function setupNotificationListener(
  onNotificationReceived: (requestId: string) => void
): Promise<() => void> {
  if (Platform.OS === 'web') {
    return () => {}; // Notifications not supported on web
  }

  // Skip listener registration entirely in Expo Go to avoid SDK 53 crashes
  if (isExpoGo()) {
    console.log('Skipping notification listeners: Expo Go detected (no remote push)');
    return () => {};
  }

  // Load Notifications module if not already loaded
  if (!Notifications) {
    try {
      Notifications = await import('expo-notifications');
    } catch (error) {
      console.error('Failed to load expo-notifications:', error);
      return () => {};
    }
  }

  if (!Notifications) {
    return () => {};
  }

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
    // Keep compatibility with already delivered notifications during rollout.
    if (data?.type === 'dua_response' && data.requestId) return String(data.requestId);
    return null;
  };

  // Listen for notification received (foreground)
  const receivedSubscription = Notifications.addNotificationReceivedListener((notification) => {
    const requestId = getReplyRequestId(notification.request.content.data || undefined);
    if (requestId) void openDuaRequest(requestId);
  });

  // Listen for notification response (user tapped)
  const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const requestId = getReplyRequestId(response.notification.request.content.data || undefined);
    if (requestId) void openDuaRequest(requestId);
  });

  // Cold start: app opened from a dua notification
  try {
    const last = await Notifications.getLastNotificationResponseAsync();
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
