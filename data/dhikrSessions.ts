/**
 * Guided dhikr sessions common in Afghan (Hanafi) practice.
 * One tap = one recitation; finishing a target advances the session.
 * Morning and evening Arabic is copied from data/adhkar.json.
 */

export type DhikrSessionId =
  | 'after_prayer'
  | 'fatimah'
  | 'tawhid'
  | 'istighfar'
  | 'salawat'
  | 'subhan_bihamdihi'
  | 'hasbiyallah'
  | 'hawqala'
  | 'subhan_azeem'
  | 'morning'
  | 'evening'
  | 'free';

export type FreeTarget = 33 | 100 | 1000;

export type DhikrMeaningKey =
  | 'dhikr.meaning.subhan'
  | 'dhikr.meaning.hamd'
  | 'dhikr.meaning.akbar'
  | 'dhikr.meaning.tahlil'
  | 'dhikr.meaning.istighfar'
  | 'dhikr.meaning.salawat'
  | 'dhikr.meaning.bihamdihi'
  | 'dhikr.meaning.tahlil_full'
  | 'dhikr.meaning.hasbiyallah'
  | 'dhikr.meaning.hawqala'
  | 'dhikr.meaning.azeem'
  | 'dhikr.meaning.morning_open'
  | 'dhikr.meaning.afiyah'
  | 'dhikr.meaning.bismillah_harm'
  | 'dhikr.meaning.raditu'
  | 'dhikr.meaning.tahlil_ten'
  | 'dhikr.meaning.istighfar_tawba'
  | 'dhikr.meaning.evening_open'
  | 'dhikr.meaning.evening_bika'
  | 'dhikr.meaning.evening_refuge';

export interface DhikrStep {
  id: string;
  arabic: string;
  meaningKey: DhikrMeaningKey;
  target: number;
}

export interface DhikrSession {
  id: DhikrSessionId;
  nameKey: `dhikr.session.${DhikrSessionId}`;
  steps: readonly DhikrStep[];
}

export const FREE_TARGETS: readonly FreeTarget[] = [33, 100, 1000] as const;

export const FREE_PHRASES: readonly Omit<DhikrStep, 'target'>[] = [
  {
    id: 'subhan',
    arabic: 'سُبْحَانَ ٱللَّٰه',
    meaningKey: 'dhikr.meaning.subhan',
  },
  {
    id: 'hamd',
    arabic: 'ٱلْحَمْدُ لِلَّٰه',
    meaningKey: 'dhikr.meaning.hamd',
  },
  {
    id: 'akbar',
    arabic: 'ٱللَّٰهُ أَكْبَر',
    meaningKey: 'dhikr.meaning.akbar',
  },
  {
    id: 'tahlil',
    arabic: 'لَا إِلَٰهَ إِلَّا ٱللَّٰه',
    meaningKey: 'dhikr.meaning.tahlil',
  },
  {
    id: 'istighfar',
    arabic: 'أَسْتَغْفِرُ ٱللَّٰه',
    meaningKey: 'dhikr.meaning.istighfar',
  },
  {
    id: 'salawat',
    arabic: 'ٱللَّٰهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّد',
    meaningKey: 'dhikr.meaning.salawat',
  },
  {
    id: 'bihamdihi',
    arabic: 'سُبْحَانَ ٱللَّٰهِ وَبِحَمْدِهِ',
    meaningKey: 'dhikr.meaning.bihamdihi',
  },
  {
    id: 'hasbiyallah',
    arabic: 'حَسْبِيَ ٱللَّٰهُ لَا إِلَٰهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ ٱلْعَرْشِ ٱلْعَظِيمِ',
    meaningKey: 'dhikr.meaning.hasbiyallah',
  },
  {
    id: 'hawqala',
    arabic: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِٱللَّٰهِ',
    meaningKey: 'dhikr.meaning.hawqala',
  },
  {
    id: 'azeem',
    arabic: 'سُبْحَانَ ٱللَّٰهِ ٱلْعَظِيمِ',
    meaningKey: 'dhikr.meaning.azeem',
  },
] as const;

