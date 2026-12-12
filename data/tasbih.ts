/**
 * Real Afghan tasbih sets: counting beads, silver/gold عدسک every 11,
 * and کرکوش (شیخک + منگوله) at the cord end.
 */

import type { ImageSourcePropType } from 'react-native';

export type TasbihLength = 33 | 99 | 1000;
export type TasbihMetal = 'silver' | 'gold';
export type TasbihHapticWeight = 'light' | 'medium' | 'heavy';

export type BeadMaterialId =
  | 'shah_maghsoud_yellow'
  | 'shah_maghsoud_olive'
  | 'lapis_badakhshan'
  | 'emerald_panjshir'
  | 'agate_red'
  | 'sandelos';

/** @deprecated Prefer TasbihSetId — kept for storage migration. */
export type TasbihStoneId = BeadMaterialId;

export type TasbihSetId =
  | BeadMaterialId
  | 'mix_afghan_three'
  | 'mix_shah_two_tone'
  | 'mix_lapis_gold'
  | 'mix_agate_sandelos';

export interface BeadMaterial {
  id: BeadMaterialId;
  image: ImageSourcePropType;
  accent: string;
  palette: { highlight: string; mid: string; base: string };
  haptic: TasbihHapticWeight;
}

export interface TasbihSet {
  id: TasbihSetId;
  nameKey: `tasbih.set.${TasbihSetId}`;
  /** Shelf swatch. */
  preview: ImageSourcePropType;
  accent: string;
  metal: TasbihMetal;
  divider: ImageSourcePropType;
  sheikh: ImageSourcePropType;
  tassel: ImageSourcePropType;
  haptic: TasbihHapticWeight;
  /** Counting-bead material at 0-based index. */
  materialAt: (index: number) => BeadMaterial;
}

export const TASBIH_LENGTHS: readonly TasbihLength[] = [33, 99, 1000] as const;

const IMG = {
  yellow: require('@/assets/tasbih/bead-shah-maghsoud-yellow.png'),
  olive: require('@/assets/tasbih/bead-shah-maghsoud-olive.png'),
  lapis: require('@/assets/tasbih/bead-lapis-badakhshan.png'),
  emerald: require('@/assets/tasbih/bead-emerald-panjshir.png'),
  agate: require('@/assets/tasbih/bead-agate-red.png'),
  sandelos: require('@/assets/tasbih/bead-sandelos.png'),
  dividerSilver: require('@/assets/tasbih/divider-silver.png'),
  dividerGold: require('@/assets/tasbih/divider-gold.png'),
  sheikhSilver: require('@/assets/tasbih/sheikh-silver.png'),
  sheikhGold: require('@/assets/tasbih/sheikh-gold.png'),
  tasselCream: require('@/assets/tasbih/tassel-cream.png'),
  tasselOlive: require('@/assets/tasbih/tassel-olive.png'),
  tasselLapis: require('@/assets/tasbih/tassel-lapis.png'),
  tasselEmerald: require('@/assets/tasbih/tassel-emerald.png'),
  tasselAgate: require('@/assets/tasbih/tassel-agate.png'),
  tasselSandelos: require('@/assets/tasbih/tassel-sandelos.png'),
  tasselMix: require('@/assets/tasbih/tassel-mix.png'),
} as const;

