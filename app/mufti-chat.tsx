/**
 * Full Hanafi Mufti chat screen
 */

import { MaterialIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ActivityIndicator, AccessibilityInfo, Alert, Dimensions, FlatList, Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { LocalizedTextInput } from '@/components/ui/LocalizedText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CopiedNotice, useCopiedNotice } from '@/components/ui/CopiedNotice';
import { MadhhabSheet } from '@/components/madhhab/MadhhabPicker';
import { MarkdownText, normalizeMarkdownForClipboard } from '@/components/MarkdownText';
import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { BorderRadius, RTL_CONTAINER, Spacing, ThemeColors, Typography } from '@/constants/theme';
import {
  persianCaptionText,
  persianTextInputAlignProps,
} from '@/constants/persianTextLayout';
import { useApp } from '@/context/AppContext';
import { useHanafiMufti } from '@/hooks/useHanafiMufti';
import { useMadhhab } from '@/hooks/useMadhhab';
import { useI18n } from '@/utils/i18n/useI18n';
import { isLatinLanguage } from '@/utils/i18n/languages';
import { isHanafiMadhhab, madhhabLabel, nonHanafiMuftiTitle } from '@/utils/madhhab';
import { persistMadhhab } from '@/utils/madhhabStorage';
import type { StoredHanafiMuftiMessage } from '@/utils/hanafiMuftiStorage';

/** Android can flip Persian paragraphs LTR; RLM forces RTL direction. */
const RLM = '\u200F';

type ChatRow =
  | { type: 'message'; message: StoredHanafiMuftiMessage; key: string }
  | { type: 'streaming'; content: string; key: string };

function formatAssistantBubbleText(text: string): string {
  const plain = text;
  if (!plain) return plain;
  return Platform.OS === 'android' ? `${RLM}${plain}` : plain;
}

interface ChatBubbleProps {
  isUser: boolean;
  text: string;
  theme: ThemeColors;
}

function ChatBubble({ isUser, text, theme, copiedLabel, copyFailedLabel, errorLabel, isEnglish, onCopied }: ChatBubbleProps & {
  copiedLabel: string; copyFailedLabel: string; errorLabel: string; isEnglish: boolean; onCopied: () => void;
}) {
  const displayText = isUser ? text : formatAssistantBubbleText(text);
  const handleCopy = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(normalizeMarkdownForClipboard(text));
      onCopied();
      void AccessibilityInfo.announceForAccessibility(copiedLabel);
    } catch {
      Alert.alert(errorLabel, copyFailedLabel);
    }
  }, [text, copiedLabel, errorLabel, copyFailedLabel, onCopied]);

  return (
    <RtlView
      style={[
        styles.messageRow,
        isEnglish
          ? isUser
            ? styles.userRowLtr
            : styles.assistantRowLtr
          : isUser
            ? styles.userRow
            : styles.assistantRow,
      ]}
    >
      {/*
        Isolate bubble text from app-wide forceRTL mirroring. Nested direction:'rtl'
        + textAlign:'right' was resolving to the visual LEFT on Android OEMs, so
        Persian lines stuck to the left edge of the bubble.
      */}
      <View
        style={[
          styles.bubble,
          styles.bubbleLtrIsolate,
          isUser
            ? [styles.userBubble, { backgroundColor: theme.tint }]
            : [styles.assistantBubble, { backgroundColor: theme.card, borderColor: theme.cardBorder }],
        ]}
      >
      <MarkdownText
        style={[
          styles.bubbleText,
          isEnglish ? styles.bubbleTextLtr : null,
          { color: isUser ? theme.onTint : theme.text },
          Platform.OS === 'android' ? { includeFontPadding: false } : null,
        ]}
        boldStyle={{ color: isUser ? theme.onTint : theme.text }}
        headingStyle={{ color: isUser ? theme.onTint : theme.text }}
        onLongPress={!isUser ? () => void handleCopy() : undefined}
        testID={!isUser ? 'mufti-assistant-message' : undefined}
      >{displayText}</MarkdownText>
      </View>
    </RtlView>
  );
}

const MUFTI_STARTER_KEYS = [
  'chat.mufti.starter.dhuhrRakats',
  'chat.mufti.starter.goldZakat',
  'chat.mufti.starter.parentsRights',
  'chat.mufti.starter.supporters',
  'chat.mufti.starter.creator',
  'chat.mufti.starter.travellerPrayer',
] as const;

interface StarterChipsProps {
  theme: ThemeColors;
  disabled: boolean;
  onSelect: (question: string) => void;
}

