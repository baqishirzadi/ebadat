/**
 * Smart digital tasbih — guided Afghan dhikr sessions.
 * One tap, or volume-down, counts; volume-up undoes.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useNavigation, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { MaterialIcons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { VolumeManager } from 'react-native-volume-manager';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
import { getQuranFontFamily } from '@/hooks/useFonts';
import { useI18n } from '@/utils/i18n/useI18n';
import {
  clearLegacyTasbihPrefs,
  loadTasbihPrefs,
  saveTasbihPrefs,
} from '@/utils/tasbihStorage';

const RING = 216;
const STROKE = 11;
const QURAN_FONT = getQuranFontFamily();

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
  useKeepAwake('dhikr-counter');

  const { theme } = useApp();
  const insets = useSafeAreaInsets();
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
  const tapRef = useRef<() => void>(() => {});
  const undoRef = useRef<() => void>(() => {});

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

  tapRef.current = completed ? () => resetSession() : handleTap;
  undoRef.current = handleUndo;

  useEffect(() => {
    let lastVolume: number | null = null;
    let restoring = false;
    let cancelled = false;

    void VolumeManager.showNativeVolumeUI({ enabled: false }).catch(() => {});
    void VolumeManager.getVolume()
      .then((result) => {
        if (!cancelled) lastVolume = result.volume;
      })
      .catch(() => {});

    const sub = VolumeManager.addVolumeListener((result) => {
      if (restoring) return;
      const next = result.volume;
      if (lastVolume == null) {
        lastVolume = next;
        return;
      }
      const delta = next - lastVolume;
      if (Math.abs(delta) < 0.001) return;
      const previous = lastVolume;
      lastVolume = previous;
      restoring = true;
      void VolumeManager.setVolume(previous)
        .catch(() => {})
        .finally(() => {
          restoring = false;
        });
      if (delta < 0) tapRef.current();
      else undoRef.current();
    });

    return () => {
      cancelled = true;
      sub.remove();
      void VolumeManager.showNativeVolumeUI({ enabled: true }).catch(() => {});
    };
  }, []);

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
  const countLabel = completed ? t('dhikr.again') : t('tasbih.hint');

  return (
    <View
      testID="ios-counter-ready"
      style={[
        styles.root,
        {
          backgroundColor: theme.background || '#f4f6f5',
          paddingTop: insets.top + 10,
          paddingBottom: Math.max(insets.bottom, 12),
        },
      ]}
    >
      <Stack.Screen options={{ headerShown: false, presentation: 'modal' }} />

      <View style={styles.topBar}>
        <Pressable
          onPress={handleBack}
          hitSlop={8}
          style={[styles.backBtn, { backgroundColor: theme.card, borderColor: theme.cardBorder || 'rgba(0,0,0,0.08)' }]}
          accessibilityRole="button"
          accessibilityLabel={t('dhikr.undo')}
        >
          <MaterialIcons name="arrow-forward" size={22} color={theme.text} />
        </Pressable>
        <View style={styles.topTitles}>
          <CenteredText style={[styles.topTitle, { color: theme.text }]}>{t('adhkar.counter')}</CenteredText>
          <CenteredText style={[styles.topSubtitle, { color: theme.textSecondary }]}>
            {t(session.nameKey)}
          </CenteredText>
        </View>
        <View style={styles.topSpacer} />
      </View>

      <Pressable
        testID="ios-counter-tap-area"
        onPress={completed ? () => resetSession() : handleTap}
        style={styles.countSurface}
        accessibilityRole="button"
        accessibilityLabel={countLabel}
      >
        <View style={[styles.hero, { backgroundColor: accent }]}>
          <View style={styles.heroMeta}>
            <View style={styles.heroPill}>
              <CenteredText style={[styles.heroPillText, { color: theme.onTint || '#fff' }]}>
                {completed
                  ? t('dhikr.sessionDone')
                  : t('dhikr.stepOf', { current: n(stepIndex + 1), total: n(steps.length) })}
              </CenteredText>
            </View>
            <CenteredText style={[styles.heroSession, { color: theme.onTint || '#fff' }]}>
              {t(session.nameKey)}
            </CenteredText>
          </View>
          <CenteredText
            style={[styles.arabic, { color: theme.onTint || '#fff', fontFamily: QURAN_FONT }]}
          >
            {step?.arabic ?? ''}
          </CenteredText>
          <View style={[styles.goldLine, { backgroundColor: theme.accent || '#d4af37' }]} />
          <CenteredText style={[styles.meaning, { color: theme.onTint || '#fff' }]}>
            {step ? t(step.meaningKey) : ''}
          </CenteredText>
        </View>

        <View style={styles.tapWrap}>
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
          <View
            style={[
              styles.ringInner,
              { backgroundColor: theme.card, borderColor: theme.divider || 'rgba(0,0,0,0.06)' },
            ]}
            pointerEvents="none"
          />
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
        </View>

        <View style={styles.beadsRow} pointerEvents="none">
          {Array.from({ length: 10 }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.bead,
                {
                  backgroundColor:
                    i < Math.round(progress * 10) ? accent : theme.divider || 'rgba(0,0,0,0.10)',
                },
              ]}
            />
          ))}
        </View>

        {!completed ? (
          <View
            style={[
              styles.hintPill,
              { backgroundColor: theme.card, borderColor: theme.cardBorder || 'rgba(0,0,0,0.08)' },
            ]}
          >
            <MaterialIcons name="touch-app" size={16} color={accent} />
            <CenteredText style={[styles.hint, { color: theme.textSecondary }]}>
              {t('tasbih.hint')}
            </CenteredText>
          </View>
        ) : null}

        <CenteredText style={[styles.statsLine, { color: theme.textSecondary }]}>
          {`${t('tasbih.totalLabel')}: ${n(sessionTotal)}  •  ${t(session.nameKey)}: ${n(sessionCap)}`}
        </CenteredText>
      </Pressable>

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
                  <CenteredText
                    style={[styles.phraseChipText, { color: theme.text, fontFamily: QURAN_FONT }]}
                  >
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
                  <CenteredText
                    style={{ color: active ? theme.onTint || '#fff' : theme.text, fontWeight: '700' }}
                  >
                    {n(value)}
                  </CenteredText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <View
        style={[
          styles.sessionsPanel,
          { backgroundColor: theme.card, borderColor: theme.cardBorder || 'rgba(0,0,0,0.08)' },
        ]}
      >
        <CenteredText style={[styles.sessionsLabel, { color: theme.textSecondary }]}>
          {t('dhikr.sessions')}
        </CenteredText>
        <View style={styles.sessionWrap}>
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
                    backgroundColor: active ? accent : theme.background,
                    borderColor: active ? accent : theme.cardBorder || 'rgba(0,0,0,0.08)',
                  },
                ]}
              >
                <CenteredText
                  style={[
                    styles.sessionChipText,
                    { color: active ? theme.onTint || '#fff' : theme.text },
                  ]}
                >
                  {t(item.nameKey)}
                </CenteredText>
              </Pressable>
            );
          })}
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
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    gap: 12,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitles: {
    flex: 1,
    alignItems: 'center',
  },
  topTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  topSubtitle: {
    marginTop: 1,
    fontSize: 12,
  },
  topSpacer: {
    width: 44,
  },
  hero: {
    alignSelf: 'stretch',
    marginHorizontal: Spacing.md,
    marginTop: 12,
    borderRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 16,
    alignItems: 'center',
  },
  heroMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
  },
  heroPill: {
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  heroSession: {
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.9,
  },
  goldLine: {
    width: 38,
    height: 3,
    borderRadius: 2,
    marginTop: 8,
  },
  sessionsPanel: {
    marginHorizontal: Spacing.md,
    marginTop: 12,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
  },
  sessionsLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  sessionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  sessionChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  sessionChipText: {
    fontSize: 12,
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
    maxWidth: 240,
  },
  phraseChipText: {
    fontSize: 16,
    lineHeight: 28,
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
  countSurface: {
    flex: 1,
    alignItems: 'center',
  },
  arabic: {
    marginTop: 10,
    paddingHorizontal: 4,
    fontSize: 30,
    lineHeight: 50,
    textAlign: 'center',
  },
  meaning: {
    marginTop: 8,
    paddingHorizontal: 4,
    fontSize: Typography.ui.caption,
    lineHeight: 20,
    textAlign: 'center',
    opacity: 0.92,
  },
  tapWrap: {
    marginTop: 12,
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringInner: {
    position: 'absolute',
    width: RING - 34,
    height: RING - 34,
    borderRadius: (RING - 34) / 2,
    borderWidth: 1,
  },
  beadsRow: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 14,
  },
  bead: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  hintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    borderWidth: 1,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  countBlock: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  count: {
    fontSize: 76,
    fontWeight: '700',
    lineHeight: 88,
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
    fontSize: Typography.ui.caption,
  },
  statsLine: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginTop: Spacing.sm,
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
