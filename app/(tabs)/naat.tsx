/**
 * Na't & Islamic Poetry (Audio Only)
 * Offline-first, car-friendly listening
 */

import React, { useMemo, useState, useRef, useCallback } from 'react';

import { View, StyleSheet, Pressable, ActivityIndicator, SectionList, ScrollView } from 'react-native';
import { LocalizedTextInput } from '@/components/ui/LocalizedText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useApp } from '@/context/AppContext';
import {
  useNaatCatalog,
  useNaatPlayer,
  type NaatPlaybackRate,
  type NaatQueueSource,
} from '@/context/NaatContext';
import { BorderRadius, Spacing, Typography, NAAT_GRADIENT } from '@/constants/theme';
import { getDariFontFamily } from '@/hooks/useFonts';
import { Naat, type NaatLanguage } from '@/types/naat';
import type { AppLanguage } from '@/types/quran';
import { isLatinLanguage } from '@/utils/i18n/languages';
import { NaatCard } from '@/components/naat/NaatCard';
import { NaatDhikrTicker } from '@/components/naat/NaatDhikrTicker';
import { TabHeaderMotif, TabHeaderOrnament } from '@/components/ui/TabHeaderDecor';
import { NaatProgressBar } from '@/components/naat/NaatProgressBar';
import { NaatQueueSheet } from '@/components/naat/NaatQueueSheet';
import { NaatSpeedButton } from '@/components/naat/NaatSpeedButton';
import { RtlText } from '@/components/ui/RtlText';
import { tUi } from '@/utils/i18n/ui';
import { getNaatCatalogLanguage } from '@/utils/naatCatalogApi';

const HEADER_TITLE = 'نعت و مناجات — یادگار لنگر شیرزاد';
const HEADER_DESCRIPTION =
  'این بخش الهام‌گرفته از محافل نعت، ذکر و خدمت در لنگر شیرزاد است؛\n'
  + 'جایی که به برکت خلیفه صاحب سید عبدالباقی جان (رح)، سال‌ها دل‌ها با نام رسول‌الله ﷺ زنده شده‌اند.\n'
  + 'این صداها ادامه همان راه‌اند — برای آرامش دل‌ها و یاد خدا.';
const HEADER_TITLE_PASHTO = 'نعت او مناجات — د لنګر شیرزاد یادګار';
const HEADER_DESCRIPTION_PASHTO =
  'دا برخه د نعت، ذکر او خدمت له مجلسونو الهام اخیستې ده؛\n'
  + 'هغه ځای چې د خلیفه صاحب سید عبدالباقي جان (رح) په برکت کلونه زړونه د رسول الله ﷺ په نوم ژوندي شوي دي.\n'
  + 'دا غږونه د هماغې لارې دوام دی — د زړونو د آرام او د الله د یاد لپاره.';
const HEADER_TITLE_ENGLISH = 'Naat & Munajat';
const HEADER_SUBTITLE_ENGLISH = 'In memory of Langar Shirzad';
const HEADER_DESCRIPTION_ENGLISH =
  'Inspired by gatherings of naat and dhikr at Langar Shirzad, blessed by Khalifa Sahib Sayyid Abdul Baqi Jan (may Allah have mercy on him). These voices offer peace of heart and remembrance of Allah.';
const HEADER_TITLE_TURKISH = 'Naat ve Münacat';
const HEADER_SUBTITLE_TURKISH = 'Han Ağa Şirzad anısına';
const HEADER_DESCRIPTION_TURKISH =
  'Halife Sahib Seyyid Abdülbaki Can’ın bereketiyle Han Ağa Şirzad’ın naat ve zikir meclislerinden ilham alır. Bu sesler kalplere huzur ve Allah’ı anmak içindir.';
