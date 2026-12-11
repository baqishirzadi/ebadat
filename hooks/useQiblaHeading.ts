import * as Location from 'expo-location';
import { Magnetometer } from 'expo-sensors';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { Easing, useSharedValue, withTiming } from 'react-native-reanimated';
import {
  hasUsableLocationHeading,
  isWithinHeadingDeadBand,
  shouldAcceptHeadingDelta,
  shouldRestartSensorsOnBearingChange,
  shouldUseMagnetometerFallback,
} from '@/utils/qiblaHeadingLifecycle';
import {
  isAndroidQiblaHeadingAvailable,
  setAndroidQiblaHeadingLocation,
  startAndroidQiblaHeading,
} from '@/utils/qiblaAndroidHeading';

const DEAD_BAND = 1.5;
const ALIGNMENT_THRESHOLD = 4;
const ANIM_MS = 180;
const HEADING_WATCHDOG_MS = 3500;
const MAGNETOMETER_WATCHDOG_MS = 2500;
const CALIBRATION_LOW_MS = 3000;

export type QiblaHeadingMode = 'location' | 'magnetometer' | 'native' | 'none';
export type QiblaAccuracyLevel = 'high' | 'medium' | 'low';

export interface QiblaHeadingState {
  heading: number;
  mode: QiblaHeadingMode;
  accuracyLevel: QiblaAccuracyLevel;
  isDegraded: boolean;
  isAligned: boolean;
  showCalibration: boolean;
  magneticInterference: boolean;
  sensorStatus: 'loading' | 'ready' | 'calibrating' | 'unavailable';
  isLocationPermissionDenied: boolean;
}

export type QiblaHeadingCoords = {
  latitude: number;
  longitude: number;
  altitude?: number;
};

function normalize(angle: number): number {
  const n = angle % 360;
  return n < 0 ? n + 360 : n;
}

