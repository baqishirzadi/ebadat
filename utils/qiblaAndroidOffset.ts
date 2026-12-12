import { Platform } from 'react-native';

/**
 * Android live compass is ~10° left of truth (Kabul math ~251°; physical
 * dial target ~261°). Dial/alignment use +10°; on-screen numbers stay on the
 * math scale (show 251 when the sensor is at 261).
 */
export const ANDROID_QIBLA_BEARING_OFFSET_DEG = 10;

function normalizeBearing(angle: number): number {
  const n = angle % 360;
  return n < 0 ? n + 360 : n;
}

/** Dial/alignment bearing on Android (+10°); iOS unchanged. */
export function withAndroidQiblaBearing(bearingDeg: number): number {
  if (Platform.OS !== 'android') return bearingDeg;
  return normalizeBearing(bearingDeg + ANDROID_QIBLA_BEARING_OFFSET_DEG);
}

/** Map sensor heading back to the math scale for the "current heading" label. */
export function displayAndroidHeading(headingDeg: number): number {
  if (Platform.OS !== 'android') return headingDeg;
  return normalizeBearing(headingDeg - ANDROID_QIBLA_BEARING_OFFSET_DEG);
}
