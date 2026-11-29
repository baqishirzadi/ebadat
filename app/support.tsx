import { FontAwesome5, MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { SupporterMarquee } from '@/components/support/SupporterMarquee';
import {
  SupportersAdminModal,
  type SupportersAdminStage,
} from '@/components/support/SupportersAdminModal';
import { BorderRadius, Spacing, Typography, type ThemeColors } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { buildSupportWhatsAppUrl, SUPPORT_WHATSAPP_DISPLAY_NUMBER } from '@/constants/support';
import { useI18n } from '@/utils/i18n/useI18n';
import { loadAppSupporters, type AppSupporter } from '@/utils/appSupporters';

const WHATSAPP_GREEN = '#25D366';
const WHATSAPP_ON = '#ffffff';

type SupportMessageKey = 'support.message.app' | 'support.message.sadaqah';

interface SupportPathCardProps {
  icon: 'volunteer-activism' | 'favorite';
  title: string;
  body: string;
  note?: string;
  buttonLabel: string;
  theme: ThemeColors;
  testID: string;
  onPress: () => void;
}

function SupportPathCard({ icon, title, body, note, buttonLabel, theme, testID, onPress }: SupportPathCardProps) {
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={[styles.iconWrap, { backgroundColor: `${theme.tint}16` }]}>
        <MaterialIcons name={icon} size={26} color={theme.tint} />
      </View>
      <RtlText style={[styles.cardTitle, { color: theme.text }]}>
        {title}
      </RtlText>
      <RtlText style={[styles.cardBody, { color: theme.textSecondary }]}>
        {body}
      </RtlText>
      {note ? (
        <RtlText style={[styles.cardNote, { color: theme.textSecondary }]}>
          {note}
        </RtlText>
      ) : null}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={buttonLabel}
        onPress={onPress}
        style={({ pressed }) => [
          styles.cta,
          { backgroundColor: WHATSAPP_GREEN, opacity: pressed ? 0.84 : 1 },
        ]}
      >
        <RtlView style={styles.ctaContents}>
          <FontAwesome5 name="whatsapp" size={20} color={WHATSAPP_ON} brand />
          <RtlText wrap={false} align="center" style={[styles.ctaText, { color: WHATSAPP_ON }]}>
            {buttonLabel}
          </RtlText>
        </RtlView>
      </Pressable>
    </View>
  );
}

export default function SupportScreen() {
  const { theme } = useApp();
  const { t } = useI18n();
  const router = useRouter();
  const [supporters, setSupporters] = useState<AppSupporter[]>([]);
  const [adminStage, setAdminStage] = useState<SupportersAdminStage>('closed');

  const reloadSupporters = useCallback(async () => {
    try {
      const items = await loadAppSupporters();
      setSupporters(items);
    } catch (error) {
      if (__DEV__) console.warn('[Support] Could not load supporter names', error);
      setSupporters([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      loadAppSupporters()
        .then((items) => {
          if (active) setSupporters(items);
        })
        .catch((error) => {
          if (__DEV__) console.warn('[Support] Could not load supporter names', error);
          if (active) setSupporters([]);
        });

      return () => {
        active = false;
      };
    }, []),
  );

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as never);
    }
  }, [router]);

  const openWhatsApp = useCallback(
    async (messageKey: SupportMessageKey) => {
      try {
        await Linking.openURL(buildSupportWhatsAppUrl(t(messageKey)));
      } catch {
        Alert.alert(t('support.whatsapp.errorTitle'), t('support.whatsapp.errorBody'));
      }
    },
    [t],
  );

  const openAdminPin = useCallback(() => {
    setAdminStage('pin');
  }, []);

  return (
    <View testID="support-screen-ready" style={[styles.screen, { backgroundColor: theme.background }]}>
      <Pressable onLongPress={openAdminPin} delayLongPress={650}>
        <ScreenHeader
          title={t('support.title')}
          icon="volunteer-activism"
          onBack={goBack}
          testID="support-screen-header"
        />
      </Pressable>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.introCard, { backgroundColor: theme.backgroundSecondary, borderColor: theme.cardBorder }]}>
          <RtlText style={[styles.intro, { color: theme.text }]}>
            {t('support.intro')}
          </RtlText>
        </View>

        <SupportPathCard
          icon="volunteer-activism"
          title={t('support.app.title')}
          body={t('support.app.body')}
          note={t('support.app.consentNote')}
          buttonLabel={t('support.app.cta')}
          theme={theme}
          testID="support-app-whatsapp-button"
          onPress={() => void openWhatsApp('support.message.app')}
        />

        <SupportPathCard
          icon="favorite"
          title={t('support.sadaqah.title')}
          body={t('support.sadaqah.body')}
          buttonLabel={t('support.sadaqah.cta')}
          theme={theme}
          testID="support-sadaqah-whatsapp-button"
          onPress={() => void openWhatsApp('support.message.sadaqah')}
        />

        <RtlView style={[styles.contact, { backgroundColor: theme.backgroundSecondary }]}>
          <FontAwesome5 name="whatsapp" size={16} color={WHATSAPP_GREEN} brand />
          <RtlText align="center" style={[styles.contactText, { color: theme.textSecondary }]}>
            {t('support.contact', { phone: SUPPORT_WHATSAPP_DISPLAY_NUMBER })}
          </RtlText>
        </RtlView>

        {supporters.length > 0 ? (
          <View style={styles.supportersSection}>
            <RtlText align="center" style={[styles.supportersTitle, { color: theme.text }]}>
              {t('support.supporters.title')}
            </RtlText>
            <SupporterMarquee
              supporters={supporters}
              title={t('support.supporters.title')}
              theme={theme}
              testID="supporter-marquee"
            />
          </View>
        ) : null}
      </ScrollView>

      <SupportersAdminModal
        stage={adminStage}
        supporters={supporters}
        theme={theme}
        onClose={() => setAdminStage('closed')}
        onUnlock={() => setAdminStage('manage')}
        onSupportersChanged={reloadSupporters}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxl,
    gap: Spacing.md,
  },
  introCard: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
  },
  intro: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
    lineHeight: 28,
  },
  card: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  iconWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: Spacing.xs,
  },
  cardTitle: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.heading,
    lineHeight: 28,
  },
  cardBody: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
    lineHeight: 26,
  },
  cardNote: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    lineHeight: 20,
  },
  cta: {
    width: '100%',
    minHeight: 50,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.sm,
  },
  ctaContents: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  ctaText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
    lineHeight: 22,
  },
  contact: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.xs,
  },
  contactText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.caption,
  },
  supportersSection: {
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  supportersTitle: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.subtitle,
  },
});
