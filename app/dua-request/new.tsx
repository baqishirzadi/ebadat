/**
 * New Dua Request Screen
 * Form to submit a new request
 */

import React, { useState } from 'react';

import { View, StyleSheet, ScrollView, Pressable, ActivityIndicator, Alert, KeyboardAvoidingView, Platform } from 'react-native';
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

export default function NewDuaRequestScreen() {
  const { theme } = useApp();
  const { t, language, isLatin } = useI18n();
  const isEnglish = isLatin;
  const { submitRequest } = useDua();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const handleBack = React.useCallback(() => {
    if (navigation.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/dua-request');
  }, [navigation, router]);

  const [category, setCategory] = useState<DuaCategory | null>(null);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [gender, setGender] = useState<UserGender | null>(null);
  const [responderId, setResponderId] = useState<ResponderId | null>('qari_syed_safiullah_shirzadi');
  const [messageHeight, setMessageHeight] = useState(120);

  const canSubmit = Boolean(category && message.trim() && gender && responderId) && !isSubmitting;

  const handleSubmit = async () => {
    // Validation
    if (!category) {
      Alert.alert(t('common.error'), t('dua.new.validation.category'));
      return;
    }

    if (!gender) {
      Alert.alert(t('common.error'), t('dua.new.validation.gender'));
      return;
    }

    if (!message.trim()) {
      Alert.alert(t('common.error'), t('dua.new.validation.message'));
      return;
    }

    if (message.trim().length < 10) {
      Alert.alert(t('common.error'), t('dua.new.validation.short'));
      return;
    }

    if (message.trim().length > 2000) {
      Alert.alert(t('common.error'), t('dua.new.validation.long'));
      return;
    }

    if (!responderId) {
      Alert.alert(t('common.error'), t('dua.new.validation.responder'));
      return;
    }

    setIsSubmitting(true);
    try {
      const request = await submitRequest(category, message.trim(), false, gender, responderId);

      // Success copy follows the returned id, not NetInfo (Android often lies).
      const isQueuedLocally = request.id.startsWith('offline_') || request.id.startsWith('accepted_');
      const successMessage = isQueuedLocally
        ? t('dua.new.success.queued')
        : t('dua.new.success.online');

      // If OS notifications are off, say so — reply pushes otherwise stay silent.
      let pushNeedsSettings = false;
      try {
        const Notifications = await import('expo-notifications');
        const { openSystemNotificationSettings } = await import('@/utils/duaNotifications');
        const permission = await Notifications.getPermissionsAsync();
        if (permission.status !== 'granted') {
          pushNeedsSettings = true;
          Alert.alert(t('dua.new.notifyTitle'), t('dua.new.notifyBody'), [
            { text: t('dua.new.notifyLater'), style: 'cancel' },
            {
              text: t('dua.new.notifyOpenSettings'),
              onPress: () => {
                void openSystemNotificationSettings();
              },
            },
          ]);
        }
      } catch (pushError) {
        console.warn('Post-submit notification permission check failed:', pushError);
      }

      const showSuccess = () => {
        Alert.alert(
          t('dua.new.success.title'),
          successMessage,
          [
            {
              text: t('dua.new.viewRequest'),
              onPress: () => router.replace(`/dua-request/${request.id}`),
            },
          ]
        );
      };

      if (pushNeedsSettings) {
        setTimeout(showSuccess, 400);
      } else {
        showSuccess();
      }
    } catch (error) {
      console.error('Failed to submit request:', error);
      const message = error instanceof Error ? error.message : '';
      const isRateLimited =
        message === 'DUA_RATE_LIMITED' || /rate[_ ]?limited/i.test(message);
      Alert.alert(
        t('common.error'),
        isRateLimited ? t('dua.new.rateLimited') : t('dua.new.failure'),
        [{ text: t('common.close') }]
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const characterCount = message.length;
  const maxLength = 2000;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      // Android already uses adjustResize; height behavior double-shrinks the form.
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <ScreenHeader
        title={t('dua.new.title')}
        subtitle={t('dua.new.subtitle')}
        icon="auto-awesome"
        onBack={handleBack}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {/* Message Input */}
        <View style={styles.section}>
          <CenteredText style={[styles.sectionTitle, { color: theme.text }]}>
            {t('dua.new.messageLabel')}
          </CenteredText>
          <View style={[styles.inputWrapper, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={[styles.inputPattern, { borderColor: `${theme.tint}15` }]} />
            <LocalizedTextInput
              testID="dua-message-input"
              style={[
                styles.textInput,
                isEnglish && styles.textInputEnglish,
                { color: theme.text, height: messageHeight },
              ]}
              placeholder={t('dua.new.messagePlaceholder')}
              placeholderTextColor={theme.textSecondary}
              value={message}
              onChangeText={setMessage}
              multiline
              textAlignVertical="top"
              textAlign={isEnglish ? 'left' : 'right'}
              maxLength={maxLength}
              onContentSizeChange={(event) => {
                const nextHeight = Math.min(220, Math.max(120, Math.ceil(event.nativeEvent.contentSize.height)));
                if (nextHeight !== messageHeight) setMessageHeight(nextHeight);
              }}
            />
            <View style={styles.composerFooter}>
              <MaterialIcons name="edit" size={16} color={theme.textSecondary} />
              <CenteredText style={[styles.characterCountText, { color: theme.textSecondary }]}>
                {characterCount} / {maxLength}
              </CenteredText>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <CenteredText style={[styles.sectionTitle, { color: theme.text }]}>{t('dua.new.responders')}</CenteredText>
          <View style={styles.responderRow}>
            {RESPONDERS.map((responder) => {
              const selected = responderId === responder.id;
              return (
                <Pressable
                  key={responder.id}
                  testID={`dua-responder-${responder.id}`}
                  onPress={() => setResponderId(responder.id)}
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
                    {pickContent(responder, 'name', language)}
                  </CenteredText>
                </Pressable>
              );
            })}
          </View>
          <CenteredText style={[styles.genderHint, { color: theme.textSecondary }]}>{t('dua.new.responderRequired')}</CenteredText>
        </View>

        {/* Category + Gender Row */}
        <View style={styles.section}>
          <CenteredText style={[styles.sectionTitle, { color: theme.text }]}>
            {t('dua.new.requestType')}
          </CenteredText>
          <CategorySelector selectedCategory={category} onSelect={setCategory} />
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
                  onPress={() => setGender(option.id)}
                  style={({ pressed }) => [
                    styles.genderChip,
                    {
                      backgroundColor: selected ? `${theme.tint}18` : theme.card,
                      borderColor: selected ? theme.tint : theme.cardBorder,
                    },
                    pressed && styles.buttonPressed,
                  ]}
                >
                  <MaterialIcons name={option.icon} size={20} color={selected ? theme.tint : theme.textSecondary} />
                  <CenteredText
                    style={[
                      styles.genderText,
                      { color: selected ? theme.tint : theme.text },
                    ]}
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
      </ScrollView>

      <View
        style={[
          styles.submitBar,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.cardBorder,
            paddingBottom: Math.max(insets.bottom, Spacing.sm),
          },
        ]}
      >
        <Pressable
          testID="dua-submit-request"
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
    </KeyboardAvoidingView>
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
    minHeight: 120,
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
