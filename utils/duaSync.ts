/**
 * Dua Request Sync Manager
 * Network-aware offline-to-online synchronization with backoff.
 */

import NetInfo from '@react-native-community/netinfo';
import { isSupabaseConfigured } from './supabase';
import * as duaService from './duaService';

let syncInProgress = false;
let syncListeners: Array<() => void> = [];
let backoffMs = 0;
let nextAllowedAt = 0;
const BASE_INTERVAL_MS = 30_000;
const MAX_BACKOFF_MS = 5 * 60_000;

/**
 * Check if device is online (simplified - checks if Supabase is configured and available)
 */
export async function isOnline(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    const netInfo = await NetInfo.fetch();
    return netInfo.isConnected !== false;
  } catch {
    return isSupabaseConfigured();
  }
}

/**
 * Sync pending requests when coming online
 */
export async function syncIfOnline(): Promise<void> {
  if (syncInProgress) {
    return;
  }

  if (Date.now() < nextAllowedAt) {
    return;
  }

  const online = await isOnline();
  if (!online) {
    return;
  }

  syncInProgress = true;
  try {
    await duaService.syncPendingRequests();
    backoffMs = 0;
    nextAllowedAt = 0;
    notifySyncListeners();
  } catch (error) {
    console.error('Sync failed:', error);
    backoffMs = backoffMs === 0 ? 15_000 : Math.min(MAX_BACKOFF_MS, backoffMs * 2);
    nextAllowedAt = Date.now() + backoffMs;
  } finally {
    syncInProgress = false;
  }
}

/**
 * Subscribe to network changes and auto-sync with staggered polling.
 */
export function startAutoSync(): () => void {
  void syncIfOnline();

  const unsubscribeNet = NetInfo.addEventListener((state) => {
    if (state.isConnected !== false) {
      backoffMs = 0;
      nextAllowedAt = 0;
      void syncIfOnline();
    }
  });

  const intervalId = setInterval(() => {
    void syncIfOnline();
  }, BASE_INTERVAL_MS);

  return () => {
    clearInterval(intervalId);
    unsubscribeNet();
  };
}

/**
 * Add sync listener (called when sync completes)
 */
export function addSyncListener(listener: () => void): () => void {
  syncListeners.push(listener);
  return () => {
    syncListeners = syncListeners.filter((l) => l !== listener);
  };
}

/**
 * Notify all sync listeners
 */
function notifySyncListeners(): void {
  syncListeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.error('Sync listener error:', error);
    }
  });
}

/**
 * Force sync (manual trigger)
 */
export async function forceSync(): Promise<void> {
  backoffMs = 0;
  nextAllowedAt = 0;
  await syncIfOnline();
}
