import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import {
  triggerHadithScheduleFromBackground,
  waitForHadithScheduleCallback,
} from '@/utils/hadithScheduleCoordinator';
import {
  triggerPrayerScheduleFromBackground,
  waitForPrayerScheduleCallback,
} from '@/utils/prayerScheduleCoordinator';

export const ADHAN_BACKGROUND_TASK = 'ebadat-adhan-schedule-refresh';

TaskManager.defineTask(ADHAN_BACKGROUND_TASK, async () => {
  try {
    const prayerReady = await waitForPrayerScheduleCallback();
    const hadithReady = await waitForHadithScheduleCallback();
    if (!prayerReady) {
      await triggerPrayerScheduleFromBackground('ios-background-task');
      return BackgroundTask.BackgroundTaskResult.Failed;
    }

    const prayerHandled = await triggerPrayerScheduleFromBackground('ios-background-task');
    const hadithHandled = hadithReady
      ? await triggerHadithScheduleFromBackground('ios-background-task')
      : false;

    if (!prayerHandled || !hadithHandled) {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    if (__DEV__) {
      console.warn('[BackgroundRefresh] Task failed:', error);
    }
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

let registrationAttempted = false;

export async function registerAdhanBackgroundRefresh(): Promise<void> {
  if (Platform.OS !== 'ios' || registrationAttempted) return;
  registrationAttempted = true;

  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status === BackgroundTask.BackgroundTaskStatus.Restricted) {
      if (__DEV__) {
        console.log('[BackgroundRefresh] Background tasks restricted on this device');
      }
      return;
    }

    await BackgroundTask.registerTaskAsync(ADHAN_BACKGROUND_TASK, {
      minimumInterval: 60 * 12,
    });

    if (__DEV__) {
      console.log('[BackgroundRefresh] Registered iOS background schedule refresh task');
    }
  } catch (error) {
    if (__DEV__) {
      console.warn('[BackgroundRefresh] Registration failed:', error);
    }
  }
}
