/**
 * Guided dhikr sessions common in Afghan (Hanafi) practice.
 * One tap = one recitation; finishing a target advances the session.
 */

export type DhikrSessionId =
  | 'after_prayer'
  | 'fatimah'
  | 'tawhid'
  | 'istighfar'
  | 'salawat'
  | 'subhan_bihamdihi'
  | 'free';

export type FreeTarget = 33 | 100 | 1000;

export interface DhikrStep {
  id: string;
  arabic: string;
  meaningKey:
    | 'dhikr.meaning.subhan'
    | 'dhikr.meaning.hamd'
    | 'dhikr.meaning.akbar'
    | 'dhikr.meaning.tahlil'
    | 'dhikr.meaning.istighfar'
    | 'dhikr.meaning.salawat'
    | 'dhikr.meaning.bihamdihi'
    | 'dhikr.meaning.tahlil_full';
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
] as const;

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
