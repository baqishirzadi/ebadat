/**
 * Admin Login Screen
 * PIN is validated by the support-admin edge function — never hardcoded in the client.
 */

import React, { useState } from 'react';

import { View, StyleSheet, Pressable, ActivityIndicator, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { LocalizedTextInput } from '@/components/ui/LocalizedText';
import { useNavigation, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '@/context/AppContext';
import { Typography, Spacing, BorderRadius } from '@/constants/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CenteredText from '@/components/CenteredText';
import { SupportAdminError, verifySupportAdminPin } from '@/utils/supportAdmin';

const ADMIN_STORAGE_KEY = '@ebadat/admin_session';

export default function AdminLoginScreen() {
  const { theme } = useApp();
  const router = useRouter();
  const navigation = useNavigation();

  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPin, setShowPin] = useState(false);

  const handleBack = () => {
    if (navigation.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/more');
  };

  const handleLogin = async () => {
    if (!pin.trim()) {
      Alert.alert('خطا', 'لطفاً کُد PIN را وارد کنید');
      return;
    }

    setIsLoading(true);
    try {
      await verifySupportAdminPin(pin.trim());

      await AsyncStorage.setItem(
        ADMIN_STORAGE_KEY,
        JSON.stringify({
          pinVerified: true,
          timestamp: Date.now(),
        })
      );

      router.replace('/admin/dashboard');
    } catch (error: unknown) {
      console.error('Login error:', error);
      const isInvalidPin =
        error instanceof SupportAdminError && error.message === 'invalid_pin';
      Alert.alert('خطا', isInvalidPin ? 'PIN اشتباه است' : 'خطا در ورود');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={[styles.header, { backgroundColor: theme.surahHeader }]}>
        <CenteredText style={styles.headerTitle}>ورود مدیر</CenteredText>
        <CenteredText style={styles.headerSubtitle}>پنل مدیریت درخواست‌ها</CenteredText>
      </View>

      <View style={styles.form}>
        <View style={styles.inputGroup}>
          <CenteredText style={[styles.label, { color: theme.text }]}>PIN</CenteredText>
          <View style={[styles.inputContainer, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <MaterialIcons name="lock" size={20} color={theme.icon} />
            <LocalizedTextInput
              style={[styles.input, { color: theme.text }]}
              placeholder="PIN را وارد کنید"
              placeholderTextColor={theme.textSecondary}
              value={pin}
              onChangeText={setPin}
              secureTextEntry={!showPin}
              keyboardType="number-pad"
              maxLength={6}
              textAlign="center"
            />
            <Pressable onPress={() => setShowPin(!showPin)}>
              <MaterialIcons
                name={showPin ? 'visibility' : 'visibility-off'}
                size={20}
                color={theme.icon}
              />
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={handleLogin}
          disabled={isLoading}
          style={({ pressed }) => [
            styles.loginButton,
            {
              backgroundColor: isLoading ? theme.cardBorder : theme.tint,
            },
            pressed && styles.buttonPressed,
          ]}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={theme.onTint} />
          ) : (
            <>
              <MaterialIcons name="login" size={20} color={theme.onTint} />
              <CenteredText style={[styles.loginButtonText, { color: theme.onTint }]}>ورود</CenteredText>
            </>
          )}
        </Pressable>

        <Pressable onPress={handleBack} style={styles.backButton}>
          <CenteredText style={[styles.backButtonText, { color: theme.textSecondary }]}>
            بازگشت
          </CenteredText>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingTop: 80,
    paddingBottom: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: Spacing.xs,
  },
  headerSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
  },
  form: {
    flex: 1,
    padding: Spacing.lg,
    justifyContent: 'center',
  },
  inputGroup: {
    marginBottom: Spacing.lg,
  },
  label: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '600',
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  input: {
    flex: 1,
    paddingVertical: Spacing.md,
    fontSize: Typography.ui.title,
    letterSpacing: 4,
  },
  loginButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginTop: Spacing.md,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  loginButtonText: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '700',
  },
  backButton: {
    alignItems: 'center',
    marginTop: Spacing.lg,
    padding: Spacing.md,
  },
  backButtonText: {
    fontSize: Typography.ui.caption,
  },
});
