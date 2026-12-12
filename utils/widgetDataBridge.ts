import { NativeModules, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

import { parseWidgetSnapshot, type WidgetSnapshot } from '@/utils/widgetSnapshot';

interface WidgetDataNativeModule {
  setSnapshot(json: string): Promise<boolean>;
  getSnapshot(): Promise<string | null>;
  reloadWidget(): Promise<boolean>;
}

/** Same file name written by WidgetDataStore.kt into Android filesDir. */
const ANDROID_SNAPSHOT_FILE_NAME = 'ebadat_widget_snapshot.json';
/** Same file name written by WidgetHostStore.kt into Android filesDir. */
const ANDROID_HOSTS_FILE_NAME = 'ebadat_widget_hosts.json';

export type WidgetHostCategory = 'home_screen' | 'keyguard';

function getModule(): WidgetDataNativeModule | null {
  const module = (NativeModules as { WidgetDataModule?: WidgetDataNativeModule }).WidgetDataModule;
  if (!module?.setSnapshot) return null;
  return module;
}

function androidFilesDirUri(fileName: string): string | null {
  const documentDirectory = FileSystem.documentDirectory;
  if (!documentDirectory) return null;
  return `${documentDirectory}${fileName}`;
}

function androidSnapshotFileUri(): string | null {
  return androidFilesDirUri(ANDROID_SNAPSHOT_FILE_NAME);
}

async function readAndroidSnapshotFile(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  const uri = androidSnapshotFileUri();
  if (!uri) return null;

  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return null;
    const raw = await FileSystem.readAsStringAsync(uri);
    return raw?.trim() ? raw : null;
  } catch (error) {
    console.warn('[WidgetDataBridge] Failed to read snapshot file:', error);
    return null;
  }
}

async function writeAndroidSnapshotFile(json: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  const uri = androidSnapshotFileUri();
  if (!uri) return;

  try {
    await FileSystem.writeAsStringAsync(uri, json);
  } catch (error) {
    console.warn('[WidgetDataBridge] Failed to write snapshot file:', error);
  }
}

export function isWidgetBridgeAvailable(): boolean {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

export async function writeWidgetSnapshot(snapshot: WidgetSnapshot): Promise<void> {
  if (!isWidgetBridgeAvailable()) return;
  const json = JSON.stringify(snapshot);

  // Always mirror to the filesDir path so the headless widget task can read
  // it even when the legacy WidgetDataModule is invisible on new arch.
  await writeAndroidSnapshotFile(json);

  const module = getModule();
  if (!module) return;

  try {
    await module.setSnapshot(json);
    // Always ask the provider to redraw. iOS WidgetKit and Android launchers
    // (especially MIUI) otherwise keep a stale RemoteViews frame even after
    // the snapshot JSON has already been updated.
    await module.reloadWidget();
  } catch (error) {
    console.warn('[WidgetDataBridge] Failed to write snapshot:', error);
  }
}

export async function readWidgetSnapshot(): Promise<WidgetSnapshot | null> {
  const module = getModule();

  if (module?.getSnapshot) {
    try {
      const raw = await module.getSnapshot();
      const parsed = parseWidgetSnapshot(raw);
      if (parsed) return parsed;
    } catch {
      // Fall through to the mirrored file used by the headless widget task.
    }
  }

  try {
    const fileRaw = await readAndroidSnapshotFile();
    return parseWidgetSnapshot(fileRaw);
  } catch {
    return null;
  }
}

/**
 * Host category recorded by PrayerTimesWidget before each redraw. Falls back to
 * home_screen when the map is missing so home widgets keep the full card.
 */
export async function readWidgetHostCategory(widgetId: number): Promise<WidgetHostCategory> {
  if (Platform.OS !== 'android') return 'home_screen';
  const uri = androidFilesDirUri(ANDROID_HOSTS_FILE_NAME);
  if (!uri) return 'home_screen';

  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return 'home_screen';
    const raw = await FileSystem.readAsStringAsync(uri);
    if (!raw?.trim()) return 'home_screen';
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const value = parsed[String(widgetId)];
    return value === 'keyguard' ? 'keyguard' : 'home_screen';
  } catch (error) {
    console.warn('[WidgetDataBridge] Failed to read widget host map:', error);
    return 'home_screen';
  }
}
