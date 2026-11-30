import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { memo, useCallback, useState } from 'react';

import { Pressable, StyleSheet, View } from 'react-native';

import { HomeComposerRow } from '@/components/home/HomeComposerRow';
import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import {
  persianCenterSubtitleText,
} from '@/constants/persianTextLayout';
import { useHanafiMufti } from '@/hooks/useHanafiMufti';
import { useMadhhab } from '@/hooks/useMadhhab';
import { useI18n } from '@/utils/i18n/useI18n';
import { nonHanafiMuftiTitle } from '@/utils/madhhab';

interface HanafiMuftiWidgetProps {
  onInputFocus?: () => void;
}

function HanafiMuftiWidgetInner({ onInputFocus }: HanafiMuftiWidgetProps) {
  const { isStreaming, error, isConfigured, quotaRemaining, sendMessage, dismissError } = useHanafiMufti();
  const canSend = isConfigured && !isStreaming && quotaRemaining > 0;
  const madhhab = useMadhhab();
  const { t, fontFamily, language, isLatin, isPashto } = useI18n();
  const title = nonHanafiMuftiTitle(madhhab, language) ?? t('home.mufti.title');
  const isEnglish = isLatin;
  const isRtlHome = !isEnglish;
  const isNastaliq = fontFamily === 'NotoNastaliqUrdu';
  const [input, setInput] = useState('');

  const handleSend = useCallback(() => {
    const text = input.trim();
    if (!text || !canSend) return;
    setInput('');
    void sendMessage(text);
    router.push('/mufti-chat' as never);
  }, [canSend, input, sendMessage]);

  const openFullChat = useCallback(() => {
    router.push('/mufti-chat' as never);
  }, []);

  return (
    <RtlView style={[styles.container, isRtlHome && styles.containerPashto]}>
      {isEnglish ? (
        <RtlView style={styles.header}>
          <MaterialIcons name="menu-book" size={18} color="rgba(255,255,255,0.9)" />
          <RtlText
            wrap={false}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[styles.title, styles.headerTitle, styles.titleEnglish]}
          >
            {title}
          </RtlText>
          <Pressable
            onPress={openFullChat}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('home.viewConversation')}
            testID="home-mufti-view-conversation"
            style={styles.headerLink}
          >
            <RtlText wrap={false} numberOfLines={1} style={[styles.viewConversationText, styles.viewConversationTextEnglish]}>
              {t('home.viewConversation')}
            </RtlText>
          </Pressable>
        </RtlView>
      ) : (
        <View style={[styles.header, styles.headerPhysical]}>
          <Pressable
            onPress={openFullChat}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('home.viewConversation')}
            testID="home-mufti-view-conversation"
            style={styles.headerLink}
          >
            <View style={language === 'pashto' ? styles.viewConversationUnderlinePashto : undefined}>
              <RtlText
                wrap={false}
                numberOfLines={1}
                style={[
                  styles.viewConversationText,
                  styles.viewConversationTextPashto,
                  language === 'pashto' && styles.viewConversationTextBorderUnderlined,
                  {
                    lineHeight: isNastaliq ? 28 : 26,
                    includeFontPadding: true,
                  },
                ]}
              >
                {t('home.viewConversation')}
              </RtlText>
            </View>
          </Pressable>
          <View style={styles.headerTitleCluster}>
            <MaterialIcons name="menu-book" size={18} color="rgba(255,255,255,0.9)" />
            <RtlText
              wrap={false}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={[
                styles.title,
                styles.headerTitleRtl,
                {
                  fontSize: isPashto ? Typography.ui.body : Typography.ui.subtitle,
                  lineHeight: isNastaliq ? 34 : 26,
                  includeFontPadding: true,
                },
              ]}
            >
              {title}
            </RtlText>
          </View>
        </View>
      )}

      {error ? (
        <Pressable onPress={dismissError} style={styles.errorBox}>
          <RtlText align="center" style={[styles.errorText, isRtlHome && { fontSize: 12, lineHeight: isNastaliq ? 26 : 18, includeFontPadding: isNastaliq }]}>{error}</RtlText>
        </Pressable>
      ) : null}

      {!isConfigured ? (
        <RtlText align="center" style={[styles.configWarning, isRtlHome && { fontSize: 12, lineHeight: isNastaliq ? 26 : 18, includeFontPadding: isNastaliq }]}>{t('home.mufti.notConfigured')}</RtlText>
      ) : null}

      <HomeComposerRow
        testIDPrefix="home-mufti"
        value={input}
        onChangeText={setInput}
        onSend={handleSend}
        onFocus={onInputFocus}
        placeholder={t('home.mufti.placeholder')}
        placeholderTextColor={
          isEnglish
            ? 'rgba(255,255,255,0.7)'
            : 'rgba(255,255,255,0.65)'
        }
        accessibilityLabel={t('home.mufti.placeholder')}
        sendLabel={t('common.send')}
        maxLength={4000}
        isStreaming={isStreaming}
        isConfigured={canSend}
      />
    </RtlView>
  );
}

export const HanafiMuftiWidget = memo(HanafiMuftiWidgetInner);

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.sm,
    gap: Spacing.xs,
    alignItems: 'center',
    alignSelf: 'stretch',
    width: '100%',
  },
  containerPashto: {
    paddingTop: 0,
    paddingBottom: 2,
    gap: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 6,
  },
  headerPhysical: {
    direction: 'ltr',
  },
  headerTitle: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  headerTitleCluster: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    direction: 'ltr',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 6,
  },
  headerTitleRtl: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: 'Vazirmatn-Bold',
  },
  headerLink: {
    flexShrink: 0,
    paddingVertical: 4,
  },
  title: {
    ...persianCenterSubtitleText,
    fontFamily: 'Vazirmatn-Bold',
    color: '#fff',
  },
  titleEnglish: {
    fontFamily: undefined,
    fontWeight: '700',
    fontSize: Typography.ui.subtitle,
  },
  viewConversationText: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.8)',
    textDecorationLine: 'underline',
  },
  viewConversationTextPashto: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
  },
  viewConversationTextEnglish: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.9)',
  },
  viewConversationTextBorderUnderlined: {
    textDecorationLine: 'none',
    marginBottom: -3,
  },
  // iOS draws no text underline with the Pashto Naskh font, so the line is a border instead.
  viewConversationUnderlinePashto: {
    alignSelf: 'center',
    borderBottomWidth: 0.75,
    borderBottomColor: 'rgba(255,255,255,0.9)',
  },
  errorBox: {
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderRadius: BorderRadius.sm,
    padding: Spacing.xs,
    alignSelf: 'stretch',
  },
  errorText: {
    fontFamily: 'Vazirmatn',
    fontSize: 12,
    color: '#ffd6d6',
    textAlign: 'center',
  },
  configWarning: {
    fontFamily: 'Vazirmatn',
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
  },
});
