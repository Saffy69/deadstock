import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  isEconomyResponse,
  isErrorResponse,
  type BoardRow,
  type WalletView,
} from '../../shared/economy';
import type { Rarity, Stamp } from '../../shared/api';
import { GENZ_LOTS, MEME_LOTS, SIGNATURE_LOTS, type LotSeed } from '../../shared/lots';
import {
  DEFAULT_LOADOUT,
  normalizeLoadout,
  type AvatarId,
  type CustomSlot,
  type EffectId,
  type FrameId,
  type ProfileLoadout,
  type ThemeId,
  type TitleId,
} from '../../shared/profile';

/** Persistent currency. Separate from the daily 100 coins. */
export type Item = {
  uid: string;
  itemId: string;
  name: string;
  rarity: Rarity;
  stamp: Stamp;
  /** What the lot was worth when it was won. */
  worth: number;
  /** Approximate resale right now. */
  resale: number;
  provenance: string;
  tags: string[];
  edition: number;
  editions: number;
  acquired: string;
};

export type Listing = {
  id: string;
  item: Item;
  price: number;
  sellerId: string;
  sellerName: string;
  mine: boolean;
  listedAt: number;
};

/** A standing request to buy one kind of lot, at a price the buyer names. */
export type Want = {
  id: string;
  itemId: string;
  name: string;
  rarity: Rarity;
  maxPrice: number;
  buyerName: string;
  mine: boolean;
  createdAt: number;
};

export type Bid = {
  rivalId: string;
  name: string;
  amount: number;
  at: number;
};

export type Auction = {
  id: string;
  item: Item;
  start: number;
  reserve: number;
  bids: Bid[];
  sellerId: string;
  sellerName: string;
  mine: boolean;
  closesAt: number;
};

export type TradeOffer = {
  id: string;
  fromId: string;
  fromName: string;
  fromColor: string;
  give: Item;
  want: Item;
  crowns: number;
  note: string;
};

export type EconomyState = {
  crowns: number;
  items: Item[];
  listings: Listing[];
  wants: Want[];
  auctions: Auction[];
  offers: TradeOffer[];
  badges: string[];
  feed: string[];
  day: string;
  profile: ProfileLoadout;
};

export type Economy = {
  state: EconomyState;
  /** Server boards. Null when running the local preview economy. */
  boards: BoardsState | null;
  refreshBoards: () => void;
  /** Re-read the wallet from the server — another collector may have bought your lot. */
  refreshWallet: () => void;
  /** Resolves to the server's complaint, or null when it went through. */
  buy: (listingId: string) => Promise<string | null>;
  list: (uid: string, price: number) => Promise<string | null>;
  cancel: (listingId: string) => Promise<string | null>;
  sellNow: (uid: string) => Promise<string | null>;
  /** Post a demand: "I will pay up to this much for one of these". */
  want: (itemId: string, price: number) => Promise<string | null>;
  unwant: (id: string) => Promise<string | null>;
  /** Sell one of your lots into somebody's demand. */
  fulfil: (id: string, uid: string) => Promise<string | null>;
  auction: (uid: string, start: number, reserve: number) => void;
  bid: (auctionId: string, amount: number) => void;
  settle: (auctionId: string) => void;
  accept: (offerId: string) => void;
  decline: (offerId: string) => void;
  wear: (uid: string) => void;
  grant: () => void;
  setAvatar: (avatarId: AvatarId) => void;
  buyOrEquip: (slot: CustomSlot, id: string) => boolean;
};

export const RARITY_COLOR: Record<Rarity, string> = {
  common: '#6B4630',
  rare: '#B8733A',
  legendary: '#C99A3E',
  mythic: '#1A120D',
};

export const RARITY_WORD: Record<Rarity, string> = {
  common: 'Common',
  rare: 'Rare',
  legendary: 'Legendary',
  mythic: 'Mythic',
};

const STAMP_FACTOR: Record<Stamp, number> = {
  AUTHENTIC: 1,
  CURSED: 0.72,
  FORGERY: 0.34,
};

const RARITY_BUZZ: Record<Rarity, number> = {
  common: 1.06,
  rare: 1.4,
  legendary: 1.75,
  mythic: 2.2,
};

const EDITIONS: Record<Rarity, number> = {
  common: 40,
  rare: 14,
  legendary: 5,
  mythic: 2,
};

export function crowns(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('en-US');
}

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A stable worth inside the lot's band, so the same seed always reads the same. */
function worthFor(lot: LotSeed, salt: number): number {
  const [lo, hi] = lot.band;
  const t = ((hash(`${lot.id}:${salt}`) % 1000) / 1000) ** 0.8;
  return Math.round(lo + (hi - lo) * t);
}

