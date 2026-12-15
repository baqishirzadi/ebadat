/**
 * New Dua Request Screen
 * Form to submit a new request — keyboard-safe, draft-backed, a11y labeled.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
  Keyboard,
  Platform,
  Dimensions,
  TextInput,
  type NativeSyntheticEvent,
  type TextInputContentSizeChangeEventData,
} from 'react-native';
import { LocalizedTextInput } from '@/components/ui/LocalizedText';
import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation, useRouter } from 'expo-router';
import { useApp } from '@/context/AppContext';
import { useDua } from '@/context/DuaContext';
import { Typography, Spacing, BorderRadius } from '@/constants/theme';
import { CategorySelector } from '@/components/dua/CategorySelector';
import { DuaCategory, UserGender } from '@/types/dua';
import CenteredText from '@/components/CenteredText';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RESPONDERS, type ResponderId } from '@/constants/responders';
import { pickContent } from '@/utils/i18n/content';
import { useI18n } from '@/utils/i18n/useI18n';
import {
  clearDuaDraft,
  isDraftEmpty,
  loadDuaDraft,
  saveDuaDraft,
} from '@/utils/duaDraft';

const MIN_MESSAGE = 10;
const MAX_MESSAGE = 2000;
const INPUT_MIN_HEIGHT = 120;
const INPUT_MAX_HEIGHT = 200;

export default function NewDuaRequestScreen() {
  const { theme } = useApp();
  const { t, language, isLatin } = useI18n();
  const isEnglish = isLatin;
  const { submitRequest } = useDua();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [category, setCategory] = useState<DuaCategory | null>(null);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [gender, setGender] = useState<UserGender | null>(null);
  const [responderId, setResponderId] = useState<ResponderId | null>('qari_syed_safiullah_shirzadi');
  const [messageHeight, setMessageHeight] = useState(INPUT_MIN_HEIGHT);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [draftReady, setDraftReady] = useState(false);

  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);
  const inputYRef = useRef(0);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leavingRef = useRef(false);

  const trimmed = message.trim();
  const characterCount = message.length;
  const nearLimit = characterCount >= MAX_MESSAGE - 100;
  const canSubmit =
    Boolean(category && gender && responderId) &&
    trimmed.length >= MIN_MESSAGE &&
    trimmed.length <= MAX_MESSAGE &&
    !isSubmitting;

  const disabledReason = useMemo(() => {
    if (isSubmitting) return null;
    if (!category) return t('dua.new.hint.needCategory');
    if (!responderId) return t('dua.new.hint.needResponder');
    if (!gender) return t('dua.new.hint.needGender');
    if (!trimmed) return t('dua.new.hint.needMessage');
    if (trimmed.length < MIN_MESSAGE) return t('dua.new.hint.needShort');
    return null;
  }, [category, gender, responderId, trimmed, isSubmitting, t]);

  const persistDraft = useCallback(
    (next: {
      message: string;
      category: DuaCategory | null;
      gender: UserGender | null;
      responderId: ResponderId | null;
    }) => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
      draftTimerRef.current = setTimeout(() => {
        void saveDuaDraft(next);
      }, 350);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const draft = await loadDuaDraft();
      if (cancelled) return;
      if (draft && !isDraftEmpty(draft)) {
        setMessage(draft.message);
        setCategory(draft.category);
        setGender(draft.gender);
        setResponderId(draft.responderId ?? 'qari_syed_safiullah_shirzadi');
      }
      setDraftReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!draftReady || leavingRef.current) return;
    persistDraft({ message, category, gender, responderId });
  }, [message, category, gender, responderId, draftReady, persistDraft]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvent, (event) => {
      if (Platform.OS === 'android') {
        const windowH = Dimensions.get('window').height;
        const screenY = event.endCoordinates?.screenY;
        const fromTop = typeof screenY === 'number' ? Math.max(0, Math.round(windowH - screenY)) : 0;
        const reported = Math.round(event.endCoordinates?.height ?? 0);
        setKeyboardHeight(Math.max(fromTop, reported));
      } else {
        setKeyboardHeight(Math.round(event.endCoordinates?.height ?? 0));
      }
      setTimeout(() => {
        if (inputYRef.current > 0) {
          scrollRef.current?.scrollTo({
            y: Math.max(0, inputYRef.current - 24),
            animated: true,
          });
        }
      }, Platform.OS === 'android' ? 100 : 50);
    });
    const onHide = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, []);

  const leaveScreen = useCallback(() => {
    leavingRef.current = true;
    if (navigation.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/dua-request');
  }, [navigation, router]);

  const handleBack = useCallback(() => {
    const hasDraft =
      trimmed.length > 0 || Boolean(category) || Boolean(gender);
    if (!hasDraft) {
      leaveScreen();
      return;
    }
    Alert.alert(t('dua.new.draft.title'), t('dua.new.draft.body'), [
      {
        text: t('dua.new.draft.keep'),
        onPress: () => {
          void saveDuaDraft({ message, category, gender, responderId });
          leaveScreen();
        },
      },
      {
        text: t('dua.new.draft.discard'),
        style: 'destructive',
        onPress: () => {
          void clearDuaDraft();
          leaveScreen();
        },
      },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }, [trimmed, category, gender, message, responderId, leaveScreen, t]);

  const onMessageChange = useCallback((text: string) => {
    setMessage(text);
  }, []);

  const onContentSizeChange = useCallback(
    (event: NativeSyntheticEvent<TextInputContentSizeChangeEventData>) => {
      const nextHeight = Math.min(
        INPUT_MAX_HEIGHT,
        Math.max(INPUT_MIN_HEIGHT, Math.ceil(event.nativeEvent.contentSize.height)),
      );
      setMessageHeight((prev) => (prev === nextHeight ? prev : nextHeight));
      if (keyboardHeight > 0) {
        requestAnimationFrame(() => {
          if (inputYRef.current > 0) {
            scrollRef.current?.scrollTo({
              y: Math.max(0, inputYRef.current - 24),
              animated: false,
            });
          }
        });
      }
    },
    [keyboardHeight],
  );

  const handleSubmit = async () => {
    if (!category) {
      Alert.alert(t('common.error'), t('dua.new.validation.category'));
      return;
    }
    if (!gender) {
      Alert.alert(t('common.error'), t('dua.new.validation.gender'));
      return;
    }
    if (!trimmed) {
      Alert.alert(t('common.error'), t('dua.new.validation.message'));
      return;
    }
    if (trimmed.length < MIN_MESSAGE) {
      Alert.alert(t('common.error'), t('dua.new.validation.short'));
      return;
    }
    if (trimmed.length > MAX_MESSAGE) {
      Alert.alert(t('common.error'), t('dua.new.validation.long'));
      return;
    }
    if (!responderId) {
      Alert.alert(t('common.error'), t('dua.new.validation.responder'));
      return;
    }

    Keyboard.dismiss();
    setIsSubmitting(true);
    try {
      const request = await submitRequest(category, trimmed, false, gender, responderId);
      await clearDuaDraft();
      leavingRef.current = true;

      const isQueuedLocally =
        request.id.startsWith('offline_') || request.id.startsWith('accepted_');
      const successMessage = isQueuedLocally
        ? t('dua.new.success.queued')
        : t('dua.new.success.online');

      let pushNeedsSettings = false;
      try {
        const Notifications = await import('expo-notifications');
        const permission = await Notifications.getPermissionsAsync();
        pushNeedsSettings = permission.status !== 'granted';
      } catch (pushError) {
        console.warn('Post-submit notification permission check failed:', pushError);
      }

      if (pushNeedsSettings) {
        const { openSystemNotificationSettings } = await import('@/utils/duaNotifications');
        Alert.alert(
          t('dua.new.success.title'),
          `${successMessage}\n\n${t('dua.new.notifyBody')}`,
          [
            {
              text: t('dua.new.notifyLater'),
              style: 'cancel',
              onPress: () => router.replace(`/dua-request/${request.id}`),
            },
            {
              text: t('dua.new.notifyOpenSettings'),
              onPress: () => {
                void openSystemNotificationSettings();
                router.replace(`/dua-request/${request.id}`);
              },
            },
            {
              text: t('dua.new.viewRequest'),
              onPress: () => router.replace(`/dua-request/${request.id}`),
            },
          ],
        );
      } else {
        Alert.alert(t('dua.new.success.title'), successMessage, [
          {
            text: t('dua.new.viewRequest'),
            onPress: () => router.replace(`/dua-request/${request.id}`),
          },
        ]);
      }
    } catch (error) {
      console.error('Failed to submit request:', error);
      const errMessage = error instanceof Error ? error.message : '';
      const isRateLimited =
        errMessage === 'DUA_RATE_LIMITED' || /rate[_ ]?limited/i.test(errMessage);
      const isTimeout = errMessage === 'DUA_REQUESTS_TIMEOUT';
      Alert.alert(
        t('common.error'),
        isRateLimited
          ? t('dua.new.rateLimited')
          : isTimeout
            ? t('dua.new.timeout')
            : t('dua.new.failure'),
        [{ text: t('common.close') }],
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const barBottomPad =
    keyboardHeight > 0 ? Spacing.sm : Math.max(insets.bottom, Spacing.sm);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.background },
        keyboardHeight > 0 && { paddingBottom: keyboardHeight },
      ]}
    >
      <ScreenHeader
        title={t('dua.new.title')}
        subtitle={t('dua.new.subtitle')}
        icon="auto-awesome"
        onBack={handleBack}
      />

      <ScrollView
        ref={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.section}>
          <CenteredText style={[styles.sectionTitle, { color: theme.text }]}>
            {t('dua.new.requestType')}
          </CenteredText>
          <CategorySelector selectedCategory={category} onSelect={setCategory} />
        </View>

        <View style={styles.section}>
          <CenteredText style={[styles.sectionTitle, { color: theme.text }]}>
            {t('dua.new.responders')}
          </CenteredText>
          <View style={styles.responderRow}>
            {RESPONDERS.map((responder) => {
              const selected = responderId === responder.id;
              const label = pickContent(responder, 'name', language);
              return (
                <Pressable
                  key={responder.id}
                  testID={`dua-responder-${responder.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    Keyboard.dismiss();
                    setResponderId(responder.id);
                  }}
                  style={({ pressed }) => [
                    styles.responderChip,
                    {
                      backgroundColor: selected ? `${theme.tint}18` : theme.card,
                      borderColor: selected ? theme.tint : theme.cardBorder,
                    },
                    pressed && styles.buttonPressed,
                  ]}
                >
                  <CenteredText style={[styles.responderText, { color: selected ? theme.tint : theme.text }]}>
                    {label}
                  </CenteredText>
                </Pressable>
              );
            })}
          </View>
          <CenteredText style={[styles.genderHint, { color: theme.textSecondary }]}>
            {t('dua.new.responderRequired')}
          </CenteredText>
        </View>

        <View style={styles.section}>
          <CenteredText style={[styles.sectionTitle, { color: theme.text }]}>
            {t('dua.new.gender')}
          </CenteredText>
          <View style={styles.genderRow}>
            {[
              { id: 'male' as const, label: t('dua.gender.male'), icon: 'man' as const },
              { id: 'female' as const, label: t('dua.gender.female'), icon: 'woman' as const },
            ].map((option) => {
              const selected = gender === option.id;
              return (
                <Pressable
                  key={option.id}
                  testID={`dua-gender-${option.id}`}
                  nativeID={`dua-gender-${option.id}`}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={option.label}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    Keyboard.dismiss();
                    setGender(option.id);
                  }}
                  style={({ pressed }) => [
                    styles.genderChip,
                    {
                      backgroundColor: selected ? `${theme.tint}18` : theme.card,
                      borderColor: selected ? theme.tint : theme.cardBorder,
                    },
                    pressed && styles.buttonPressed,
                  ]}
                >
                  <MaterialIcons
                    name={option.icon}
                    size={20}
                    color={selected ? theme.tint : theme.textSecondary}
                  />
                  <CenteredText
                    style={[styles.genderText, { color: selected ? theme.tint : theme.text }]}
                  >
                    {option.label}
                  </CenteredText>
                </Pressable>
              );
            })}
          </View>
          <CenteredText style={[styles.genderHint, { color: theme.textSecondary }]}>
            {t('dua.new.genderHint')}
          </CenteredText>
        </View>

        <View
          style={styles.section}
          onLayout={(event) => {
            inputYRef.current = event.nativeEvent.layout.y;
          }}
        >
          <CenteredText style={[styles.sectionTitle, { color: theme.text }]}>
            {t('dua.new.messageLabel')}
          </CenteredText>
          <CenteredText style={[styles.minHint, { color: theme.textSecondary }]}>
            {t('dua.new.messageMinHint')}
          </CenteredText>
          <View style={[styles.inputWrapper, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={[styles.inputPattern, { borderColor: `${theme.tint}15` }]} />
            <LocalizedTextInput
              ref={inputRef}
              testID="dua-message-input"
              accessibilityLabel={t('dua.new.messageLabel')}
              style={[
                styles.textInput,
                isEnglish && styles.textInputEnglish,
                { color: theme.text, height: messageHeight },
              ]}
              placeholder={t('dua.new.messagePlaceholder')}
              placeholderTextColor={theme.textSecondary}
              value={message}
              onChangeText={onMessageChange}
              multiline
              textAlignVertical="top"
              textAlign={isEnglish ? 'left' : 'right'}
              maxLength={MAX_MESSAGE}
              scrollEnabled={messageHeight >= INPUT_MAX_HEIGHT}
              onContentSizeChange={onContentSizeChange}
              onFocus={() => {
                setTimeout(() => {
                  if (inputYRef.current > 0) {
                    scrollRef.current?.scrollTo({
                      y: Math.max(0, inputYRef.current - 24),
                      animated: true,
                    });
                  }
                }, 80);
              }}
            />
            <View style={styles.composerFooter}>
              <MaterialIcons name="edit" size={16} color={theme.textSecondary} />
              <CenteredText
                style={[
                  styles.characterCountText,
                  { color: nearLimit ? '#DC2626' : theme.textSecondary },
                ]}
              >
                {characterCount} / {MAX_MESSAGE}
              </CenteredText>
            </View>
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.submitBar,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.cardBorder,
            paddingBottom: barBottomPad,
          },
        ]}
      >
        {!canSubmit && disabledReason ? (
          <CenteredText style={[styles.disabledHint, { color: theme.textSecondary }]}>
            {disabledReason}
          </CenteredText>
        ) : null}
        <Pressable
          testID="dua-submit-request"
          accessibilityRole="button"
          accessibilityLabel={t('dua.new.submit')}
          accessibilityState={{ disabled: !canSubmit }}
          onPress={handleSubmit}
          disabled={!canSubmit}
          style={({ pressed }) => [
            styles.submitButton,
            {
              backgroundColor: canSubmit ? theme.tint : theme.backgroundSecondary,
            },
            pressed && canSubmit && styles.buttonPressed,
          ]}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color={theme.tint} />
          ) : (
            <>
              <MaterialIcons
                name="send"
                size={20}
                color={canSubmit ? theme.onTint : theme.textSecondary}
              />
              <CenteredText
                style={[
                  styles.submitButtonText,
                  { color: canSubmit ? theme.onTint : theme.textSecondary },
                ]}
              >
                {t('dua.new.submit')}
              </CenteredText>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  section: {
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '600',
    marginBottom: Spacing.sm,
    fontFamily: 'Vazirmatn',
  },
  minHint: {
    marginBottom: Spacing.xs,
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
  },
  genderRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  responderRow: {
    gap: Spacing.sm,
  },
  responderChip: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  responderText: {
    fontSize: Typography.ui.body,
    fontWeight: '600',
    fontFamily: 'Vazirmatn',
  },
  genderChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  genderText: {
    fontSize: Typography.ui.body,
    fontWeight: '600',
    fontFamily: 'Vazirmatn',
  },
  genderHint: {
    marginTop: Spacing.xs,
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
  },
  inputWrapper: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.sm,
    position: 'relative',
    overflow: 'hidden',
  },
  inputPattern: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.sm,
    left: Spacing.sm,
    bottom: Spacing.sm,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
  },
  textInput: {
    fontSize: Typography.ui.body,
    fontFamily: 'Vazirmatn',
    minHeight: INPUT_MIN_HEIGHT,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  textInputEnglish: {
    fontFamily: undefined,
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  composerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xs,
    paddingTop: Spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.18)',
  },
  characterCountText: {
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
  },
  submitBar: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  disabledHint: {
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
    marginBottom: Spacing.xs,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
  },
  submitButtonText: {
    fontSize: Typography.ui.body,
    fontWeight: '600',
    fontFamily: 'Vazirmatn',
  },
  buttonPressed: {
    opacity: 0.8,
  },
});
