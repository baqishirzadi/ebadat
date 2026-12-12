import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { registerPushToken, syncUserPushMetadata } from '@/utils/duaService';
import * as duaStorage from '@/utils/duaStorage';
import { isAppLanguage } from '@/utils/i18n/languages';

const STORAGE_KEYS = {
  PROMPT_SHOWN: '@ebadat/push_prompt_shown',
  // v4 re-registers so app_language is written into user_metadata.
  TOKEN_HASH: '@ebadat/push_token_hash_v4',
  LEGACY_PROMPT_SHOWN: '@ebadat/articles_push_prompt_shown',
  PREFERENCES: '@ebadat/preferences',
};

async function readAppLanguage(): Promise<string | undefined> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.PREFERENCES);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { appLanguage?: unknown };
    return isAppLanguage(parsed.appLanguage) ? parsed.appLanguage : undefined;
  } catch {
    return undefined;
  }
}

let registrationInFlight: Promise<void> | null = null;

function isExpoGo(): boolean {
  try {
    return (
      Constants.appOwnership === 'expo' ||
      Constants.executionEnvironment === Constants.ExecutionEnvironment?.StoreClient
    );
  } catch {
    return false;
  }
}

function hashToken(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 33) ^ value.charCodeAt(i);
  }
  return (hash >>> 0).toString(16);
}

function getProjectId(): string {
  return (
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
    Constants.expoConfig?.extra?.eas?.projectId ||
    (Constants as any).manifest?.extra?.eas?.projectId ||
    ''
  );
}

async function readPromptShown(): Promise<boolean> {
  const next = await AsyncStorage.getItem(STORAGE_KEYS.PROMPT_SHOWN);
  if (next === '1') return true;

  const legacy = await AsyncStorage.getItem(STORAGE_KEYS.LEGACY_PROMPT_SHOWN);
  if (legacy === '1') {
    await AsyncStorage.setItem(STORAGE_KEYS.PROMPT_SHOWN, '1');
    return true;
  }

  return false;
}

async function writePromptShown(): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.PROMPT_SHOWN, '1');
  await AsyncStorage.setItem(STORAGE_KEYS.LEGACY_PROMPT_SHOWN, '1');
}

async function readTokenHash(): Promise<string | null> {
  return AsyncStorage.getItem(STORAGE_KEYS.TOKEN_HASH);
}

async function writeTokenHash(value: string): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.TOKEN_HASH, value);
}

async function registerTokenIfChanged(projectId: string): Promise<void> {
  let token;
  try {
    token = await Notifications.getExpoPushTokenAsync({ projectId });
  } catch (error) {
    if (__DEV__) {
      console.warn('[PushRegistry] getExpoPushTokenAsync failed:', error);
    }
    return;
  }
  const tokenHash = hashToken(token.data);
  const previousHash = await readTokenHash();

  if (previousHash === tokenHash) {
    return;
  }

  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  const clientToken = await duaStorage.getOrCreateUserId();
  const appLanguage = await readAppLanguage();

  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync('dua-replies', {
        name: 'Dua replies',
        importance: Notifications.AndroidImportance.MAX,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
        enableVibrate: true,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      });
    } catch (error) {
      if (__DEV__) {
        console.warn('[PushRegistry] dua-replies channel failed:', error);
      }
    }
  }

  // Admin broadcast/article/hadith senders read user_metadata. Keep that in
  // sync even if the legacy dua-requests register_push path fails.
  let metadataSynced = false;
  try {
    await syncUserPushMetadata(clientToken, token.data, true, appLanguage);
    metadataSynced = true;
  } catch (error) {
    if (__DEV__) {
      console.warn('[PushRegistry] syncUserPushMetadata failed:', error);
    }
  }

  try {
    await registerPushToken(clientToken, token.data, Platform.OS, appLanguage);
  } catch (error) {
    if (__DEV__) {
      console.warn('[PushRegistry] registerPushToken failed:', error);
    }
    // Metadata sync alone is enough for manual admin pushes.
    if (!metadataSynced) {
      throw error;
    }
  }

  await duaStorage.saveDeviceToken(token.data);
  await writeTokenHash(tokenHash);
}

async function runPushRegistration(): Promise<void> {
  if (Platform.OS === 'web') return;
  if (isExpoGo()) return;
  if (!Device.isDevice) {
    if (__DEV__) {
      console.log('[PushRegistry] Simulator detected; skipping Expo push token registration.');
    }
    return;
  }

  const projectId = getProjectId();
  if (!projectId) {
    if (__DEV__) {
      console.warn('[PushRegistry] Missing EAS projectId; skipping token registration.');
    }
    return;
  }

  const permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') {
    return;
  }

  await registerTokenIfChanged(projectId);
}

export async function ensurePushRegistrationOnFirstOpen(): Promise<void> {
  if (registrationInFlight) {
    return registrationInFlight;
  }

  registrationInFlight = runPushRegistration()
    .catch((error) => {
      if (__DEV__) {
        console.warn('[PushRegistry] Registration failed:', error);
      }
    })
    .finally(() => {
      registrationInFlight = null;
    });

  return registrationInFlight;
}
