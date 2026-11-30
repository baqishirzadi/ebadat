import { FontAwesome5, MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { RtlText } from '@/components/ui/RtlText';
import { SupporterMarquee } from '@/components/support/SupporterMarquee';
import {
  SupportersAdminModal,
  type SupportersAdminStage,
} from '@/components/support/SupportersAdminModal';
import { BorderRadius, Spacing, Typography, type ThemeColors } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import {
  buildSupportWhatsAppUrl,
  isolateLtrPhone,
  SADAQAH_WHATSAPP_DISPLAY_NUMBER,
  SADAQAH_WHATSAPP_NUMBER,
  SUPPORT_WHATSAPP_LOCAL_DISPLAY,
  SUPPORT_WHATSAPP_NUMBER,
} from '@/constants/support';
import { directionStyle } from '@/utils/i18n/direction';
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
  contactName: string;
  phoneDisplay: string;
  theme: ThemeColors;
  testID: string;
  onPress: () => void;
}

function SupportPathCard({
  icon,
  title,
  body,
  note,
  contactName,
  phoneDisplay,
  theme,
  testID,
  onPress,
}: SupportPathCardProps) {
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={[styles.iconWrap, { backgroundColor: `${theme.tint}16` }]}>
        <MaterialIcons name={icon} size={26} color={theme.tint} />
      </View>
      <RtlText align="center" style={[styles.cardTitle, { color: theme.text }]}>
        {title}
      </RtlText>
      <RtlText align="center" style={[styles.cardBody, { color: theme.textSecondary }]}>
        {body}
      </RtlText>
      {note ? (
        <RtlText align="center" style={[styles.cardNote, { color: theme.textSecondary }]}>
          {note}
        </RtlText>
      ) : null}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${contactName} ${phoneDisplay}`}
        onPress={onPress}
        style={({ pressed }) => [
          styles.cta,
          {
            backgroundColor: pressed ? '#1ebe57' : WHATSAPP_GREEN,
            transform: [{ scale: pressed ? 0.98 : 1 }],
          },
        ]}
      >
        <View style={styles.ctaIconBadge}>
          <FontAwesome5 name="whatsapp" size={20} color={WHATSAPP_GREEN} brand />
        </View>
        <View style={styles.ctaCopy}>
          <RtlText
            wrap={false}
            align="center"
            numberOfLines={1}
            style={[styles.ctaName, { color: WHATSAPP_ON }]}
          >
            {contactName}
          </RtlText>
          <RtlText
            wrap={false}
            align="center"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[styles.ctaPhone, { color: WHATSAPP_ON }]}
          >
            {isolateLtrPhone(phoneDisplay)}
          </RtlText>
        </View>
      </Pressable>
    </View>
  );
}

export default function SupportScreen() {
  const { theme } = useApp();
  const { t, language } = useI18n();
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
    async (messageKey: SupportMessageKey, number: string) => {
      try {
        await Linking.openURL(buildSupportWhatsAppUrl(t(messageKey), number));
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
    <View
      testID="support-screen-ready"
      style={[styles.screen, directionStyle(language), { backgroundColor: theme.background }]}
    >
      <Pressable onLongPress={openAdminPin} delayLongPress={650}>
        <ScreenHeader
          title={t('support.title')}
          icon="volunteer-activism"
          variant="toolbar"
          onBack={goBack}
          testID="support-screen-header"
        />
      </Pressable>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.introCard, { backgroundColor: theme.backgroundSecondary, borderColor: theme.cardBorder }]}>
          <RtlText align="center" style={[styles.intro, { color: theme.text }]}>
            {t('support.intro')}
          </RtlText>
        </View>

        <SupportPathCard
          icon="volunteer-activism"
          title={t('support.app.title')}
          body={t('support.app.body')}
          contactName={t('support.contact.app')}
          phoneDisplay={SUPPORT_WHATSAPP_LOCAL_DISPLAY}
          theme={theme}
          testID="support-app-whatsapp-button"
          onPress={() => void openWhatsApp('support.message.app', SUPPORT_WHATSAPP_NUMBER)}
        />

        <SupportPathCard
          icon="favorite"
          title={t('support.sadaqah.title')}
          body={t('support.sadaqah.body')}
          contactName={t('support.contact.sadaqah')}
          phoneDisplay={SADAQAH_WHATSAPP_DISPLAY_NUMBER}
          theme={theme}
          testID="support-sadaqah-whatsapp-button"
          onPress={() => void openWhatsApp('support.message.sadaqah', SADAQAH_WHATSAPP_NUMBER)}
        />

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
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.sm,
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
    padding: Spacing.md,
    gap: Spacing.sm,
    alignItems: 'center',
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
    lineHeight: 36,
    paddingVertical: 2,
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
    minHeight: 58,
    borderRadius: BorderRadius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.sm,
    gap: Spacing.sm,
    shadowColor: '#0b5c2e',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
  },
  ctaIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: WHATSAPP_ON,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  ctaCopy: {
    flexShrink: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  ctaName: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.caption,
    lineHeight: 18,
  },
  ctaPhone: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
    lineHeight: 22,
    writingDirection: 'ltr',
  },
  supportersSection: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  supportersTitle: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.subtitle,
  },
});
