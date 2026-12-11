import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export type AndroidQiblaHeadingSample = {
  trueHeading: number;
  magHeading: number;
  accuracy: number;
  magneticInterference: boolean;
  flatness: number;
  source: string;
};

type QiblaHeadingNativeModule = {
  isAvailable: () => Promise<boolean>;
  start: (lat: number, lon: number, alt: number) => Promise<boolean>;
  stop: () => Promise<boolean>;
  setLocation: (lat: number, lon: number, alt: number) => Promise<boolean>;
  addListener: (eventName: string) => void;
  removeListeners: (count: number) => void;
};

const EVENT_UPDATE = 'QiblaHeadingUpdate';

function getNativeModule(): QiblaHeadingNativeModule | null {
  if (Platform.OS !== 'android') return null;
  return (NativeModules as { QiblaHeadingModule?: QiblaHeadingNativeModule }).QiblaHeadingModule ?? null;
}

export async function isAndroidQiblaHeadingAvailable(): Promise<boolean> {
  const module = getNativeModule();
  if (!module) return false;
  try {
    return Boolean(await module.isAvailable());
  } catch {
    return false;
  }
}

export async function startAndroidQiblaHeading(
  lat: number,
  lon: number,
  alt: number,
  onSample: (sample: AndroidQiblaHeadingSample) => void,
): Promise<{ remove: () => void } | null> {
  const module = getNativeModule();
  if (!module) return null;

  const emitter = new NativeEventEmitter(module);
  const subscription = emitter.addListener(EVENT_UPDATE, (raw: AndroidQiblaHeadingSample) => {
    if (!raw || typeof raw.trueHeading !== 'number') return;
    onSample({
      trueHeading: raw.trueHeading,
      magHeading: raw.magHeading ?? raw.trueHeading,
      accuracy: raw.accuracy ?? 0,
      magneticInterference: Boolean(raw.magneticInterference),
      flatness: raw.flatness ?? 1,
      source: raw.source ?? 'rotation_vector',
    });
  });

  const started = await module.start(lat, lon, alt);
  if (!started) {
    subscription.remove();
    return null;
  }

  return {
    remove: () => {
      subscription.remove();
      void module.stop().catch(() => {});
    },
  };
}

export async function setAndroidQiblaHeadingLocation(
  lat: number,
  lon: number,
  alt: number,
): Promise<void> {
  const module = getNativeModule();
  if (!module) return;
  try {
    await module.setLocation(lat, lon, alt);
  } catch {
    // Declination refresh is best-effort.
  }
}
