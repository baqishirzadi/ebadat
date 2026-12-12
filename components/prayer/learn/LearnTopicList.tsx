/**
 * Full topic page — every lesson stacked with an icon header, like adhkar detail.
 */

import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { LearnLesson, type PrayerSection } from '@/components/prayer/learn/LearnLesson';
import { LocalizedText } from '@/components/ui/LocalizedText';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { getPashtoBoldFontFamily } from '@/hooks/useFonts';
import { textCenterStyle } from '@/utils/i18n/direction';
import { useI18n } from '@/utils/i18n/useI18n';

type MaterialIconName = React.ComponentProps<typeof MaterialIcons>['name'];

const SECTION_ICONS: Record<string, MaterialIconName> = {
  wudu_conditions: 'checklist',
  wudu_fardh: 'star',
  wudu_sunnah: 'brightness-5',
  wudu_steps: 'format-list-numbered',
  wudu_dua: 'volunteer-activism',
  ghusl_reasons: 'info-outline',
  ghusl_fardh: 'star',
  ghusl_method: 'format-list-numbered',
  prayer_conditions: 'checklist',
  prayer_pillars: 'account-balance',
  prayer_wajib: 'flag',
  prayer_sunnah: 'brightness-5',
  prayer_makruh: 'warning-amber',
  takbir: 'pan-tool',
  thana: 'auto-awesome',
  taawwuz: 'shield',
  tasmiyah: 'edit',
  fatiha: 'import-contacts',
  ruku_tasbeeh: 'accessibility',
  qawmah: 'accessibility-new',
  sujud_tasbeeh: 'airline-seat-flat',
  tashahhud: 'menu-book',
  durood: 'favorite',
  dua_before_salam: 'volunteer-activism',
  salam: 'front-hand',
  five_prayers: 'schedule',
  juma_prayer: 'groups',
  eid_prayer: 'event',
  taraweeh: 'nights-stay',
  witr: 'nightlight',
  janazah: 'person-outline',
  duha: 'wb-sunny',
  tahajjud: 'brightness-3',
  ishraq: 'wb-twilight',
  sahw_reasons: 'help-outline',
  sahw_method: 'replay',
  janazah_pillars: 'account-balance',
  janazah_method: 'format-list-numbered',
  janazah_dua: 'volunteer-activism',
};

const CATEGORY_ICON_FALLBACK: Record<string, MaterialIconName> = {
  'water-drop': 'opacity',
  shower: 'bathtub',
  mosque: 'account-balance',
  replay: 'replay',
  'view-list': 'view-list',
  'menu-book': 'menu-book',
  'person-outline': 'person-outline',
};

export interface TopicCategory {
  id: string;
  title_dari: string;
  title_pashto: string;
  title_english?: string;
  title_turkish?: string;
  title_arabic?: string;
  icon: string;
  color: string;
  sections: PrayerSection[];
}

interface LearnTopicListProps {
  category: TopicCategory;
  onJumpSection?: (sectionId: string) => void;
}

function resolveCategoryIcon(name: string | undefined): MaterialIconName {
  if (!name) return 'menu-book';
  return CATEGORY_ICON_FALLBACK[name] ?? (name as MaterialIconName);
}

function sectionIcon(sectionId: string, categoryIcon: string): MaterialIconName {
  return SECTION_ICONS[sectionId] ?? resolveCategoryIcon(categoryIcon);
}

export function LearnTopicList({ category, onJumpSection }: LearnTopicListProps) {
  const { theme, state } = useApp();
  const { content, language, isLatin } = useI18n();
  const pashtoFont = state.preferences.pashtoFont;
  const titleFont =
    language === 'pashto' ? getPashtoBoldFontFamily(pashtoFont) : isLatin ? undefined : 'Vazirmatn-Bold';
  const center = textCenterStyle(language);

  return (
    <View style={styles.root}>
      {category.sections.map((section) => (
        <View key={section.id} style={styles.block}>
          <View
            style={[
              styles.headerCard,
              { backgroundColor: theme.card, borderColor: theme.cardBorder },
            ]}
          >
            <View style={[styles.iconWrap, { backgroundColor: `${category.color}22` }]}>
              <MaterialIcons
                name={sectionIcon(section.id, category.icon)}
                size={22}
                color={category.color}
              />
            </View>
            <LocalizedText
              style={[styles.headerTitle, { color: theme.text, fontFamily: titleFont }, center]}
              numberOfLines={2}
            >
              {content(section, 'title')}
            </LocalizedText>
          </View>
          <LearnLesson
            categoryId={category.id}
            section={section}
            onJumpSection={onJumpSection}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  block: {
    gap: Spacing.sm,
  },
  headerCard: {
    marginHorizontal: Spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '700',
  },
});

export default LearnTopicList;
