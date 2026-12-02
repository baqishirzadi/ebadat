/**
 * QuranGateway — three sacred doors under the date card.
 *
 * قرآنکریم | ترجمه | تفسیر, each behind an eight-point star medallion with a
 * hand-drawn Islamic glyph. Tapping a door sets that reading mode and opens
 * the shared last-read ayah in the reader (not the surah list).
 */

import { router } from 'expo-router';
import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp, useReadingPosition } from '@/context/AppContext';
import type { QuranReadingMode } from '@/types/quran';
import type { UiMessageKey } from '@/utils/i18n/catalog';
import { useI18n } from '@/utils/i18n/useI18n';
import { openQuranInMode, resolveResumeAyah } from '@/utils/quranOpen';

const GOLD = '#d4af37';

interface GlyphColors {
  stroke: string;
  accent: string;
}

/** Eight-point star medallion: two rounded squares, one turned 45 degrees. */
function StarMedallion({
  active,
  tint,
  children,
}: {
  active: boolean;
  tint: string;
  children: React.ReactNode;
}) {
  const fill = active ? GOLD : tint;
  return (
    <Svg width={58} height={58} viewBox="0 0 64 64">
      <G>
        <Rect
          x={16}
          y={16}
          width={32}
          height={32}
          rx={7}
          fill={fill}
          fillOpacity={active ? 0.24 : 0.1}
          stroke={fill}
          strokeOpacity={active ? 0.9 : 0.38}
          strokeWidth={1.4}
        />
        <Rect
          x={16}
          y={16}
          width={32}
          height={32}
          rx={7}
          transform="rotate(45 32 32)"
          fill={fill}
          fillOpacity={active ? 0.24 : 0.1}
          stroke={fill}
          strokeOpacity={active ? 0.9 : 0.38}
          strokeWidth={1.4}
        />
      </G>
      {children}
    </Svg>
  );
}

/**
 * Open mushaf in the same family as its neighbours: identical book outline
 * and stroke weight, distinguished only by the crescent and star resting
 * over the spine and a single script line on each page.
 */
function MushafGlyph({ stroke, accent }: GlyphColors) {
  return (
    <G fill="none" strokeLinecap="round">
      <Path
        d="M32 25c-3.8-3.4-9-4.4-13.5-3.4v19C23 39.6 28.2 40.6 32 44c3.8-3.4 9-4.4 13.5-3.4v-19C41 20.6 35.8 21.6 32 25Z"
        stroke={stroke}
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      <Path d="M32 25v19" stroke={stroke} strokeWidth={1.4} strokeOpacity={0.65} />
      <Path d="M22 36.8c2.4-.7 4.8-.5 7 .7M35 37.5c2.2-1.2 4.6-1.4 7-.7" stroke={accent} strokeWidth={1.6} />
      <Path
        d="M33.9 26.8a4.6 4.6 0 1 0 1.7 7.9 5.8 5.8 0 1 1-1.7-7.9Z"
        fill={accent}
        stroke="none"
      />
      <Path d="M36.9 26.2l.7 1.5 1.5.7-1.5.7-.7 1.5-.7-1.5-1.5-.7 1.5-.7Z" fill={accent} stroke="none" />
    </G>
  );
}

/** Open book whose two pages carry script lines in two hands. */
function TranslationGlyph({ stroke, accent }: GlyphColors) {
  return (
    <G fill="none" strokeLinecap="round">
      <Path
        d="M32 25c-3.8-3.4-9-4.4-13.5-3.4v19C23 39.6 28.2 40.6 32 44c3.8-3.4 9-4.4 13.5-3.4v-19C41 20.6 35.8 21.6 32 25Z"
        stroke={stroke}
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      <Path d="M32 25v19" stroke={stroke} strokeWidth={1.4} strokeOpacity={0.65} />
      <Path d="M22 27.2c2.4-.7 4.8-.5 7 .7M22 32c2.4-.7 4.8-.5 7 .7M22 36.8c2.4-.7 4.8-.5 7 .7" stroke={accent} strokeWidth={1.6} />
      <Path d="M35 27.9c2.2-1.2 4.6-1.4 7-.7M35 32.7c2.2-1.2 4.6-1.4 7-.7M35 37.5c2.2-1.2 4.6-1.4 7-.7" stroke={accent} strokeWidth={1.6} />
      <Circle cx={25.4} cy={23.9} r={1.15} fill={accent} stroke="none" />
      <Circle cx={38.6} cy={23.9} r={1.15} fill={accent} stroke="none" />
    </G>
  );
}

