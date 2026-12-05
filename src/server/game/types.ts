export type Rarity = 'common' | 'rare' | 'legendary' | 'mythic';

export type SealColor = 'bone' | 'oxblood' | 'gold' | 'obsidian';

export type WeightTell = 'light' | 'rattling' | 'heavy';

export type Stamp = 'AUTHENTIC' | 'CURSED' | 'FORGERY';

/** Editions per rarity. The top N bids win; each pays its own bid. */
export const EDITIONS: Record<Rarity, number> = {
  common: 10,
  rare: 3,
  legendary: 1,
  mythic: 1,
};

/** Base worth band per rarity. Tuned so EV sits at or just under the 40 cap. */
export const BANDS: Record<Rarity, [number, number]> = {
  common: [6, 24],
  rare: [26, 46],
  legendary: [48, 58],
  mythic: [72, 84],
};

export type CrateTruth = {
  itemId: string;
  name: string;
  rarity: Rarity;
  /** Printed worth before curse/forgery is applied. */
  worth: number;
  stamp: Stamp;
  /** What the winner actually receives. */
  realizedValue: number;
  editions: number;
  consignorId: string;
  tags: string[];
  provenance: string;
};

export type CratePublic = {
  index: number;
  seal: SealColor;
  weight: WeightTell;
  consignorId: string;
  /** One line, sometimes a shill lie. */
  rumor: string;
};

export type Crate = {
  index: number;
  truth: CrateTruth;
  public: CratePublic;
};

export type Entry = {
  userId: string;
  /** One bid per crate index; 0 means passed. */
  bids: number[];
  /** Lock-in timestamp; earlier wins cutoff ties. */
  lockedAt: number;
};

export type CrateResult = {
  index: number;
  won: boolean;
  paid: number;
  realizedValue: number;
  profit: number;
  truth: CrateTruth;
  /** Bid that held the last winning slot (the cutoff). 0 when uncontested. */
  cutoff: number;
};

export type Settlement = {
  userId: string;
  results: CrateResult[];
  profit: number;
  /** 0-100. Rank correlation between bids and realized values. */
  collectorsEye: number;
  totalBid: number;
};