function shortestDelta(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

function accuracyFromSample(source: QiblaHeadingMode, accuracy?: number): QiblaAccuracyLevel {
  if (source === 'magnetometer') return 'low';
  // Android SensorManager / iOS-normalized buckets: 0 unreliable, 1 low, 2 medium, 3 high.
  if ((accuracy ?? 0) >= 2) return 'high';
  if (accuracy === 1) return 'medium';
  return 'low';
}

/** Platform-correct magnetometer → compass heading (degrees, 0=north). */
function magnetometerToHeading(x: number, y: number, declinationDeg = 0): number {
  let heading: number;
  if (Platform.OS === 'ios') {
    heading = normalize((Math.atan2(x, y) * 180) / Math.PI);
  } else {
    heading = normalize((Math.atan2(-x, y) * 180) / Math.PI);
  }
  return normalize(heading + declinationDeg);
}

function pickLocationHeading(sample: Location.LocationHeadingObject): number {
  const raw = sample.trueHeading >= 0 ? sample.trueHeading : sample.magHeading;
  return normalize(raw);
}

function sensorStatusFor(
  mode: QiblaHeadingMode,
  accuracy: number | undefined,
  hasSample: boolean,
): QiblaHeadingState['sensorStatus'] {
  if (!hasSample) return 'loading';
  if (mode === 'magnetometer') return 'ready';
  if ((accuracy ?? 0) >= 2) return 'ready';
  if (accuracy === 1) return 'calibrating';
  return 'calibrating';
}

export function useQiblaHeading(
  qiblaBearing: number,
  enabled: boolean,
  coords?: QiblaHeadingCoords | null,
) {
  const headingRotation = useSharedValue(0);
  const continuousHeading = useRef(0);
  const alignedRef = useRef(false);
  const lowAccuracySince = useRef<number | null>(null);
  const hasSampleRef = useRef(false);
  const qiblaBearingRef = useRef(qiblaBearing);
  const coordsRef = useRef(coords);

  qiblaBearingRef.current = qiblaBearing;
  coordsRef.current = coords;

  const [state, setState] = useState<QiblaHeadingState>({
    heading: 0,
    mode: 'none',
    accuracyLevel: 'low',
    isDegraded: false,
    isAligned: false,
    showCalibration: false,
    magneticInterference: false,
    sensorStatus: 'loading',
    isLocationPermissionDenied: false,
  });

  const applyHeading = useCallback(
    (
      raw: number,
      mode: QiblaHeadingMode,
      accuracy?: number,
      extras?: { magneticInterference?: boolean },
    ) => {
      const normalized = normalize(raw);
      const delta = shortestDelta(continuousHeading.current, normalized);

      if (hasSampleRef.current && !shouldAcceptHeadingDelta(delta)) return;
      if (hasSampleRef.current && isWithinHeadingDeadBand(delta, DEAD_BAND)) return;

      if (!hasSampleRef.current) {
        continuousHeading.current = normalized;
        hasSampleRef.current = true;
      } else {
        const smoothing =
          mode === 'native' || mode === 'location'
            ? (accuracy ?? 0) >= 3
              ? 0.45
              : accuracy === 2
                ? 0.32
                : 0.22
            : 0.22;
        continuousHeading.current = normalize(continuousHeading.current + delta * smoothing);
      }

      const display = continuousHeading.current;
      headingRotation.value = withTiming(-display, {
        duration: ANIM_MS,
        easing: Easing.out(Easing.cubic),
      });

      const bearing = qiblaBearingRef.current;
      const aligned = Math.abs(shortestDelta(display, bearing)) <= ALIGNMENT_THRESHOLD;
      if (aligned && !alignedRef.current) {
        alignedRef.current = true;
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } else if (!aligned) {
        alignedRef.current = false;
      }

      const accuracyLevel = accuracyFromSample(mode, accuracy);
      const now = Date.now();
      // Calibration modal only when magnetometer accuracy is truly unreliable (0),
      // not when accel accidentally reports 0 on a shared accuracy channel.
      const needsCalibrationGate =
        accuracyLevel === 'low' && (mode === 'location' || mode === 'native');
      if (needsCalibrationGate) {
        if (!lowAccuracySince.current) lowAccuracySince.current = now;
      } else {
        lowAccuracySince.current = null;
      }
      const showCalibration =
        lowAccuracySince.current !== null && now - lowAccuracySince.current > CALIBRATION_LOW_MS;
      const magneticInterference = Boolean(extras?.magneticInterference);
      const sensorStatus = sensorStatusFor(mode, accuracy, hasSampleRef.current);

      setState((prev) => {
        if (
          prev.heading === display &&
          prev.mode === mode &&
          prev.isAligned === aligned &&
          prev.showCalibration === showCalibration &&
          prev.accuracyLevel === accuracyLevel &&
          prev.sensorStatus === sensorStatus &&
          prev.magneticInterference === magneticInterference
        ) {
          return prev;
        }

        return {
          heading: display,
          mode,
          accuracyLevel,
          isDegraded: mode === 'magnetometer',
          isAligned: aligned,
          showCalibration,
          magneticInterference,
          sensorStatus,
          isLocationPermissionDenied: prev.isLocationPermissionDenied,
        };
      });
    },
    [headingRotation],
  );

  // Sensor session — does NOT depend on qiblaBearing (city change must not reset).
  useEffect(() => {
    if (!enabled) return;

    let locationSub: { remove: () => void } | null = null;
    let magnetSub: { remove: () => void } | null = null;
    let nativeSub: { remove: () => void } | null = null;
    let cancelled = false;
    let starting = false;
    let didReceiveHeadingWatchSample = false;
    let magnetometerStarted = false;
    let headingWatchdog: ReturnType<typeof setTimeout> | null = null;
    let magnetometerWatchdog: ReturnType<typeof setTimeout> | null = null;

    const clearHeadingWatchdog = () => {
      if (headingWatchdog) clearTimeout(headingWatchdog);
      headingWatchdog = null;
    };

    const clearMagnetometerWatchdog = () => {
      if (magnetometerWatchdog) clearTimeout(magnetometerWatchdog);
      magnetometerWatchdog = null;
    };

    const resetSession = () => {
      continuousHeading.current = 0;
      alignedRef.current = false;
      lowAccuracySince.current = null;
      hasSampleRef.current = false;
      headingRotation.value = 0;
      setState((previous) => ({
        ...previous,
        heading: 0,
        mode: 'none',
        accuracyLevel: 'low',
        isDegraded: false,
        isAligned: false,
        showCalibration: false,
        magneticInterference: false,
        sensorStatus: 'loading',
        isLocationPermissionDenied: false,
      }));
    };

    const markUnavailable = () => {
      if (cancelled || locationSub || magnetSub || nativeSub) return;
      setState((previous) => ({
        ...previous,
        mode: 'none',
        sensorStatus: 'unavailable',
      }));
    };

    const resolveCoords = () => {
      const c = coordsRef.current;
      return {
        lat: c?.latitude ?? 34.5553,
        lon: c?.longitude ?? 69.2075,
        alt: c?.altitude ?? 0,
      };
    };

    const startMagnetometer = async (declinationDeg = 0) => {
      if (magnetometerStarted || cancelled) return Boolean(magnetSub);
      magnetometerStarted = true;
      const available = await Magnetometer.isAvailableAsync();
      if (!available || cancelled) {
        markUnavailable();
        return false;
      }
      Magnetometer.setUpdateInterval(100);
      magnetSub = Magnetometer.addListener((data) => {
        if (cancelled) return;
        clearMagnetometerWatchdog();
        applyHeading(magnetometerToHeading(data.x, data.y, declinationDeg), 'magnetometer');
      });
      magnetometerWatchdog = setTimeout(() => {
        if (cancelled || magnetSub === null) return;
        magnetSub.remove();
        magnetSub = null;
        markUnavailable();
      }, MAGNETOMETER_WATCHDOG_MS);
      return true;
    };

    const startAndroidNative = async () => {
      const { lat, lon, alt } = resolveCoords();
      const available = await isAndroidQiblaHeadingAvailable();
      if (!available || cancelled) return false;

      const sub = await startAndroidQiblaHeading(lat, lon, alt, (sample) => {
        if (cancelled) return;
        const heading =
          sample.trueHeading >= 0 ? sample.trueHeading : sample.magHeading;
        applyHeading(heading, 'native', sample.accuracy, {
          magneticInterference: sample.magneticInterference,
        });
      });

      if (!sub || cancelled) {
        sub?.remove();
        return false;
      }
      nativeSub = sub;
      return true;
    };

    const startIosOrFallback = async () => {
      if (cancelled || locationSub || magnetSub || nativeSub) return;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (status !== 'granted') {
          setState((previous) => ({ ...previous, isLocationPermissionDenied: true }));
          const ok = await startMagnetometer(0);
          if (!ok) setState((s) => ({ ...s, sensorStatus: 'unavailable', mode: 'none' }));
          return;
        }

        setState((previous) => ({ ...previous, isLocationPermissionDenied: false }));

        try {
          const initial = await Location.getHeadingAsync();
          if (!cancelled && hasUsableLocationHeading(initial)) {
            applyHeading(pickLocationHeading(initial), 'location', initial.accuracy);
          }
        } catch {
          // continue to watch
        }

        headingWatchdog = setTimeout(() => {
          if (
            cancelled ||
            !shouldUseMagnetometerFallback({
              didReceiveHeadingWatchSample,
              fallbackAlreadyStarted: magnetometerStarted,
            })
          ) {
            return;
          }
          locationSub?.remove();
          locationSub = null;
          void startMagnetometer(0);
        }, HEADING_WATCHDOG_MS);

        const subscription = await Location.watchHeadingAsync((sample) => {
          if (cancelled || !hasUsableLocationHeading(sample)) return;
          didReceiveHeadingWatchSample = true;
          clearHeadingWatchdog();
          applyHeading(pickLocationHeading(sample), 'location', sample.accuracy);
        });

        if (cancelled || magnetometerStarted) {
          subscription.remove();
          return;
        }
        locationSub = subscription;
      } catch {
        const ok = await startMagnetometer(0);
        if (!ok) setState((s) => ({ ...s, sensorStatus: 'unavailable', mode: 'none' }));
      }
    };

    const start = async () => {
      if (starting || cancelled || locationSub || magnetSub || nativeSub) return;
      starting = true;
      try {
        if (Platform.OS === 'android') {
          const ok = await startAndroidNative();
          if (ok || cancelled) return;
          // Native module missing (e.g. Expo Go) — fall back to location / magnetometer.
        }
        if (Platform.OS !== 'android' || (!nativeSub && !cancelled)) {
          await startIosOrFallback();
        }
      } finally {
        starting = false;
      }
    };

    resetSession();
    void start();

    const appSub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && !locationSub && !magnetSub && !nativeSub) {
        resetSession();
        void start();
      }
    });

    return () => {
      cancelled = true;
      clearHeadingWatchdog();
      clearMagnetometerWatchdog();
      locationSub?.remove();
      magnetSub?.remove();
      nativeSub?.remove();
      appSub.remove();
    };
  }, [applyHeading, enabled, headingRotation]);

  // Refresh declination when city / GPS changes — without restarting sensors.
  useEffect(() => {
    if (!enabled || Platform.OS !== 'android' || !coords) return;
    void setAndroidQiblaHeadingLocation(
      coords.latitude,
      coords.longitude,
      coords.altitude ?? 0,
    );
  }, [enabled, coords?.latitude, coords?.longitude, coords?.altitude]);

  // Realign only — never restart sensors when the Qibla bearing changes.
  useEffect(() => {
    if (shouldRestartSensorsOnBearingChange()) return;
    alignedRef.current = false;
    if (!hasSampleRef.current) return;
    const display = continuousHeading.current;
    const aligned = Math.abs(shortestDelta(display, qiblaBearing)) <= ALIGNMENT_THRESHOLD;
    setState((prev) => (prev.isAligned === aligned ? prev : { ...prev, isAligned: aligned }));
  }, [qiblaBearing]);

  return { ...state, headingRotation };
}
