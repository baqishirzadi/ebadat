#!/usr/bin/env node

const fs = require('fs');
const Module = require('module');
const path = require('path');
const ts = require('typescript');

const sourcePath = path.join(__dirname, '..', 'utils', 'qiblaHeadingLifecycle.ts');
const source = fs.readFileSync(sourcePath, 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  fileName: sourcePath,
});
const lifecycleModule = new Module(sourcePath, module);
lifecycleModule._compile(output.outputText, sourcePath);
const lifecycle = lifecycleModule.exports;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

assert(lifecycle.hasUsableLocationHeading({ trueHeading: 27, magHeading: 26 }), 'valid initial heading is accepted');
assert(lifecycle.hasUsableLocationHeading({ trueHeading: -1, magHeading: 26 }), 'magnetic-only heading is accepted');
assert(!lifecycle.hasUsableLocationHeading({ trueHeading: -1, magHeading: -1 }), 'unavailable heading is rejected');
assert(
  lifecycle.shouldUseMagnetometerFallback({ didReceiveHeadingWatchSample: false, fallbackAlreadyStarted: false }),
  'silent location watch falls back to magnetometer',
);
assert(
  !lifecycle.shouldUseMagnetometerFallback({ didReceiveHeadingWatchSample: true, fallbackAlreadyStarted: false }),
  'location watch sample prevents fallback',
);
assert(
  !lifecycle.shouldUseMagnetometerFallback({ didReceiveHeadingWatchSample: false, fallbackAlreadyStarted: true }),
  'fallback starts only once',
);

assert(lifecycle.shouldAcceptHeadingDelta(90), 'large heading jumps are accepted for circular smoothing');
assert(lifecycle.shouldAcceptHeadingDelta(180), '180° turns are accepted');
assert(lifecycle.shouldAcceptHeadingDelta(1), 'small deltas are accepted');
assert(!lifecycle.shouldRestartSensorsOnBearingChange(), 'city/bearing change must not restart sensors');
assert(lifecycle.isWithinHeadingDeadBand(1.0, 1.5), 'sub-dead-band noise is filtered');
assert(!lifecycle.isWithinHeadingDeadBand(2.0, 1.5), 'motion above dead-band passes through');

const hookPath = path.join(__dirname, '..', 'hooks', 'useQiblaHeading.ts');
const hookSource = fs.readFileSync(hookPath, 'utf8');
assert(
  !hookSource.includes('ANDROID_HEADING_CORRECTION_DEG'),
  'heading must not use a fixed Android offset — dial offset is applied in the Qibla screen',
);
assert(!hookSource.includes('MAX_JUMP'), 'MAX_JUMP drop of large deltas must be removed');
assert(
  hookSource.includes('shouldRestartSensorsOnBearingChange'),
  'hook must consult bearing-change restart policy',
);
assert(
  hookSource.includes('startAndroidQiblaHeading') || hookSource.includes('qiblaAndroidHeading'),
  'Android hook must use the native fused heading bridge',
);

const offsetPath = path.join(__dirname, '..', 'utils', 'qiblaAndroidOffset.ts');
const offsetSource = fs.readFileSync(offsetPath, 'utf8');
assert(
  offsetSource.includes('ANDROID_QIBLA_BEARING_OFFSET_DEG = 10'),
  'Android dial Qibla bearing must shift +10° (251° math → 261° dial)',
);
assert(
  offsetSource.includes('bearingDeg + ANDROID_QIBLA_BEARING_OFFSET_DEG'),
  'withAndroidQiblaBearing must apply the +10° offset',
);
const qiblaScreen = fs.readFileSync(path.join(__dirname, '..', 'app', 'qibla.tsx'), 'utf8');
assert(qiblaScreen.includes('dialBearing = withAndroidQiblaBearing'), 'dial must use Android +10° offset');
assert(qiblaScreen.includes('useQiblaHeading(dialBearing'), 'heading hook must align to dialBearing');
assert(qiblaScreen.includes('qiblaBearing={dialBearing}'), 'QiblaDial must use dialBearing');
assert(
  qiblaScreen.includes('Math.round(qiblaDirection)') && !qiblaScreen.includes('Math.round(dialBearing)'),
  'UI label must show math qiblaDirection, not dialBearing',
);
assert(
  qiblaScreen.includes('displayAndroidHeading(heading)'),
  'current-heading label must map sensor degrees back to the math scale (−10° on Android)',
);
assert(
  offsetSource.includes('headingDeg - ANDROID_QIBLA_BEARING_OFFSET_DEG'),
  'displayAndroidHeading must subtract the +10° dial offset',
);
const homeCard = fs.readFileSync(path.join(__dirname, '..', 'components', 'home', 'QiblaCard.tsx'), 'utf8');
assert(!homeCard.includes('withAndroidQiblaBearing'), 'home card must show math bearing only');

const dialPath = path.join(__dirname, '..', 'components', 'qibla', 'QiblaDial.tsx');
const dialSource = fs.readFileSync(dialPath, 'utf8');
assert(!/\bheading\s*:/.test(dialSource.split('interface')[1]?.split('}')[0] ?? ''), 'QiblaDial must not take a separate heading prop');
assert(dialSource.includes('headingRotation'), 'QiblaDial still rotates from the shared animated value');
assert(dialSource.includes('kaabaStyle'), 'Kaaba marker position must animate separately so the cube stays upright');
assert(!dialSource.includes('SvgImage'), 'Kaaba must not ride inside the rotating SVG dial');

const appJson = fs.readFileSync(path.join(__dirname, '..', 'app.json'), 'utf8');
assert(!appJson.includes('withAndroidQiblaHeading'), 'fragile expo-location heading patch plugin must be removed');
assert(appJson.includes('"orientation": "portrait"'), 'app must declare portrait orientation');

const manifest = fs.readFileSync(
  path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'),
  'utf8',
);
assert(manifest.includes('android:screenOrientation="portrait"'), 'Android MainActivity must lock portrait');

const portraitLock = fs.readFileSync(path.join(__dirname, '..', 'hooks', 'usePortraitLock.ts'), 'utf8');
assert(!portraitLock.includes('unlockAsync'), 'portrait lock must never unlock to landscape');
assert(portraitLock.includes('useAppPortraitLock'), 'root portrait lock helper must exist');

console.log('[verify:qibla-heading-lifecycle] OK');
