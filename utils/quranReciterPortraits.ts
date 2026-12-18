import type { ReciterKey } from '@/utils/quranAudio';

/** Square portraits shared by both Minshawi styles. Asset module ids for Image + TrackPlayer artwork. */
export const RECITER_PORTRAITS: Record<ReciterKey, number> = {
  yasser_ad_dussary: require('@/assets/quran/reciters/yasser.jpg'),
  alafasy: require('@/assets/quran/reciters/alafasy.jpg'),
  husary: require('@/assets/quran/reciters/husary.jpg'),
  minshawy_mujawwad: require('@/assets/quran/reciters/minshawi.jpg'),
  minshawy_murattal: require('@/assets/quran/reciters/minshawi.jpg'),
  abdul_basit: require('@/assets/quran/reciters/abdul-basit.jpg'),
};
