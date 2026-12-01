import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { OnboardingChoiceCard } from '@/components/onboarding/OnboardingChoiceCard';
import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useI18n } from '@/utils/i18n/useI18n';
import {
  MADHHAB_KEYS,
  madhhabLabel,
  type MadhhabKey,
} from '@/utils/madhhab';

const NOTE_KEYS = {
  hanafi: 'onboarding.madhhab.note.hanafi',
  shafii: 'onboarding.madhhab.note.shafii',
  maliki: 'onboarding.madhhab.note.maliki',
  hanbali: 'onboarding.madhhab.note.hanbali',
} as const;

interface MadhhabOptionListProps {
  selected: MadhhabKey;
  onSelect: (madhhab: MadhhabKey) => void;
  /** Setup cards show the Asr note. Sheets keep the short row. */
  centered?: boolean;
}

export function MadhhabOptionList({ selected, onSelect, centered = false }: MadhhabOptionListProps) {
  const { t, language } = useI18n();

  return (
    <RtlView style={[styles.list, centered && styles.listCentered]}>
      {MADHHAB_KEYS.map((key) => (
        <OnboardingChoiceCard
          key={key}
          selected={selected === key}
          onPress={() => onSelect(key)}
          testID={`madhhab-option-${key}`}
          compact={!centered}
          label={madhhabLabel(key, language)}
          note={centered ? t(NOTE_KEYS[key]) : undefined}
          badge={key === 'hanafi' ? t('onboarding.madhhab.recommended') : undefined}
        />
      ))}
    </RtlView>
  );
}

interface MadhhabSheetProps {
  visible: boolean;
  selected: MadhhabKey;
  onClose: () => void;
  onSelect: (madhhab: MadhhabKey) => void;
}

export function MadhhabSheet({ visible, selected, onClose, onSelect }: MadhhabSheetProps) {
  const { theme } = useApp();
  const { t } = useI18n();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        <View style={[styles.handle, { backgroundColor: theme.cardBorder }]} />
        <RtlText align="center" style={[styles.sheetTitle, { color: theme.text }]}>
          {t('settings.madhhab.title')}
        </RtlText>
        <MadhhabOptionList
          selected={selected}
          onSelect={(key) => {
            onSelect(key);
            onClose();
          }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.sm,
    width: '100%',
  },
  listCentered: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: Spacing.md,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.46)',
  },
  sheet: {
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  sheetTitle: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.subtitle,
  },
});
