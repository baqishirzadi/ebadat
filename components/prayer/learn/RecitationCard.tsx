/**
 * Arabic + translation for prayer dhikr. Long texts render as memorize chunks.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';

import { LocalizedText } from '@/components/ui/LocalizedText';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import type { MemorizeChunk } from '@/data/prayerMemorize';
import { getPashtoFontFamily, getQuranFontFamily } from '@/hooks/useFonts';
import type { AppLanguage } from '@/types/quran';
import { resolveContent } from '@/utils/i18n/content';
import { APP_LANGUAGES } from '@/utils/i18n/languages';
import { useI18n } from '@/utils/i18n/useI18n';

interface RecitationCardProps {
  arabic?: string;
  source?: object | null;
  translationField?: string;
  instructionField?: string;
  chunks?: MemorizeChunk[] | null;
  note?: string | null;
  /** Slightly larger Arabic for memorize mode (~26). */
  memorizeScale?: boolean;
}

function translationForChunk(chunk: MemorizeChunk, language: AppLanguage): string | null {
  if (language === 'arabic') return null;
  return chunk.translation[language] ?? chunk.translation.dari ?? null;
}

export function RecitationCard({
  arabic,
  source,
  translationField = 'translation',
  instructionField = 'instruction',
  chunks,
  note,
  memorizeScale = false,
}: RecitationCardProps) {
  const { theme, state } = useApp();
  const { language } = useI18n();
  const pashtoFontFamily = getPashtoFontFamily(state.preferences.pashtoFont);
  const arabicSize = memorizeScale ? 26 : 22;
  // IndoPak glyphs with tashkeel need ~1.8× line height or the top of أشهد clips.
  const arabicLine = memorizeScale ? 48 : 40;

  const translation =
    language === 'arabic' ? null : resolveContent(source, translationField, language);
  const instruction = resolveContent(source, instructionField, language);

  const fontFor = (textLanguage: AppLanguage) =>
    textLanguage === 'pashto' ? { fontFamily: pashtoFontFamily, lineHeight: 28 } : null;

  const cardStyle = [
    styles.card,
    { backgroundColor: theme.card, borderColor: theme.cardBorder },
  ];

  if (chunks && chunks.length > 0) {
    return (
      <View style={styles.stack}>
        {note ? (
          <LocalizedText style={[styles.note, { color: theme.textSecondary }]}>{note}</LocalizedText>
        ) : null}
        {chunks.map((item, index) => {
          const meaning = translationForChunk(item, language);
          return (
            <View key={index} style={cardStyle}>
              <LocalizedText
                preserveFontFamily
                style={[
                  styles.arabic,
                  {
                    color: theme.arabicText,
                    fontFamily: getQuranFontFamily('indopak'),
                    fontSize: arabicSize,
                    lineHeight: arabicLine,
                  },
                ]}
              >
                {item.arabic}
              </LocalizedText>
              {meaning ? (
                <LocalizedText
                  style={[
                    styles.translation,
                    { color: theme.textSecondary },
                    fontFor(language === 'pashto' ? 'pashto' : language),
                  ]}
                >
                  {meaning}
                </LocalizedText>
              ) : null}
            </View>
          );
        })}
      </View>
    );
  }

  if (!arabic && !instruction) return null;

  return (
    <View style={styles.stack}>
      {note ? (
        <LocalizedText style={[styles.note, { color: theme.textSecondary }]}>{note}</LocalizedText>
      ) : null}
      <View style={cardStyle}>
        {arabic ? (
          <LocalizedText
            preserveFontFamily
            style={[
              styles.arabic,
              {
                color: theme.arabicText,
                fontFamily: getQuranFontFamily('indopak'),
                fontSize: arabicSize,
                lineHeight: arabicLine,
              },
            ]}
          >
            {arabic}
          </LocalizedText>
        ) : null}

        {translation ? (
          <View style={styles.translationBlock}>
            {translation.language !== language ? (
              <LocalizedText style={[styles.langHint, { color: theme.accent }]}>
                {APP_LANGUAGES[translation.language].nativeLabel}
              </LocalizedText>
            ) : null}
            <LocalizedText
              style={[
                styles.translation,
                { color: theme.textSecondary },
                fontFor(translation.language),
              ]}
            >
              {translation.text}
            </LocalizedText>
          </View>
        ) : null}

        {instruction ? (
          <LocalizedText
            style={[
              styles.instruction,
              { color: theme.textSecondary },
              fontFor(instruction.language),
            ]}
          >
            {instruction.text}
          </LocalizedText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: Spacing.sm,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
    overflow: 'visible',
  },
  arabic: {
    textAlign: 'center',
    writingDirection: 'rtl',
    paddingTop: 6,
    paddingBottom: 4,
  },
  translationBlock: {
    gap: 4,
  },
  translation: {
    fontSize: 15,
    lineHeight: 24,
    textAlign: 'center',
  },
  instruction: {
    fontSize: Typography.ui.caption,
    lineHeight: 22,
    textAlign: 'center',
  },
  note: {
    fontSize: Typography.ui.caption,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 2,
  },
  langHint: {
    fontSize: 12,
    textAlign: 'center',
  },
});

export default RecitationCard;