function resaleFor(worth: number, rarity: Rarity, stamp: Stamp, salt: number): number {
  const jitter = 0.92 + ((hash(`sale:${worth}:${salt}`) % 100) / 100) * 0.2;
  return Math.max(1, Math.round(estimateResale(worth, rarity, stamp) * jitter));
}

/** Club estimate for a lot, before the per-item jitter. */
export function estimateResale(worth: number, rarity: Rarity, stamp: Stamp): number {
  return Math.max(1, Math.round(worth * RARITY_BUZZ[rarity] * STAMP_FACTOR[stamp]));
}

export function editionsFor(rarity: Rarity): number {
  return EDITIONS[rarity];
}

let counter = 0;

export function makeItem(
  lot: LotSeed,
  options: { salt?: number; stamp?: Stamp; acquired?: string; worth?: number } = {}
): Item {
  const salt = options.salt ?? ++counter;
  const stamp = options.stamp ?? 'AUTHENTIC';
  const worth = options.worth ?? worthFor(lot, salt);
  const editions = EDITIONS[lot.rarity];
  return {
    uid: `${lot.id}-${salt.toString(36)}-${(hash(`${lot.id}${salt}${counter}`) % 46656).toString(36)}`,
    itemId: lot.id,
    name: lot.name,
    rarity: lot.rarity,
    stamp,
    worth,
    resale: resaleFor(worth, lot.rarity, stamp, salt),
    provenance: lot.provenance,
    tags: lot.tags,
    edition: 1 + (hash(`${lot.id}:ed:${salt}`) % editions),
    editions,
    acquired: options.acquired ?? new Date().toISOString().slice(0, 10),
  };
}

/** Every lot that can appear in the room, cheapest rarity first. */
export function catalogLots(): LotSeed[] {
  return [...SIGNATURE_LOTS, ...MEME_LOTS, ...GENZ_LOTS];
}










function syncProfile(profile: ProfileLoadout): void {
  void fetch('/api/profile', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(profile),
  }).catch(() => undefined);
}




const Context = createContext<Economy | null>(null);



/**
 * Server wallet -> the shape the screens already consume. In production the
 * server owns every number here; the local reducer below only runs in preview.
 */
function walletToState(
  wallet: WalletView,
  day: string,
  profile: ProfileLoadout
): EconomyState {
  return {
    crowns: wallet.crowns,
    items: wallet.items,
    badges: wallet.badges,
    feed: wallet.feed,
    listings: wallet.listings.map((listing) => ({
      ...listing,
      sellerId: listing.mine ? 'you' : listing.sellerId,
      sellerName: listing.mine ? 'You' : listing.sellerName,
    })),
    auctions: wallet.auctions.map((auction) => ({
      id: auction.id,
      item: auction.item,
      start: auction.start,
      reserve: auction.reserve,
      bids: auction.bids.map((bid) => ({
        rivalId: bid.bidderId,
        name: bid.name,
        amount: bid.amount,
        at: bid.at,
      })),
      sellerId: auction.mine ? 'you' : auction.sellerId,
      sellerName: auction.mine ? 'You' : auction.sellerName,
      mine: auction.mine,
      closesAt: auction.closesAt,
    })),
    wants: wallet.wants.map((want) => ({
      id: want.id,
      itemId: want.itemId,
      name: want.name,
      rarity: want.rarity,
      maxPrice: want.maxPrice,
      buyerName: want.mine ? 'You' : want.buyerName,
      mine: want.mine,
      createdAt: want.createdAt,
    })),
    offers: wallet.offers.map((offer) => ({ ...offer, fromColor: '#C99A3E' })),
    day,
    profile,
  };
}

/**
 * The club before the wallet arrives — or when it never does.
 *
 * Empty on purpose. It used to be a furnished cabinet of eight lots and nine
 * listings belonging to invented collectors, which is what players saw whenever
 * the wallet failed to load.
 */
function emptyState(day: string, profile: ProfileLoadout): EconomyState {
  return { crowns: 0, items: [], listings: [], wants: [], auctions: [], offers: [], badges: [], feed: [], day, profile };
}

/** Distinct, stable colours for collectors with no customisation of their own. */
const BOARD_COLORS = ['#E0645C', '#4FA58F', '#B8733A', '#8FA9C9', '#C99A3E', '#9C7BD0', '#D98A9B'];

function boardColor(userId: string): string {
  return BOARD_COLORS[hash(userId) % BOARD_COLORS.length] ?? BOARD_COLORS[0]!;
}

