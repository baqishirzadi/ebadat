/**
 * Prayer Learning — memorize shelf first, then topic → lesson scroll flow.
 */

import { LearnHome } from '@/components/prayer/learn/LearnHome';
import { LearnLesson, type PrayerSection } from '@/components/prayer/learn/LearnLesson';
import { LearnTopicList } from '@/components/prayer/learn/LearnTopicList';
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

  const sectionIndex = useMemo(() => {
    if (!currentCategory || !selectedSection) return -1;
    return currentCategory.sections.findIndex((s) => s.id === selectedSection);
  }, [currentCategory, selectedSection]);

  const currentSection =
    sectionIndex >= 0 && currentCategory
      ? (currentCategory.sections[sectionIndex] as PrayerSection)
      : undefined;

  const nextSection =
    currentCategory && sectionIndex >= 0 && sectionIndex < currentCategory.sections.length - 1
      ? currentCategory.sections[sectionIndex + 1]
      : null;

  const handleCategoryPress = useCallback((categoryId: string) => {
    setSelectedCategory(categoryId);
    setSelectedSection(null);
    setMemorizeFocus(null);
    setFromMemorizeShelf(false);
  }, []);

  const handleSectionPress = useCallback((sectionId: string) => {
    setSelectedSection(sectionId);
    setMemorizeFocus(null);
    setFromMemorizeShelf(false);
  }, []);

  const handleOpenMemorize = useCallback((target: MemorizeTarget) => {
    setSelectedCategory(target.categoryId);
    setSelectedSection(target.sectionId);
    setMemorizeFocus(target.field === 'qunoot' ? 'qunoot' : null);
    setFromMemorizeShelf(true);
  }, []);

  const handleBack = useCallback(() => {
    if (selectedSection) {
      if (fromMemorizeShelf) {
        setSelectedSection(null);
        setSelectedCategory(null);
        setMemorizeFocus(null);
        setFromMemorizeShelf(false);
        return true;
      }
      setSelectedSection(null);
      setMemorizeFocus(null);
      return true;
    }
    if (selectedCategory) {
      setSelectedCategory(null);
      setFromMemorizeShelf(false);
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
            nextLessonTitle={
              fromMemorizeShelf || !nextSection ? null : content(nextSection, 'title')
            }
            onNextLesson={
              fromMemorizeShelf || !nextSection
                ? null
                : () => handleSectionPress(nextSection.id)
            }
            onJumpSection={handleSectionPress}
          />
        ) : selectedCategory && currentCategory ? (
          <LearnTopicList
            sections={currentCategory.sections}
            onSelectSection={handleSectionPress}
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
