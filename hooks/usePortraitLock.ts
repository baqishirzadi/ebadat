import { useFocusEffect } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useCallback, useEffect } from 'react';
import { Dimensions } from 'react-native';

/**
 * Window size of a portrait-locked screen, correct even when read while the
 * device is still landscape (app launched sideways, or mid-rotation).
 */
export function getPortraitWindowSize() {
  const { width, height } = Dimensions.get('window');
  return { width: Math.min(width, height), height: Math.max(width, height) };
}

function lockPortrait() {
  ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => undefined);
}

/** Lock the whole app to portrait once at startup. Never unlocks to landscape. */
export function useAppPortraitLock() {
  useEffect(() => {
    lockPortrait();
  }, []);
}

/**
 * Keeps portrait lock while a screen is focused. Does not unlock on blur —
 * the app stays portrait everywhere.
 */
export function usePortraitLock() {
  useFocusEffect(
    useCallback(() => {
      lockPortrait();
    }, []),
  );
}
