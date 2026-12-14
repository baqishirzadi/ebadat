/**
 * Root Layout
 * Provides theme, fonts, contexts, and spiritual launch experience
 * With FULL RTL support for Arabic, Dari, and Pashto
 */

import { SplashScreen, Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, InteractionManager, LogBox, Platform, StyleSheet, Text, View } from 'react-native';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { OnboardingStartupRedirect } from '@/components/onboarding/OnboardingStartupRedirect';
import { FirstOpenAdhanSetup } from '@/components/prayer/FirstOpenAdhanSetup';
import { SpiritualSplash } from '@/components/SpiritualSplash';
import { AhadithProvider } from '@/context/AhadithContext';
import { AppProvider, useApp } from '@/context/AppContext';
import { ArticlesProvider } from '@/context/ArticlesContext';
import { DuaProvider } from '@/context/DuaContext';
import { NaatProvider } from '@/context/NaatContext';
import { PrayerProvider } from '@/context/PrayerContext';
import { ScholarProvider } from '@/context/ScholarContext';
import { StartupBootstrapProvider, useStartupBootstrap } from '@/context/StartupBootstrapContext';
import { StartupPhaseProvider, useStartupPhase } from '@/context/StartupPhaseContext';
import { StatsProvider } from '@/context/StatsContext';
import { useAppPortraitLock } from '@/hooks/usePortraitLock';
import { preloadPopularSurahs } from '@/hooks/useSurahData';
import '@/utils/cityDatabase';
import { getSavedPrayerCityKey, isFirstOpenAdhanSetupDone, runPermissionOnboardingGrandfatherMigration } from '@/utils/prayerOnboarding';
import { isRtlLanguage } from '@/utils/i18n/languages';
import { ensurePushRegistrationOnFirstOpen } from '@/utils/pushRegistry';

const STARTUP_EPOCH_MS = Date.now();
const STARTUP_TIMING_ENABLED = __DEV__;
function startupMark(label: string): void {
  if (!STARTUP_TIMING_ENABLED) return;
  const elapsed = Date.now() - STARTUP_EPOCH_MS;
  console.log(`[Startup][${elapsed}ms] ${label}`);
}

// Layout direction is owned by the saved app language: AppContext applies it
// once preferences load (see utils/i18n/direction.ts), and the native side
// seeds RTL on first launch. Forcing RTL here would override English.

// ───────────────────────────────────────────────────
// Global safety for unhandled promise rejections
// Prevents noisy red-screen when network is offline
// ───────────────────────────────────────────────────
const globalAny = globalThis as any;
if (!globalAny.__EBADAT_UNHANDLED_REJECTION__) {
  globalAny.__EBADAT_UNHANDLED_REJECTION__ = true;
  const handler = (reason: any) => {
    const message =
      typeof reason?.message === 'string' ? reason.message : String(reason ?? '');
    if (/network request failed|failed to fetch/i.test(message)) {
      console.warn('[UnhandledRejection] Network request failed (offline?)');
      return;
    }
    console.warn('[UnhandledRejection]', reason);
  };

  if (typeof globalAny.process?.on === 'function') {
    globalAny.process.on('unhandledRejection', handler);
  } else if (typeof globalAny.addEventListener === 'function') {
    globalAny.addEventListener('unhandledrejection', (event: any) => {
      handler(event?.reason);
      if (typeof event?.preventDefault === 'function') {
        event.preventDefault();
      }
    });
  }
}

if (__DEV__) {
  if (Platform.OS === 'android') {
    LogBox.ignoreAllLogs(true);
  } else {
    LogBox.ignoreLogs([
      '`expo-av` has been deprecated',
      'expo-av has been deprecated',
      'Expo AV has been deprecated',
      'Remote notifications are not supported in the simulator',
      'Push notifications are not supported in the iOS Simulator',
      'obtaining a push token may not work on iOS simulators',
      'Legacy Architecture',
      'The app is running using the Legacy Architecture',
      'Sending `onAnimatedValueUpdate` with no listeners registered',
      '[Startup]',
      '[AdhanSchedule]',
    ]);
  }
}

// Keep splash screen visible while loading
SplashScreen.preventAutoHideAsync();
startupMark('Splash screen hold started');

