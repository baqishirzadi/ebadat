/**
 * Smart digital tasbih — guided Afghan dhikr sessions.
 * One tap counts; reaching a target advances to the next phrase.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Stack, useNavigation, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { MaterialIcons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';

import CenteredText from '@/components/CenteredText';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import {
  DHIKR_SESSIONS,
  FREE_PHRASES,
  FREE_TARGETS,
  DEFAULT_DHIKR_SESSION_ID,
  DEFAULT_FREE_PHRASE_ID,
  DEFAULT_FREE_TARGET,
  getDhikrSession,
  sessionTargetSum,
  stepsForSession,
  type DhikrSessionId,
  type FreeTarget,
} from '@/data/dhikrSessions';
import { useApp } from '@/context/AppContext';
import { useStats } from '@/context/StatsContext';
import { useI18n } from '@/utils/i18n/useI18n';
import {
  clearLegacyTasbihPrefs,
  loadTasbihPrefs,
  saveTasbihPrefs,
} from '@/utils/tasbihStorage';

const RING = 248;
const STROKE = 8;

function pulseForCount(nextCount: number, target: number): void {
  if (nextCount >= target) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    return;
  }
  if (nextCount === 11 || nextCount === 33) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    return;
  }
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

export default function CounterScreen() {
  const { theme } = useApp();
  const { t, n } = useI18n();
  const { addDhikr } = useStats();
  const navigation = useNavigation();
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [sessionId, setSessionId] = useState<DhikrSessionId>(DEFAULT_DHIKR_SESSION_ID);
  const [stepIndex, setStepIndex] = useState(0);
  const [count, setCount] = useState(0);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [freePhraseId, setFreePhraseId] = useState(DEFAULT_FREE_PHRASE_ID);
  const [freeTarget, setFreeTarget] = useState<FreeTarget>(DEFAULT_FREE_TARGET);
  const [completed, setCompleted] = useState(false);
  const sessionCountedRef = useRef(0);
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockRef = useRef(false);

  const steps = useMemo(
    () => stepsForSession(sessionId, freePhraseId, freeTarget),
    [freePhraseId, freeTarget, sessionId],
  );
  const step = steps[Math.min(stepIndex, steps.length - 1)];
  const target = step?.target ?? 1;
  const sessionCap = sessionTargetSum(steps);
  const session = getDhikrSession(sessionId);

  const snapshot = useCallback(
    () => ({
      sessionId,
      stepIndex,
      count,
      sessionTotal,
      freePhraseId,
      freeTarget,
      completed,
    }),
    [completed, count, freePhraseId, freeTarget, sessionId, sessionTotal, stepIndex],
  );

  const schedulePersist = useCallback((next: ReturnType<typeof snapshot>) => {
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      void saveTasbihPrefs(next);
    }, 180);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void clearLegacyTasbihPrefs();
    void loadTasbihPrefs().then((prefs) => {
      if (cancelled) return;
      setSessionId(prefs.sessionId);
      setStepIndex(prefs.stepIndex);
      setCount(prefs.count);
      setSessionTotal(prefs.sessionTotal);
      setFreePhraseId(prefs.freePhraseId);
      setFreeTarget(prefs.freeTarget);
      setCompleted(prefs.completed);
      setReady(true);
    });
    return () => {
      cancelled = true;
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    schedulePersist(snapshot());
  }, [ready, schedulePersist, snapshot]);

  const resetSession = useCallback(
    (nextSession = sessionId, nextPhrase = freePhraseId, nextTarget = freeTarget) => {
      setSessionId(nextSession);
      setFreePhraseId(nextPhrase);
      setFreeTarget(nextTarget);
      setStepIndex(0);
      setCount(0);
      setSessionTotal(0);
      setCompleted(false);
      sessionCountedRef.current = 0;
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    },
    [freePhraseId, freeTarget, sessionId],
  );

  const handleTap = useCallback(() => {
    if (!ready || completed || !step || lockRef.current) return;
    lockRef.current = true;
    setTimeout(() => {
      lockRef.current = false;
    }, 90);

    const nextCount = count + 1;
    const nextTotal = sessionTotal + 1;
    sessionCountedRef.current += 1;
    addDhikr(1);
    pulseForCount(nextCount, target);

    setCount(nextCount);
    setSessionTotal(nextTotal);

    if (nextCount < target) return;

    const isLast = stepIndex >= steps.length - 1;
    if (isLast) {
      setCompleted(true);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return;
    }
    setStepIndex((i) => i + 1);
    setCount(0);
  }, [addDhikr, completed, count, ready, sessionTotal, step, stepIndex, steps.length, target]);

  const handleUndo = useCallback(() => {
    if (!ready || lockRef.current) return;
    if (sessionCountedRef.current <= 0 && !completed && count <= 0 && stepIndex <= 0) {
      return;
    }

    if (completed) {
      setCompleted(false);
      const last = steps[steps.length - 1];
      setStepIndex(steps.length - 1);
      setCount(Math.max(0, (last?.target ?? 1) - 1));
      setSessionTotal((t0) => Math.max(0, t0 - 1));
      if (sessionCountedRef.current > 0) {
        sessionCountedRef.current -= 1;
        addDhikr(-1);
      }
      void Haptics.selectionAsync();
      return;
    }

    if (count > 0) {
      setCount((c) => c - 1);
      setSessionTotal((t0) => Math.max(0, t0 - 1));
      if (sessionCountedRef.current > 0) {
        sessionCountedRef.current -= 1;
        addDhikr(-1);
      }
      void Haptics.selectionAsync();
      return;
    }

    if (stepIndex > 0) {
      const prev = steps[stepIndex - 1];
      setStepIndex((i) => i - 1);
      setCount(Math.max(0, (prev?.target ?? 1) - 1));
      setSessionTotal((t0) => Math.max(0, t0 - 1));
      if (sessionCountedRef.current > 0) {
        sessionCountedRef.current -= 1;
        addDhikr(-1);
      }
      void Haptics.selectionAsync();
    }
  }, [addDhikr, completed, count, ready, stepIndex, steps]);

  const handleBack = useCallback(() => {
    if (navigation.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/adhkar');
  }, [navigation, router]);

  const progress = completed ? 1 : target > 0 ? Math.min(1, count / target) : 0;
  const r = (RING - STROKE) / 2;
  const circ = 2 * Math.PI * r;
  const accent = theme.tint || '#1b6b45';

  return (
    <View
      testID="ios-counter-ready"
      style={[styles.root, { backgroundColor: theme.background || '#f4f6f5' }]}
    >
      <Stack.Screen
        options={{
          title: t('adhkar.counter'),
          headerStyle: { backgroundColor: theme.background || '#f4f6f5' },
          headerTintColor: theme.text || '#0f172a',
          headerTitleStyle: { color: theme.text || '#0f172a', fontWeight: '600' },
          headerShadowVisible: false,
          presentation: 'modal',
          headerLeft: () => (
            <Pressable onPress={handleBack} hitSlop={10} style={styles.headerBackButton}>
              <MaterialIcons name="arrow-forward" size={24} color={theme.text || '#0f172a'} />
            </Pressable>
          ),
        }}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.sessionRow}
      >
        {DHIKR_SESSIONS.map((item) => {
          const active = item.id === sessionId;
          return (
            <Pressable
              key={item.id}
              onPress={() => {
                if (item.id === sessionId) return;
                resetSession(item.id, freePhraseId, freeTarget);
              }}
              style={[
                styles.sessionChip,
                {
                  backgroundColor: active ? accent : theme.card,
                  borderColor: active ? accent : theme.cardBorder || 'rgba(0,0,0,0.08)',
                },
              ]}
            >
              <CenteredText
                style={[styles.sessionChipText, { color: active ? theme.onTint || '#fff' : theme.text }]}
              >
                {t(item.nameKey)}
              </CenteredText>
            </Pressable>
          );
        })}
      </ScrollView>

      {sessionId === 'free' ? (
        <View style={styles.freeBlock}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.phraseRow}
          >
            {FREE_PHRASES.map((phrase) => {
              const active = phrase.id === freePhraseId;
              return (
                <Pressable
                  key={phrase.id}
                  onPress={() => resetSession('free', phrase.id, freeTarget)}
                  style={[
                    styles.phraseChip,
                    {
                      borderColor: active ? accent : theme.cardBorder || 'rgba(0,0,0,0.08)',
                      backgroundColor: active ? `${accent}18` : theme.card,
                    },
                  ]}
                >
                  <CenteredText style={[styles.phraseChipText, { color: theme.text }]}>
                    {phrase.arabic}
                  </CenteredText>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.targetRow}>
            {FREE_TARGETS.map((value) => {
              const active = value === freeTarget;
              return (
                <Pressable
                  key={value}
                  onPress={() => resetSession('free', freePhraseId, value)}
                  style={[
                    styles.targetChip,
                    {
                      backgroundColor: active ? accent : theme.card,
                      borderColor: active ? accent : theme.cardBorder || 'rgba(0,0,0,0.08)',
                    },
                  ]}
                >
                  <CenteredText style={{ color: active ? theme.onTint || '#fff' : theme.text, fontWeight: '700' }}>
                    {n(value)}
                  </CenteredText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <CenteredText style={[styles.stepLabel, { color: theme.textSecondary }]}>
        {completed
          ? t('dhikr.sessionDone')
          : t('dhikr.stepOf', { current: n(stepIndex + 1), total: n(steps.length) })}
      </CenteredText>

      <CenteredText style={[styles.arabic, { color: theme.arabicText || theme.text }]}>
        {step?.arabic ?? ''}
      </CenteredText>
      <CenteredText style={[styles.meaning, { color: theme.translationText || theme.textSecondary }]}>
        {step ? t(step.meaningKey) : ''}
      </CenteredText>

      <Pressable
        testID="ios-counter-tap-area"
        onPress={completed ? () => resetSession() : handleTap}
        style={styles.tapWrap}
        accessibilityRole="button"
        accessibilityLabel={completed ? t('dhikr.again') : t('tasbih.hint')}
      >
        <Svg width={RING} height={RING}>
          <Circle
            cx={RING / 2}
            cy={RING / 2}
            r={r}
            stroke={theme.divider || 'rgba(15,23,42,0.08)'}
            strokeWidth={STROKE}
            fill="none"
          />
          <Circle
            cx={RING / 2}
            cy={RING / 2}
            r={r}
            stroke={accent}
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${circ} ${circ}`}
            strokeDashoffset={circ * (1 - progress)}
            strokeLinecap="round"
            transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
          />
        </Svg>
        <View style={styles.countBlock} pointerEvents="none">
          {completed ? (
            <>
              <CenteredText style={[styles.doneTitle, { color: accent }]}>
                {t('dhikr.sessionDone')}
              </CenteredText>
              <CenteredText style={[styles.doneSub, { color: theme.textSecondary }]}>
                {t('dhikr.sessionTotal', { count: n(sessionTotal) })}
              </CenteredText>
              <CenteredText style={[styles.hint, { color: theme.textSecondary }]}>
                {t('dhikr.again')}
              </CenteredText>
            </>
          ) : (
            <>
              <CenteredText style={[styles.count, { color: theme.text }]}>{n(count)}</CenteredText>
              <CenteredText style={[styles.of, { color: theme.textSecondary }]}>
                {t('tasbih.of', { count: n(target) })}
              </CenteredText>
            </>
          )}
        </View>
      </Pressable>

      {!completed ? (
        <CenteredText style={[styles.hint, { color: theme.textSecondary }]}>
          {t('tasbih.hint')}
        </CenteredText>
      ) : null}

      <View style={styles.footer}>
        <View style={styles.stat}>
          <CenteredText style={[styles.statValue, { color: theme.text }]}>
            {n(sessionTotal)}
          </CenteredText>
          <CenteredText style={[styles.statLabel, { color: theme.textSecondary }]}>
            {t('tasbih.totalLabel')}
          </CenteredText>
        </View>
        <View style={styles.stat}>
          <CenteredText style={[styles.statValue, { color: theme.text }]}>
            {n(sessionCap)}
          </CenteredText>
          <CenteredText style={[styles.statLabel, { color: theme.textSecondary }]}>
            {t(session.nameKey)}
          </CenteredText>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={handleUndo}
          style={[styles.actionBtn, { borderColor: theme.cardBorder || 'rgba(0,0,0,0.08)', backgroundColor: theme.card }]}
          accessibilityRole="button"
          accessibilityLabel={t('dhikr.undo')}
        >
          <MaterialIcons name="undo" size={20} color={theme.text} />
          <CenteredText style={[styles.actionText, { color: theme.text }]}>{t('dhikr.undo')}</CenteredText>
        </Pressable>
        <Pressable
          onPress={() => resetSession()}
          style={[styles.actionBtn, { borderColor: theme.cardBorder || 'rgba(0,0,0,0.08)', backgroundColor: theme.card }]}
          accessibilityRole="button"
          accessibilityLabel={t('tasbih.reset')}
        >
          <MaterialIcons name="refresh" size={20} color={theme.text} />
          <CenteredText style={[styles.actionText, { color: theme.text }]}>{t('tasbih.reset')}</CenteredText>
        </Pressable>
      </View>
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
  sessionRow: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: 8,
    alignItems: 'center',
  },
  sessionChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  sessionChipText: {
    fontSize: Typography.ui.caption,
    fontWeight: '600',
  },
  freeBlock: {
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  phraseRow: {
    paddingHorizontal: Spacing.md,
    gap: 8,
  },
  phraseChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    maxWidth: 220,
  },
  phraseChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  targetRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: Spacing.md,
  },
  targetChip: {
    minWidth: 64,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  stepLabel: {
    marginTop: Spacing.md,
    fontSize: Typography.ui.caption,
    fontWeight: '600',
  },
  arabic: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    fontSize: 28,
    lineHeight: 44,
    fontWeight: '600',
    textAlign: 'center',
  },
  meaning: {
    marginTop: 4,
    paddingHorizontal: Spacing.lg,
    fontSize: Typography.ui.caption,
    textAlign: 'center',
  },
  tapWrap: {
    alignSelf: 'center',
    marginTop: Spacing.md,
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBlock: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  count: {
    fontSize: 56,
    fontWeight: '700',
    lineHeight: 68,
  },
  of: {
    marginTop: 2,
    fontSize: Typography.ui.caption,
  },
  doneTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  doneSub: {
    marginTop: 6,
    fontSize: Typography.ui.caption,
  },
  hint: {
    marginTop: Spacing.sm,
    fontSize: Typography.ui.caption,
  },
  footer: {
    marginTop: 'auto',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 36,
    paddingTop: Spacing.md,
  },
  stat: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
  },
  statLabel: {
    marginTop: 2,
    fontSize: 11,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  actionText: {
    fontSize: Typography.ui.caption,
    fontWeight: '600',
  },
});
