/**
 * Collector identity: free default pixel avatars, spendable profile frames,
 * salon backdrops, honorific titles, and card flair effects.
 */

export type AvatarId =
  | 'classic'
  | 'archivist'
  | 'curator'
  | 'captain'
  | 'clerk'
  | 'jeweler'
  | 'mystic'
  | 'dandy';

export type FrameId = 'slate' | 'walnut' | 'copper' | 'brass' | 'crimson' | 'sovereign';

export type ThemeId = 'club' | 'parlor' | 'velvet' | 'observatory' | 'vault';

export type TitleId = 'member' | 'appraiser' | 'keeper' | 'magnate' | 'patron' | 'regent';

export type EffectId = 'none' | 'glint' | 'embers' | 'spotlight';

export type CustomSlot = 'frame' | 'theme' | 'title' | 'effect';

export type ProfileLoadout = {
  avatarId: AvatarId;
  frameId: FrameId;
  themeId: ThemeId;
  titleId: TitleId;
  effectId: EffectId;
  unlockedIds: string[];
};

export type AvatarPreset = {
  id: AvatarId;
  name: string;
  accent: string;
};

export type CustomOption<T extends string = string> = {
  id: T;
  slot: CustomSlot;
  name: string;
  cost: number;
  note: string;
};

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'classic', name: 'Member', accent: '#1E5240' },
  { id: 'archivist', name: 'Archivist', accent: '#7D2320' },
  { id: 'curator', name: 'Madame', accent: '#285F4C' },
  { id: 'captain', name: 'Captain', accent: '#2E435A' },
  { id: 'clerk', name: 'Broker', accent: '#4A3B31' },
  { id: 'jeweler', name: 'Appraiser', accent: '#5D2320' },
  { id: 'mystic', name: 'Relic Hunter', accent: '#36264E' },
  { id: 'dandy', name: 'Connoisseur', accent: '#682124' },
];

export const PROFILE_FRAMES: CustomOption<FrameId>[] = [
  { id: 'slate', slot: 'frame', name: 'Pewter Rim', cost: 0, note: 'Standard club issue' },
  { id: 'walnut', slot: 'frame', name: 'Walnut Moulding', cost: 150, note: 'Hand-rubbed timber trim' },
  { id: 'copper', slot: 'frame', name: 'Burnished Copper', cost: 400, note: 'Warm auction hall patina' },
  { id: 'brass', slot: 'frame', name: 'Guild Brass', cost: 900, note: 'Heavy gilded bezel' },
  { id: 'crimson', slot: 'frame', name: 'Oxblood Signet', cost: 1800, note: 'Velvet-set gold signet' },
  { id: 'sovereign', slot: 'frame', name: 'Sovereign Crown', cost: 3200, note: 'Sparkling patron border' },
];

export const PROFILE_THEMES: CustomOption<ThemeId>[] = [
  { id: 'club', slot: 'theme', name: 'Club Felt', cost: 0, note: 'Default emerald baize' },
  { id: 'parlor', slot: 'theme', name: 'Walnut Parlor', cost: 300, note: 'Wood wainscoting & lamp glow' },
  { id: 'velvet', slot: 'theme', name: 'Oxblood Salon', cost: 800, note: 'Draped burgundy theater velvet' },
  { id: 'observatory', slot: 'theme', name: 'Starlight Study', cost: 1500, note: 'Midnight windows & stars' },
  { id: 'vault', slot: 'theme', name: 'Gilded Vault', cost: 2800, note: 'Golden treasury alcove' },
];

export const PROFILE_TITLES: CustomOption<TitleId>[] = [
  { id: 'member', slot: 'title', name: 'Club Member', cost: 0, note: 'Standing cardholder' },
  { id: 'appraiser', slot: 'title', name: 'Keen Appraiser', cost: 120, note: 'Notices the hairline cracks' },
  { id: 'keeper', slot: 'title', name: 'Vault Keeper', cost: 350, note: 'Custodian of sealed crates' },
  { id: 'magnate', slot: 'title', name: 'Lot Magnate', cost: 750, note: 'Commands the front table' },
  { id: 'patron', slot: 'title', name: 'Grand Patron', cost: 1400, note: 'Dines with the consignors' },
  { id: 'regent', slot: 'title', name: 'Mythic Regent', cost: 2500, note: 'Highest house honour' },
];

export const PROFILE_EFFECTS: CustomOption<EffectId>[] = [
  { id: 'none', slot: 'effect', name: 'Quiet Finish', cost: 0, note: 'No card aura' },
  { id: 'glint', slot: 'effect', name: 'Brass Gleam', cost: 500, note: 'Sweeping foil reflection' },
  { id: 'embers', slot: 'effect', name: 'Vault Sparks', cost: 1200, note: 'Floating gold dust motes' },
  { id: 'spotlight', slot: 'effect', name: 'Chandelier Beam', cost: 2400, note: 'Stage cone + golden shimmer' },
];

export const DEFAULT_LOADOUT: ProfileLoadout = {
  avatarId: 'classic',
  frameId: 'slate',
  themeId: 'club',
  titleId: 'member',
  effectId: 'none',
  unlockedIds: [],
};

