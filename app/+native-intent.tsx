/**
 * Rewrite Android media-notification taps before Expo Router tries to match them.
 * TrackPlayer opens the app with `trackplayer://notification.click`.
 */
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string {
  try {
    const raw = String(path ?? '');
    if (
      raw.includes('notification.click')
      || raw.startsWith('trackplayer:')
      || raw.includes('trackplayer://')
    ) {
      return '/notification.click';
    }
    return path;
  } catch {
    return '/';
  }
}