// Default RTL text style - Apply this to all text components
export const RTL_TEXT_STYLE = {
  textAlign: 'right' as const,
  writingDirection: 'rtl' as const,
};

const SpiritualSplashActiveContext = createContext(true);

function useSpiritualSplashActive(): boolean {
  return useContext(SpiritualSplashActiveContext);
}

const SPLASH_ABSOLUTE_MAX_MS = 15000;
const SPLASH_APP_READY_MAX_MS = 12000;

function StartupSplashGate({ onAppReady }: { onAppReady: () => void }) {
  const { isInteractiveReady } = useStartupPhase();
  const { checked: bootstrapChecked } = useStartupBootstrap();
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    if (isInteractiveReady && bootstrapChecked) {
      firedRef.current = true;
      startupMark('Startup splash gate: app interactive and bootstrap ready');
      onAppReady();
    }
  }, [bootstrapChecked, isInteractiveReady, onAppReady]);

  useEffect(() => {
    const watchdog = setTimeout(() => {
      if (firedRef.current) return;
      firedRef.current = true;
      startupMark('Startup splash gate watchdog fired');
      onAppReady();
    }, SPLASH_APP_READY_MAX_MS);
    return () => clearTimeout(watchdog);
  }, [onAppReady]);

  return null;
}

function SpiritualSplashOverlay({
  onComplete,
  dismiss,
  onNativeSplashReady,
}: {
  onComplete: () => void;
  dismiss: boolean;
  onNativeSplashReady?: () => void;
}) {
  const { markSplashCompleted } = useStartupPhase();
  const nativeSplashHiddenRef = useRef(false);

  const hideNativeSplashOnce = useCallback(() => {
    if (nativeSplashHiddenRef.current) return;
    nativeSplashHiddenRef.current = true;
    onNativeSplashReady?.();
  }, [onNativeSplashReady]);

  useEffect(() => {
    const absoluteMaxTimer = setTimeout(() => {
      startupMark('Splash absolute max timer fired; forcing splash complete');
      onComplete();
    }, SPLASH_ABSOLUTE_MAX_MS);

    return () => clearTimeout(absoluteMaxTimer);
  }, [onComplete]);

  return (
    <>
      <SpiritualSplash
        onReady={hideNativeSplashOnce}
        onGreetingComplete={() => {
          startupMark('Spiritual splash greeting complete; loading phase');
          markSplashCompleted();
        }}
        dismiss={dismiss}
        onComplete={() => {
          startupMark('Spiritual splash dismissed');
          onComplete();
        }}
      />
      <StatusBar style="light" />
    </>
  );
}