export const BEAD_MATERIALS: Record<BeadMaterialId, BeadMaterial> = {
  shah_maghsoud_yellow: {
    id: 'shah_maghsoud_yellow',
    image: IMG.yellow,
    accent: '#d4a84b',
    palette: { highlight: '#fff6d6', mid: '#d4a84b', base: '#9a6b18' },
    haptic: 'light',
  },
  shah_maghsoud_olive: {
    id: 'shah_maghsoud_olive',
    image: IMG.olive,
    accent: '#7a8f45',
    palette: { highlight: '#e8efc4', mid: '#7a8f45', base: '#4a5c28' },
    haptic: 'medium',
  },
  lapis_badakhshan: {
    id: 'lapis_badakhshan',
    image: IMG.lapis,
    accent: '#1a3a8f',
    palette: { highlight: '#8eb4ef', mid: '#1a3a8f', base: '#0c1f5c' },
    haptic: 'heavy',
  },
  emerald_panjshir: {
    id: 'emerald_panjshir',
    image: IMG.emerald,
    accent: '#1a7a52',
    palette: { highlight: '#c8ffe0', mid: '#1a7a52', base: '#0a4a32' },
    haptic: 'medium',
  },
  agate_red: {
    id: 'agate_red',
    image: IMG.agate,
    accent: '#a01f1f',
    palette: { highlight: '#f5c4a8', mid: '#a01f1f', base: '#5c1010' },
    haptic: 'heavy',
  },
  sandelos: {
    id: 'sandelos',
    image: IMG.sandelos,
    accent: '#c47a1f',
    palette: { highlight: '#fff0c8', mid: '#c47a1f', base: '#8a4a12' },
    haptic: 'light',
  },
};

function solidSet(
  id: BeadMaterialId,
  metal: TasbihMetal,
  tassel: ImageSourcePropType,
): TasbihSet {
  const mat = BEAD_MATERIALS[id];
  const gold = metal === 'gold';
  return {
    id,
    nameKey: `tasbih.set.${id}`,
    preview: mat.image,
    accent: mat.accent,
    metal,
    divider: gold ? IMG.dividerGold : IMG.dividerSilver,
    sheikh: gold ? IMG.sheikhGold : IMG.sheikhSilver,
    tassel,
    haptic: mat.haptic,
    materialAt: () => mat,
  };
}

function thirdOf33(index: number): 0 | 1 | 2 {
  return Math.min(2, Math.floor((index % 33) / 11)) as 0 | 1 | 2;
}

export const TASBIH_SETS: readonly TasbihSet[] = [
  solidSet('shah_maghsoud_yellow', 'silver', IMG.tasselCream),
  solidSet('shah_maghsoud_olive', 'silver', IMG.tasselOlive),
  solidSet('lapis_badakhshan', 'silver', IMG.tasselLapis),
  solidSet('emerald_panjshir', 'silver', IMG.tasselEmerald),
  solidSet('agate_red', 'silver', IMG.tasselAgate),
  solidSet('sandelos', 'silver', IMG.tasselSandelos),
  {
    id: 'mix_afghan_three',
    nameKey: 'tasbih.set.mix_afghan_three',
    preview: IMG.lapis,
    accent: '#1a3a8f',
    metal: 'silver',
    divider: IMG.dividerSilver,
    sheikh: IMG.sheikhSilver,
    tassel: IMG.tasselMix,
    haptic: 'medium',
    materialAt: (index) => {
      const third = thirdOf33(index);
      if (third === 0) return BEAD_MATERIALS.lapis_badakhshan;
      if (third === 1) return BEAD_MATERIALS.emerald_panjshir;
      return BEAD_MATERIALS.shah_maghsoud_yellow;
    },
  },
  {
    id: 'mix_shah_two_tone',
    nameKey: 'tasbih.set.mix_shah_two_tone',
    preview: IMG.yellow,
    accent: '#b8963a',
    metal: 'silver',
    divider: IMG.dividerSilver,
    sheikh: IMG.sheikhSilver,
    tassel: IMG.tasselCream,
    haptic: 'light',
    materialAt: (index) => {
      const third = thirdOf33(index);
      return third === 1
        ? BEAD_MATERIALS.shah_maghsoud_olive
        : BEAD_MATERIALS.shah_maghsoud_yellow;
    },
  },
  {
    id: 'mix_lapis_gold',
    nameKey: 'tasbih.set.mix_lapis_gold',
    preview: IMG.lapis,
    accent: '#c9a227',
    metal: 'gold',
    divider: IMG.dividerGold,
    sheikh: IMG.sheikhGold,
    tassel: IMG.tasselLapis,
    haptic: 'heavy',
    materialAt: () => BEAD_MATERIALS.lapis_badakhshan,
  },
  {
    id: 'mix_agate_sandelos',
    nameKey: 'tasbih.set.mix_agate_sandelos',
    preview: IMG.agate,
    accent: '#a84a1a',
    metal: 'silver',
    divider: IMG.dividerSilver,
    sheikh: IMG.sheikhSilver,
    tassel: IMG.tasselAgate,
    haptic: 'medium',
    materialAt: (index) => {
      const third = thirdOf33(index);
      return third === 1 ? BEAD_MATERIALS.sandelos : BEAD_MATERIALS.agate_red;
    },
  },
] as const;

