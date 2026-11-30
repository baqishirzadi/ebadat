import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { OnboardingChoiceCard } from '@/components/onboarding/OnboardingChoiceCard';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { RtlView } from '@/components/ui/RtlView';
import { Spacing, Typography } from '@/constants/theme';
import { useApp, useLocalizedFontPreferences } from '@/context/AppContext';
import type { AppLanguage } from '@/types/quran';
import { languageChoiceStyle } from '@/utils/i18n/languageChoiceStyle';
import { APP_LANGUAGE_ORDER } from '@/utils/i18n/languages';
import { useI18n } from '@/utils/i18n/useI18n';
import {
  getOnboardingStepIndex,
  getOnboardingTotalSteps,
  setPermissionOnboardingProgress,
} from '@/utils/prayerOnboarding';

/** Each row names itself, so the reader can find their language without a hint. */
const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  dari: 'فارسی (دری)',
  pashto: 'پښتو',
  arabic: 'العربية',
  turkish: 'Türkçe',
  english: 'English',
};

export default function OnboardingLanguageScreen() {
  const { theme, setAppLanguage, state } = useApp();
  const { t } = useI18n();
  const fonts = useLocalizedFontPreferences();
  const [selected, setSelected] = useState<AppLanguage>(state.preferences.appLanguage || 'dari');
  const [totalSteps, setTotalSteps] = useState(4);

  useEffect(() => {
    setPermissionOnboardingProgress('language').catch(() => {});
    getOnboardingTotalSteps()
      .then(setTotalSteps)
      .catch(() => {});
  }, []);

  const handleSelect = (key: AppLanguage) => {
    setSelected(key);
    setAppLanguage(key);
  };

  const handleContinue = () => {
    setAppLanguage(selected);
    router.push('/onboarding/madhhab' as never);
  };

  return (
    <OnboardingShell
      step={getOnboardingStepIndex('language')}
      totalSteps={totalSteps}
      title={t('onboarding.language.title')}
      subtitle={t('onboarding.language.subtitle')}
      primaryLabel={t('onboarding.continue')}
      onPrimary={handleContinue}
      scrollable={false}
      contentAlign="center"
    >
      <RtlView style={styles.list}>
        {APP_LANGUAGE_ORDER.map((key) => {
          const active = selected === key;
          return (
            <OnboardingChoiceCard
              key={key}
              selected={active}
              onPress={() => handleSelect(key)}
              label={
                <Text
                  style={[
                    languageChoiceStyle(key, fonts, { bold: true, fontSize: Typography.ui.body }),
                    { color: active ? theme.tint : theme.text, flexShrink: 1 },
                  ]}
                >
                  {LANGUAGE_LABELS[key]}
                </Text>
              }
            />
          );
        })}
      </RtlView>
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.md,
    width: '100%',
  },
});
