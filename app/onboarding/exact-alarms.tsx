import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { usePermissionStepResume } from '@/hooks/usePermissionStepResume';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { OnboardingStatusBlock } from '@/components/onboarding/OnboardingStatusBlock';
import { useApp } from '@/context/AppContext';
import { usePrayer } from '@/context/PrayerContext';
import { checkCanScheduleExactAlarms, openExactAlarmSettings } from '@/utils/adhanHealth';
import { adhanPermissionLocale, tAdhanPermission } from '@/utils/i18n/adhanPermissions';
import { useI18n } from '@/utils/i18n/useI18n';
import { ensurePushRegistrationOnFirstOpen } from '@/utils/pushRegistry';
import {
  getOnboardingStepIndex,
  getOnboardingTotalSteps,
  markFirstOpenAdhanSetupDone,
  setPermissionOnboardingProgress,
} from '@/utils/prayerOnboarding';

export default function OnboardingExactAlarmsScreen() {
  const { state: appState } = useApp();
  const locale = adhanPermissionLocale(appState.preferences.appLanguage);
  const { t } = useI18n();
  const { requestPrayerSchedule } = usePrayer();
  const [totalSteps, setTotalSteps] = useState(4);
  const [busy, setBusy] = useState(false);
  const [shouldRender, setShouldRender] = useState(false);
  const { status: granted, refresh } = usePermissionStepResume(checkCanScheduleExactAlarms, false);

  useEffect(() => {
    if (Platform.OS !== 'android' || Number(Platform.Version) < 31) {
      // No exact-alarm gate on older Android / non-Android — finish setup.
      (async () => {
        await markFirstOpenAdhanSetupDone();
        ensurePushRegistrationOnFirstOpen().catch(() => {});
        router.replace('/(tabs)');
      })().catch(() => {
        router.replace('/(tabs)');
      });
      return;
    }
    setShouldRender(true);
    getOnboardingTotalSteps()
      .then(setTotalSteps)
      .catch(() => {});
    setPermissionOnboardingProgress('exact-alarms').catch(() => {});
  }, []);

  const goNext = useCallback(async () => {
    await markFirstOpenAdhanSetupDone();
    requestPrayerSchedule('onboarding-complete').catch(() => {});
    ensurePushRegistrationOnFirstOpen().catch(() => {});
    router.replace('/(tabs)');
  }, [requestPrayerSchedule]);

  const handleEnable = async () => {
    setBusy(true);
    try {
      await openExactAlarmSettings();
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  if (!shouldRender) {
    return null;
  }

  return (
    <OnboardingShell
      testID="android-onboarding-exact-alarms"
      step={getOnboardingStepIndex('exact-alarms')}
      totalSteps={totalSteps}
      title={tAdhanPermission('adhanPermissions.exactAlarm.title', locale)}
      subtitle={tAdhanPermission('adhanPermissions.exactAlarm.body', locale)}
      primaryLabel={
        granted
          ? tAdhanPermission('adhanPermissions.continue', locale)
          : busy
            ? '...'
            : tAdhanPermission('adhanPermissions.exactAlarm.button', locale)
      }
      onPrimary={granted ? goNext : handleEnable}
      primaryDisabled={busy}
      secondaryLabel={granted ? undefined : tAdhanPermission('adhanPermissions.exactAlarm.skip', locale)}
      onSecondary={granted ? undefined : goNext}
      secondaryMuted
      showBack
      contentAlign="center"
    >
      <OnboardingStatusBlock
        icon="alarm"
        tone={granted ? 'tint' : 'warning'}
        status={
          granted
            ? tAdhanPermission('adhanPermissions.exactAlarm.granted', locale)
            : tAdhanPermission('adhanPermissions.exactAlarm.denied', locale)
        }
        statusTone={granted ? 'tint' : 'warning'}
        hint={granted ? undefined : t('onboarding.exactAlarm.returnHint')}
      />
    </OnboardingShell>
  );
}
