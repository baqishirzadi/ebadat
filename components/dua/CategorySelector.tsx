/**
 * Category Selector Component
 * Allows user to select request category
 */

import React from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { DuaCategory, DUA_CATEGORIES } from '@/types/dua';
import { useApp } from '@/context/AppContext';
import { Typography, Spacing, BorderRadius } from '@/constants/theme';
import CenteredText from '@/components/CenteredText';
import { pickContent } from '@/utils/i18n/content';
import { useI18n } from '@/utils/i18n/useI18n';

interface CategorySelectorProps {
  selectedCategory: DuaCategory | null;
  onSelect: (category: DuaCategory) => void;
}

export function CategorySelector({ selectedCategory, onSelect }: CategorySelectorProps) {
  const { theme, state } = useApp();
  const { fontFamily, isLatin } = useI18n();
  const language = state.preferences.appLanguage;

  return (
    <View style={styles.container}>
      {DUA_CATEGORIES.map((category) => {
        const isSelected = selectedCategory === category.id;
        return (
          <Pressable
            key={category.id}
            testID={`dua-category-${category.id}`}
            accessibilityRole="button"
            accessibilityLabel={pickContent(category, 'name', language)}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(category.id)}
            style={({ pressed }) => [
              styles.categoryChip,
              {
                backgroundColor: isSelected ? `${theme.tint}15` : theme.card,
                borderColor: isSelected ? theme.tint : theme.cardBorder,
              },
              pressed && styles.pressed,
            ]}
          >
            <MaterialIcons
              name={category.icon as any}
              size={18}
              color={isSelected ? theme.tint : theme.textSecondary}
            />
            <CenteredText
              style={[
                styles.name,
                !isLatin && { fontFamily },
                isLatin && styles.nameLatin,
                { color: isSelected ? theme.tint : theme.text },
              ]}
              numberOfLines={1}
            >
              {pickContent(category, 'name', language)}
            </CenteredText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  categoryChip: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.8,
  },
  name: {
    fontSize: Typography.ui.caption,
    fontWeight: '600',
  },
  nameLatin: {
    fontFamily: undefined,
  },
});
