/**
 * Scrollable prayer lesson — centered prose, all steps visible, quiet recitation cards.
 */

import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { RecitationCard } from '@/components/prayer/learn/RecitationCard';
import { LocalizedText } from '@/components/ui/LocalizedText';
import { Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import {
  chunksForQunoot,
  chunksForSection,
  hasArabicChunks,
  qunootWhenNote,
} from '@/data/prayerMemorize';
import { getPashtoBoldFontFamily, getPashtoFontFamily } from '@/hooks/useFonts';
import type { AppLanguage } from '@/types/quran';
import { resolveContent } from '@/utils/i18n/content';
import { textCenterStyle } from '@/utils/i18n/direction';
import { APP_LANGUAGES } from '@/utils/i18n/languages';
import { useI18n } from '@/utils/i18n/useI18n';

export interface PrayerSection {
  id: string;
  title_dari: string;
  title_pashto: string;
  content_dari?: string;
  content_pashto?: string;
  items?: Array<{
    number?: number;
    dari?: string;
    pashto?: string;
    english?: string;
    arabic?: string;
    turkish?: string;
    meaningArabic?: string;
  }>;
  steps?: Array<Record<string, unknown>>;
  steps_dari?: string[];
  steps_pashto?: string[];
  examples_dari?: string[];
  examples_pashto?: string[];
  conditions_dari?: string[];
  conditions_pashto?: string[];
  arabic?: string;
  translation_dari?: string;
  translation_pashto?: string;
  instruction_dari?: string;
  instruction_pashto?: string;
  prayers?: Array<{
    name_dari?: string;
    name_pashto?: string;
    fardh?: number;
    sunnah_before?: number;
    sunnah_after?: number;
    witr?: number;
    total?: number;
    notes_dari?: string;
    notes_pashto?: string;
  }>;
  qunoot_arabic?: string;
  qunoot_dari?: string;
  qunoot_pashto?: string;
  qunoot_english?: string;
  qunoot_turkish?: string;
  for_adult?: { arabic?: string; translation_dari?: string; translation_pashto?: string };
  for_child?: { arabic?: string; translation_dari?: string; translation_pashto?: string };
  response_arabic?: string;
  response_dari?: string;
  response_pashto?: string;
}

interface LearnLessonProps {
  categoryId: string;
  section: PrayerSection;
  /** When opening قنوت from the memorize shelf, hide the Witr prose and lead with chunks. */
  memorizeFocus?: 'qunoot' | null;
  nextLessonTitle?: string | null;
  onNextLesson?: (() => void) | null;
  onJumpSection?: (sectionId: string) => void;
}

function normalizeStringSteps(
  steps: string[],
): Array<{ number: number; title: string }> {
  return steps.map((text, index) => ({ number: index + 1, title: text }));
}

function pickStepTitle(step: Record<string, unknown>, language: AppLanguage): string {
  const titled =
    resolveContent(step, 'title', language) ||
    resolveContent(step, 'description', language) ||
    resolveContent(step, null, language);
  return titled?.text ?? '';
}

function pickStepDescription(step: Record<string, unknown>, language: AppLanguage): string {
  const description = resolveContent(step, 'description', language);
  const title = resolveContent(step, 'title', language);
  if (description && title && description.text !== title.text) return description.text;
  if (description && !title) return description.text;
  return '';
}

export function LearnLesson({
  categoryId,
  section,
  memorizeFocus = null,
  nextLessonTitle,
  onNextLesson,
  onJumpSection,
}: LearnLessonProps) {
  const { theme, state } = useApp();
  const { t, content, contentList, language, fontFamily, isLatin } = useI18n();
  const pashtoFont = state.preferences.pashtoFont;
  const titleFont =
    language === 'pashto' ? getPashtoBoldFontFamily(pashtoFont) : isLatin ? undefined : 'Vazirmatn-Bold';
  const bodyFont =
    language === 'pashto' ? getPashtoFontFamily(pashtoFont) : isLatin ? undefined : fontFamily || 'Vazirmatn';
  const center = textCenterStyle(language);
  const bodyLineHeight = language === 'pashto' ? 34 : 28;
  const itemLineHeight = language === 'pashto' ? 32 : 26;

  const bodyText = content(section, 'content');
  const stringSteps = contentList(section, 'steps');
  const conditions = contentList(section, 'conditions');
  const examples = contentList(section, 'examples');

  const structuredSteps = useMemo(() => {
    if (section.steps && section.steps.length > 0) {
      return section.steps as Array<Record<string, unknown>>;
    }
    if (stringSteps.length > 0) {
      return normalizeStringSteps(stringSteps).map((s) => ({
        number: s.number,
        dari: s.title,
        pashto: s.title,
        english: s.title,
      }));
    }
    return [];
  }, [section.steps, stringSteps]);

  const arabicChunks = hasArabicChunks(section.id) ? chunksForSection(section.id) : null;
  const qunootOnly = memorizeFocus === 'qunoot' && !!section.qunoot_arabic;

  const prayerSummary = (prayer: NonNullable<PrayerSection['prayers']>[number]) => {
    const parts: string[] = [];
    if (prayer.fardh) parts.push(`${prayer.fardh} ${t('prayerLearning.fardhShort')}`);
    if (prayer.sunnah_before)
      parts.push(`${prayer.sunnah_before} ${t('prayerLearning.sunnahBeforeShort')}`);
    if (prayer.sunnah_after)
      parts.push(`${prayer.sunnah_after} ${t('prayerLearning.sunnahAfterShort')}`);
    if (prayer.witr) parts.push(`${prayer.witr} ${t('prayerLearning.witrShort')}`);
    return parts.join(' · ');
  };

  if (qunootOnly) {
    return (
      <View style={styles.root}>
        <RecitationCard
          chunks={chunksForQunoot()}
          note={qunootWhenNote(language)}
          memorizeScale
        />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {bodyText ? (
        <LocalizedText
          style={[
            styles.body,
            { color: theme.text, fontFamily: bodyFont, lineHeight: bodyLineHeight },
            center,
          ]}
        >
          {bodyText}
        </LocalizedText>
      ) : null}

      {section.items && section.items.length > 0 ? (
        <View style={styles.listSection}>
          {section.items.map((item, index) => {
            const resolved =
              language === 'arabic' && item.meaningArabic
                ? { text: item.meaningArabic, language: 'arabic' as const }
                : resolveContent(item, null, language);
            return (
              <View key={index} style={[styles.listBlock, { borderBottomColor: theme.divider }]}>
                <LocalizedText style={[styles.listNumber, { color: theme.tint }]}>
                  {item.number ?? index + 1}
                </LocalizedText>
                {resolved && resolved.language !== language ? (
                  <LocalizedText style={[{ color: theme.accent, fontSize: 12 }, center]}>
                    {APP_LANGUAGES[resolved.language].nativeLabel}
                  </LocalizedText>
                ) : null}
                <LocalizedText
                  style={[
                    styles.listText,
                    { color: theme.text, fontFamily: bodyFont, lineHeight: itemLineHeight },
                    center,
                  ]}
                >
                  {resolved?.text}
                </LocalizedText>
              </View>
            );
          })}
        </View>
      ) : null}

      {conditions.length > 0 ? (
        <View style={styles.listSection}>
          <LocalizedText style={[styles.subheading, { color: theme.tint, fontFamily: titleFont }, center]}>
            {t('prayerLearning.conditions')}
          </LocalizedText>
          {conditions.map((line, index) => (
            <View key={index} style={[styles.listBlock, { borderBottomColor: theme.divider }]}>
              <LocalizedText style={[styles.listNumber, { color: theme.tint }]}>{index + 1}</LocalizedText>
              <LocalizedText
                style={[
                  styles.listText,
                  { color: theme.text, fontFamily: bodyFont, lineHeight: itemLineHeight },
                  center,
                ]}
              >
                {line}
              </LocalizedText>
            </View>
          ))}
        </View>
      ) : null}

      {examples.length > 0 ? (
        <View style={styles.listSection}>
          {examples.map((line, index) => (
            <View key={index} style={[styles.listBlock, { borderBottomColor: theme.divider }]}>
              <LocalizedText style={[styles.listNumber, { color: theme.tint }]}>{index + 1}</LocalizedText>
              <LocalizedText
                style={[
                  styles.listText,
                  { color: theme.text, fontFamily: bodyFont, lineHeight: itemLineHeight },
                  center,
                ]}
              >
                {line}
              </LocalizedText>
            </View>
          ))}
        </View>
      ) : null}

      {structuredSteps.length > 0 ? (
        <View style={styles.timeline}>
          {structuredSteps.map((step, index) => {
            const stepNumber =
              typeof step.number === 'number'
                ? step.number
                : typeof (step as Record<string, unknown>).takbir === 'number'
                  ? ((step as Record<string, unknown>).takbir as number)
                  : index + 1;
            const title = pickStepTitle(step, language);
            const description = pickStepDescription(step, language);
            return (
              <View
                key={index}
                style={[styles.timelineCard, { borderColor: theme.cardBorder, backgroundColor: theme.card }]}
              >
                <LocalizedText style={[styles.timelineNumber, { color: theme.tint }, center]}>
                  {stepNumber}
                </LocalizedText>
                {title ? (
                  <LocalizedText
                    style={[
                      styles.timelineTitle,
                      { color: theme.text, fontFamily: titleFont, lineHeight: itemLineHeight },
                      center,
                    ]}
                  >
                    {title}
                  </LocalizedText>
                ) : null}
                {description ? (
                  <LocalizedText
                    style={[
                      styles.timelineDesc,
                      { color: theme.textSecondary, fontFamily: bodyFont, lineHeight: itemLineHeight },
                      center,
                    ]}
                  >
                    {description}
                  </LocalizedText>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {categoryId === 'janazah' && section.id === 'janazah_method' && onJumpSection ? (
        <Pressable onPress={() => onJumpSection('janazah_dua')} style={styles.textLink}>
          <LocalizedText style={[styles.textLinkLabel, { color: theme.tint, fontFamily: bodyFont }]}>
            {t('prayerLearning.janazahDua')}
          </LocalizedText>
        </Pressable>
      ) : null}

      {section.arabic ? (
        <RecitationCard
          arabic={section.arabic}
          source={section}
          chunks={arabicChunks}
          memorizeScale={!!arabicChunks}
        />
      ) : null}

      {section.prayers && section.prayers.length > 0 ? (
        <View style={styles.prayerList}>
          {section.prayers.map((prayer, index) => (
            <View
              key={index}
              style={[styles.prayerRow, { borderBottomColor: theme.divider }]}
            >
              <LocalizedText
                style={[styles.prayerName, { color: theme.text, fontFamily: titleFont }, center]}
              >
                {content(prayer, 'name')}
              </LocalizedText>
              <LocalizedText style={[styles.prayerStats, { color: theme.textSecondary }, center]}>
                {prayerSummary(prayer)}
              </LocalizedText>
              {content(prayer, 'notes') ? (
                <LocalizedText
                  style={[styles.prayerNotes, { color: theme.textSecondary, fontFamily: bodyFont }, center]}
                >
                  {content(prayer, 'notes')}
                </LocalizedText>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {section.qunoot_arabic ? (
        <View style={styles.block}>
          <LocalizedText style={[styles.subheading, { color: theme.tint, fontFamily: titleFont }, center]}>
            {t('prayerLearning.qunootDua')}
          </LocalizedText>
          <RecitationCard
            chunks={chunksForQunoot()}
            note={qunootWhenNote(language)}
            memorizeScale
          />
        </View>
      ) : null}

      {section.for_adult ? (
        <View style={styles.block}>
          <LocalizedText style={[styles.subheading, { color: theme.tint, fontFamily: titleFont }, center]}>
            {t('prayerLearning.adultDua')}
          </LocalizedText>
          <RecitationCard arabic={section.for_adult.arabic} source={section.for_adult} />
          {section.for_child ? (
            <>
              <LocalizedText
                style={[
                  styles.subheading,
                  { color: theme.tint, fontFamily: titleFont, marginTop: Spacing.md },
                  center,
                ]}
              >
                {t('prayerLearning.childDua')}
              </LocalizedText>
              <RecitationCard arabic={section.for_child.arabic} source={section.for_child} />
            </>
          ) : null}
        </View>
      ) : null}

      {section.response_arabic ? (
        <View style={styles.block}>
          <LocalizedText
            style={[styles.subheading, { color: theme.textSecondary, fontFamily: bodyFont }, center]}
          >
            {t('prayerLearning.respondent')}
          </LocalizedText>
          <RecitationCard
            arabic={section.response_arabic}
            source={section}
            translationField="response"
          />
        </View>
      ) : null}

      {nextLessonTitle && onNextLesson ? (
        <Pressable onPress={onNextLesson} style={styles.textLink}>
          <LocalizedText style={[styles.textLinkLabel, { color: theme.tint, fontFamily: bodyFont }]}>
            {t('prayerLearning.nextLesson')}: {nextLessonTitle}
          </LocalizedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  body: {
    fontSize: Typography.ui.body,
  },
  listSection: {
    gap: 0,
  },
  listBlock: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listNumber: {
    fontSize: Typography.ui.caption,
    fontWeight: '700',
    textAlign: 'center',
  },
  listText: {
    fontSize: Typography.ui.body,
  },
  subheading: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '700',
    marginBottom: Spacing.xs,
  },
  timeline: {
    gap: Spacing.sm,
  },
  timelineCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: Spacing.md,
    gap: 4,
    alignItems: 'center',
  },
  timelineNumber: {
    fontSize: Typography.ui.caption,
    fontWeight: '700',
  },
  timelineTitle: {
    fontSize: Typography.ui.body,
    fontWeight: '600',
  },
  timelineDesc: {
    fontSize: Typography.ui.caption,
  },
  prayerList: {
    gap: 0,
  },
  prayerRow: {
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 4,
    alignItems: 'center',
  },
  prayerName: {
    fontSize: Typography.ui.body,
    fontWeight: '700',
  },
  prayerStats: {
    fontSize: Typography.ui.caption,
  },
  prayerNotes: {
    fontSize: Typography.ui.caption,
    fontStyle: 'italic',
  },
  block: {
    gap: Spacing.xs,
    alignItems: 'stretch',
  },
  textLink: {
    paddingVertical: Spacing.md,
    alignItems: 'center',
  },
  textLinkLabel: {
    fontSize: Typography.ui.body,
    fontWeight: '600',
    textAlign: 'center',
  },
});

export default LearnLesson;
