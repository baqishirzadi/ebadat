import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useI18n } from '@/utils/i18n/useI18n';
import type { CalendarGridMode } from '@/utils/calendarMonthGrid';

const MODES: {
  key: CalendarGridMode;
  message: 'calendar.mode.qamari' | 'calendar.mode.shamsi' | 'calendar.mode.gregorian';
  icon: 'nightlight-round' | 'wb-sunny' | 'public';
}[] = [
  { key: 'qamari', message: 'calendar.mode.qamari', icon: 'nightlight-round' },
  { key: 'shamsi', message: 'calendar.mode.shamsi', icon: 'wb-sunny' },
  { key: 'gregorian', message: 'calendar.mode.gregorian', icon: 'public' },
];

interface CalendarModeTabsProps {
  mode: CalendarGridMode;
  onModeChange: (mode: CalendarGridMode) => void;
}

export const CalendarModeTabs = React.memo(function CalendarModeTabs({
  mode,
  onModeChange,
}: CalendarModeTabsProps) {
  const { theme } = useApp();
  const { t, language } = useI18n();
  const modes = language === 'turkish' || language === 'english'
    ? MODES.filter((item) => item.key !== 'shamsi')
    : MODES;

  return (
    <RtlView
      style={[
        styles.segment,
        { backgroundColor: theme.card, borderColor: `${theme.bookmark}40`, shadowColor: theme.shadow },
      ]}
    >
      {modes.map((item) => {
        const active = mode === item.key;
        return (
          <Pressable
            key={item.key}
            onPress={() => onModeChange(item.key)}
            style={[
              styles.segmentBtn,
              active && styles.segmentBtnActive,
              { backgroundColor: active ? theme.tint : 'transparent' },
            ]}
          >
            <MaterialIcons
              name={item.icon}
              size={16}
              color={active ? theme.bookmark : theme.textSecondary}
            />
            <RtlText
              align="center"
              wrap={false}
              style={{
                color: active ? theme.onTint : theme.textSecondary,
                fontFamily: 'Vazirmatn-Bold',
                fontSize: 12,
              }}
            >
              {t(item.message)}
            </RtlText>
          </Pressable>
        );
      })}
    </RtlView>
  );
});

const styles = StyleSheet.create({
  segment: {
    flexDirection: 'row',
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    padding: 4,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: BorderRadius.full,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  segmentBtnActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 5,
    elevation: 3,
  },
});