export const DEFAULT_TASBIH_SET_ID: TasbihSetId = 'shah_maghsoud_yellow';
export const DEFAULT_TASBIH_LENGTH: TasbihLength = 33;
/** @deprecated */
export const DEFAULT_TASBIH_STONE_ID: TasbihStoneId = 'shah_maghsoud_yellow';

/** @deprecated Use TASBIH_SETS / getTasbihSet. */
export const TASBIH_STONES = TASBIH_SETS.filter((s) =>
  (Object.keys(BEAD_MATERIALS) as BeadMaterialId[]).includes(s.id as BeadMaterialId),
).map((s) => ({
  id: s.id as BeadMaterialId,
  nameKey: `tasbih.stone.${s.id as BeadMaterialId}` as const,
  originKey: `tasbih.origin.${s.id as BeadMaterialId}` as const,
  image: s.preview,
  accent: s.accent,
  palette: BEAD_MATERIALS[s.id as BeadMaterialId].palette,
  haptic: s.haptic,
}));

export function getTasbihSet(id: TasbihSetId): TasbihSet {
  return TASBIH_SETS.find((set) => set.id === id) ?? TASBIH_SETS[0];
}

/** @deprecated */
export function getTasbihStone(id: TasbihStoneId): (typeof TASBIH_STONES)[number] {
  return TASBIH_STONES.find((s) => s.id === id) ?? TASBIH_STONES[0];
}

export function isTasbihSetId(value: unknown): value is TasbihSetId {
  return typeof value === 'string' && TASBIH_SETS.some((s) => s.id === value);
}

export function isTasbihStoneId(value: unknown): value is TasbihStoneId {
  return typeof value === 'string' && value in BEAD_MATERIALS;
}

export function isTasbihLength(value: unknown): value is TasbihLength {
  return value === 33 || value === 99 || value === 1000;
}

export type DividerSize = 'none' | 'normal' | 'large';

/** Divider marker on counting bead at 0-based index (after every 11). */
export function dividerSizeAt(index: number, length: TasbihLength): DividerSize {
  const position = index + 1;
  if (position >= length) return 'none';
  if (position % 33 === 0 && length >= 99) return 'large';
  if (position % 11 === 0) return 'normal';
  return 'none';
}

/** @deprecated Prefer dividerSizeAt. */
export function isDividerBead(index: number, length: TasbihLength): boolean {
  return dividerSizeAt(index, length) !== 'none';
}

export type PhysicalKind = 'bead' | 'divider';

export interface PhysicalSlot {
  kind: PhysicalKind;
  /** Present for counting beads. */
  countIndex?: number;
  dividerSize?: 'normal' | 'large';
}

/** Full physical loop: counting beads + عدسک inserted after every 11. */
export function buildPhysicalStrand(length: TasbihLength): PhysicalSlot[] {
  const items: PhysicalSlot[] = [];
  for (let i = 0; i < length; i++) {
    items.push({ kind: 'bead', countIndex: i });
    const size = dividerSizeAt(i, length);
    if (size !== 'none') {
      items.push({ kind: 'divider', dividerSize: size });
    }
  }
  return items;
}

/** Physical index of counting bead `countIndex`. */
export function physicalIndexOfBead(countIndex: number): number {
  return countIndex + Math.floor(countIndex / 11);
}

/** How many physical steps from counting bead a → b (forward on a circular strand). */
export function physicalStepsForward(
  fromCountIndex: number,
  toCountIndex: number,
  length: TasbihLength,
): number {
  const strand = buildPhysicalStrand(length);
  const from = physicalIndexOfBead(fromCountIndex);
  const to = physicalIndexOfBead(toCountIndex);
  if (to >= from) return to - from;
  return strand.length - from + to;
}
