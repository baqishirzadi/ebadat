/**
 * My Dua Requests Screen
 * Lists all user's requests
 */

import React, { useCallback, useEffect } from 'react';
import { View, StyleSheet, FlatList, ActivityIndicator, Pressable, RefreshControl, Alert } from 'react-native';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '@/context/AppContext';
import { useDua } from '@/context/DuaContext';
import { Typography, Spacing, BorderRadius } from '@/constants/theme';
import { RequestCard } from '@/components/dua/RequestCard';
import CenteredText from '@/components/CenteredText';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/utils/i18n/useI18n';
import type { DuaRequest } from '@/types/dua';

export default function DuaRequestsScreen() {
  const { theme } = useApp();
  const { t, isLatin } = useI18n();
  const isEnglish = isLatin;
  const { state, refreshRequests, syncPending, isRequestUnread, retryQueuedRequest, ensureReplyPushToken } = useDua();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = React.useState(false);

  const handleBack = React.useCallback(() => {
    if (navigation.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/more');
  }, [navigation, router]);

  useEffect(() => {
    refreshRequests();
  }, []);

  useFocusEffect(
    useCallback(() => {
      void ensureReplyPushToken();
    }, [ensureReplyPushToken]),
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    await syncPending();
    await refreshRequests();
    setRefreshing(false);
  };

  const handleRetry = useCallback(async (request: DuaRequest) => {
    try {
      const synced = await retryQueuedRequest(request.id);
      if (!synced) {
        Alert.alert(t('common.error'), t('dua.list.retryFailure'));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      Alert.alert(
        t('common.error'),
        message === 'DUA_RETRY_OFFLINE' || message === 'DUA_REQUESTS_TIMEOUT'
          ? t('dua.list.retryOffline')
          : t('dua.list.retryFailure'),
      );
    }
  }, [retryQueuedRequest, t]);

  const renderRequest = ({ item }: { item: DuaRequest }) => (
    <RequestCard
      request={item}
      unread={isRequestUnread(item.id)}
      onRetry={handleRetry}
    />
  );

  const renderEmpty = () => (
      <View style={styles.emptyContainer}>
      <MaterialIcons name="inbox" size={64} color={theme.textSecondary} />
      <CenteredText style={[styles.emptyTitle, { color: theme.text }]}>
        {t('dua.index.emptyTitle')}
      </CenteredText>
      <CenteredText style={[styles.emptyText, { color: theme.textSecondary }]}>
        {t('dua.index.emptyBody')}
      </CenteredText>
      <Pressable
        onPress={() => router.push('/dua-request/new')}
        style={({ pressed }) => [
          styles.newButton,
          { backgroundColor: theme.tint },
          pressed && styles.buttonPressed,
        ]}
      >
        <MaterialIcons name="add" size={20} color={theme.onTint} />
        <CenteredText style={[styles.newButtonText, { color: theme.onTint }]}>{t('dua.index.new')}</CenteredText>
      </Pressable>
    </View>
  );

  if (state.isLoading && state.requests.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.header}>
          <CenteredText style={[styles.headerTitle, { color: theme.text }]}>
            {t('dua.title')}
          </CenteredText>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.tint} />
          <CenteredText style={[styles.loadingText, { color: theme.textSecondary }]}>
            {t('dua.index.loading')}
          </CenteredText>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScreenHeader
        variant="toolbar"
        title={t('dua.title')}
        onBack={handleBack}
        rightAction={
          <Pressable onPress={() => router.push('/dua-request/new')} style={styles.newButtonHeader}>
            <MaterialIcons name="add" size={24} color="#fff" />
          </Pressable>
        }
      />

      {/* Description */}
      <View style={[styles.description, { backgroundColor: theme.backgroundSecondary }]}>
        <CenteredText style={[styles.descriptionText, { color: theme.textSecondary }]}>
          {t('dua.index.description')}
        </CenteredText>
      </View>

      {/* Requests List */}
      <FlatList
        data={state.requests}
        keyExtractor={(item) => item.id}
        renderItem={renderRequest}
        contentContainerStyle={[
          styles.listContent,
          state.requests.length === 0 && styles.listContentEmpty,
        ]}
        ListEmptyComponent={renderEmpty}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={theme.tint}
            colors={[theme.tint]}
          />
        }
        showsVerticalScrollIndicator={false}
      />

      {/* New Request FAB */}
      {state.requests.length > 0 && (
        <Pressable
          onPress={() => router.push('/dua-request/new')}
          style={({ pressed }) => [
            styles.fab,
            isEnglish && styles.fabEnglish,
            { 
              backgroundColor: theme.tint,
              bottom: Spacing.xl + insets.bottom,
            },
            pressed && styles.fabPressed,
          ]}
        >
          <MaterialIcons name="add" size={28} color={theme.onTint} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 60,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  backButton: {
    padding: Spacing.xs,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#fff',
    fontFamily: 'Vazirmatn',
  },
  headerTitleContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newButtonHeader: {
    padding: Spacing.xs,
  },
  description: {
    padding: Spacing.md,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  descriptionText: {
    fontSize: Typography.ui.caption,
    lineHeight: 20,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
  },
  listContent: {
    padding: Spacing.md,
    paddingBottom: 100,
  },
  listContentEmpty: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  emptyTitle: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '600',
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
    fontFamily: 'Vazirmatn',
  },
  emptyText: {
    fontSize: Typography.ui.body,
    marginBottom: Spacing.lg,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
  },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
  },
  newButtonText: {
    color: '#fff',
    fontSize: Typography.ui.body,
    fontWeight: '600',
    fontFamily: 'Vazirmatn',
  },
  buttonPressed: {
    opacity: 0.8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: Typography.ui.body,
    fontFamily: 'Vazirmatn',
  },
  fab: {
    position: 'absolute',
    left: Spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  fabEnglish: {
    left: undefined,
    right: Spacing.xl,
  },
  fabPressed: {
    opacity: 0.8,
  },
});
