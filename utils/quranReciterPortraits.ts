import type { ImageSourcePropType } from 'react-native';
import type { ReciterKey } from '@/utils/quranAudio';

/** Square portraits shared by both Minshawi styles. */
export const RECITER_PORTRAITS: Record<ReciterKey, ImageSourcePropType> = {
  yasser_ad_dussary: require('@/assets/quran/reciters/yasser.jpg'),
  alafasy: require('@/assets/quran/reciters/alafasy.jpg'),
  husary: require('@/assets/quran/reciters/husary.jpg'),
  minshawy_mujawwad: require('@/assets/quran/reciters/minshawi.jpg'),
  minshawy_murattal: require('@/assets/quran/reciters/minshawi.jpg'),
  abdul_basit: require('@/assets/quran/reciters/abdul-basit.jpg'),
};