const HEADER_TITLE_ARABIC = 'النعت والمناجاة';
const HEADER_SUBTITLE_ARABIC = 'في ذكرى خان آقا شيرزاد';
const HEADER_DESCRIPTION_ARABIC =
  'هذا القسم مستلهم من مجالس النعت والذكر عند خان آقا شيرزاد، ببركة الخليفة السيد عبدالباقي جان رحمه الله. هذه الأصوات امتداد لتلك الطريق، لطمأنينة القلوب وذكر الله.';
const ALL_RECITER_FILTER = 'همه';
const ALL_LANGUAGE_FILTER = 'all';
const TAB_BAR_CLEARANCE = 82;

/** Preferred language chip order; app language is promoted to the front at runtime. */
const NAAT_LANGUAGE_ORDER: NaatLanguage[] = ['fa', 'ps', 'tr', 'ar', 'en', 'ur'];

type NaatLanguageSection = {
  key: string;
  title: string;
  data: Naat[];
};

function normalizeText(input: string) {
  return input
    .toLowerCase()
    .replace(/[ًٌٍَُِّْ]/g, '')
    .replace(/[ي]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[ۀة]/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim();
}

function filterQueueItems(ids: string[], naats: Naat[]) {
  const byId = new Map(naats.map((item) => [item.id, item]));
  return ids.map((id) => byId.get(id)).filter((item): item is Naat => Boolean(item));
}

function resolveNaatLanguage(naat: Naat): string {
  return typeof naat.language === 'string' && naat.language.trim()
    ? naat.language.trim()
    : 'fa';
}

function naatLanguageLabel(code: string, uiLanguage: AppLanguage): string {
  switch (code) {
    case 'fa':
      return tUi('دری', uiLanguage);
    case 'ps':
      return tUi('پشتو', uiLanguage);
    case 'tr':
      return tUi('ترکی', uiLanguage);
    case 'ar':
      return tUi('عربی', uiLanguage);
    case 'en':
      return tUi('انگلیسی', uiLanguage);
    case 'ur':
      return tUi('اردو', uiLanguage);
    default:
      return code;
  }
}

function sortNaatLanguages(codes: string[], appLanguage: AppLanguage): string[] {
  const preferred = getNaatCatalogLanguage(appLanguage);
  const rank = new Map<string, number>();
  rank.set(preferred, -1);
  NAAT_LANGUAGE_ORDER.forEach((code, index) => {
    if (!rank.has(code)) rank.set(code, index);
  });
  return [...codes].sort((a, b) => {
    const aRank = rank.has(a) ? rank.get(a)! : NAAT_LANGUAGE_ORDER.length + a.localeCompare(b);
    const bRank = rank.has(b) ? rank.get(b)! : NAAT_LANGUAGE_ORDER.length + b.localeCompare(a);
    if (aRank !== bRank) return aRank - bRank;
    return a.localeCompare(b);
  });
}

export default function NaatScreen() {
  const { theme, state } = useApp();
  const themeMode = state.preferences.theme;
  const isPashto = state.preferences.appLanguage === 'pashto';
  const language: AppLanguage = state.preferences.appLanguage;
  const isEnglish = isLatinLanguage(language);
  const headerTitle = language === 'turkish'
    ? HEADER_TITLE_TURKISH
    : language === 'english'
      ? HEADER_TITLE_ENGLISH
      : language === 'arabic'
        ? HEADER_TITLE_ARABIC
        : isPashto
          ? HEADER_TITLE_PASHTO
          : HEADER_TITLE;
  const headerSubtitle = language === 'turkish'
    ? HEADER_SUBTITLE_TURKISH
    : language === 'english'
      ? HEADER_SUBTITLE_ENGLISH
      : language === 'arabic'
        ? HEADER_SUBTITLE_ARABIC
        : null;
  const headerDescription = language === 'turkish'
    ? HEADER_DESCRIPTION_TURKISH
    : language === 'english'
      ? HEADER_DESCRIPTION_ENGLISH
      : language === 'arabic'
        ? HEADER_DESCRIPTION_ARABIC
        : isPashto
          ? HEADER_DESCRIPTION_PASHTO
          : HEADER_DESCRIPTION;
  const headerGradient = NAAT_GRADIENT[themeMode] ?? NAAT_GRADIENT.light;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { naats, loading, syncError, download, refresh } = useNaatCatalog();
  const {
    player,
    session,
    playbackRate,
    setPlaybackRate,
    playFromQueue,
    togglePlayPause,
    skipNext,
    skipPrevious,
    seek,
    stop,
  } = useNaatPlayer();
  const [query, setQuery] = useState('');
  const verifiedOnFocusRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (verifiedOnFocusRef.current) return;
      verifiedOnFocusRef.current = true;
      void refresh();
    }, [refresh]),
  );

  const [selectedLanguage, setSelectedLanguage] = useState(ALL_LANGUAGE_FILTER);
  const [selectedReciter, setSelectedReciter] = useState(ALL_RECITER_FILTER);
  const [queueVisible, setQueueVisible] = useState(false);
  const [playerDockHeight, setPlayerDockHeight] = useState(0);

  const catalogLanguages = useMemo(() => {
    const present = Array.from(new Set(naats.map(resolveNaatLanguage)));
    return sortNaatLanguages(present, language);
  }, [naats, language]);

  const languageScoped = useMemo(() => {
    if (selectedLanguage === ALL_LANGUAGE_FILTER) return naats;
    return naats.filter((item) => resolveNaatLanguage(item) === selectedLanguage);
  }, [naats, selectedLanguage]);

  const reciters = useMemo(() => {
    const names = Array.from(new Set(languageScoped.map((item) => item.reciter_name).filter(Boolean)));
    return [ALL_RECITER_FILTER, ...names];
  }, [languageScoped]);

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    return languageScoped.filter((item) => {
      const matchesReciter = selectedReciter === ALL_RECITER_FILTER || item.reciter_name === selectedReciter;
      if (!q) return matchesReciter;
      const hay = normalizeText(`${item.title_fa} ${item.title_ps} ${item.reciter_name}`);
      return matchesReciter && hay.includes(q);
    });
  }, [languageScoped, query, selectedReciter]);

  const sections = useMemo((): NaatLanguageSection[] => {
    if (selectedLanguage !== ALL_LANGUAGE_FILTER) {
      return [{ key: selectedLanguage, title: '', data: filtered }];
    }

    const byLanguage = new Map<string, Naat[]>();
    for (const item of filtered) {
      const code = resolveNaatLanguage(item);
      const bucket = byLanguage.get(code);
      if (bucket) bucket.push(item);
      else byLanguage.set(code, [item]);
    }

    return sortNaatLanguages(Array.from(byLanguage.keys()), language).map((code) => ({
      key: code,
      title: `${naatLanguageLabel(code, language)} • ${String(byLanguage.get(code)?.length ?? 0)}`,
      data: byLanguage.get(code) ?? [],
    }));
  }, [filtered, selectedLanguage, language]);

  const queueItems = useMemo(
    () => filterQueueItems(session.queueIds, naats),
    [naats, session.queueIds],
  );

  const handleLanguageSelect = useCallback((nextLanguage: string) => {
    setSelectedLanguage(nextLanguage);
    setSelectedReciter(ALL_RECITER_FILTER);
  }, []);

  const queueLabel =
    player.current && session.totalCount > 0 && session.currentIndex >= 0
      ? language === 'turkish'
        ? `${session.currentIndex + 1} / ${session.totalCount}`
        : language === 'english'
          ? `${session.currentIndex + 1} of ${session.totalCount}`
          : language === 'arabic'
            ? `${session.currentIndex + 1} من ${session.totalCount}`
            : isPashto
              ? `${session.currentIndex + 1} له ${session.totalCount}`
              : `${session.currentIndex + 1} از ${session.totalCount}`
      : tUi('صف پخش', language);
  const listBottomPadding = player.current
    ? playerDockHeight + insets.bottom + TAB_BAR_CLEARANCE + Spacing.lg
    : Spacing.xxl;

  const handlePlayerDockLayout = useCallback((height: number) => {
    const roundedHeight = Math.ceil(height);
    setPlayerDockHeight((previous) => (previous === roundedHeight ? previous : roundedHeight));
  }, []);

  const handleQueueSelect = (id: string) => {
    setQueueVisible(false);
    const source: NaatQueueSource = session.source ?? 'catalog';
    const sourceItems = queueItems.length > 0 ? queueItems : filtered;
    playFromQueue(sourceItems, id, source).catch(() => {});
  };

  const renderNaatItem = useCallback(({ item }: { item: Naat }) => {
    const isActive = player.current?.id === item.id;
    return (
      <View style={styles.section}>
        <NaatCard
          naat={item}
          isActive={isActive}
          isPlaying={isActive ? player.isPlaying : false}
          onPlay={() => {
            if (isActive) {
              togglePlayPause().catch(() => {});
              return;
            }
            playFromQueue(filtered, item.id, 'filtered').catch(() => {});
          }}
          onDownload={() => download(item)}
        />
      </View>
    );
  }, [player.current?.id, player.isPlaying, togglePlayPause, playFromQueue, filtered, download]);

  const renderSectionHeader = useCallback(({ section }: { section: NaatLanguageSection }) => {
    if (!section.title) return null;
    return (
      <View testID={`naat-language-section-${section.key}`} style={styles.sectionHeading}>
        <View style={[styles.listHeadingLine, { backgroundColor: `${theme.bookmark}55` }]} />
        <RtlText align="center" wrap={false} style={[styles.listHeadingText, { color: theme.text }]}>
          {section.title}
        </RtlText>
        <View style={[styles.listHeadingLine, { backgroundColor: `${theme.bookmark}55` }]} />
      </View>
    );
  }, [theme.bookmark, theme.text]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {loading ? (
      <View testID="naat-loading" style={styles.loading}>
          <ActivityIndicator size="large" color={theme.tint} />
          <RtlText align="center" style={[styles.loadingText, { color: theme.textSecondary }]}>
            {tUi('در حال بارگذاری...', language)}
          </RtlText>
        </View>
      ) : (
        <SectionList
          testID="naat-screen-list"
          sections={sections}
          keyExtractor={(item) => item.id}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.listContent, { paddingBottom: listBottomPadding }]}
          ListHeaderComponent={(
            <View testID="naat-header">
              <LinearGradient
                colors={headerGradient}
                style={[styles.header, { paddingTop: Spacing.xl + insets.top }]}
              >
                <TabHeaderOrnament color={theme.bookmark} />
                <View style={styles.headerContent}>
                  <View style={[styles.headerTopRow, isEnglish && styles.headerTopRowEnglish]}>
                    <Pressable
                      testID="naat-downloads-button"
                      onPress={() => router.push('/naat/downloads')}
                      style={[styles.downloadsButton, { borderColor: `${theme.surahHeaderText}55` }]}
                    >
                      <MaterialIcons name="library-music" size={20} color={theme.surahHeaderText} />
                      <RtlText align="center" wrap={false} style={[styles.downloadsText, isEnglish && styles.downloadsTextEnglish, { color: theme.surahHeaderText }]}>{tUi('دانلودها', state.preferences.appLanguage)}</RtlText>
                    </Pressable>
                  </View>
                  <View
                    testID="naat-header-content"
                    style={styles.headerBody}
                  >
                    <RtlText
                      testID="naat-header-title"
                      align="center"
                      style={[
                        styles.headerTitle,
                        isEnglish && styles.headerTitleEnglish,
                        { color: theme.surahHeaderText },
                      ]}
                    >
                      {headerTitle}
                    </RtlText>
                    {headerSubtitle ? (
                      <RtlText
                        testID="naat-header-subtitle"
                        align="center"
                        style={[
                          isEnglish ? styles.headerSubtitleEnglish : styles.headerSubtitleArabic,
                          { color: theme.surahHeaderText },
                        ]}
                      >
                        {headerSubtitle}
                      </RtlText>
                    ) : null}
                    <RtlText
                      testID="naat-header-description"
                      align="center"
                      style={[
                        styles.headerDescription,
                        isEnglish && styles.headerDescriptionEnglish,
                        { color: theme.surahHeaderText },
                      ]}
                    >
                      {headerDescription}
                    </RtlText>
                    <TabHeaderMotif color={theme.bookmark} icon="music-note" />
                    <View testID="naat-header-dhikr" style={styles.dhikrWrap}>
                      <NaatDhikrTicker playing={player.isPlaying} color={theme.bookmark} />
                    </View>
                  </View>
                </View>
              </LinearGradient>

              <View style={styles.headerSection}>
                {syncError && (
                  <View style={[styles.syncBanner, { backgroundColor: theme.backgroundSecondary, borderColor: theme.cardBorder }]}>
                    <View style={styles.syncBannerTextWrap}>
                      <MaterialIcons name="sync-problem" size={18} color="#D4AF37" />
                      <RtlText align="center" style={[styles.syncBannerText, { color: theme.textSecondary }]}>
                        {syncError}
                      </RtlText>
                    </View>
                    <Pressable
                      onPress={() => {
                        refresh().catch(() => {});
                      }}
                      style={[styles.syncBannerButton, { backgroundColor: theme.tint }]}
                    >
                      <RtlText align="center" wrap={false} style={[styles.syncBannerButtonText, { color: theme.onTint }]}>{tUi('تلاش دوباره', state.preferences.appLanguage)}</RtlText>
                    </Pressable>
                  </View>
                )}

                <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: `${theme.bookmark}55`, shadowColor: theme.shadow }]}>
                  <MaterialIcons name="search" size={20} color={theme.tint} />
                  <LocalizedTextInput
                    testID="naat-search-input"
                    style={[
                      styles.searchInput,
                      isEnglish && styles.searchInputEnglish,
                      { color: theme.text },
                    ]}
                    placeholder={tUi('جستجوی نعت...', language)}
                    placeholderTextColor={theme.textSecondary}
                    value={query}
                    onChangeText={setQuery}
                    textAlign={isEnglish ? 'left' : 'center'}
                  />
                </View>

                {catalogLanguages.length > 0 ? (
                  <ScrollView
                    testID="naat-language-filters"
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.reciterRow}
                  >
                    {[ALL_LANGUAGE_FILTER, ...catalogLanguages].map((code) => {
                      const selected = selectedLanguage === code;
                      return (
                        <Pressable
                          key={code}
                          testID={`naat-language-chip-${code}`}
                          onPress={() => handleLanguageSelect(code)}
                          style={[
                            styles.reciterChip,
                            {
                              backgroundColor: selected ? theme.tint : theme.card,
                              borderColor: selected ? theme.bookmark : theme.cardBorder,
                            },
                          ]}
                        >
                          <RtlText
                            align="center"
                            wrap={false}
                            style={[styles.reciterText, { color: selected ? theme.onTint : theme.text }]}
                          >
                            {code === ALL_LANGUAGE_FILTER
                              ? tUi('همه', language)
                              : naatLanguageLabel(code, language)}
                          </RtlText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}

                <ScrollView
                  testID="naat-reciter-filters"
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.reciterRow}
                >
                  {reciters.map((reciter) => (
                    <Pressable
                      key={reciter}
                      onPress={() => setSelectedReciter(reciter)}
                      style={[
                        styles.reciterChip,
                        {
                          backgroundColor: selectedReciter === reciter ? theme.tint : theme.card,
                          borderColor: selectedReciter === reciter ? theme.bookmark : theme.cardBorder,
                        },
                      ]}
                    >
                      <RtlText align="center" wrap={false} style={[styles.reciterText, { color: selectedReciter === reciter ? theme.onTint : theme.text }]}>
                        {reciter === ALL_RECITER_FILTER ? tUi('همه', language) : reciter}
                      </RtlText>
                    </Pressable>
                  ))}
                </ScrollView>

                <View testID="naat-list-heading" style={styles.listHeading}>
                  <View style={[styles.listHeadingLine, { backgroundColor: `${theme.bookmark}55` }]} />
                  <RtlText align="center" wrap={false} style={[styles.listHeadingText, { color: theme.text }]}>
                    {tUi('نعت', language)} • {String(filtered.length)}
                  </RtlText>
                  <View style={[styles.listHeadingLine, { backgroundColor: `${theme.bookmark}55` }]} />
                </View>
              </View>
            </View>
          )}
          ListEmptyComponent={(
            <View style={styles.section}>
              <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                <RtlText align="center" style={[styles.emptyTitle, { color: theme.text }]}>{tUi('هیچ نعتی ثبت نشده است', state.preferences.appLanguage)}</RtlText>
              </View>
            </View>
          )}
          renderSectionHeader={renderSectionHeader}
          renderItem={renderNaatItem}
        />
      )}

      <NaatPlayerDock
        player={player}
        session={session}
        playbackRate={playbackRate}
        setPlaybackRate={setPlaybackRate}
        isPashto={isPashto}
        language={language}
        queueLabel={queueLabel}
        bottomInset={insets.bottom}
        onHeightChange={handlePlayerDockLayout}
        theme={theme}
        gradient={headerGradient}
        setQueueVisible={setQueueVisible}
        seek={seek}
        skipPrevious={skipPrevious}
        togglePlayPause={togglePlayPause}
        skipNext={skipNext}
        stop={stop}
        onOpenNowPlaying={() => {
          router.push('/naat/now-playing' as never);
        }}
      />

      <NaatQueueSheet
        visible={queueVisible}
        items={queueItems.length > 0 ? queueItems : filtered}
        currentId={player.current?.id}
        onClose={() => setQueueVisible(false)}
        onSelect={handleQueueSelect}
      />

    </View>
  );
}

