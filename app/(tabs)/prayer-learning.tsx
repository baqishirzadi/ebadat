/**
 * Prayer Learning — memorize shelf first; topics open as one full page.
 */

import { LearnHome } from '@/components/prayer/learn/LearnHome';
import { LearnLesson, type PrayerSection } from '@/components/prayer/learn/LearnLesson';
import { LearnTopicList, type TopicCategory } from '@/components/prayer/learn/LearnTopicList';
import { RtlView } from '@/components/ui/RtlView';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spacing } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import prayerData from '@/data/prayerLearning.json';
import type { MemorizeTarget } from '@/data/prayerMemorize';
import { useI18n } from '@/utils/i18n/useI18n';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet } from 'react-native';

export default function PrayerLearningScreen() {
  const { theme } = useApp();
  const { t, content } = useI18n();
  const scrollRef = useRef<ScrollView>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const [memorizeFocus, setMemorizeFocus] = useState<'qunoot' | null>(null);
  const [fromMemorizeShelf, setFromMemorizeShelf] = useState(false);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [selectedCategory, selectedSection, memorizeFocus]);

  const currentCategory = useMemo(
    () => prayerData.categories.find((c) => c.id === selectedCategory),
    [selectedCategory],
  );

  const currentSection = useMemo(() => {
    if (!currentCategory || !selectedSection) return undefined;
    return currentCategory.sections.find((s) => s.id === selectedSection) as
      | PrayerSection
      | undefined;
  }, [currentCategory, selectedSection]);

  const handleCategoryPress = useCallback((categoryId: string) => {
    setSelectedCategory(categoryId);
    setSelectedSection(null);
    setMemorizeFocus(null);
    setFromMemorizeShelf(false);
  }, []);

  const handleOpenMemorize = useCallback((target: MemorizeTarget) => {
    setSelectedCategory(target.categoryId);
    setSelectedSection(target.sectionId);
    setMemorizeFocus(target.field === 'qunoot' ? 'qunoot' : null);
    setFromMemorizeShelf(true);
  }, []);

  const handleJumpSection = useCallback((sectionId: string) => {
    setSelectedSection(sectionId);
    setMemorizeFocus(null);
    setFromMemorizeShelf(true);
  }, []);

  const handleBack = useCallback(() => {
    if (selectedSection || fromMemorizeShelf) {
      setSelectedSection(null);
      setSelectedCategory(null);
      setMemorizeFocus(null);
      setFromMemorizeShelf(false);
      return true;
    }
    if (selectedCategory) {
      setSelectedCategory(null);
      return true;
    }
    return false;
  }, [fromMemorizeShelf, selectedCategory, selectedSection]);

  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        if (selectedSection || selectedCategory) {
          handleBack();
          return true;
        }
        return false;
      };

      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => subscription.remove();
    }, [selectedCategory, selectedSection, handleBack]),
  );

  const headerSubtitle = (() => {
    if (memorizeFocus === 'qunoot') return t('prayerLearning.qunootDua');
    if (selectedSection) return content(currentSection, 'title');
    if (selectedCategory) return content(currentCategory, 'title');
    return t('prayerLearning.subtitle');
  })();

  return (
    <RtlView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScreenHeader
        title={t('prayerLearning.title')}
        subtitle={headerSubtitle}
        onBack={
          selectedCategory || selectedSection
            ? () => {
                handleBack();
              }
            : undefined
        }
      />

      <ScrollView
        ref={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {selectedSection && currentCategory && currentSection ? (
          <LearnLesson
            categoryId={currentCategory.id}
            section={currentSection}
            memorizeFocus={memorizeFocus}
          />
        ) : selectedCategory && currentCategory ? (
          <LearnTopicList
            category={currentCategory as TopicCategory}
            onJumpSection={handleJumpSection}
          />
        ) : (
          <LearnHome
            onSelectCategory={handleCategoryPress}
            onOpenMemorize={handleOpenMemorize}
          />
        )}
      </ScrollView>
    </RtlView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: Spacing.lg,
    paddingTop: Spacing.sm,
  },
});
