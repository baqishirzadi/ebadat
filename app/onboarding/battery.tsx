import { router } from 'expo-router';
import React, { useEffect } from 'react';

import { usePrayer } from '@/context/PrayerContext';
import { ensurePushRegistrationOnFirstOpen } from '@/utils/pushRegistry';
import { markFirstOpenAdhanSetupDone } from '@/utils/prayerOnboarding';

/**
 * Legacy route: battery optimization was removed from first-install onboarding.
 * Anyone who lands here (old progress / deep link) completes setup and goes home.
 * Battery settings remain available post-install via Adhan Health.
 */
export default function OnboardingBatteryRedirect() {
  const { requestPrayerSchedule } = usePrayer();

  useEffect(() => {
    (async () => {
      await markFirstOpenAdhanSetupDone();
      requestPrayerSchedule('onboarding-complete').catch(() => {});
      ensurePushRegistrationOnFirstOpen().catch(() => {});
      router.replace('/(tabs)');
    })().catch(() => {
      router.replace('/(tabs)');
    });
  }, [requestPrayerSchedule]);

  return null;
}