function StarterChips({ theme, disabled, onSelect, t, disclaimer }: StarterChipsProps & {
  t: (key: (typeof MUFTI_STARTER_KEYS)[number] | 'mufti.disclaimer' | 'mufti.duaHint') => string;
  disclaimer: string;
}) {
  const router = useRouter();

  return (
    <RtlView style={styles.emptyWrap}>
      <RtlView style={styles.chipsWrap}>
        {MUFTI_STARTER_KEYS.map((key) => {
          const question = t(key);
          return (
            <Pressable
              key={key}
              disabled={disabled}
              onPress={() => onSelect(question)}
              style={[
                styles.chip,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.cardBorder,
                  opacity: disabled ? 0.5 : 1,
                },
              ]}
            >
              <RtlText align="center" style={[styles.chipText, { color: theme.text }]}>
                {question}
              </RtlText>
            </Pressable>
          );
        })}
      </RtlView>
      <RtlText align="center" style={[styles.emptyDisclaimer, { color: theme.textSecondary }]}>
        {disclaimer}
      </RtlText>
      <Pressable
        onPress={() => router.push('/dua-request' as never)}
        style={styles.duaHintPress}
      >
        <RtlText align="center" style={[styles.duaHint, { color: theme.tint }]}>
          {t('mufti.duaHint')}
        </RtlText>
      </Pressable>
    </RtlView>
  );
}

