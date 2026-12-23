/**
 * Custom entry point for Expo + react-native-track-player
 * Registers the Naat playback service for lock screen / notification controls
 *
 * TrackPlayer is registered before the router mounts so a media-notification
 * cold open can read the active track immediately.
 */
import '@expo/metro-runtime';

import { LogBox, Platform } from 'react-native';

const ENTRY_EPOCH_MS = Date.now();
function entryMark(label) {
  if (!__DEV__) return;
  const elapsed = Date.now() - ENTRY_EPOCH_MS;
  console.log(`[Startup][entry][${elapsed}ms] ${label}`);
}

entryMark('AppEntry begin');

if (__DEV__) {
  if (Platform.OS === 'android') {
    // Hide LogBox banners on Android debug installs used for device review.
    LogBox.ignoreAllLogs(true);
  } else {
    LogBox.ignoreLogs([
      'Expo AV has been deprecated',
      'expo-av has been deprecated',
      'obtaining a push token may not work on iOS simulators',
      'Sending `onAnimatedValueUpdate` with no listeners registered',
      '[Startup]',
      '[AdhanSchedule]',
    ]);
  }
}

// Android's WidgetProvider/WorkManager can deliver an update while the app process is still
// starting. Register the headless handler before mounting the router so an
// early widget update can read the persisted snapshot instead of rendering the
// empty “open the app” placeholder.
if (Platform.OS === 'android') {
  try {
    require('./widgets/widgetTaskHandler');
    entryMark('Android widget task handler loaded');
  } catch (error) {
    console.warn('[Startup] widgetTaskHandler load failed:', error);
  }
}

function registerPlaybackService() {
  try {
    const TrackPlayer = require('react-native-track-player').default;
    const { NaatPlaybackService } = require('./services/naatPlaybackService');
    TrackPlayer.registerPlaybackService(() => NaatPlaybackService);
    entryMark('TrackPlayer service registered');
    return true;
  } catch (error) {
    console.warn('[Startup] TrackPlayer register failed:', error);
    return false;
  }
}

if (!registerPlaybackService() && Platform.OS === 'android') {
  setTimeout(registerPlaybackService, 0);
}

const { App } = require('expo-router/build/qualified-entry');
const { renderRootComponent } = require('expo-router/build/renderRootComponent');
entryMark('expo-router entry loaded');

renderRootComponent(App);
entryMark('renderRootComponent called');