function RootLayoutNav() {
  const { theme, state } = useApp();
  const { isInteractiveReady, markInteractiveReady, markDeferredInit, phase } = useStartupPhase();
  const { needsOnboarding, checked: bootstrapChecked } = useStartupBootstrap();
  const router = useRouter();
  const showSpiritualSplash = useSpiritualSplashActive();
  const lastHandledNotificationKeyRef = useRef<string>('');
  const pendingNotificationResponseRef = useRef<import('expo-notifications').NotificationResponse | null>(null);
  const appStateRef = useRef(AppState.currentState);

  useEffect(() => {
    startupMark('Root navigation committed');
  }, []);

  // Determine status bar style based on theme
  const statusBarStyle = state.preferences.theme === 'night' ? 'light' : 'dark';

  const waitForAppActive = useCallback(async () => {
    if (appStateRef.current === 'active') return;

    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        sub.remove();
        resolve();
      }, 1800);

      const sub = AppState.addEventListener('change', (nextState) => {
        appStateRef.current = nextState;
        if (nextState === 'active') {
          clearTimeout(timeout);
          sub.remove();
          resolve();
        }
      });
    });
  }, []);

  const handleNotificationResponse = useCallback(async (response: import('expo-notifications').NotificationResponse) => {
    const data = response.notification.request.content.data || {};
    const type = String((data as Record<string, unknown>).type || '');
    const articleId = (data as Record<string, unknown>).articleId;
    const hadithId = (data as Record<string, unknown>).hadithId;
    const requestId = response.notification.request.identifier || '';
    const routeKey = `${requestId}|${type}|${String(articleId || '')}|${String(hadithId || '')}`;

    if (routeKey && routeKey === lastHandledNotificationKeyRef.current) {
      return;
    }

    if (showSpiritualSplash) {
      pendingNotificationResponseRef.current = response;
      return;
    }

    lastHandledNotificationKeyRef.current = routeKey;
    await waitForAppActive();

    if (type === 'article_published' && articleId) {
      router.push({
        pathname: '/articles/[id]',
        params: { id: String(articleId) },
      });
      return;
    }

    if (type === 'hadith_published' && hadithId) {
      router.push(
        {
          pathname: '/ahadith/[id]',
          params: { id: String(hadithId) },
        } as any
      );
      return;
    }

    if (type === 'ahadith_daily') {
      const dateKey = (data as Record<string, unknown>).dateKey;
      router.push({
        pathname: '/(tabs)/ahadith',
        params: {
          section: 'daily',
          ...(dateKey ? { dateKey: String(dateKey) } : {}),
        },
      } as any);
      return;
    }

    const duaId =
      (type === 'dua_reply' && (data as Record<string, unknown>).id) ||
      (type === 'dua_response' && (data as Record<string, unknown>).requestId);
    if (duaId) {
      router.push(`/dua-request/${String(duaId)}` as never);
      return;
    }

    if (type === 'broadcast') {
      router.replace('/(tabs)');
      return;
    }

    // Adhan audio is owned by the scheduled notification (background/terminated)
    // or the foreground receive listener. A response tap must only navigate and
    // must never start a second playback.
    if (type === 'adhan' || type === 'adhan_test') {
      router.replace('/(tabs)');
    }
  }, [router, showSpiritualSplash, waitForAppActive]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    let subscription: { remove: () => void } | null = null;
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
    });

    const setupNotificationRouting = async () => {
      try {
        const Notifications = await import('expo-notifications');
        subscription = Notifications.addNotificationResponseReceivedListener((response) => {
          void handleNotificationResponse(response);
        });

        const initialResponse = await Notifications.getLastNotificationResponseAsync();
        if (initialResponse) {
          void handleNotificationResponse(initialResponse);
        }
      } catch (error) {
        if (__DEV__) {
          console.warn('[Notifications] Failed to setup article routing', error);
        }
      }
    };

    void setupNotificationRouting();

    return () => {
      subscription?.remove();
      appStateSubscription.remove();
    };
  }, [handleNotificationResponse]);

  useEffect(() => {
    if (showSpiritualSplash) return;
    const queued = pendingNotificationResponseRef.current;
    if (!queued) return;
    pendingNotificationResponseRef.current = null;
    void handleNotificationResponse(queued);
  }, [handleNotificationResponse, showSpiritualSplash]);

  useEffect(() => {
    if (isInteractiveReady) return;

    let cancelled = false;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const task = InteractionManager.runAfterInteractions(() => {
      idleTimer = setTimeout(() => {
        if (!cancelled) {
          markInteractiveReady();
          startupMark('Interactive ready');
        }
      }, Platform.OS === 'android' ? 100 : 400);
    });

    return () => {
      cancelled = true;
      task.cancel();
      if (idleTimer) {
        clearTimeout(idleTimer);
      }
    };
  }, [isInteractiveReady, markInteractiveReady]);

  useEffect(() => {
    if (!isInteractiveReady) return;

    let cancelled = false;

    const runDeferredStartup = async () => {
      try {
        const [cityKey, setupDone] = await Promise.all([
          getSavedPrayerCityKey(),
          isFirstOpenAdhanSetupDone(),
        ]);
        if (cancelled) return;
        if (cityKey || setupDone) {
          await ensurePushRegistrationOnFirstOpen();
        }
        markDeferredInit();
      } catch (error) {
        if (__DEV__) {
          console.warn('[Startup] Deferred first-open setup failed', error);
        }
      }
    };

    void runDeferredStartup();

    const preloadTask = InteractionManager.runAfterInteractions(() => {
      // Wait until the user has had time to interact before sync-loading surah JSON.
      setTimeout(() => {
        if (!cancelled && bootstrapChecked && !needsOnboarding) {
          preloadPopularSurahs();
        }
      }, Platform.OS === 'android' ? 22000 : 800);
    });

    return () => {
      cancelled = true;
      preloadTask.cancel();
    };
  }, [bootstrapChecked, isInteractiveReady, markDeferredInit, needsOnboarding]);

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: theme.background },
          animation: isRtlLanguage(state.preferences.appLanguage) ? 'slide_from_right' : 'slide_from_left',
        }}
      >
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen
          name="quran"
          options={{ headerShown: false, fullScreenGestureEnabled: false }}
        />
        <Stack.Screen name="adhkar" options={{ headerShown: false }} />
        <Stack.Screen name="ahadith" options={{ headerShown: false }} />
        <Stack.Screen name="qibla" options={{ headerShown: false }} />
        <Stack.Screen name="search" options={{ headerShown: true }} />
        <Stack.Screen name="counter" options={{ presentation: 'modal' }} />
        <Stack.Screen name="calendar" options={{ headerShown: true }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'اطلاعات' }} />
        <Stack.Screen
          name="naat/now-playing"
          options={{
            headerShown: false,
            presentation: Platform.OS === 'ios' ? 'modal' : 'card',
            animation: Platform.OS === 'android' ? 'slide_from_bottom' : 'default',
          }}
        />
        <Stack.Screen
          name="notification.click"
          options={{ headerShown: false, animation: 'none' }}
        />
        {/* Rely on file-based routing for the rest (dua-request, admin, articles, scholar).
            Removing explicit Stack.Screen entries prevents \"No route named ...\" warnings
            when Expo Router regenerates routes. */}
        {/* <Stack.Screen name="dua-request" options={{ headerShown: false }} /> */}
        {/* <Stack.Screen name="admin" options={{ headerShown: false }} /> */}
        {/* <Stack.Screen name="articles" options={{ headerShown: false }} /> */}
        {/* <Stack.Screen name="scholar" options={{ headerShown: false }} /> */}
      </Stack>
      <OnboardingStartupRedirect />
      <FirstOpenAdhanSetup />
      {/* On Android, fill the area behind the status bar with the same color
          as the Quran header to avoid any white strip above the header. */}
      <StatusBar style={statusBarStyle} />
      {__DEV__ ? <StartupDebugBadge phase={phase} interactiveReady={isInteractiveReady} /> : null}
    </>
  );
}