/** Open book lit from above: the light of explanation over the page. */
function TafsirGlyph({ stroke, accent }: GlyphColors) {
  return (
    <G fill="none" strokeLinecap="round">
      <Circle cx={32} cy={18.5} r={3.1} fill={accent} stroke="none" />
      <Path
        d="M32 11.8v2.6M24.8 13.4l1.8 1.9M39.2 13.4l-1.8 1.9M22.4 19.4h2.6M41.6 19.4H39"
        stroke={accent}
        strokeWidth={1.6}
      />
      <Path
        d="M32 31c-3.8-3.4-9-4.4-13.5-3.4v15.4C23 42 28.2 43 32 46.4 35.8 43 41 42 45.5 43V27.6C41 26.6 35.8 27.6 32 31Z"
        stroke={stroke}
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      <Path d="M32 31v15.4" stroke={stroke} strokeWidth={1.4} strokeOpacity={0.65} />
      <Path d="M22.2 33.4c2.3-.6 4.6-.4 6.8.7M22.2 37.8c2.3-.6 4.6-.4 6.8.7M35 34.1c2.2-1.1 4.5-1.3 6.8-.7M35 38.5c2.2-1.1 4.5-1.3 6.8-.7" stroke={accent} strokeWidth={1.5} />
    </G>
  );
}

const DOORS: {
  mode: QuranReadingMode;
  labelKey: UiMessageKey;
  testID: string;
  Glyph: React.ComponentType<GlyphColors>;
}[] = [
  { mode: 'hifz15', labelKey: 'quran.reading.hifz16.chip', testID: 'home-quran-gateway-quran', Glyph: MushafGlyph },
  { mode: 'translation', labelKey: 'quran.reading.translation', testID: 'home-quran-gateway-translation', Glyph: TranslationGlyph },
  { mode: 'tafsir', labelKey: 'quran.reading.tafsir.chip', testID: 'home-quran-gateway-tafsir', Glyph: TafsirGlyph },
];

function QuranGatewayInner() {
  const { theme, state, setQuranReadingMode } = useApp();
  const { position } = useReadingPosition();
  const { t, n, isLatin } = useI18n();
  const activeMode: QuranReadingMode =
    state.preferences.quranReadingMode ?? (state.preferences.hifz16Line === false ? 'translation' : 'hifz15');
  const resume = useMemo(() => resolveResumeAyah(position), [position]);
  const resumeCaption = useMemo(
    () => `${t('quran.search.surahLabel', { number: n(resume.surah) })} • ${t('quran.ayahLabel', { number: n(resume.ayah) })}`,
    [n, resume.ayah, resume.surah, t],
  );

  const openDoor = useCallback((mode: QuranReadingMode) => {
    openQuranInMode({
      router,
      setQuranReadingMode,
      mode,
      position,
    });
  }, [position, setQuranReadingMode]);

  return (
    <View style={styles.wrap}>
      <RtlView
        testID="home-quran-gateway"
        style={[
          styles.card,
          styles.shadow,
          { backgroundColor: theme.card, borderColor: `${theme.bookmark}59`, shadowColor: theme.shadow },
        ]}
      >
        {DOORS.map((door, index) => {
          const active = activeMode === door.mode;
          const { Glyph } = door;
          return (
            <React.Fragment key={door.mode}>
              {index > 0 ? (
                <View style={[styles.divider, { backgroundColor: `${theme.bookmark}38` }]} />
              ) : null}
              <Pressable
                testID={door.testID}
                accessibilityRole="button"
                accessibilityLabel={`${t(door.labelKey)} — ${resumeCaption}`}
                accessibilityState={{ selected: active }}
                onPress={() => openDoor(door.mode)}
                style={({ pressed }) => [styles.door, pressed && styles.doorPressed]}
              >
                <StarMedallion active={active} tint={theme.tint}>
                  <Glyph stroke={theme.tint} accent={theme.bookmark} />
                </StarMedallion>
                <RtlText
                  align="center"
                  wrap={false}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={[
                    styles.label,
                    isLatin && styles.labelLatin,
                    { color: active ? theme.tint : theme.text },
                  ]}
                >
                  {t(door.labelKey)}
                </RtlText>
                <View
                  style={[
                    styles.activeDot,
                    { backgroundColor: active ? theme.bookmark : 'transparent' },
                  ]}
                />
              </Pressable>
            </React.Fragment>
          );
        })}
      </RtlView>
      <RtlText
        testID="home-quran-gateway-resume"
        align="center"
        wrap={false}
        numberOfLines={1}
        style={[styles.resumeCaption, { color: theme.textSecondary }]}
      >
        {resumeCaption}
      </RtlText>
    </View>
  );
}

export const QuranGateway = memo(QuranGatewayInner);

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderWidth: 1,
    borderRadius: BorderRadius.xl,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xs,
  },
  shadow: {
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 7,
    elevation: 4,
  },
  door: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingHorizontal: 2,
  },
  doorPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.97 }],
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'center',
    height: 56,
  },
  label: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.subtitle,
    lineHeight: 22,
  },
  labelLatin: {
    fontFamily: undefined,
    fontWeight: '700',
    fontSize: Typography.ui.body,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  resumeCaption: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    lineHeight: 18,
    paddingHorizontal: Spacing.xs,
  },
});
