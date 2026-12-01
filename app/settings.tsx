/**
 * Settings Screen
 * Theme, font, prayer, and notification settings
 * All text in Dari - No English
 */

import { ScreenHeader } from '@/components/ui/ScreenHeader';
import {
  BorderRadius,
  DariFontFamily,
  DariFonts,
  PashtoFontFamily,
  PashtoFonts,
  QuranFontFamily,
  QuranFonts,
  Spacing,
  ThemeMode,
  Themes,
  Typography,
} from '@/constants/theme';
import { useApp, useLocalizedFontPreferences } from '@/context/AppContext';
import { usePrayer } from '@/context/PrayerContext';
import { useMadhhab } from '@/hooks/useMadhhab';
import { getQuranFontFamily } from '@/hooks/useFonts';
import { CalculationMethods } from '@/utils/prayerTimes';
import { MADHHAB_KEYS, isHanafiMadhhab, madhhabLabel } from '@/utils/madhhab';
import { persistMadhhab } from '@/utils/madhhabStorage';
import { gregorianToDisplayDiyanetHijri } from '@/utils/diyanetHijri';
import { gregorianToDisplayHijri } from '@/utils/hijriOffset';
import { hijriMonthName } from '@/utils/islamicCalendar';
import { formatNumber } from '@/utils/numbers';
import { translateUi, type UiMessageKey } from '@/utils/i18n/catalog';
import { APP_LANGUAGES, APP_LANGUAGE_ORDER } from '@/utils/i18n/languages';
import { languageChoiceStyle } from '@/utils/i18n/languageChoiceStyle';
import { tUi } from '@/utils/i18n/ui';
import { MaterialIcons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';

import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LocalizedText } from '@/components/ui/LocalizedText';
import { forwardChevronName, rowStyle } from '@/utils/i18n/direction';