/** Distinct styled profiles for NPC rivals on the leaderboard & market. */
export const RIVAL_LOADOUTS: Record<string, ProfileLoadout> = {
  mildred: {
    avatarId: 'curator',
    frameId: 'sovereign',
    themeId: 'vault',
    titleId: 'regent',
    effectId: 'spotlight',
    unlockedIds: ['sovereign', 'vault', 'regent', 'spotlight'],
  },
  quill: {
    avatarId: 'archivist',
    frameId: 'brass',
    themeId: 'observatory',
    titleId: 'patron',
    effectId: 'embers',
    unlockedIds: ['brass', 'observatory', 'patron', 'embers'],
  },
  voss: {
    avatarId: 'jeweler',
    frameId: 'crimson',
    themeId: 'velvet',
    titleId: 'magnate',
    effectId: 'glint',
    unlockedIds: ['crimson', 'velvet', 'magnate', 'glint'],
  },
  harrow: {
    avatarId: 'clerk',
    frameId: 'copper',
    themeId: 'parlor',
    titleId: 'keeper',
    effectId: 'glint',
    unlockedIds: ['copper', 'parlor', 'keeper', 'glint'],
  },
  anselm: {
    avatarId: 'dandy',
    frameId: 'brass',
    themeId: 'parlor',
    titleId: 'magnate',
    effectId: 'embers',
    unlockedIds: ['brass', 'parlor', 'magnate', 'embers'],
  },
  oyelaran: {
    avatarId: 'mystic',
    frameId: 'crimson',
    themeId: 'observatory',
    titleId: 'patron',
    effectId: 'spotlight',
    unlockedIds: ['crimson', 'observatory', 'patron', 'spotlight'],
  },
  attic: {
    avatarId: 'curator',
    frameId: 'copper',
    themeId: 'velvet',
    titleId: 'keeper',
    effectId: 'none',
    unlockedIds: ['copper', 'velvet', 'keeper'],
  },
  brisk: {
    avatarId: 'captain',
    frameId: 'walnut',
    themeId: 'parlor',
    titleId: 'appraiser',
    effectId: 'none',
    unlockedIds: ['walnut', 'parlor', 'appraiser'],
  },
  kessler: {
    avatarId: 'clerk',
    frameId: 'walnut',
    themeId: 'club',
    titleId: 'appraiser',
    effectId: 'glint',
    unlockedIds: ['walnut', 'appraiser', 'glint'],
  },
};

export function avatarById(id: AvatarId): AvatarPreset {
  return AVATAR_PRESETS.find((entry) => entry.id === id) ?? AVATAR_PRESETS[0]!;
}

export function frameById(id: FrameId): CustomOption<FrameId> {
  return PROFILE_FRAMES.find((entry) => entry.id === id) ?? PROFILE_FRAMES[0]!;
}

export function themeById(id: ThemeId): CustomOption<ThemeId> {
  return PROFILE_THEMES.find((entry) => entry.id === id) ?? PROFILE_THEMES[0]!;
}

export function titleById(id: TitleId): CustomOption<TitleId> {
  return PROFILE_TITLES.find((entry) => entry.id === id) ?? PROFILE_TITLES[0]!;
}

export function effectById(id: EffectId): CustomOption<EffectId> {
  return PROFILE_EFFECTS.find((entry) => entry.id === id) ?? PROFILE_EFFECTS[0]!;
}

export function optionKey(slot: CustomSlot, id: string): string {
  return `${slot}:${id}`;
}

export function hasUnlocked(loadout: ProfileLoadout, slot: CustomSlot, id: string): boolean {
  if (id === 'slate' || id === 'club' || id === 'member' || id === 'none') return true;
  const key = optionKey(slot, id);
  return loadout.unlockedIds.includes(key) || loadout.unlockedIds.includes(id);
}

function isAvatarId(v: unknown): v is AvatarId {
  return typeof v === 'string' && AVATAR_PRESETS.some((entry) => entry.id === v);
}

function isFrameId(v: unknown): v is FrameId {
  return typeof v === 'string' && PROFILE_FRAMES.some((entry) => entry.id === v);
}

function isThemeId(v: unknown): v is ThemeId {
  return typeof v === 'string' && PROFILE_THEMES.some((entry) => entry.id === v);
}

function isTitleId(v: unknown): v is TitleId {
  return typeof v === 'string' && PROFILE_TITLES.some((entry) => entry.id === v);
}

function isEffectId(v: unknown): v is EffectId {
  return typeof v === 'string' && PROFILE_EFFECTS.some((entry) => entry.id === v);
}

export function normalizeLoadout(raw: unknown): ProfileLoadout {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_LOADOUT;
  const rec = Object.fromEntries(Object.entries(raw));
  const unlockedRaw = rec.unlockedIds;
  const unlockedIds = Array.isArray(unlockedRaw)
    ? unlockedRaw.filter((item): item is string => typeof item === 'string')
    : [];
  const avatarId = isAvatarId(rec.avatarId) ? rec.avatarId : DEFAULT_LOADOUT.avatarId;
  const frameId = isFrameId(rec.frameId) ? rec.frameId : DEFAULT_LOADOUT.frameId;
  const themeId = isThemeId(rec.themeId) ? rec.themeId : DEFAULT_LOADOUT.themeId;
  const titleId = isTitleId(rec.titleId) ? rec.titleId : DEFAULT_LOADOUT.titleId;
  const effectId = isEffectId(rec.effectId) ? rec.effectId : DEFAULT_LOADOUT.effectId;
  const normalized: ProfileLoadout = {
    avatarId,
    frameId,
    themeId,
    titleId,
    effectId,
    unlockedIds,
  };
  return {
    avatarId,
    frameId: hasUnlocked(normalized, 'frame', frameId) ? frameId : 'slate',
    themeId: hasUnlocked(normalized, 'theme', themeId) ? themeId : 'club',
    titleId: hasUnlocked(normalized, 'title', titleId) ? titleId : 'member',
    effectId: hasUnlocked(normalized, 'effect', effectId) ? effectId : 'none',
    unlockedIds,
  };
}
