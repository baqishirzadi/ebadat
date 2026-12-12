/**
 * Prayer learning home — memorize shelf first, then topic grid. Centered layout.
 */

import { MaterialIcons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { LocalizedText } from '@/components/ui/LocalizedText';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import {
  MEMORIZE_LONG,
  MEMORIZE_SHORT,
  contributorCategory,
  findSection,
  topicCategories,
  type MemorizeTarget,
} from '@/data/prayerMemorize';
import { getPashtoBoldFontFamily, getPashtoFontFamily } from '@/hooks/useFonts';
import { textCenterStyle } from '@/utils/i18n/direction';
import { useI18n } from '@/utils/i18n/useI18n';

interface LearnHomeProps {
  onSelectCategory: (categoryId: string) => void;
  onOpenMemorize: (target: MemorizeTarget) => void;
}

type MaterialIconName = React.ComponentProps<typeof MaterialIcons>['name'];

const ICON_FALLBACK: Record<string, MaterialIconName> = {
  'water-drop': 'opacity',
  shower: 'bathtub',
  mosque: 'account-balance',
  replay: 'replay',
  'view-list': 'view-list',
  'menu-book': 'menu-book',
  'person-outline': 'person-outline',
  favorite: 'favorite',
  school: 'school',
};

const MEMORIZE_ICONS: Record<string, MaterialIconName> = {
  tashahhud: 'menu-book',
  qunoot: 'nightlight',
  durood: 'favorite',
  thana: 'auto-awesome',
  fatiha: 'import-contacts',
};

function resolveIcon(name: string | undefined): MaterialIconName {
  if (!name) return 'menu-book';
  return ICON_FALLBACK[name] ?? (name as MaterialIconName);
}

function memorizeTitle(target: MemorizeTarget, content: ReturnType<typeof useI18n>['content'], t: ReturnType<typeof useI18n>['t']) {
  if (target.field === 'qunoot') return t('prayerLearning.qunootDua');
  const { section } = findSection(target.categoryId, target.sectionId);
  return section ? content(section, 'title') : target.id;
}

export function LearnHome({ onSelectCategory, onOpenMemorize }: LearnHomeProps) {
  const { theme, state } = useApp();
  const { t, content, language, fontFamily, isLatin } = useI18n();
  const pashtoFont = state.preferences.pashtoFont;
  const titleFont = language === 'pashto' ? getPashtoBoldFontFamily(pashtoFont) : isLatin ? undefined : 'Vazirmatn-Bold';
  const bodyFont = language === 'pashto' ? getPashtoFontFamily(pashtoFont) : isLatin ? undefined : fontFamily || 'Vazirmatn';
  const center = textCenterStyle(language);

  const topics = useMemo(() => topicCategories(), []);
  const contributor = useMemo(() => contributorCategory(), []);
  const thanksLine = contributor?.sections?.[0]
    ? content(contributor.sections[0], 'content')
    : null;

  return (
    <View style={styles.root}>
      <View style={styles.section}>
        <LocalizedText
          style={[styles.sectionTitle, { color: theme.text, fontFamily: titleFont }, center]}
        >
          {t('prayerLearning.memorizeFor')}
        </LocalizedText>
        <View style={styles.memorizeGrid}>
          {MEMORIZE_LONG.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => onOpenMemorize(item)}
              style={({ pressed }) => [
                styles.memorizeTile,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.cardBorder,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <View style={[styles.memorizeIcon, { backgroundColor: `${theme.tint}14` }]}>
                <MaterialIcons
                  name={MEMORIZE_ICONS[item.id] ?? 'menu-book'}
                  size={20}
                  color={theme.tint}
                />
              </View>
              <LocalizedText
                style={[styles.memorizeTitle, { color: theme.text, fontFamily: bodyFont }, center]}
                numberOfLines={2}
              >
                {memorizeTitle(item, content, t)}
              </LocalizedText>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <LocalizedText
          style={[styles.sectionTitle, { color: theme.text, fontFamily: titleFont }, center]}
        >
          {t('prayerLearning.shortDhikr')}
        </LocalizedText>
        <View style={styles.chipWrap}>
          {MEMORIZE_SHORT.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => onOpenMemorize(item)}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.cardBorder,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <LocalizedText
                style={[styles.chipText, { color: theme.text, fontFamily: bodyFont }, center]}
                numberOfLines={1}
              >
                {memorizeTitle(item, content, t)}
              </LocalizedText>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <LocalizedText
          style={[styles.sectionTitle, { color: theme.text, fontFamily: titleFont }, center]}
        >
          {t('prayerLearning.topics')}
        </LocalizedText>
        <View style={styles.grid}>
          {topics.map((category) => (
            <Pressable
              key={category.id}
              onPress={() => onSelectCategory(category.id)}
              style={({ pressed }) => [
                styles.tile,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.cardBorder,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <View style={[styles.tileIcon, { backgroundColor: `${category.color}22` }]}>
                <MaterialIcons
                  name={resolveIcon(category.icon)}
                  size={22}
                  color={category.color}
                />
              </View>
              <LocalizedText
                style={[styles.tileTitle, { color: theme.text, fontFamily: titleFont }, center]}
                numberOfLines={2}
              >
                {content(category, 'title')}
              </LocalizedText>
              <LocalizedText style={[styles.tileMeta, { color: theme.textSecondary }, center]}>
                {t('prayerLearning.sectionsCount', { n: category.sections.length })}
              </LocalizedText>
            </Pressable>
          ))}
        </View>
      </View>

      {thanksLine ? (
        <LocalizedText
          style={[styles.thanks, { color: theme.textSecondary, fontFamily: bodyFont }, center]}
        >
          {thanksLine}
        </LocalizedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.lg,
  },
  section: {
    gap: Spacing.sm,
    alignItems: 'stretch',
  },
  sectionTitle: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '700',
  },
  memorizeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  memorizeTile: {
    width: '47%',
    alignItems: 'center',
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  memorizeIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memorizeTitle: {
    fontSize: Typography.ui.caption,
    fontWeight: '600',
    lineHeight: 18,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  chipText: {
    fontSize: Typography.ui.caption,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  tile: {
    width: '48%',
    flexGrow: 1,
    flexBasis: '46%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: Spacing.xs,
    alignItems: 'center',
  },
  tileIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  tileTitle: {
    fontSize: Typography.ui.body,
    fontWeight: '700',
  },
  tileMeta: {
    fontSize: Typography.ui.caption,
  },
  thanks: {
    fontSize: 12,
    lineHeight: 18,
    opacity: 0.85,
    paddingBottom: Spacing.md,
  },
});

export default LearnHome;
