const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const quran = read('utils/quranAudio.ts');
const naat = read('context/NaatContext.tsx');
const player = read('components/quran/AudioPlayer.tsx');
const naatScreen = read('app/(tabs)/naat.tsx');
const naatSpeedButton = read('components/naat/NaatSpeedButton.tsx');
const nowPlaying = read('app/naat/now-playing.tsx');

for (const marker of ['QURAN_PLAYBACK_RATES', 'PLAYBACK_RATE_KEY', 'TrackPlayer.setRate(this.playbackRate)', "quran_playback_rate"]) {
  if (!quran.includes(marker)) throw new Error(`Quran playback speed marker missing: ${marker}`);
}
if (!quran.includes('await this.applyPlaybackRate()')) {
  throw new Error('Quran resume must re-apply its own playback rate');
}
if (!player.includes('quran-playback-speed-')) throw new Error('Quran speed selector is missing');

for (const marker of [
  'NAAT_PLAYBACK_RATES',
  'naat_playback_rate',
  'applyPlaybackRate(playbackRateRef.current)',
  'setPlaybackRate',
  'nextNaatPlaybackRate',
  'formatNaatPlaybackRate',
  'await TrackPlayer.setRate(rate)',
]) {
  if (!naat.includes(marker)) throw new Error(`Naat playback speed marker missing: ${marker}`);
}
if (naat.includes('await TrackPlayer.setRate(1)')) {
  throw new Error('Naat must not hard-reset TrackPlayer speed to 1x; it owns naat_playback_rate');
}
if (!naatScreen.includes('NaatSpeedButton')) throw new Error('Naat dock must use NaatSpeedButton');
if (!naatSpeedButton.includes('naat-playback-speed')) throw new Error('Naat speed control is missing');
if (!naatSpeedButton.includes('nextNaatPlaybackRate')) throw new Error('Naat speed must cycle on tap');
if (!nowPlaying.includes('NaatSpeedButton')) throw new Error('Now-playing must expose speed control');
if (!nowPlaying.includes('NaatArtwork')) throw new Error('Now-playing must show artwork');

console.log('Independent Quran/Naat playback-speed checks passed.');
