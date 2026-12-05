/**
 * The crown economy's wire contract: what the server owns and what the client
 * may ask it to do.
 *
 * The server is the only writer. Every mutation here is validated against the
 * caller's stored state, applied atomically in Redis, and answered with the
 * caller's fresh wallet, so the client never computes a balance.
 */
import type { Rarity } from './api';
import type { Item } from './items';
import type { AvatarId, CustomSlot, ProfileLoadout } from './profile';

export type MarketListing = {
  id: string;
  item: Item;
  price: number;
  sellerId: string;
  sellerName: string;
  mine: boolean;
  listedAt: number;
};

/**
 * A standing request to buy one kind of lot. The buyer publishes the most they
 * will pay; whoever holds a spare copy sells straight into it. Nothing is
 * reserved, so a demand is only a promise, not an escrow.
 */
export type WantView = {
  id: string;
  /** The lot wanted, matched against an item's `itemId`. */
  itemId: string;
  name: string;
  rarity: Rarity;
  maxPrice: number;
  buyerId: string;
  buyerName: string;
  mine: boolean;
  createdAt: number;
};

export type AuctionBid = {
  bidderId: string;
  name: string;
  amount: number;
  at: number;
};

export type AuctionView = {
  id: string;
  item: Item;
  start: number;
  reserve: number;
  bids: AuctionBid[];
  sellerId: string;
  sellerName: string;
  mine: boolean;
  closesAt: number;
};

export type TradeOfferView = {
  id: string;
  fromId: string;
  fromName: string;
  give: Item;
  want: Item;
  crowns: number;
  note: string;
};

export type WalletView = {
  crowns: number;
  items: Item[];
  /** Item uids pinned to the profile. */
  badges: string[];
  /** Everything on sale, newest first. */
  listings: MarketListing[];
  /** Every open demand, newest first. */
  wants: WantView[];
  /** Every open auction, soonest close first. */
  auctions: AuctionView[];
  /** Offers addressed to this player. */
  offers: TradeOfferView[];
  /** Last few club notices, newest first. */
  feed: string[];
};

export type EconomyResponse =
  | {
      type: 'economy';
      day: string;
      username: string | null;
      wallet: WalletView;
      profile: ProfileLoadout;
    }
  | { type: 'error'; message: string };

export type BoardRow = {
  userId: string;
  name: string;
  avatarId: AvatarId;
  value: number;
  /** 1-based. */
  rank: number;
  mine: boolean;
  /** Set for real players; absent for the club's standing rivals. */
  loadout?: ProfileLoadout | undefined;
};

export type BoardsResponse =
  | {
      type: 'boards';
      wealth: BoardRow[];
      collection: BoardRow[];
      today: BoardRow[];
    }
  | { type: 'error'; message: string };

export type ListRequest = { uid: string; price: number };
export type BuyRequest = { id: string };
export type SellNowRequest = { uid: string };
export type WantRequest = { itemId: string; price: number };
export type FulfilRequest = { id: string; uid: string };
export type ConsignRequest = { uid: string; start: number; reserve: number };
export type BidRequest = { id: string; amount: number };
export type OfferRequest = { id: string };
export type WearRequest = { uid: string };
export type CustomizeRequest = { slot: CustomSlot; id: string };

/** Limits the UI and the server both enforce. */
export const MARKET_MIN_PRICE = 1;
export const MARKET_MAX_PRICE = 999_999;
export const AUCTION_HOURS = 12;
export const ROSTRUM_BID_STEP = 5;
export const FEED_LIMIT = 14;
export const LISTINGS_LIMIT = 60;
/** How many lots the house keeps on the shelf each day. */
export const HOUSE_STOCK = 5;
/** A player may have this many open demands at once. */
export const WANTS_PER_PLAYER = 3;
/**
 * Opening bankroll. Enough to buy into the room and dress a profile, not enough
 * to clear the shelf — trading with other players is supposed to be the way up.
 */
export const START_CROWNS = 900;

/* ------------------------------------------------------------------- guards */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isItemish(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.uid === 'string' &&
    typeof value.itemId === 'string' &&
    typeof value.name === 'string'
  );
}

export function isWalletView(value: unknown): value is WalletView {
  if (!isRecord(value)) return false;
  if (typeof value.crowns !== 'number') return false;
  if (!Array.isArray(value.items) || !value.items.every(isItemish)) return false;
  if (!Array.isArray(value.badges) || !value.badges.every((b) => typeof b === 'string')) return false;
  if (!Array.isArray(value.feed) || !value.feed.every((f) => typeof f === 'string')) return false;
  if (!Array.isArray(value.listings) || !value.listings.every(isItemishListing)) return false;
  if (!Array.isArray(value.wants) || !value.wants.every(isWantish)) return false;
  if (!Array.isArray(value.auctions) || !value.auctions.every(isAuctionish)) return false;
  if (!Array.isArray(value.offers) || !value.offers.every(isOfferish)) return false;
  return true;
}

function isWantish(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.itemId === 'string' &&
    typeof value.maxPrice === 'number'
  );
}

function isItemishListing(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string' && isItemish(value.item);
}

function isAuctionish(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isItemish(value.item) &&
    Array.isArray(value.bids)
  );
}

function isOfferish(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string' && isItemish(value.give);
}

/** Narrow a refusal, so the client can show the server's own wording. */
export function isErrorResponse(value: unknown): value is { type: 'error'; message: string } {
  return isRecord(value) && value.type === 'error' && typeof value.message === 'string';
}

/** Narrow a `type: 'economy'` payload without asserting its shape. */
export function isEconomyResponse(value: unknown): value is Extract<EconomyResponse, { type: 'economy' }> {
  if (!isRecord(value) || value.type !== 'economy') return false;
  if (typeof value.day !== 'string') return false;
  if (!isWalletView(value.wallet)) return false;
  return isRecord(value.profile);
}