const MORNING_STEPS: readonly DhikrStep[] = [
  {
    id: 'm1',
    arabic:
      'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    meaningKey: 'dhikr.meaning.morning_open',
    target: 1,
  },
  {
    id: 'm5',
    arabic:
      'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ',
    meaningKey: 'dhikr.meaning.afiyah',
    target: 3,
  },
  {
    id: 'm6',
    arabic:
      'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    meaningKey: 'dhikr.meaning.bismillah_harm',
    target: 3,
  },
  {
    id: 'm7',
    arabic: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا',
    meaningKey: 'dhikr.meaning.raditu',
    target: 3,
  },
  {
    id: 'm8',
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    meaningKey: 'dhikr.meaning.bihamdihi',
    target: 100,
  },
  {
    id: 'm9',
    arabic:
      'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    meaningKey: 'dhikr.meaning.tahlil_ten',
    target: 10,
  },
  {
    id: 'm10',
    arabic: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
    meaningKey: 'dhikr.meaning.istighfar_tawba',
    target: 100,
  },
];

const EVENING_STEPS: readonly DhikrStep[] = [
  {
    id: 'e1',
    arabic:
      'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    meaningKey: 'dhikr.meaning.evening_open',
    target: 1,
  },
  {
    id: 'e2',
    arabic:
      'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ',
    meaningKey: 'dhikr.meaning.evening_bika',
    target: 1,
  },
  {
    id: 'e3',
    arabic: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
    meaningKey: 'dhikr.meaning.evening_refuge',
    target: 3,
  },
];