const NaatPlayerDock = React.memo(function NaatPlayerDock({
  player,
  session,
  playbackRate,
  setPlaybackRate,
  isPashto,
  language,
  queueLabel,
  bottomInset,
  onHeightChange,
  theme,
  setQueueVisible,
  seek,
  skipPrevious,
  togglePlayPause,
  skipNext,
  stop,
  gradient,
  onOpenNowPlaying,
}: {
  player: ReturnType<typeof useNaatPlayer>['player'];
  session: ReturnType<typeof useNaatPlayer>['session'];
  playbackRate: NaatPlaybackRate;
  setPlaybackRate: ReturnType<typeof useNaatPlayer>['setPlaybackRate'];
  isPashto: boolean;
  language: AppLanguage;
  queueLabel: string;
  bottomInset: number;
  onHeightChange: (height: number) => void;
  theme: ReturnType<typeof useApp>['theme'];
  gradient: readonly [string, string, string];
  setQueueVisible: React.Dispatch<React.SetStateAction<boolean>>;
  seek: ReturnType<typeof useNaatPlayer>['seek'];
  skipPrevious: ReturnType<typeof useNaatPlayer>['skipPrevious'];
  togglePlayPause: ReturnType<typeof useNaatPlayer>['togglePlayPause'];
  skipNext: ReturnType<typeof useNaatPlayer>['skipNext'];
  stop: ReturnType<typeof useNaatPlayer>['stop'];
  onOpenNowPlaying: () => void;
}) {
  if (!player.current) return null;
  return (
    <View
      testID="naat-player-dock"
      style={[
        styles.playerDock,
        {
          bottom: bottomInset + 82,
          borderColor: `${theme.bookmark}88`,
          shadowColor: '#000',
        },
      ]}
      onLayout={(event) => onHeightChange(event.nativeEvent.layout.height)}
    >
      <LinearGradient
        colors={[...gradient]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.playerDockGradient}
      />
      <NaatProgressBar
        positionMillis={player.positionMillis}
        durationMillis={player.durationMillis || (player.current.duration_seconds ? player.current.duration_seconds * 1000 : 0)}
        onSeek={(millis) => seek(millis)}
        fillColor={theme.bookmark}
        trackColor="rgba(255,255,255,0.28)"
        textColor="rgba(255,255,255,0.75)"
        showTimeLabels={false}
      />
      <View style={styles.playerHeaderRow}>
        <Pressable
          testID="naat-player-queue-button"
          accessibilityLabel={tUi('صف پخش نعت', language)}
          onPress={() => setQueueVisible(true)}
          style={[styles.playerIconButton, { backgroundColor: 'rgba(255,255,255,0.14)' }]}
        >
          <MaterialIcons name="queue-music" size={22} color={theme.bookmark} />
        </Pressable>
        <Pressable
          testID="naat-player-expand-info"
          accessibilityLabel={tUi('باز کردن پلیر نعت', language)}
          onPress={onOpenNowPlaying}
          style={styles.playerInfo}
        >
          <RtlText align="center" style={[styles.playerTitle, { color: '#ffffff' }]} numberOfLines={1}>
            {isPashto ? player.current.title_ps : player.current.title_fa}
          </RtlText>
          <RtlText align="center" style={[styles.playerSubtitle, { color: 'rgba(255,255,255,0.78)' }]} numberOfLines={1}>
            {player.current.reciter_name} • {queueLabel}
          </RtlText>
        </Pressable>
        <Pressable
          testID="naat-player-expand-button"
          accessibilityLabel={tUi('باز کردن پلیر نعت', language)}
          onPress={onOpenNowPlaying}
          style={[styles.playerIconButton, { backgroundColor: 'rgba(255,255,255,0.14)' }]}
        >
          <MaterialIcons name="keyboard-arrow-up" size={24} color="rgba(255,255,255,0.9)" />
        </Pressable>
        <Pressable
          testID="naat-player-stop-button"
          accessibilityLabel={tUi('بستن پلیر نعت', language)}
          onPress={() => {
            stop().catch(() => {});
          }}
          style={[styles.playerIconButton, { backgroundColor: 'rgba(255,255,255,0.14)' }]}
        >
          <MaterialIcons name="close" size={21} color="rgba(255,255,255,0.85)" />
        </Pressable>
      </View>
      <View style={styles.playerControls}>
        <NaatSpeedButton
          rate={playbackRate}
          onChange={(rate) => {
            void setPlaybackRate(rate);
          }}
          language={language}
        />
        <Pressable
          testID="naat-player-next-button"
          accessibilityLabel="نعت بعدی"
          onPress={() => {
            skipNext().catch(() => {});
          }}
          disabled={!session.canSkipNext}
          style={[styles.playerIconButton, { backgroundColor: 'rgba(255,255,255,0.14)', opacity: session.canSkipNext ? 1 : 0.42 }]}
        >
          <MaterialIcons name="skip-next" size={22} color="#ffffff" />
        </Pressable>
        <Pressable
          testID="naat-player-toggle-button"
          accessibilityLabel={player.isPlaying ? 'توقف نعت' : 'پخش نعت'}
          onPress={() => {
            togglePlayPause().catch(() => {});
          }}
          style={[styles.playerPlayButton, { backgroundColor: theme.bookmark }]}
        >
          <MaterialIcons name={player.isPlaying ? 'pause' : 'play-arrow'} size={30} color="#173f33" />
        </Pressable>
        <Pressable
          testID="naat-player-previous-button"
          accessibilityLabel="نعت قبلی"
          onPress={() => {
            skipPrevious().catch(() => {});
          }}
          disabled={!session.canSkipPrevious}
          style={[styles.playerIconButton, { backgroundColor: 'rgba(255,255,255,0.14)', opacity: session.canSkipPrevious ? 1 : 0.42 }]}
        >
          <MaterialIcons name="skip-previous" size={22} color="#ffffff" />
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingTop: 0,
    paddingBottom: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  headerContent: {
    width: '100%',
  },
  headerBody: {
    width: '100%',
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  headerTopRowEnglish: {
    justifyContent: 'flex-end',
  },
  downloadsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    minHeight: 40,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderRadius: BorderRadius.full,
  },
  downloadsText: {
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
  },
  downloadsTextEnglish: {
    fontFamily: undefined,
    letterSpacing: 0.2,
  },
  headerTitle: {
    marginTop: Spacing.md,
    fontSize: Typography.ui.title,
    fontFamily: getDariFontFamily('vazirmatn'),
    textAlign: 'center',
    lineHeight: 40,
  },
  headerTitleEnglish: {
    marginTop: Spacing.sm,
    fontFamily: undefined,
    fontWeight: '700',
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 0.2,
    writingDirection: 'ltr',
  },
  headerSubtitleArabic: {
    marginTop: Spacing.xs,
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
    lineHeight: 28,
    textAlign: 'center',
    writingDirection: 'rtl',
    opacity: 0.92,
  },
  headerSubtitleEnglish: {
    marginTop: Spacing.xs,
    fontFamily: undefined,
    fontSize: Typography.ui.body,
    fontWeight: '600',
    lineHeight: 22,
    letterSpacing: 0.3,
    textAlign: 'center',
    writingDirection: 'ltr',
    opacity: 0.92,
  },
  headerDescription: {
    marginTop: Spacing.xs,
    fontSize: Typography.ui.caption,
    lineHeight: 22,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
    paddingHorizontal: Spacing.sm,
  },
  headerDescriptionEnglish: {
    marginTop: Spacing.sm,
    fontFamily: undefined,
    fontSize: 14,
    lineHeight: 21,
    letterSpacing: 0.15,
    paddingHorizontal: Spacing.md,
    writingDirection: 'ltr',
    opacity: 0.9,
  },
  dhikrWrap: {
    marginTop: Spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.95,
  },
  listHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  listHeadingText: {
    fontFamily: 'Vazirmatn',
    fontWeight: '700',
    fontSize: Typography.ui.body,
  },
  listHeadingLine: {
    height: StyleSheet.hairlineWidth,
    width: 56,
  },
  listContent: {
    paddingBottom: Spacing.xxl,
  },
  section: {
    paddingHorizontal: Spacing.lg,
  },
  headerSection: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
  },
  syncBanner: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
    alignItems: 'center',
  },
  syncBannerTextWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  syncBannerText: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    textAlign: 'center',
    flexShrink: 1,
  },
  syncBannerButton: {
    alignSelf: 'center',
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
  },
  syncBannerButtonText: {
    color: '#fff',
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
  },
  searchBox: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.md,
    height: 42,
    minHeight: 42,
    marginBottom: Spacing.md,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Vazirmatn',
    textAlign: 'right',
  },
  searchInputEnglish: {
    fontFamily: undefined,
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  reciterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
  },
  reciterChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  reciterText: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: Spacing.sm,
    fontFamily: 'Vazirmatn',
  },
  emptyCard: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: Typography.ui.subtitle,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
  },
  playerDock: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 12,
    gap: Spacing.xs,
    overflow: 'hidden',
  },
  playerDockGradient: {
    ...StyleSheet.absoluteFillObject,
  },
  playerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  playerInfo: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  playerTitle: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
    fontWeight: '800',
    textAlign: 'center',
  },
  playerSubtitle: {
    marginTop: 2,
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    textAlign: 'center',
  },
  playerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  playerIconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerPlayButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
});