export default function RootLayout() {
  useAppPortraitLock();
  const [fontsLoaded, setFontsLoaded] = useState(true);
  const [fontPhaseDone, setFontPhaseDone] = useState(false);
  const [showSpiritualSplash, setShowSpiritualSplash] = useState(true);
  const [splashDismissReady, setSplashDismissReady] = useState(false);
  /** Mount heavy providers only after SpiritualSplash can paint / native splash can hide. */
  const [providersReady, setProvidersReady] = useState(false);
  const nativeSplashHiddenRef = useRef(false);
  const [bootstrap, setBootstrap] = useState({
    needsOnboarding: false,
    hasCity: false,
    setupDone: false,
    checked: false,
  });

  const hideNativeSplashOnce = useCallback((reason: string) => {
    if (nativeSplashHiddenRef.current) return;
    nativeSplashHiddenRef.current = true;
    SplashScreen.hideAsync().catch(() => {});
    startupMark(`Native splash hidden (${reason})`);
  }, []);

  useEffect(() => {
    startupMark('Using bundled native fonts');
    setFontsLoaded(true);
    setFontPhaseDone(true);
  }, []);

  // Hard fallback: never leave the OS launch icon up more than 1.5s after JS root mounts.
  useEffect(() => {
    const fallback = setTimeout(() => {
      hideNativeSplashOnce('1.5s-fallback');
      setProvidersReady(true);
    }, 1500);
    return () => clearTimeout(fallback);
  }, [hideNativeSplashOnce]);

  // Unlock AppProviders on the next frame so SpiritualSplash can commit layout first.
  useEffect(() => {
    if (!fontsLoaded) return;
    let cancelled = false;
    const unlock = () => {
      if (cancelled) return;
      setProvidersReady(true);
      startupMark('AppProviders mount unlocked');
    };
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(unlock);
    });
    const quick = setTimeout(unlock, 32);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(quick);
    };
  }, [fontsLoaded]);

  useEffect(() => {
    if (!fontsLoaded) return;

    let cancelled = false;
    const bootstrapStartup = async () => {
      startupMark('Bootstrap state read started');
      try {
        const [cityKey, setupDone] = await Promise.all([
          getSavedPrayerCityKey(),
          isFirstOpenAdhanSetupDone(),
        ]);
        await runPermissionOnboardingGrandfatherMigration();
        if (cancelled) return;

        const hasCity = Boolean(cityKey?.trim());
        setBootstrap({
          hasCity,
          setupDone,
          needsOnboarding: !setupDone,
          checked: true,
        });
        startupMark('Bootstrap state read completed');
      } catch {
        if (!cancelled) {
          setBootstrap((prev) => ({ ...prev, checked: true }));
        }
        startupMark('Bootstrap state read failed');
      }
    };
    void bootstrapStartup();

    return () => {
      cancelled = true;
    };
  }, [fontsLoaded]);

  useEffect(() => {
    if (!fontsLoaded || bootstrap.checked) return;
    const bootstrapWatchdog = setTimeout(() => {
      startupMark('Bootstrap watchdog fired; marking checked');
      setBootstrap((prev) => ({ ...prev, checked: true }));
    }, 7000);
    return () => clearTimeout(bootstrapWatchdog);
  }, [bootstrap.checked, fontsLoaded]);

  if (!fontsLoaded) {
    return (
      <SafeAreaProvider>
        <View style={styles.loadingContainer} />
      </SafeAreaProvider>
    );
  }

  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <StartupPhaseProvider>
          <StartupPhaseBridge fontPhaseDone={fontPhaseDone} />
          <StartupBootstrapProvider value={bootstrap}>
            <SpiritualSplashActiveContext.Provider value={showSpiritualSplash}>
              {showSpiritualSplash ? (
                <View style={styles.splashOverlay} pointerEvents="auto">
                  <SpiritualSplashOverlay
                    dismiss={splashDismissReady}
                    onComplete={() => setShowSpiritualSplash(false)}
                    onNativeSplashReady={() => {
                      hideNativeSplashOnce('spiritual-splash-layout');
                      setProvidersReady(true);
                    }}
                  />
                </View>
              ) : null}
              {providersReady ? (
                <AppProviders>
                  <RootLayoutNav />
                  <StartupSplashGate onAppReady={() => setSplashDismissReady(true)} />
                </AppProviders>
              ) : (
                <View style={styles.loadingContainer} />
              )}
            </SpiritualSplashActiveContext.Provider>
          </StartupBootstrapProvider>
        </StartupPhaseProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <PrayerProvider>
        <StatsProvider>
          <DuaProvider>
            <NaatProvider>
              <AhadithProvider>
                <ArticlesProvider>
                  <ScholarProvider>{children}</ScholarProvider>
                </ArticlesProvider>
              </AhadithProvider>
            </NaatProvider>
          </DuaProvider>
        </StatsProvider>
      </PrayerProvider>
    </AppProvider>
  );
}

function StartupPhaseBridge({ fontPhaseDone }: { fontPhaseDone: boolean }) {
  const { markFontsLoaded } = useStartupPhase();

  useEffect(() => {
    if (fontPhaseDone) {
      markFontsLoaded();
    }
  }, [fontPhaseDone, markFontsLoaded]);

  return null;
}

function StartupDebugBadge({
  phase,
  interactiveReady,
}: {
  phase: string;
  interactiveReady: boolean;
}) {
  const elapsed = Date.now() - STARTUP_EPOCH_MS;
  return (
    <View pointerEvents="none" style={styles.debugBadge}>
      <Text style={styles.debugText}>startup: {phase}</Text>
      <Text style={styles.debugText}>interactive: {interactiveReady ? 'yes' : 'no'}</Text>
      <Text style={styles.debugText}>elapsed: {elapsed}ms</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  appRoot: {
    flex: 1,
  },
  splashOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 99,
    backgroundColor: '#19452c',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#19452c',
  },
  loadingFallback: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: 'rgba(255,255,255,0.9)',
    textAlign: 'center',
  },
  debugBadge: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 2,
  },
  debugText: {
    color: '#fff',
    fontSize: 11,
  },
});