export const DHIKR_SESSIONS: readonly DhikrSession[] = [
  {
    id: 'after_prayer',
    nameKey: 'dhikr.session.after_prayer',
    steps: [
      {
        id: 'istighfar3',
        arabic: 'أَسْتَغْفِرُ ٱللَّٰه',
        meaningKey: 'dhikr.meaning.istighfar',
        target: 3,
      },
      {
        id: 'subhan33',
        arabic: 'سُبْحَانَ ٱللَّٰه',
        meaningKey: 'dhikr.meaning.subhan',
        target: 33,
      },
      {
        id: 'hamd33',
        arabic: 'ٱلْحَمْدُ لِلَّٰه',
        meaningKey: 'dhikr.meaning.hamd',
        target: 33,
      },
      {
        id: 'akbar34',
        arabic: 'ٱللَّٰهُ أَكْبَر',
        meaningKey: 'dhikr.meaning.akbar',
        target: 34,
      },
      {
        id: 'tahlil_full',
        arabic:
          'لَا إِلَٰهَ إِلَّا ٱللَّٰهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ ٱلْمُلْكُ وَلَهُ ٱلْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِير',
        meaningKey: 'dhikr.meaning.tahlil_full',
        target: 1,
      },
    ],
  },
  {
    id: 'fatimah',
    nameKey: 'dhikr.session.fatimah',
    steps: [
      {
        id: 'subhan33',
        arabic: 'سُبْحَانَ ٱللَّٰه',
        meaningKey: 'dhikr.meaning.subhan',
        target: 33,
      },
      {
        id: 'hamd33',
        arabic: 'ٱلْحَمْدُ لِلَّٰه',
        meaningKey: 'dhikr.meaning.hamd',
        target: 33,
      },
      {
        id: 'akbar34',
        arabic: 'ٱللَّٰهُ أَكْبَر',
        meaningKey: 'dhikr.meaning.akbar',
        target: 34,
      },
    ],
  },
  {
    id: 'tawhid',
    nameKey: 'dhikr.session.tawhid',
    steps: [
      {
        id: 'tahlil100',
        arabic: 'لَا إِلَٰهَ إِلَّا ٱللَّٰه',
        meaningKey: 'dhikr.meaning.tahlil',
        target: 100,
      },
    ],
  },
  {
    id: 'istighfar',
    nameKey: 'dhikr.session.istighfar',
    steps: [
      {
        id: 'istighfar100',
        arabic: 'أَسْتَغْفِرُ ٱللَّٰه',
        meaningKey: 'dhikr.meaning.istighfar',
        target: 100,
      },
    ],
  },
  {
    id: 'salawat',
    nameKey: 'dhikr.session.salawat',
    steps: [
      {
        id: 'salawat100',
        arabic: 'ٱللَّٰهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّد',
        meaningKey: 'dhikr.meaning.salawat',
        target: 100,
      },
    ],
  },
  {
    id: 'subhan_bihamdihi',
    nameKey: 'dhikr.session.subhan_bihamdihi',
    steps: [
      {
        id: 'bihamdihi100',
        arabic: 'سُبْحَانَ ٱللَّٰهِ وَبِحَمْدِهِ',
        meaningKey: 'dhikr.meaning.bihamdihi',
        target: 100,
      },
    ],
  },
  {
    id: 'hasbiyallah',
    nameKey: 'dhikr.session.hasbiyallah',
    steps: [
      {
        id: 'hasbiyallah7',
        arabic: 'حَسْبِيَ ٱللَّٰهُ لَا إِلَٰهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ ٱلْعَرْشِ ٱلْعَظِيمِ',
        meaningKey: 'dhikr.meaning.hasbiyallah',
        target: 7,
      },
    ],
  },
  {
    id: 'hawqala',
    nameKey: 'dhikr.session.hawqala',
    steps: [
      {
        id: 'hawqala10',
        arabic: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِٱللَّٰهِ',
        meaningKey: 'dhikr.meaning.hawqala',
        target: 10,
      },
    ],
  },
  {
    id: 'subhan_azeem',
    nameKey: 'dhikr.session.subhan_azeem',
    steps: [
      {
        id: 'azeem100',
        arabic: 'سُبْحَانَ ٱللَّٰهِ ٱلْعَظِيمِ',
        meaningKey: 'dhikr.meaning.azeem',
        target: 100,
      },
    ],
  },
  {
    id: 'morning',
    nameKey: 'dhikr.session.morning',
    steps: MORNING_STEPS,
  },
  {
    id: 'evening',
    nameKey: 'dhikr.session.evening',
    steps: EVENING_STEPS,
  },
  {
    id: 'free',
    nameKey: 'dhikr.session.free',
    steps: [],
  },
] as const;

export const DEFAULT_DHIKR_SESSION_ID: DhikrSessionId = 'after_prayer';
export const DEFAULT_FREE_PHRASE_ID = 'subhan';
export const DEFAULT_FREE_TARGET: FreeTarget = 33;

export function isDhikrSessionId(value: unknown): value is DhikrSessionId {
  return typeof value === 'string' && DHIKR_SESSIONS.some((s) => s.id === value);
}

export function isFreePhraseId(value: unknown): value is string {
  return typeof value === 'string' && FREE_PHRASES.some((p) => p.id === value);
}

export function isFreeTarget(value: unknown): value is FreeTarget {
  return value === 33 || value === 100 || value === 1000;
}

export function getDhikrSession(id: DhikrSessionId): DhikrSession {
  return DHIKR_SESSIONS.find((s) => s.id === id) ?? DHIKR_SESSIONS[0];
}

export function getFreePhrase(id: string): Omit<DhikrStep, 'target'> {
  return FREE_PHRASES.find((p) => p.id === id) ?? FREE_PHRASES[0];
}

export function stepsForSession(
  sessionId: DhikrSessionId,
  freePhraseId: string,
  freeTarget: FreeTarget,
): DhikrStep[] {
  if (sessionId === 'free') {
    const phrase = getFreePhrase(freePhraseId);
    return [{ ...phrase, target: freeTarget }];
  }
  return [...getDhikrSession(sessionId).steps];
}

export function sessionTargetSum(steps: readonly DhikrStep[]): number {
  return steps.reduce((sum, step) => sum + step.target, 0);
}