/** A server board row in the shape the screens already render. */
function boardRowToLeaderRow(row: BoardRow): LeaderRow {
  return {
    id: row.userId,
    rank: row.rank,
    name: row.name,
    color: boardColor(row.userId),
    value: row.value,
    mine: row.mine,
    avatarId: row.loadout ? row.loadout.avatarId : row.avatarId,
    frameId: row.loadout ? row.loadout.frameId : 'slate',
    themeId: row.loadout ? row.loadout.themeId : 'club',
    titleId: row.loadout ? row.loadout.titleId : 'member',
    effectId: row.loadout ? row.loadout.effectId : 'none',
  };
}

/**
 * Narrow a /api/economy/boards payload. Rows are checked field by field; an
 * unfamiliar shape is rejected rather than rendered.
 */
function isBoardRow(value: unknown): value is BoardRow {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const row: Record<string, unknown> = Object.fromEntries(Object.entries(value));
  return (
    typeof row.userId === 'string' &&
    typeof row.name === 'string' &&
    typeof row.value === 'number' &&
    typeof row.rank === 'number' &&
    typeof row.mine === 'boolean'
  );
}

function readBoards(payload: unknown): BoardsState | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const body: Record<string, unknown> = Object.fromEntries(Object.entries(payload));
  if (body.type !== 'boards') return null;
  const { wealth, collection, today } = body;
  if (!Array.isArray(wealth) || !Array.isArray(collection) || !Array.isArray(today)) return null;
  if (!wealth.every(isBoardRow)) return null;
  if (!collection.every(isBoardRow)) return null;
  if (!today.every(isBoardRow)) return null;
  return {
    wealth: wealth.map(boardRowToLeaderRow),
    cabinets: collection.map(boardRowToLeaderRow),
    today: today.map(boardRowToLeaderRow),
  };
}

/**
 * The wallet, as the server last described it.
 *
 * There is deliberately no local economy: no seed, no browser copy, no rival
 * simulation. Whatever the server sent is all there is, so a wallet that failed
 * to load shows an empty club rather than a furnished one belonging to nobody.
 */