export default function MuftiChatScreen() {
  const { theme } = useApp();
  const { t, fontFamily, language } = useI18n();
  const { copiedVisible, showCopied } = useCopiedNotice();
  const madhhab = useMadhhab();
  const [madhhabSheetOpen, setMadhhabSheetOpen] = useState(false);
  const isEnglish = isLatinLanguage(language);
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<ChatRow>>(null);
  const [input, setInput] = useState('');

  const {
    messages,
    isStreaming,
    isLoading,
    error,
    streamingContent,
    quotaRemaining,
    quotaLimit,
    isConfigured,
    sendMessage,
    clearConversation,
    dismissError,
  } = useHanafiMufti();
  const quotaEmpty = quotaRemaining <= 0;
  const canCompose = isConfigured && !isStreaming && !quotaEmpty;

  const schoolTitle = nonHanafiMuftiTitle(madhhab, language) ?? t('home.mufti.title');
  const schoolSubtitle = isHanafiMadhhab(madhhab) ? t('mufti.subtitle') : t('mufti.subtitle.other');
  const disclaimer = isHanafiMadhhab(madhhab) ? t('mufti.disclaimer') : t('mufti.disclaimer.other');

  const rows = useMemo<ChatRow[]>(() => {
    const items: ChatRow[] = messages.map((message) => ({
      type: 'message',
      message,
      key: `msg-${message.createdAt}-${message.role}`,
    }));

    if (isStreaming && streamingContent) {
      items.push({
        type: 'streaming',
        content: streamingContent,
        key: 'streaming',
      });
    }

    return items;
  }, [messages, isStreaming, streamingContent]);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollRafRef = useRef<number | null>(null);

  const scrollToBottom = useCallback((animated = Platform.OS !== 'android') => {
    if (scrollRafRef.current != null) {
      cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      listRef.current?.scrollToEnd({ animated });
    });
  }, []);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current != null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  // Scroll on new messages / stream chunks. Debounce on Android to avoid composer jump
  // when FlatList layout + adjustResize fight each other on low-end OEMs (MIUI/Poco).
  useEffect(() => {
    if (rows.length === 0) return;
    const delay = Platform.OS === 'android' ? (isStreaming ? 120 : 80) : 80;
    const timer = setTimeout(() => scrollToBottom(), delay);
    return () => clearTimeout(timer);
  }, [rows.length, streamingContent, isStreaming, scrollToBottom]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvent, (event) => {
      // Edge-to-edge Android often ignores adjustResize; lift composer by keyboard height.
      if (Platform.OS === 'android') {
        const windowH = Dimensions.get('window').height;
        const screenY = event.endCoordinates?.screenY;
        const fromTop = typeof screenY === 'number' ? Math.max(0, Math.round(windowH - screenY)) : 0;
        const reported = Math.round(event.endCoordinates?.height ?? 0);
        // Use the larger estimate so the input is never clipped under the IME.
        setKeyboardHeight(Math.max(fromTop, reported));
      } else {
        setKeyboardHeight(Math.round(event.endCoordinates?.height ?? 0));
      }
      setTimeout(() => scrollToBottom(false), Platform.OS === 'android' ? 100 : 50);
    });
    const onHide = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, [scrollToBottom]);

  const composerBottomPad =
    keyboardHeight > 0 ? Spacing.sm : Math.max(insets.bottom, Spacing.sm);

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || isStreaming || quotaEmpty) return;
    setInput('');
    await sendMessage(text);
  }, [input, isStreaming, quotaEmpty, sendMessage]);

  const handleStarterSelect = useCallback(
    (question: string) => {
      if (!canCompose) return;
      void sendMessage(question);
    },
    [canCompose, sendMessage],
  );

  const handleClear = useCallback(() => {
    if (messages.length === 0) return;

    Alert.alert(t('chat.history.confirmTitle'), t('chat.history.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('chat.history.delete'),
        style: 'destructive',
        onPress: () => {
          void clearConversation();
        },
      },
    ]);
  }, [clearConversation, messages.length, t]);

  const renderItem = useCallback(
    ({ item }: { item: ChatRow }) => {
      if (item.type === 'streaming') {
        return (
          <RtlView style={[styles.messageRow, isEnglish ? styles.assistantRowLtr : styles.assistantRow]}>
            <View
              style={[
                styles.bubble,
                styles.bubbleLtrIsolate,
                styles.assistantBubble,
                { backgroundColor: `${theme.tint}18`, borderColor: theme.cardBorder },
              ]}
            >
              <MarkdownText
                style={[
                  styles.bubbleText,
                  isEnglish ? styles.bubbleTextLtr : null,
                  { color: theme.text },
                  Platform.OS === 'android' ? { includeFontPadding: false } : null,
                ]}
                boldStyle={{ color: theme.text }}
                headingStyle={{ color: theme.text }}
              >{formatAssistantBubbleText(item.content)}</MarkdownText>
            </View>
          </RtlView>
        );
      }

      return (
        <ChatBubble
          isUser={item.message.role === 'user'}
          text={item.message.content}
          theme={theme}
          isEnglish={isEnglish}
          copiedLabel={t('common.copy')}
          copyFailedLabel={t('common.copyFailed')}
          errorLabel={t('common.error')}
          onCopied={showCopied}
        />
      );
    },
    [theme, t, isEnglish, showCopied],
  );

  const chatBody = (
    <>
      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={theme.tint} />
        </View>
      ) : (
        <RtlView style={styles.flex}>
          <FlatList
            ref={listRef}
            data={rows}
            keyExtractor={(item) => item.key}
            renderItem={renderItem}
            keyboardShouldPersistTaps="handled"
            // Avoid onContentSizeChange scroll on Android — pairs with streaming
            // updates and adjustResize to make the composer jump on low-end OEMs.
            onContentSizeChange={Platform.OS === 'ios' ? () => scrollToBottom() : undefined}
            contentContainerStyle={[
              styles.listContent,
              rows.length === 0 && styles.listEmpty,
            ]}
            ListEmptyComponent={
              <StarterChips
                theme={theme}
                disabled={!canCompose}
                onSelect={handleStarterSelect}
                t={t}
                disclaimer={disclaimer}
              />
            }
            ListFooterComponent={
              isStreaming && !streamingContent ? (
                <RtlText align="right" style={[styles.typing, { color: theme.textSecondary }]}>
                  {t('mufti.typing')}
                </RtlText>
              ) : null
            }
          />
        </RtlView>
      )}

      {error ? (
        <Pressable onPress={dismissError} style={[styles.errorBar, { backgroundColor: `${theme.warning}22` }]}>
          <RtlText align="right" style={[styles.errorText, { color: theme.warning }]}>{error}</RtlText>
        </Pressable>
      ) : null}

      <RtlText
        align="center"
        style={[styles.quotaHint, { color: quotaEmpty ? theme.warning : theme.textSecondary }]}
      >
        {quotaEmpty
          ? t('mufti.error.quotaExhausted')
          : t('mufti.quota.remaining', {
              remaining: String(quotaRemaining),
              limit: String(quotaLimit),
            })}
      </RtlText>

      <View
        style={[
          styles.composer,
          isEnglish ? styles.composerLtr : null,
          {
            backgroundColor: theme.card,
            borderTopColor: theme.divider,
            paddingBottom: composerBottomPad,
          },
        ]}
      >
        {isEnglish ? (
          <LocalizedTextInput
            testID="mufti-chat-input"
            accessibilityLabel={t('mufti.placeholder')}
            style={[
              styles.input,
              styles.inputLtr,
              {
                color: theme.text,
                borderColor: theme.cardBorder,
                backgroundColor: theme.card,
                opacity: 1,
                fontFamily,
              },
            ]}
            value={input}
            onChangeText={setInput}
            onFocus={() => scrollToBottom(false)}
            placeholder={t('mufti.placeholder')}
            placeholderTextColor={theme.textSecondary}
            multiline
            maxLength={4000}
            editable={canCompose}
            underlineColorAndroid="transparent"
            selectionColor={theme.tint}
            cursorColor={theme.tint}
            textAlign="left"
            {...(Platform.OS === 'android' ? { textAlignVertical: 'center' as const } : null)}
          />
        ) : null}
        <Pressable
          onPress={() => void handleSend()}
          disabled={!input.trim() || !canCompose}
          accessibilityRole="button"
          accessibilityLabel={t('common.send')}
          testID="mufti-chat-send"
          style={[
            styles.sendButton,
            { backgroundColor: theme.tint },
            (!input.trim() || !canCompose) && styles.sendButtonDisabled,
          ]}
        >
          {isStreaming ? (
            <ActivityIndicator color={theme.onTint} size="small" />
          ) : (
            <MaterialIcons name="send" size={22} color={theme.onTint} />
          )}
        </Pressable>
        {isEnglish ? null : (
          <LocalizedTextInput
            testID="mufti-chat-input"
            accessibilityLabel={t('mufti.placeholder')}
            style={[
              styles.input,
              {
                color: theme.text,
                borderColor: theme.cardBorder,
                backgroundColor: theme.card,
                opacity: 1,
                fontFamily,
              },
            ]}
            value={input}
            onChangeText={setInput}
            onFocus={() => scrollToBottom(false)}
            placeholder={t('mufti.placeholder')}
            placeholderTextColor={theme.textSecondary}
            multiline
            maxLength={4000}
            editable={canCompose}
            underlineColorAndroid="transparent"
            selectionColor={theme.tint}
            cursorColor={theme.tint}
            {...persianTextInputAlignProps}
            {...(Platform.OS === 'android' ? { textAlignVertical: 'center' as const } : null)}
          />
        )}
      </View>
    </>
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <RtlView style={[styles.screen, RTL_CONTAINER, { backgroundColor: theme.background }]}>
        <ScreenHeader
          title={schoolTitle}
          subtitle={schoolSubtitle}
          rightAction={
            <Pressable
              onPress={handleClear}
              disabled={messages.length === 0}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('chat.history.delete')}
              accessibilityState={{ disabled: messages.length === 0 }}
              style={{ opacity: messages.length === 0 ? 0.4 : 1 }}
            >
              <MaterialIcons name="delete-outline" size={24} color="#fff" />
            </Pressable>
          }
        />

        <Pressable
          onPress={() => setMadhhabSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('settings.madhhab.title')}
          testID="mufti-madhhab-pill"
          style={[styles.madhhabPill, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
        >
          <RtlText wrap={false} style={[styles.madhhabPillText, { color: theme.tint }]}>
            {madhhabLabel(madhhab, language)}
          </RtlText>
        </Pressable>

        <View style={[styles.flex, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
          {chatBody}
        </View>
        <CopiedNotice visible={copiedVisible} label={t('common.copy')} />
        <MadhhabSheet
          visible={madhhabSheetOpen}
          selected={madhhab}
          onClose={() => setMadhhabSheetOpen(false)}
          onSelect={(key) => {
            void persistMadhhab(key);
          }}
        />
      </RtlView>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  madhhabPill: {
    alignSelf: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
    borderWidth: 1,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
  },
  madhhabPillText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.caption,
  },
  flex: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: Spacing.md,
    flexGrow: 1,
  },
  listEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'stretch',
  },
  emptyWrap: {
    alignSelf: 'stretch',
    width: '100%',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.sm,
  },
  chipsWrap: {
    width: '100%',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  chip: {
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    maxWidth: '92%',
  },
  chipText: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
    lineHeight: 24,
  },
  emptyDisclaimer: {
    ...persianCaptionText,
    lineHeight: 20,
    paddingHorizontal: Spacing.md,
  },
  duaHintPress: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
  },
  duaHint: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.caption,
    lineHeight: 20,
    textDecorationLine: 'underline',
  },
  messageRow: {
    width: '100%',
    flexDirection: 'row',
    marginBottom: Spacing.sm,
  },
  userRow: {
    justifyContent: 'flex-start',
  },
  assistantRow: {
    justifyContent: 'flex-end',
  },
  userRowLtr: {
    justifyContent: 'flex-end',
  },
  assistantRowLtr: {
    justifyContent: 'flex-start',
  },
  bubble: {
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    maxWidth: '85%',
    minWidth: 48,
    borderWidth: 1,
    borderColor: 'transparent',
    flexShrink: 1,
    alignSelf: 'flex-start',
  },
  /** Break out of forceRTL so textAlign:'right' is the physical right edge. */
  bubbleLtrIsolate: {
    direction: 'ltr',
  },
  userBubble: {},
  assistantBubble: {},
  bubbleText: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
    lineHeight: 24,
    width: '100%',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  bubbleTextLtr: {
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  typing: {
    ...persianCaptionText,
    paddingHorizontal: Spacing.md,
    fontStyle: 'italic',
  },
  errorBar: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  errorText: {
    ...persianCaptionText,
  },
  quotaHint: {
    ...persianCaptionText,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
  },
  composerLtr: {
    direction: 'ltr',
  },
  input: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 10,
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
    // Avoid writingDirection:'rtl' on Android TextInput — it can hide typed glyphs under forceRTL.
    textAlign: 'right',
  },
  inputLtr: {
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  sendButton: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
});
