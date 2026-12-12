/**
 * Digital tasbih — real strand: عدسک every 11, کرکوش, mix sets, jump-free pull.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Stack, useNavigation, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { MaterialIcons } from '@expo/vector-icons';

import { TasbihPattern } from '@/components/tasbih/TasbihPattern';
import { TasbihShelf } from '@/components/tasbih/TasbihShelf';
import { TasbihStatsCard } from '@/components/tasbih/TasbihStatsCard';
import { TasbihStrand } from '@/components/tasbih/TasbihStrand';
import CenteredText from '@/components/CenteredText';
import { Spacing, Typography } from '@/constants/theme';
import {
  DEFAULT_TASBIH_LENGTH,
  DEFAULT_TASBIH_SET_ID,
  dividerSizeAt,
  getTasbihSet,
  type TasbihLength,
  type TasbihSetId,
} from '@/data/tasbih';
import { useApp } from '@/context/AppContext';
import { useStats } from '@/context/StatsContext';
import { useI18n } from '@/utils/i18n/useI18n';
import { loadTasbihPrefs, saveTasbihPrefs } from '@/utils/tasbihStorage';

function pulseForSet(setId: TasbihSetId, nextCount: number, length: TasbihLength): void {
  const set = getTasbihSet(setId);
  const completedRound = nextCount % length === 0;
  const landedIndex = (nextCount - 1 + length) % length;
  const divider = dividerSizeAt(landedIndex, length);

  if (completedRound) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    return;
  }
  if (divider !== 'none') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    return;
  }
  const style =
    set.haptic === 'heavy'
      ? Haptics.ImpactFeedbackStyle.Medium
      : set.haptic === 'medium'
        ? Haptics.ImpactFeedbackStyle.Light
        : Haptics.ImpactFeedbackStyle.Soft;
  void Haptics.impactAsync(style);
}

export default function CounterScreen() {
  const { theme } = useApp();
  const { t } = useI18n();
  const { addDhikr } = useStats();
  const navigation = useNavigation();
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [setId, setSetId] = useState<TasbihSetId>(DEFAULT_TASBIH_SET_ID);
  const [length, setLength] = useState<TasbihLength>(DEFAULT_TASBIH_LENGTH);
  const [count, setCount] = useState(0);
  const sessionCountedRef = useRef(0);
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const set = getTasbihSet(setId);
  const rounds = Math.floor(count / length);
  const positionInRound = count === 0 ? 0 : ((count - 1) % length) + 1;

  useEffect(() => {
    let cancelled = false;
    void loadTasbihPrefs().then((prefs) => {
      if (cancelled) return;
      setSetId(prefs.setId);
      setLength(prefs.length);
      setCount(prefs.count);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const schedulePersist = useCallback(
    (next: { setId: TasbihSetId; length: TasbihLength; count: number }) => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
      persistTimer.current = setTimeout(() => {
        void saveTasbihPrefs(next);
      }, 200);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    schedulePersist({ setId, length, count });
  }, [count, length, ready, schedulePersist, setId]);

  const handleAdvance = useCallback(() => {
    setCount((prev) => {
      const next = prev + 1;
      sessionCountedRef.current += 1;
      addDhikr(1);
      pulseForSet(setId, next, length);
      return next;
    });
  }, [addDhikr, length, setId]);

  const handleUndo = useCallback(() => {
    setCount((prev) => {
      if (prev <= 0) return 0;
      if (sessionCountedRef.current > 0) {
        sessionCountedRef.current -= 1;
        addDhikr(-1);
      }
      void Haptics.selectionAsync();
      return prev - 1;
    });
  }, [addDhikr]);

  const handleReset = useCallback(() => {
    setCount(0);
    sessionCountedRef.current = 0;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    schedulePersist({ setId, length, count: 0 });
  }, [length, schedulePersist, setId]);

  const handleSelectSet = useCallback((id: TasbihSetId) => {
    setSetId(id);
    void Haptics.selectionAsync();
  }, []);

  const handleSelectLength = useCallback((nextLength: TasbihLength) => {
    setLength(nextLength);
    setCount(0);
    sessionCountedRef.current = 0;
    void Haptics.selectionAsync();
  }, []);

  const handleBack = useCallback(() => {
    if (navigation.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/adhkar');
  }, [navigation, router]);

  return (
    <View
      testID="ios-counter-ready"
      style={[styles.root, { backgroundColor: theme.background || '#f7f8fa' }]}
    >
      <TasbihPattern />

      <Stack.Screen
        options={{
          title: t('adhkar.counter'),
          headerStyle: { backgroundColor: '#ffffff' },
          headerTintColor: '#0f172a',
          headerTitleStyle: { color: '#0f172a', fontWeight: '600' },
          headerShadowVisible: false,
          presentation: 'modal',
          headerLeft: () => (
            <Pressable onPress={handleBack} hitSlop={10} style={styles.headerBackButton}>
              <MaterialIcons name="arrow-forward" size={24} color="#0f172a" />
            </Pressable>
          ),
        }}
      />

      <TasbihStatsCard
        position={positionInRound}
        length={length}
        rounds={rounds}
        total={count}
        accent={set.accent}
        onReset={handleReset}
      />

      <CenteredText style={styles.hint}>{t('tasbih.hint')}</CenteredText>

      <View style={styles.strandSlot}>
        {ready ? (
          <TasbihStrand
            set={set}
            length={length}
            count={count}
            onAdvance={handleAdvance}
            onUndo={handleUndo}
          />
        ) : (
          <View style={styles.strandPlaceholder} />
        )}
      </View>

      <CenteredText style={styles.stoneName}>{t(set.nameKey)}</CenteredText>

      <TasbihShelf
        setId={setId}
        length={length}
        accent={set.accent}
        onSelectSet={handleSelectSet}
        onSelectLength={handleSelectLength}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingBottom: Spacing.lg,
  },
  headerBackButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: {
    fontSize: Typography.ui.caption,
    color: '#94a3b8',
    marginTop: Spacing.sm,
  },
  strandSlot: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 320,
  },
  strandPlaceholder: {
    height: 440,
  },
  stoneName: {
    fontSize: Typography.ui.caption,
    color: '#64748b',
    marginBottom: Spacing.xs,
    fontWeight: '600',
  },
});
