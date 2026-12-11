/**
 * Compact centered lesson list for one prayer topic.
 */

import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { LocalizedText } from '@/components/ui/LocalizedText';
import { Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { getPashtoFontFamily } from '@/hooks/useFonts';
import { textCenterStyle } from '@/utils/i18n/direction';
import { useI18n } from '@/utils/i18n/useI18n';

export interface TopicSectionRef {
  id: string;
  title_dari: string;
  title_pashto: string;
  title_english?: string;
  title_turkish?: string;
  title_arabic?: string;
}

interface LearnTopicListProps {
  sections: TopicSectionRef[];
  onSelectSection: (sectionId: string) => void;
}

export function LearnTopicList({ sections, onSelectSection }: LearnTopicListProps) {
  const { theme, state } = useApp();
  const { content, language, fontFamily, isLatin } = useI18n();
  const pashtoFont = state.preferences.pashtoFont;
  const bodyFont = language === 'pashto' ? getPashtoFontFamily(pashtoFont) : isLatin ? undefined : fontFamily || 'Vazirmatn';
  const center = textCenterStyle(language);

  return (
    <View style={styles.root}>
      {sections.map((section, index) => (
        <Pressable
          key={section.id}
          onPress={() => onSelectSection(section.id)}
          style={({ pressed }) => [
            styles.block,
            { borderBottomColor: theme.divider, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <LocalizedText style={[styles.number, { color: theme.tint }]}>{index + 1}</LocalizedText>
          <LocalizedText
            style={[styles.title, { color: theme.text, fontFamily: bodyFont }, center]}
            numberOfLines={2}
          >
            {content(section, 'title')}
          </LocalizedText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: Spacing.md,
  },
  block: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  number: {
    fontSize: Typography.ui.caption,
    fontWeight: '700',
    textAlign: 'center',
  },
  title: {
    fontSize: Typography.ui.body,
    fontWeight: '500',
    lineHeight: 26,
  },
});

export default LearnTopicList;
