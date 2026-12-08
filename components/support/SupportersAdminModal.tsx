import { MaterialIcons } from '@expo/vector-icons';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import CenteredText from '@/components/CenteredText';
import { LocalizedTextInput } from '@/components/ui/LocalizedText';
import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing, Typography, type ThemeColors } from '@/constants/theme';
import type { AppSupporter } from '@/utils/appSupporters';
import { useI18n } from '@/utils/i18n/useI18n';
import { sendBroadcastNotificationAdmin } from '@/utils/broadcastAdmin';
import {
  addAppSupporter,
  removeAppSupporter,
  SupportAdminError,
  verifySupportAdminPin,
} from '@/utils/supportAdmin';

export type SupportersAdminStage = 'closed' | 'pin' | 'manage';

interface SupportersAdminModalProps {
  stage: SupportersAdminStage;
  supporters: AppSupporter[];
  theme: ThemeColors;
  onClose: () => void;
  onUnlock: () => void;
  onSupportersChanged: () => Promise<void>;
}

export function SupportersAdminModal({
  stage,
  supporters,
  theme,
  onClose,
  onUnlock,
  onSupportersChanged,
}: SupportersAdminModalProps) {
  const { t } = useI18n();
  const [pin, setPin] = useState('');
  const [sessionPin, setSessionPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [broadcastStatus, setBroadcastStatus] = useState<string | null>(null);

  const resetPinState = useCallback(() => {
    setPin('');
    setPinError(null);
  }, []);

  const handleClose = useCallback(() => {
    resetPinState();
    setSessionPin('');
    setName('');
    setBroadcastTitle('');
    setBroadcastBody('');
    setActionError(null);
    setBroadcastStatus(null);
    setBusy(false);
    onClose();
  }, [onClose, resetPinState]);

  const handlePinSubmit = useCallback(async () => {
    const normalized = pin.trim();
    if (!normalized) {
      setPinError(t('support.admin.pinRequired'));
      return;
    }

    try {
      setBusy(true);
      setPinError(null);
      await verifySupportAdminPin(normalized);
      setSessionPin(normalized);
      resetPinState();
      onUnlock();
    } catch (error) {
      setPinError(t('support.admin.pinWrong'));
      if (__DEV__) console.warn('[SupportAdmin] pin verify failed', error);
    } finally {
      setBusy(false);
    }
  }, [onUnlock, pin, resetPinState, t]);

  const handleAdd = useCallback(async () => {
    const cleaned = name.trim();
    if (!cleaned) {
      setActionError(t('support.admin.nameRequired'));
      return;
    }

    try {
      setBusy(true);
      setActionError(null);
      const nextSort =
        supporters.reduce((max, item) => Math.max(max, item.sortOrder), 0) + 10;
      await addAppSupporter(cleaned, nextSort, sessionPin);
      setName('');
      await onSupportersChanged();
    } catch (error) {
      if (error instanceof SupportAdminError && error.message === 'invalid_display_name') {
        setActionError(t('support.admin.nameRequired'));
      } else if (error instanceof SupportAdminError && error.message === 'invalid_pin') {
        setActionError(t('support.admin.pinWrong'));
      } else {
        setActionError(t('support.admin.saveFailed'));
      }
      if (__DEV__) console.warn('[SupportAdmin] add failed', error);
    } finally {
      setBusy(false);
    }
  }, [name, onSupportersChanged, sessionPin, supporters, t]);

  const handleRemove = useCallback(
    async (id: string) => {
      try {
        setBusy(true);
        setActionError(null);
        await removeAppSupporter(id, sessionPin);
        await onSupportersChanged();
      } catch (error) {
        setActionError(t('support.admin.saveFailed'));
        if (__DEV__) console.warn('[SupportAdmin] remove failed', error);
      } finally {
        setBusy(false);
      }
    },
    [onSupportersChanged, sessionPin, t],
  );

  const runBroadcast = useCallback(async () => {
    try {
      setBusy(true);
      setActionError(null);
      setBroadcastStatus(null);
      const result = await sendBroadcastNotificationAdmin(
        broadcastTitle,
        broadcastBody,
        sessionPin,
      );
      if (result.tokenCount === 0) {
        setActionError(t('support.admin.broadcastEmptyAudience'));
        return;
      }
      setBroadcastStatus(
        t('support.admin.broadcastResult', {
          sent: String(result.sent),
          failed: String(result.failed),
          tokens: String(result.tokenCount),
        }),
      );
      setBroadcastTitle('');
      setBroadcastBody('');
    } catch (error) {
      setActionError(t('support.admin.broadcastFailed'));
      if (__DEV__) console.warn('[SupportAdmin] broadcast failed', error);
    } finally {
      setBusy(false);
    }
  }, [broadcastBody, broadcastTitle, sessionPin, t]);

  const handleBroadcast = useCallback(() => {
    if (!broadcastTitle.trim() || !broadcastBody.trim()) {
      setActionError(t('support.admin.broadcastRequired'));
      return;
    }
    Alert.alert(t('support.admin.broadcastConfirmTitle'), t('support.admin.broadcastConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('support.admin.broadcastSend'),
        onPress: () => {
          void runBroadcast();
        },
      },
    ]);
  }, [broadcastBody, broadcastTitle, runBroadcast, t]);

  return (
    <>
      <Modal
        visible={stage === 'pin'}
        transparent
        animationType="fade"
        onRequestClose={handleClose}
      >
        <View style={styles.overlay}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: theme.surface, borderColor: theme.cardBorder },
            ]}
          >
            <CenteredText style={[styles.title, { color: theme.textPrimary }]}>
              {t('support.admin.pinTitle')}
            </CenteredText>

            <LocalizedTextInput
              testID="support-admin-pin-input"
              value={pin}
              onChangeText={(value) => {
                setPin(value);
                if (pinError) setPinError(null);
              }}
              placeholder={t('support.admin.pinPlaceholder')}
              placeholderTextColor={theme.textSecondary}
              secureTextEntry
              keyboardType="number-pad"
              maxLength={8}
              style={[
                styles.input,
                {
                  borderColor: theme.cardBorder,
                  color: theme.textPrimary,
                  backgroundColor: theme.backgroundSecondary,
                },
              ]}
              textAlign="center"
            />

            {pinError ? <CenteredText style={styles.error}>{pinError}</CenteredText> : null}

            <View style={styles.actions}>
              <Pressable
                testID="support-admin-pin-confirm"
                onPress={() => {
                  void handlePinSubmit();
                }}
                style={[styles.primaryButton, { backgroundColor: theme.tint }]}
              >
                <CenteredText style={[styles.primaryButtonText, { color: theme.onTint }]}>
                  {t('support.admin.confirm')}
                </CenteredText>
              </Pressable>
              <Pressable
                onPress={handleClose}
                style={[styles.secondaryButton, { borderColor: theme.cardBorder }]}
              >
                <CenteredText style={[styles.secondaryButtonText, { color: theme.textPrimary }]}>
                  {t('common.cancel')}
                </CenteredText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={stage === 'manage'}
        transparent
        animationType="fade"
        onRequestClose={handleClose}
      >
        <View style={styles.overlay}>
          <View
            style={[
              styles.manageSheet,
              { backgroundColor: theme.surface, borderColor: theme.cardBorder },
            ]}
          >
            <CenteredText style={[styles.title, { color: theme.textPrimary }]}>
              {t('support.admin.manageTitle')}
            </CenteredText>

            <CenteredText style={[styles.sectionTitle, { color: theme.textPrimary }]}>
              {t('support.admin.broadcastTitle')}
            </CenteredText>
            <LocalizedTextInput
              testID="support-admin-broadcast-title"
              value={broadcastTitle}
              onChangeText={(value) => {
                setBroadcastTitle(value);
                if (actionError) setActionError(null);
              }}
              placeholder={t('support.admin.broadcastTitlePlaceholder')}
              placeholderTextColor={theme.textSecondary}
              maxLength={120}
              style={[
                styles.input,
                {
                  borderColor: theme.cardBorder,
                  color: theme.textPrimary,
                  backgroundColor: theme.backgroundSecondary,
                },
              ]}
              textAlign="center"
            />
            <LocalizedTextInput
              testID="support-admin-broadcast-body"
              value={broadcastBody}
              onChangeText={(value) => {
                setBroadcastBody(value);
                if (actionError) setActionError(null);
              }}
              placeholder={t('support.admin.broadcastBodyPlaceholder')}
              placeholderTextColor={theme.textSecondary}
              maxLength={500}
              multiline
              style={[
                styles.broadcastBody,
                {
                  borderColor: theme.cardBorder,
                  color: theme.textPrimary,
                  backgroundColor: theme.backgroundSecondary,
                },
              ]}
            />
            <Pressable
              testID="support-admin-broadcast-send"
              onPress={handleBroadcast}
              disabled={busy}
              style={[styles.primaryButton, { backgroundColor: theme.tint, opacity: busy ? 0.7 : 1 }]}
            >
              <CenteredText style={[styles.primaryButtonText, { color: theme.onTint }]}>
                {t('support.admin.broadcastSend')}
              </CenteredText>
            </Pressable>

            {actionError ? <CenteredText style={styles.error}>{actionError}</CenteredText> : null}
            {broadcastStatus ? (
              <CenteredText style={[styles.empty, { color: theme.tint }]}>{broadcastStatus}</CenteredText>
            ) : null}

            <RtlView style={styles.addRow}>
              <LocalizedTextInput
                testID="support-admin-name-input"
                value={name}
                onChangeText={(value) => {
                  setName(value);
                  if (actionError) setActionError(null);
                }}
                placeholder={t('support.admin.namePlaceholder')}
                placeholderTextColor={theme.textSecondary}
                maxLength={80}
                style={[
                  styles.nameInput,
                  {
                    borderColor: theme.cardBorder,
                    color: theme.textPrimary,
                    backgroundColor: theme.backgroundSecondary,
                  },
                ]}
              />
              <Pressable
                testID="support-admin-add-button"
                onPress={() => void handleAdd()}
                disabled={busy}
                style={[styles.addButton, { backgroundColor: theme.tint, opacity: busy ? 0.7 : 1 }]}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={theme.onTint} />
                ) : (
                  <MaterialIcons name="person-add" size={22} color={theme.onTint} />
                )}
              </Pressable>
            </RtlView>

            <FlatList
              data={supporters}
              keyExtractor={(item) => item.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <CenteredText style={[styles.empty, { color: theme.textSecondary }]}>
                  {t('support.admin.empty')}
                </CenteredText>
              }
              renderItem={({ item }) => (
                <RtlView
                  style={[
                    styles.row,
                    { backgroundColor: theme.backgroundSecondary, borderColor: theme.cardBorder },
                  ]}
                >
                  <RtlText style={[styles.rowName, { color: theme.text }]} numberOfLines={1}>
                    {item.displayName}
                  </RtlText>
                  <Pressable
                    testID={`support-admin-remove-${item.id}`}
                    onPress={() => void handleRemove(item.id)}
                    disabled={busy}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t('support.admin.remove')}
                  >
                    <MaterialIcons name="delete-outline" size={22} color="#c62828" />
                  </Pressable>
                </RtlView>
              )}
            />

            <Pressable
              onPress={handleClose}
              style={[styles.secondaryButton, { borderColor: theme.cardBorder, marginTop: Spacing.sm }]}
            >
              <CenteredText style={[styles.secondaryButtonText, { color: theme.textPrimary }]}>
                {t('common.cancel')}
              </CenteredText>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  sheet: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  manageSheet: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
    maxHeight: '80%',
  },
  title: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.heading,
  },
  input: {
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    minHeight: 48,
    paddingHorizontal: Spacing.md,
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  nameInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    minHeight: 48,
    paddingHorizontal: Spacing.md,
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  rowName: {
    flex: 1,
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
    textAlign: 'right',
  },
  empty: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    paddingVertical: Spacing.md,
  },
  sectionTitle: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.subtitle,
    marginTop: Spacing.sm,
  },
  broadcastBody: {
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    minHeight: 88,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
    textAlignVertical: 'top',
  },
  error: {
    color: '#c62828',
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
  },
  actions: {
    gap: Spacing.sm,
  },
  primaryButton: {
    minHeight: 46,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  primaryButtonText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
  secondaryButton: {
    minHeight: 46,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  secondaryButtonText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
});
