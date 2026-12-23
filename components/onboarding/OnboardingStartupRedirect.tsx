import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useStartupBootstrap } from '@/context/StartupBootstrapContext';
import { getOnboardingResumeRoute } from '@/utils/prayerOnboarding';

/**
 * Redirects first-install users to onboarding before tabs render.
 * Grandfathered users (v3 setupDone) never enter this path.
 */
export function OnboardingStartupRedirect() {
  const { needsOnboarding, hasCity, checked } = useStartupBootstrap();
  const router = useRouter();
  const segments = useSegments();
  const redirectedRef = useRef(false);

  useEffect(() => {
    if (!checked || !needsOnboarding || redirectedRef.current) return;

    const path = segments.join('/');
    const inOnboarding = path.startsWith('onboarding');
    if (inOnboarding) {
      // Let the active onboarding flow complete even though bootstrap state is a startup snapshot.
      redirectedRef.current = true;
      return;
    }

    // A media-notification tap must land on the playing Naat or Quran session.
    if (
      path.startsWith('notification.click')
      || path.startsWith('naat')
      || path.startsWith('quran')
    ) {
      return;
    }

    redirectedRef.current = true;
    if (hasCity) {
      getOnboardingResumeRoute()
        .then((route) => router.replace(route as never))
        .catch(() => router.replace('/onboarding/notifications' as never));
    } else {
      router.replace('/onboarding/language' as never);
    }
  }, [checked, needsOnboarding, hasCity, router, segments]);

  return null;
}