export default function SettingsScreen() {
  const {
    theme,
    themeMode,
    state,
    setTheme,
    setAppLanguage,
    setQuranFont,
    setDariFont,
    setPashtoFont,
    setTranslationLanguage,
    setTafsirSourceId,
    setArabicFontSize,
    setTranslationFontSize,
    layoutRestartPending,
  } = useApp();
  const { updateSettings, state: prayerState } = usePrayer();
  const madhhab = useMadhhab();
  const uiLanguage = state.preferences.appLanguage;
  const fonts = useLocalizedFontPreferences();
  const directionalRow = rowStyle(uiLanguage);
  const forwardChevron = forwardChevronName(uiLanguage);
  const calculationMethod = prayerState.settings.calculationMethod;
  const router = useRouter();
  const { section } = useLocalSearchParams<{ section?: string | string[] }>();
  const initialSection = Array.isArray(section) ? section[0] : section;
  const [expandedSection, setExpandedSection] = useState<string | null>(initialSection === 'quran' ? 'quranFont' : null);

  const themes: { id: ThemeMode; name: string; icon: string }[] = useMemo(
    () => [
      { id: 'light', name: 'روشن', icon: 'light-mode' },
      { id: 'night', name: 'شب (سیاه)', icon: 'dark-mode' },
      { id: 'sapphire', name: 'سرمه‌ای', icon: 'water' },
      { id: 'burgundy', name: 'زرشکی', icon: 'menu-book' },
    ],
    [],
  );

  const dariFonts: { id: DariFontFamily; name: string; sample: string }[] = useMemo(
    () => [
      { id: 'vazirmatn', name: DariFonts.vazirmatn.displayNameDari, sample: 'به نام خداوند' },
      { id: 'amiri', name: DariFonts.amiri.displayNameDari, sample: 'به نام خداوند' },
      { id: 'naskh', name: DariFonts.naskh.displayNameDari, sample: 'به نام خداوند' },
    ],
    [],
  );

  const quranFonts: { id: QuranFontFamily; name: string; sample: string }[] = useMemo(
    () => [
      {
        id: 'indopak',
        name: QuranFonts.indopak.displayNameDari,
        sample: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      },
      {
        id: 'scheherazade',
        name: QuranFonts.scheherazade.displayNameDari,
        sample: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      },
      {
        id: 'qpcHafs',
        name: QuranFonts.qpcHafs.displayNameDari,
        sample: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      },
    ],
    [],
  );

  const pashtoFonts: { id: PashtoFontFamily; name: string; sample: string }[] = useMemo(
    () => [
      { id: 'naskh', name: PashtoFonts.naskh.displayNamePashto, sample: 'د خدای په نوم' },
      { id: 'amiri', name: PashtoFonts.amiri.displayNamePashto, sample: 'د خدای په نوم' },
    ],
    [],
  );

  const fontSizes: { id: 'small' | 'medium' | 'large' | 'xlarge'; name: string }[] = useMemo(
    () => [
      { id: 'small', name: 'کوچک' },
      { id: 'medium', name: 'متوسط' },
      { id: 'large', name: 'بزرگ' },
      { id: 'xlarge', name: 'خیلی بزرگ' },
    ],
    [],
  );

  const visibleQuranFonts = quranFonts;

  const showDariFont =
    uiLanguage === 'dari'
    || state.preferences.showTranslation === 'dari'
    || state.preferences.tafsirSourceId === 'anwar';
  const showPashtoFont =
    uiLanguage === 'pashto'
    || state.preferences.showTranslation === 'pashto'
    || state.preferences.tafsirSourceId === 'mokhtasar-pashto';
  const translationOptions: { id: 'none' | 'dari' | 'pashto' | 'turkish' | 'english'; name: string }[] = [
    { id: 'none', name: 'بدون ترجمه' },
    { id: 'dari', name: 'فارسی (دری) - انور بدخشانی' },
    { id: 'pashto', name: 'پښتو' },
    { id: 'turkish', name: 'ترکی' },
    { id: 'english', name: 'انگلیسی' },
  ];
  const tafsirOptions: { id: 'anwar' | 'mokhtasar-pashto'; name: string }[] = [
    { id: 'anwar', name: 'انوار القرآن (دری) — عبدالرؤوف مخلص' },
    { id: 'mokhtasar-pashto', name: 'المختصر (پشتو) — مرکز تفسیر' },
  ];

  const calculationMethods = useMemo(
    () => {
      const labels: Record<string, UiMessageKey> = {
        Karachi: 'settings.method.karachi',
        MWL: 'settings.method.mwl',
        ISNA: 'settings.method.isna',
        Egypt: 'settings.method.egypt',
        Makkah: 'settings.method.makkah',
        Tehran: 'settings.method.tehran',
      };
      return Object.keys(CalculationMethods).map((key) => ({
        id: key,
        name: labels[key] ? translateUi(labels[key], uiLanguage) : key,
      }));
    },
    [uiLanguage],
  );

  const toggleSection = useCallback((section: string) => {
    setExpandedSection((current) => (current === section ? null : section));
  }, []);

  const hijriOffsetDays = prayerState.settings.hijriOffsetDays ?? 0;
  const previewHijri = uiLanguage === 'turkish'
    ? gregorianToDisplayDiyanetHijri(new Date(), hijriOffsetDays)
    : gregorianToDisplayHijri(new Date(), hijriOffsetDays);
  const hijriPreview = `${formatNumber(previewHijri.day, uiLanguage)} ${hijriMonthName(previewHijri, uiLanguage)} ${formatNumber(previewHijri.year, uiLanguage)}`;
  const hijriOffsetLabelKey: UiMessageKey =
    hijriOffsetDays === -2
      ? 'settings.hijriOffset.minus2'
      : hijriOffsetDays === -1
        ? 'settings.hijriOffset.minus1'
        : hijriOffsetDays === 1
          ? 'settings.hijriOffset.plus1'
          : hijriOffsetDays === 2
            ? 'settings.hijriOffset.plus2'
            : 'settings.hijriOffset.zero';

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <ScreenHeader icon="settings" title={tUi('تنظیمات', uiLanguage)} />

        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <LocalizedText style={[styles.groupTitle, styles.groupTitleFirst, { color: theme.textSecondary }]}>
            {translateUi('settings.group.appearance', uiLanguage)}
          </LocalizedText>

          {/* Theme Settings */}
          <Pressable
            onPress={() => toggleSection('theme')}
            style={[styles.sectionHeader, directionalRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <MaterialIcons name="palette" size={24} color={theme.tint} />
            <View style={styles.sectionInfo}>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionTitle, { color: theme.text }]}>{tUi('ظاهر برنامه', uiLanguage)}</LocalizedText>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionValue, { color: theme.textSecondary }]}>
                {tUi(themes.find((t) => t.id === themeMode)?.name ?? '', uiLanguage)}
              </LocalizedText>
            </View>
            <MaterialIcons
              name={expandedSection === 'theme' ? 'expand-less' : 'expand-more'}
              size={24}
              color={theme.icon}
            />
          </Pressable>
          {expandedSection === 'theme' && (
            <View style={[styles.optionsList, { backgroundColor: theme.card }]}>
              {themes.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => setTheme(t.id)}
                  style={[
                    styles.optionItem,
                    directionalRow,
                    { borderBottomColor: theme.divider },
                    themeMode === t.id && { backgroundColor: theme.backgroundSecondary },
                  ]}
                >
                  <View
                    style={[
                      styles.themeSwatch,
                      {
                        backgroundColor: Themes[t.id].background,
                        borderColor: Themes[t.id].cardBorder,
                      },
                    ]}
                  >
                    <View style={[styles.themeSwatchBar, { backgroundColor: Themes[t.id].tint }]} />
                  </View>
                  <MaterialIcons
                    name={t.icon as keyof typeof MaterialIcons.glyphMap}
                    size={20}
                    color={themeMode === t.id ? theme.tint : theme.icon}
                  />
                  <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}
                    style={[
                      styles.optionText,
                      { color: themeMode === t.id ? theme.tint : theme.text },
                    ]}
                  >
                    {tUi(t.name, uiLanguage)}
                  </LocalizedText>
                  {themeMode === t.id && (
                    <MaterialIcons name="check" size={20} color={theme.tint} />
                  )}
                </Pressable>
              ))}
            </View>
          )}

          {/* App Language Settings */}
          <Pressable
            onPress={() => toggleSection('appLanguage')}
            style={[styles.sectionHeader, directionalRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <MaterialIcons name="language" size={24} color={theme.tint} />
            <View style={styles.sectionInfo}>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionTitle, { color: theme.text }]}>{tUi('زبان برنامه', uiLanguage)}</LocalizedText>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionValue, { color: theme.textSecondary }]}>
                {APP_LANGUAGES[state.preferences.appLanguage].nativeLabel}
              </LocalizedText>
            </View>
            <MaterialIcons
              name={expandedSection === 'appLanguage' ? 'expand-less' : 'expand-more'}
              size={24}
              color={theme.icon}
            />
          </Pressable>
          {expandedSection === 'appLanguage' && (
            <View style={[styles.optionsList, { backgroundColor: theme.card }]}>
              {APP_LANGUAGE_ORDER.map((languageCode) => {
                const active = state.preferences.appLanguage === languageCode;
                return (
                  <Pressable
                    key={languageCode}
                    onPress={() => setAppLanguage(languageCode)}
                    style={[
                      styles.optionItem,
                      styles.languageOption,
                      directionalRow,
                      { borderBottomColor: theme.divider },
                      active && { backgroundColor: theme.backgroundSecondary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.languageOptionText,
                        languageChoiceStyle(languageCode, fonts, { fontSize: 16 }),
                        { color: active ? theme.tint : theme.text },
                      ]}
                    >
                      {APP_LANGUAGES[languageCode].nativeLabel}
                    </Text>
                    {active && <MaterialIcons name="check" size={20} color={theme.tint} />}
                  </Pressable>
                );
              })}
            </View>
          )}
          {layoutRestartPending && (
            <View style={[styles.restartNotice, { backgroundColor: `${theme.tint}14`, borderColor: `${theme.tint}55` }]}>
              <MaterialIcons name="restart-alt" size={22} color={theme.tint} />
              <LocalizedText style={[styles.restartNoticeTitle, { color: theme.text }]}>
                {translateUi('language.restart.title', uiLanguage)}
              </LocalizedText>
              <LocalizedText style={[styles.restartNoticeBody, { color: theme.textSecondary }]}>
                {translateUi('language.restart.body', uiLanguage)}
              </LocalizedText>
            </View>
          )}

          <LocalizedText style={[styles.groupTitle, { color: theme.textSecondary }]}>
            {translateUi('settings.group.quran', uiLanguage)}
          </LocalizedText>

          {/* Translation Settings */}
          <Pressable
            onPress={() => toggleSection('translation')}
            style={[styles.sectionHeader, directionalRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <MaterialIcons name="subtitles" size={24} color={theme.tint} />
            <View style={styles.sectionInfo}>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionTitle, { color: theme.text }]}>{tUi('ترجمه', uiLanguage)}</LocalizedText>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionValue, { color: theme.textSecondary }]}>
                {state.preferences.showTranslation === 'dari'
                  ? tUi('فارسی (دری) - انور بدخشانی', uiLanguage)
                  : state.preferences.showTranslation === 'pashto'
                    ? tUi('پښتو', uiLanguage)
                    : state.preferences.showTranslation === 'english'
                      ? tUi('انگلیسی', uiLanguage)
                      : state.preferences.showTranslation === 'turkish'
                        ? tUi('ترکی', uiLanguage)
                        : state.preferences.showTranslation === 'arabic'
                          ? tUi('عربی', uiLanguage)
                    : state.preferences.showTranslation === 'both'
                      ? tUi('هردو', uiLanguage)
                      : tUi('بدون ترجمه', uiLanguage)}
              </LocalizedText>
            </View>
            <MaterialIcons
              name={expandedSection === 'translation' ? 'expand-less' : 'expand-more'}
              size={24}
              color={theme.icon}
            />
          </Pressable>
          {expandedSection === 'translation' && (
            <View style={[styles.optionsList, { backgroundColor: theme.card }]}>
              {translationOptions.map((option) => (
                <Pressable
                  key={option.id}
                  onPress={() => setTranslationLanguage(option.id)}
                  style={[
                    styles.optionItem,
                    directionalRow,
                    { borderBottomColor: theme.divider },
                    state.preferences.showTranslation === option.id && {
                      backgroundColor: theme.backgroundSecondary,
                    },
                  ]}
                >
                  <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}
                    style={[
                      styles.optionText,
                      { color: state.preferences.showTranslation === option.id ? theme.tint : theme.text },
                    ]}
                  >
                    {tUi(option.name, uiLanguage)}
                  </LocalizedText>
                  {state.preferences.showTranslation === option.id && (
                    <MaterialIcons name="check" size={20} color={theme.tint} />
                  )}
                </Pressable>
              ))}
            </View>
          )}

          {/* Tafsir source */}
          <Pressable
            onPress={() => toggleSection('tafsir')}
            style={[styles.sectionHeader, directionalRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <MaterialIcons name="chrome-reader-mode" size={24} color={theme.tint} />
            <View style={styles.sectionInfo}>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionTitle, { color: theme.text }]}>{tUi('تفسیر', uiLanguage)}</LocalizedText>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionValue, { color: theme.textSecondary }]}>
                {tUi(
                  tafsirOptions.find((option) => option.id === state.preferences.tafsirSourceId)?.name
                    ?? tafsirOptions[0].name,
                  uiLanguage,
                )}
              </LocalizedText>
            </View>
            <MaterialIcons
              name={expandedSection === 'tafsir' ? 'expand-less' : 'expand-more'}
              size={24}
              color={theme.icon}
            />
          </Pressable>
          {expandedSection === 'tafsir' && (
            <View style={[styles.optionsList, { backgroundColor: theme.card }]}>
              {tafsirOptions.map((option) => (
                <Pressable
                  key={option.id}
                  testID={`settings-tafsir-${option.id}`}
                  onPress={() => setTafsirSourceId(option.id)}
                  style={[
                    styles.optionItem,
                    directionalRow,
                    { borderBottomColor: theme.divider },
                    state.preferences.tafsirSourceId === option.id && {
                      backgroundColor: theme.backgroundSecondary,
                    },
                  ]}
                >
                  <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}
                    style={[
                      styles.optionText,
                      { color: state.preferences.tafsirSourceId === option.id ? theme.tint : theme.text },
                    ]}
                  >
                    {tUi(option.name, uiLanguage)}
                  </LocalizedText>
                  {state.preferences.tafsirSourceId === option.id && (
                    <MaterialIcons name="check" size={20} color={theme.tint} />
                  )}
                </Pressable>
              ))}
            </View>
          )}

          {/* Translation font size */}
          <Pressable
            onPress={() => toggleSection('translationSize')}
            style={[styles.sectionHeader, directionalRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <MaterialIcons name="text-fields" size={24} color={theme.tint} />
            <View style={styles.sectionInfo}>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionTitle, { color: theme.text }]}>{tUi('اندازه متن ترجمه', uiLanguage)}</LocalizedText>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionValue, { color: theme.textSecondary }]}>
                {tUi(fontSizes.find((s) => s.id === state.preferences.translationFontSize)?.name ?? '', uiLanguage)}
              </LocalizedText>
            </View>
            <MaterialIcons
              name={expandedSection === 'translationSize' ? 'expand-less' : 'expand-more'}
              size={24}
              color={theme.icon}
            />
          </Pressable>
          {expandedSection === 'translationSize' && (
            <View style={[styles.optionsList, { backgroundColor: theme.card }]}>
              {fontSizes.map((s) => (
                <Pressable
                  key={s.id}
                  onPress={() => setTranslationFontSize(s.id)}
                  style={[
                    styles.optionItem,
                    directionalRow,
                    { borderBottomColor: theme.divider },
                    state.preferences.translationFontSize === s.id && {
                      backgroundColor: theme.backgroundSecondary,
                    },
                  ]}
                >
                  <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}
                    style={[
                      styles.optionText,
                      {
                        color:
                          state.preferences.translationFontSize === s.id ? theme.tint : theme.text,
                      },
                    ]}
                  >
                    {tUi(s.name, uiLanguage)} ({Typography.translation[s.id]}px)
                  </LocalizedText>
                  {state.preferences.translationFontSize === s.id && (
                    <MaterialIcons name="check" size={20} color={theme.tint} />
                  )}
                </Pressable>
              ))}
            </View>
          )}

          {showDariFont ? (
          <>
          {/* Dari Font Settings */}
          <Pressable
            onPress={() => toggleSection('dariFont')}
            style={[styles.sectionHeader, directionalRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <MaterialIcons name="translate" size={24} color={theme.tint} />
            <View style={styles.sectionInfo}>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionTitle, { color: theme.text }]}>{tUi('خط دری', uiLanguage)}</LocalizedText>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionValue, { color: theme.textSecondary }]}>
                {DariFonts[state.preferences.dariFont]?.displayNameDari || 'وزیرمتن'}
              </LocalizedText>
            </View>
            <MaterialIcons
              name={expandedSection === 'dariFont' ? 'expand-less' : 'expand-more'}
              size={24}
              color={theme.icon}
            />
          </Pressable>
          {expandedSection === 'dariFont' && (
            <View style={[styles.optionsList, { backgroundColor: theme.card }]}>
              {dariFonts.map((f) => (
                <Pressable
                  key={f.id}
                  onPress={() => setDariFont(f.id)}
                  style={[
                    styles.optionItem,
                    directionalRow,
                    styles.fontPreviewOption,
                    { borderBottomColor: theme.divider },
                    state.preferences.dariFont === f.id && { backgroundColor: theme.backgroundSecondary },
                  ]}
                >
                  <View style={styles.fontPreview}>
                    <LocalizedText
                      preserveFontFamily
                      style={[
                        styles.fontSample,
                        { color: theme.text, fontFamily: f.id === 'vazirmatn' ? 'Vazirmatn' : 'Amiri' },
                      ]}
                    >
                      {f.sample}
                    </LocalizedText>
                    <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.optionText, { color: theme.text }]}>{f.name}</LocalizedText>
                  </View>
                  {state.preferences.dariFont === f.id && (
                    <MaterialIcons name="check" size={20} color={theme.tint} />
                  )}
                </Pressable>
              ))}
            </View>
          )}

          </>
          ) : null}

          {showPashtoFont ? (
          <>
          {/* Pashto Font Settings */}
          <Pressable
            testID="settings-pashto-font"
            onPress={() => toggleSection('pashtoFont')}
            style={[styles.sectionHeader, directionalRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <MaterialIcons name="text-format" size={24} color={theme.tint} />
            <View style={styles.sectionInfo}>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionTitle, { color: theme.text }]}>{tUi('خط پښتو', uiLanguage)}</LocalizedText>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionValue, { color: theme.textSecondary }]}>
                {PashtoFonts[state.preferences.pashtoFont]?.displayNamePashto || PashtoFonts.naskh.displayNamePashto}
              </LocalizedText>
            </View>
            <MaterialIcons
              name={expandedSection === 'pashtoFont' ? 'expand-less' : 'expand-more'}
              size={24}
              color={theme.icon}
            />
          </Pressable>
          {expandedSection === 'pashtoFont' && (
            <View style={[styles.optionsList, { backgroundColor: theme.card }]}>
              {pashtoFonts.map((f) => (
                <Pressable
                  key={f.id}
                  testID={`settings-pashto-font-option-${f.id}`}
                  onPress={() => setPashtoFont(f.id)}
                  style={[
                    styles.optionItem,
                    directionalRow,
                    styles.fontPreviewOption,
                    { borderBottomColor: theme.divider },
                    state.preferences.pashtoFont === f.id && { backgroundColor: theme.backgroundSecondary },
                  ]}
                >
                  <View style={styles.fontPreview}>
                    <LocalizedText
                      preserveFontFamily
                      style={[
                        styles.fontSample,
                        {
                          color: theme.text,
                          fontFamily: PashtoFonts[f.id].name,
                          fontSize: Typography.arabic.small,
                          lineHeight: 34,
                        },
                      ]}
                    >
                      {f.sample}
                    </LocalizedText>
                    <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.optionText, { color: theme.text }]}>{f.name}</LocalizedText>
                  </View>
                  {state.preferences.pashtoFont === f.id && (
                    <MaterialIcons name="check" size={20} color={theme.tint} />
                  )}
                </Pressable>
              ))}
            </View>
          )}

          </>
          ) : null}

          {/* Quran Font Settings */}
          <Pressable
            testID="settings-quran-font"
            accessibilityLabel="خط قرآن"
            onPress={() => toggleSection('quranFont')}
            style={[styles.sectionHeader, directionalRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <MaterialIcons name="font-download" size={24} color={theme.tint} />
            <View style={styles.sectionInfo}>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionTitle, { color: theme.text }]}>{tUi('خط قرآن', uiLanguage)}</LocalizedText>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionValue, { color: theme.textSecondary }]}>
                {QuranFonts[state.preferences.quranFont]?.displayNameDari ?? 'عثمان طه'}
              </LocalizedText>
            </View>
            <MaterialIcons
              name={expandedSection === 'quranFont' ? 'expand-less' : 'expand-more'}
              size={24}
              color={theme.icon}
            />
          </Pressable>
          {expandedSection === 'quranFont' && (
            <View style={[styles.optionsList, { backgroundColor: theme.card }]}>
              {visibleQuranFonts.map((f) => (
                <Pressable
                  key={f.id}
                  testID={`settings-quran-font-option-${f.id}`}
                  accessibilityLabel={f.name}
                  onPress={() => setQuranFont(f.id)}
                  style={[
                    styles.optionItem,
                    directionalRow,
                    styles.fontPreviewOption,
                    { borderBottomColor: theme.divider },
                    state.preferences.quranFont === f.id && { backgroundColor: theme.backgroundSecondary },
                  ]}
                >
                  <View style={styles.fontPreview}>
                    <LocalizedText
                      preserveFontFamily
                      style={[
                        styles.fontSample,
                        { color: theme.text, fontFamily: getQuranFontFamily(f.id) },
                      ]}
                    >
                      {f.sample}
                    </LocalizedText>
                    <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.optionText, { color: theme.text }]}>{f.name}</LocalizedText>
                  </View>
                  {state.preferences.quranFont === f.id && (
                    <MaterialIcons name="check" size={20} color={theme.tint} />
                  )}
                </Pressable>
              ))}
            </View>
          )}

          <LocalizedText style={[styles.scopeNote, { color: theme.textSecondary }]}>
            {translateUi('settings.translationOnly.scope', uiLanguage)}
          </LocalizedText>

          {/* Arabic font size */}
          <Pressable
            onPress={() => toggleSection('arabicSize')}
            style={[styles.sectionHeader, directionalRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <MaterialIcons name="format-size" size={24} color={theme.tint} />
            <View style={styles.sectionInfo}>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionTitle, { color: theme.text }]}>{tUi('اندازه متن عربی قرآن', uiLanguage)}</LocalizedText>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionValue, { color: theme.textSecondary }]}>
                {tUi(fontSizes.find((s) => s.id === state.preferences.arabicFontSize)?.name ?? '', uiLanguage)}
              </LocalizedText>
            </View>
            <MaterialIcons
              name={expandedSection === 'arabicSize' ? 'expand-less' : 'expand-more'}
              size={24}
              color={theme.icon}
            />
          </Pressable>
          {expandedSection === 'arabicSize' && (
            <View style={[styles.optionsList, { backgroundColor: theme.card }]}>
              {fontSizes.map((s) => (
                <Pressable
                  key={s.id}
                  onPress={() => setArabicFontSize(s.id)}
                  style={[
                    styles.optionItem,
                    directionalRow,
                    { borderBottomColor: theme.divider },
                    state.preferences.arabicFontSize === s.id && {
                      backgroundColor: theme.backgroundSecondary,
                    },
                  ]}
                >
                  <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}
                    style={[
                      styles.optionText,
                      { color: state.preferences.arabicFontSize === s.id ? theme.tint : theme.text },
                    ]}
                  >
                    {tUi(s.name, uiLanguage)} ({Typography.arabic[s.id]}px)
                  </LocalizedText>
                  {state.preferences.arabicFontSize === s.id && (
                    <MaterialIcons name="check" size={20} color={theme.tint} />
                  )}
                </Pressable>
              ))}
            </View>
          )}

          <LocalizedText style={[styles.scopeNote, { color: theme.textSecondary }]}>
            {translateUi('settings.translationOnly.scope', uiLanguage)}
          </LocalizedText>

          <LocalizedText style={[styles.groupTitle, { color: theme.textSecondary }]}>
            {translateUi('settings.group.prayer', uiLanguage)}
          </LocalizedText>

          <Pressable
            onPress={() => toggleSection('madhhab')}
            style={[styles.sectionHeader, directionalRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <MaterialIcons name="menu-book" size={24} color={theme.tint} />
            <View style={styles.sectionInfo}>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionTitle, { color: theme.text }]}>
                {translateUi('settings.madhhab.title', uiLanguage)}
              </LocalizedText>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionValue, { color: theme.textSecondary }]}>
                {madhhabLabel(madhhab, uiLanguage)}
              </LocalizedText>
            </View>
            <MaterialIcons
              name={expandedSection === 'madhhab' ? 'expand-less' : 'expand-more'}
              size={24}
              color={theme.icon}
            />
          </Pressable>
          {expandedSection === 'madhhab' && (
            <View style={[styles.optionsList, { backgroundColor: theme.card }]}>
              {MADHHAB_KEYS.map((key) => (
                <Pressable
                  key={key}
                  onPress={() => {
                    void persistMadhhab(key);
                  }}
                  style={[
                    styles.optionItem,
                    directionalRow,
                    { borderBottomColor: theme.divider },
                    madhhab === key && { backgroundColor: theme.backgroundSecondary },
                  ]}
                >
                  <LocalizedText
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[styles.optionText, { color: madhhab === key ? theme.tint : theme.text }]}
                  >
                    {madhhabLabel(key, uiLanguage)}
                    {key === 'hanafi' ? ` · ${translateUi('onboarding.madhhab.recommended', uiLanguage)}` : ''}
                  </LocalizedText>
                  {madhhab === key && (
                    <MaterialIcons name="check" size={20} color={theme.tint} />
                  )}
                </Pressable>
              ))}
            </View>
          )}

          {/* Prayer Calculation Method */}
          <Pressable
            onPress={() => toggleSection('prayerMethod')}
            style={[styles.sectionHeader, directionalRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <MaterialIcons name="schedule" size={24} color={theme.tint} />
            <View style={styles.sectionInfo}>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionTitle, { color: theme.text }]}>{tUi('روش محاسبه نماز', uiLanguage)}</LocalizedText>
              <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.sectionValue, { color: theme.textSecondary }]}>
                {calculationMethods.find((m) => m.id === calculationMethod)?.name}
              </LocalizedText>
            </View>
            <MaterialIcons
              name={expandedSection === 'prayerMethod' ? 'expand-less' : 'expand-more'}
              size={24}
              color={theme.icon}
            />
          </Pressable>
          {expandedSection === 'prayerMethod' && (
            <View style={[styles.optionsList, { backgroundColor: theme.card }]}>
              {calculationMethods.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => updateSettings({ calculationMethod: m.id as keyof typeof CalculationMethods })}
                  style={[
                    styles.optionItem,
                    directionalRow,
                    { borderBottomColor: theme.divider },
                    calculationMethod === m.id && { backgroundColor: theme.backgroundSecondary },
                  ]}
                >
                  <LocalizedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}
                    style={[
                      styles.optionText,
                      { color: calculationMethod === m.id ? theme.tint : theme.text },
                    ]}
                  >
                    {m.name}
                  </LocalizedText>
                  {calculationMethod === m.id && (
                    <MaterialIcons name="check" size={20} color={theme.tint} />
                  )}
                </Pressable>
              ))}
            </View>
          )}

          <View style={[styles.hijriOffsetCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <LocalizedText style={[styles.hijriOffsetTitle, { color: theme.text }]}>
              {translateUi('settings.hijriOffset.title', uiLanguage)}
            </LocalizedText>
            <LocalizedText style={[styles.hijriOffsetHint, { color: theme.textSecondary }]}>
              {translateUi('settings.hijriOffset.hint', uiLanguage)}
            </LocalizedText>
            <View style={styles.hijriStepper}>
              <Pressable
                accessibilityRole="button"
                disabled={hijriOffsetDays <= -2}
                onPress={() => updateSettings({ hijriOffsetDays: hijriOffsetDays - 1 })}
                style={[
                  styles.hijriStepButton,
                  { backgroundColor: theme.backgroundSecondary },
                  hijriOffsetDays <= -2 && styles.hijriStepButtonDisabled,
                ]}
              >
                <MaterialIcons name="remove" size={22} color={theme.text} />
              </Pressable>
              <View style={styles.hijriOffsetValue}>
                <LocalizedText style={[styles.hijriOffsetStatus, { color: theme.tint }]}>
                  {translateUi(hijriOffsetLabelKey, uiLanguage)}
                </LocalizedText>
                <LocalizedText style={[styles.hijriOffsetPreview, { color: theme.text }]}>
                  {hijriPreview}
                </LocalizedText>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={hijriOffsetDays >= 2}
                onPress={() => updateSettings({ hijriOffsetDays: hijriOffsetDays + 1 })}
                style={[
                  styles.hijriStepButton,
                  { backgroundColor: theme.backgroundSecondary },
                  hijriOffsetDays >= 2 && styles.hijriStepButtonDisabled,
                ]}
              >
                <MaterialIcons name="add" size={22} color={theme.text} />
              </Pressable>
            </View>
          </View>

          {/* Adhan Settings Link */}
          <Pressable
            onPress={() => router.push('/adhan-settings')}
            style={[styles.adhanSettingsLink, directionalRow, { backgroundColor: theme.card, borderColor: theme.tint }]}
          >
            <View style={[styles.adhanSettingsContent, directionalRow]}>
              <MaterialIcons name="notifications-active" size={28} color={theme.tint} />
              <View style={styles.adhanSettingsText}>
                <LocalizedText style={[styles.adhanSettingsTitle, { color: theme.text }]}>{tUi('تنظیمات اذان', uiLanguage)}</LocalizedText>
                <LocalizedText style={[styles.adhanSettingsSubtitle, { color: theme.textSecondary }]}>
                  {translateUi('settings.adhan.subtitle', uiLanguage)}
                </LocalizedText>
              </View>
            </View>
            <MaterialIcons name={forwardChevron} size={24} color={theme.tint} />
          </Pressable>

          {/* Hanafi Asr Notice */}
          <View
            style={[
              styles.noticeCard,
              directionalRow,
              { backgroundColor: theme.backgroundSecondary, borderColor: theme.cardBorder },
            ]}
          >
            <MaterialIcons name="info" size={20} color={theme.tint} />
            <LocalizedText style={[styles.noticeText, { color: theme.textSecondary }]}>
              {translateUi(
                isHanafiMadhhab(madhhab) ? 'settings.asrNotice' : 'prayer.jumhurAsrNote',
                uiLanguage,
              )}
            </LocalizedText>
          </View>

          {/* App Version */}
          <LocalizedText style={[styles.versionText, { color: theme.textSecondary }]}>
            {uiLanguage === 'turkish'
              ? 'Sürüm 2.0.0'
              : uiLanguage === 'english'
                ? 'Version 2.0.0'
                : uiLanguage === 'arabic'
                  ? 'الإصدار ٢.٠.٠'
                  : 'نسخه ۲.۰.۰'}
          </LocalizedText>

          <View style={styles.spacer} />
        </ScrollView>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: Spacing.xl,
  },
  groupTitle: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.lg,
    marginBottom: 2,
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn-Bold',
    textAlign: 'center',
  },
  groupTitleFirst: {
    marginTop: Spacing.md,
  },
  scopeNote: {
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.xs,
    fontSize: Typography.ui.caption,
    lineHeight: 20,
    textAlign: 'center',
    fontFamily: 'Vazirmatn',
  },
  restartNotice: {
    alignItems: 'center',
    gap: Spacing.xs,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  restartNoticeTitle: {
    width: '100%',
    fontSize: Typography.ui.body,
    fontFamily: 'Vazirmatn-Bold',
    textAlign: 'center',
  },
  restartNoticeBody: {
    width: '100%',
    fontSize: Typography.ui.caption,
    lineHeight: 22,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
  },
  sectionHeader: {
    alignItems: 'center',
    height: 84,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sectionInfo: {
    flex: 1,
    minWidth: 0,
    marginHorizontal: Spacing.md,
    alignItems: 'center',
  },
  sectionTitle: {
    width: '100%',
    fontSize: 14,
    lineHeight: 28,
    fontWeight: '600',
    textAlign: 'center',
    fontFamily: 'Vazirmatn-Bold',
  },
  sectionValue: {
    width: '100%',
    fontSize: 12,
    lineHeight: 24,
    marginTop: 1,
    textAlign: 'center',
    fontFamily: 'Vazirmatn',
  },
  optionsList: {
    marginHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
  },
  themeSwatch: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  themeSwatchBar: {
    height: 8,
  },
  optionItem: {
    alignItems: 'center',
    height: 56,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderBottomWidth: 1,
    gap: Spacing.sm,
  },
  fontPreviewOption: {
    height: 88,
  },
  languageOption: {
    height: 72,
    paddingVertical: 10,
  },
  languageOptionText: {
    flex: 1,
    minWidth: 0,
  },
  optionText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    lineHeight: 26,
    textAlign: 'center',
    fontFamily: 'Vazirmatn',
  },
  fontPreview: {
    flex: 1,
    alignItems: 'center',
  },
  fontSample: {
    fontSize: Typography.arabic.small,
    marginBottom: 4,
    textAlign: 'center',
  },
  fontNotice: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  fontNoticeText: {
    fontSize: Typography.ui.caption,
    lineHeight: 20,
    textAlign: 'center',
    fontFamily: 'Vazirmatn',
  },
  noticeCard: {
    alignItems: 'center',
    padding: Spacing.md,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.lg,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  noticeText: {
    flex: 1,
    fontSize: Typography.ui.caption,
    textAlign: 'center',
    fontFamily: 'Vazirmatn',
  },
  hijriOffsetCard: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  hijriOffsetTitle: {
    width: '100%',
    fontSize: Typography.ui.body,
    fontFamily: 'Vazirmatn-Bold',
    textAlign: 'center',
  },
  hijriOffsetHint: {
    width: '100%',
    fontSize: Typography.ui.caption,
    lineHeight: 22,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
  },
  hijriStepper: {
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  hijriStepButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hijriStepButtonDisabled: {
    opacity: 0.35,
  },
  hijriOffsetValue: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  hijriOffsetStatus: {
    width: '100%',
    fontSize: Typography.ui.body,
    fontFamily: 'Vazirmatn-Bold',
    textAlign: 'center',
  },
  hijriOffsetPreview: {
    width: '100%',
    fontSize: Typography.ui.caption,
    lineHeight: 22,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
  },
  adhanSettingsLink: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: Spacing.md,
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  adhanSettingsContent: {
    alignItems: 'center',
    gap: Spacing.md,
    flex: 1,
  },
  adhanSettingsText: {
    flex: 1,
  },
  adhanSettingsTitle: {
    fontSize: Typography.ui.subtitle,
    fontWeight: 'bold',
    fontFamily: 'Vazirmatn-Bold',
    textAlign: 'center',
  },
  adhanSettingsSubtitle: {
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
    marginTop: 2,
    textAlign: 'center',
  },
  versionText: {
    fontSize: Typography.ui.caption,
    textAlign: 'center',
    marginTop: Spacing.lg,
    fontFamily: 'Vazirmatn',
  },
  spacer: {
    height: 100,
  },
});