export function EconomyProvider({
  children,
  day,
  initialProfile,
  initialWallet,
}: {
  children: ReactNode;
  day: string;
  initialProfile?: ProfileLoadout | undefined;
  /** The server's wallet. Absent means it has not arrived yet. */
  initialWallet?: WalletView | undefined;
}) {
  const [state, setState] = useState<EconomyState>(() =>
    initialWallet
      ? walletToState(initialWallet, day, normalizeLoadout(initialProfile ?? DEFAULT_LOADOUT))
      : emptyState(day, normalizeLoadout(initialProfile ?? DEFAULT_LOADOUT))
  );

  const [boards, setBoards] = useState<BoardsState | null>(null);

  const loadBoards = useCallback(() => {
    void fetch('/api/economy/boards')
      .then((res) => res.json())
      .then((payload: unknown) => setBoards(readBoards(payload)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    loadBoards();
  }, [loadBoards]);

  const applyServer = useCallback(
    (json: unknown) => {
      if (!isEconomyResponse(json)) return;
      setState((prev) => walletToState(json.wallet, prev.day, normalizeLoadout(json.profile)));
      // Crowns and cabinets just moved, so the club's boards are stale.
      loadBoards();
    },
    [loadBoards]
  );

  /**
   * Post one market action. Resolves to a message worth showing the player, or
   * null when the server accepted it — a refusal must never look like success.
   */
  const send = useCallback(
    async (path: string, payload: Record<string, unknown> = {}): Promise<string | null> => {
      try {
        const res = await fetch(`/api/economy/${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json: unknown = await res.json();
        if (isErrorResponse(json)) return json.message;
        applyServer(json);
        return null;
      } catch {
        return 'The ledger did not answer. Try that again.';
      }
    },
    [applyServer]
  );

  const refresh = useCallback(() => {
    void fetch('/api/economy')
      .then((res) => res.json())
      .then(applyServer)
      .catch(() => undefined);
  }, [applyServer]);

  const value = useMemo<Economy>(() => {
    return {
      state,
      boards,
      refreshBoards: loadBoards,
      refreshWallet: refresh,
      buy: (listingId) => send('buy', { id: listingId }),
      list: (uid, price) => send('list', { uid, price }),
      cancel: (listingId) => send('cancel', { id: listingId }),
      sellNow: (uid) => send('sell', { uid }),
      want: (itemId, price) => send('want', { itemId, price }),
      unwant: (id) => send('unwant', { id }),
      fulfil: (id, uid) => send('fulfil', { id, uid }),
      auction: (uid, start, reserve) => {
        void send('consign', { uid, start, reserve });
      },
      bid: (auctionId, amount) => {
        void send('bid', { id: auctionId, amount });
      },
      settle: (auctionId) => {
        void send('tick', { id: auctionId });
      },
      accept: (offerId) => {
        void send('accept', { id: offerId });
      },
      decline: (offerId) => {
        void send('decline', { id: offerId });
      },
      wear: (uid) => {
        void send('wear', { uid });
      },
      grant: () => {
        // Production grants inside the lock response; just pick the wallet up.
        refresh();
      },
      setAvatar: (avatarId) => {
        const nextProfile: ProfileLoadout = { ...state.profile, avatarId };
        setState((prev) => ({ ...prev, profile: nextProfile }));
        syncProfile(nextProfile);
      },
      buyOrEquip: (slot, id) => {
        void send('customize', { slot, id });
        return true;
      },
    };
  }, [state, send, refresh, boards, loadBoards]);

  return createElement(Context.Provider, { value }, children);
}

export function useEconomy(): Economy {
  const value = useContext(Context);
  if (!value) throw new Error('useEconomy must be used inside EconomyProvider');
  return value;
}

export function collectionValue(items: Item[]): number {
  return items.reduce((sum, item) => sum + item.resale, 0);
}

export function bestItem(items: Item[]): Item | null {
  return items.reduce<Item | null>(
    (best, item) => (best === null || item.resale > best.resale ? item : best),
    null
  );
}

export type LeaderRow = {
  id: string;
  rank: number;
  name: string;
  color: string;
  value: number;
  mine: boolean;
  avatarId: AvatarId;
  frameId: FrameId;
  themeId: ThemeId;
  titleId: TitleId;
  effectId: EffectId;
};

/** The club's live boards, straight from the server. Null in local preview. */
export type BoardsState = {
  wealth: LeaderRow[];
  cabinets: LeaderRow[];
  today: LeaderRow[];
};

export type CollectorProfile = {
  id: string;
  name: string;
  color: string;
  mine: boolean;
  rank: number;
  total: number;
  wealth: number;
  cabinetValue: number;
  lotCount: number;
  loadout: ProfileLoadout;
  worn: Item[];
  finest: Item | null;
};

export function collectorProfileFor(
  id: string,
  displayName: string,
  state: EconomyState,
  rank: number,
  total: number,
  /** The row this collector came from: the only public facts about them. */
  value = 0,
  loadout?: ProfileLoadout | undefined
): CollectorProfile {
  if (id === 'you') {
    const cab = collectionValue(state.items);
    const worn = state.badges
      .map((uid) => state.items.find((entry) => entry.uid === uid))
      .filter((entry): entry is Item => Boolean(entry));
    return {
      id: 'you',
      name: displayName,
      color: '#E0645C',
      mine: true,
      rank,
      total,
      wealth: state.crowns + cab,
      cabinetValue: cab,
      lotCount: state.items.length,
      loadout: state.profile,
      worn,
      finest: bestItem(state.items),
    };
  }

  // Another player. Only what the board actually published is known: name, rank,
  // value and their chosen loadout. Their cabinet is private, so no lots are
  // invented for them.
  return {
    id,
    name: displayName,
    color: '#4FA58F',
    mine: false,
    rank,
    total,
    wealth: value,
    cabinetValue: value,
    lotCount: 0,
    loadout: loadout ?? DEFAULT_LOADOUT,
    worn: [],
    finest: null,
  };
}

/**
 * The player's own row, for the local preview and as a last-resort fallback.
 *
 * This deliberately contains nobody else. The club's other collectors are only
 * real when the server sends them, and inventing rivals here is what used to put
 * fictitious names on the boards.
 */
export function wealthBoard(state: EconomyState, selfName = 'You'): LeaderRow[] {
  const { avatarId, frameId, themeId, titleId, effectId } = state.profile;
  return [
    {
      id: 'you',
      rank: 1,
      name: selfName,
      color: '#E0645C',
      value: state.crowns + collectionValue(state.items),
      mine: true,
      avatarId,
      frameId,
      themeId,
      titleId,
      effectId,
    },
  ];
}

export function collectionBoard(state: EconomyState, selfName = 'You'): LeaderRow[] {
  const { avatarId, frameId, themeId, titleId, effectId } = state.profile;
  return [
    {
      id: 'you',
      rank: 1,
      name: selfName,
      color: '#E0645C',
      value: collectionValue(state.items),
      mine: true,
      avatarId,
      frameId,
      themeId,
      titleId,
      effectId,
    },
  ];
}

export function itemTone(item: Item): string {
  return RARITY_COLOR[item.rarity];
}
