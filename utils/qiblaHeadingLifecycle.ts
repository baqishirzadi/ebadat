export type HeadingSensorSource = 'location' | 'magnetometer' | 'native' | 'none';

/**
 * Core Location reports -1 when neither a true nor a magnetic heading is ready.
 * Treating that as 359° makes an unavailable compass look like a valid reading.
 */
export function hasUsableLocationHeading(sample: { trueHeading: number; magHeading: number }): boolean {
  return sample.trueHeading >= 0 || sample.magHeading >= 0;
}

/**
 * A silent Core Location heading stream must not leave the compass indefinitely
 * in its loading state. The magnetometer is a degraded, but functional, fallback.
 */
export function shouldUseMagnetometerFallback({
  didReceiveHeadingWatchSample,
  fallbackAlreadyStarted,
}: {
  didReceiveHeadingWatchSample: boolean;
  fallbackAlreadyStarted: boolean;
}): boolean {
  return !didReceiveHeadingWatchSample && !fallbackAlreadyStarted;
}

export function nextUnavailableSource({
  locationPermissionDenied,
  magnetometerAvailable,
}: {
  locationPermissionDenied: boolean;
  magnetometerAvailable: boolean;
}): HeadingSensorSource {
  if (magnetometerAvailable) return 'magnetometer';
  return locationPermissionDenied ? 'none' : 'none';
}

/**
 * Fast turns and tilt spikes used to drop samples over 65°. That left the dial
 * stuck on a stale heading. Circular smoothing absorbs large jumps instead.
 */
export function shouldAcceptHeadingDelta(_deltaDegrees: number): boolean {
  return true;
}

/**
 * Changing the Qibla bearing (city / GPS) must not tear down the sensor
 * subscription or zero the needle — only realignment should recompute.
 */
export function shouldRestartSensorsOnBearingChange(): boolean {
  return false;
}

/** Dead-band only — keep tiny noise out without discarding real motion. */
export function isWithinHeadingDeadBand(deltaDegrees: number, deadBandDegrees: number): boolean {
  return Math.abs(deltaDegrees) < deadBandDegrees;
}
