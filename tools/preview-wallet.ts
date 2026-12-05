/**
 * DEV ONLY — the preview harness's wallet.
 *
 * This used to live in `src/client/lib/economy.ts`, which meant it shipped: any
 * player whose wallet failed to load got a furnished cabinet belonging to
 * nobody. It is now a build-time fixture that `tools/mock.ts` writes into
 * `mock.json`, so the preview still shows a full market while the app itself has
 * no invented state at all.
 *
 * Nothing here may be imported from src/.
 */
import type { WalletView, MarketListing, WantView, AuctionView, TradeOfferView } from '../src/shared/economy';
import { makeItem, type Item } from '../src/shared/items';
import { GENZ_LOTS, MEME_LOTS, SIGNATURE_LOTS, type LotSeed } from '../src/shared/lots';
import type { Rarity, Stamp } from '../src/shared/api';

/** Stand-in collectors. They exist only in the preview JSON. */
const PREVIEW_COLLECTORS = [
  { id: 'mildred', name: 'mildred_b' },
  { id: 'quill', name: 'quill_and_ink' },
  { id: 'voss', name: 'dr_voss' },
  { id: 'harrow', name: 'harrow_house' },
  { id: 'anselm', name: 'anselm_trust' },
  { id: 'oyelaran', name: 'b_oyelaran' },
  { id: 'attic', name: 'the_attic_fund' },
  { id: 'brisk', name: 'captain_brisk' },
  { id: 'kessler', name: 'kessler_lots' },
];

function rng(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function lotById(id: string): LotSeed | undefined {
  return [...SIGNATURE_LOTS, ...MEME_LOTS, ...GENZ_LOTS].find((lot) => lot.id === id);
}

function seedItem(id: string, salt: number, stamp: Stamp = 'AUTHENTIC'): Item {
  const lot = lotById(id) ?? MEME_LOTS[0];
  if (!lot) throw new Error('no lot seed');
  return makeItem(lot, { salt, stamp });
}

/** A furnished club, so the preview has something to look at. */
export function previewWallet(day: string): WalletView {
  const rand = rng(20261203);
  const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)] ?? list[0]!;

  const items: Item[] = [
    seedItem('genz-matcha', 3),
    seedItem('genz-ringlight', 7),
    seedItem('meme-this-is-fine', 11),
    seedItem('backwards-clock', 5),
    seedItem('genz-touch-grass', 9),
    seedItem('meme-deleted-comment', 13),
    seedItem('bridge-ohio', 2),
    seedItem('thirteen-hour-watch', 4),
  ];

  const pool = [
    ...GENZ_LOTS,
    ...MEME_LOTS.filter((lot) => lot.id !== 'meme-viral-video'),
    ...SIGNATURE_LOTS,
  ];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = pool[i];
    const b = pool[j];
    if (a && b) {
      pool[i] = b;
      pool[j] = a;
    }
  }

  const listings: MarketListing[] = Array.from({ length: 9 }, (_, index) => {
    const collector = PREVIEW_COLLECTORS[(index + 1) % PREVIEW_COLLECTORS.length] ?? PREVIEW_COLLECTORS[0]!;
    const lot = pool[index] ?? pick(pool);
    const item = makeItem(lot, { salt: 100 + index, stamp: rand() < 0.14 ? 'FORGERY' : 'AUTHENTIC' });
    return {
      id: `preview-listing-${index}`,
      item,
      price: Math.max(12, Math.round(item.resale * (0.94 + rand() * 0.26))),
      sellerId: collector.id,
      sellerName: collector.name,
      mine: false,
      listedAt: Date.now() - Math.floor(rand() * 3600_000),
    };
  });

  const wants: WantView[] = [
    {
      id: 'preview-want-1',
      itemId: items[1]?.itemId ?? 'genz-matcha',
      name: items[1]?.name ?? 'An Iced Matcha Latte, Half-Sipped',
      rarity: items[1]?.rarity ?? 'common',
      maxPrice: 90,
      buyerId: 'quill',
      buyerName: 'quill_and_ink',
      mine: false,
      createdAt: Date.now() - 1_200_000,
    },
  ];

  const auctions: AuctionView[] = ['meme-doge-glass', 'backwards-clock', 'meme-group-chat'].map(
    (id, index) => {
      const lot = lotById(id) ?? pool[0]!;
      const item = makeItem(lot, { salt: 300 + index });
      const first = PREVIEW_COLLECTORS[index % PREVIEW_COLLECTORS.length]!;
      const second = PREVIEW_COLLECTORS[(index + 4) % PREVIEW_COLLECTORS.length]!;
      const start = Math.round(item.resale * 0.62);
      return {
        id: `preview-auction-${index}`,
        item,
        start,
        reserve: Math.round(item.resale * 0.78),
        bids: [
          { bidderId: first.id, name: first.name, amount: start + 24 + index * 12, at: Date.now() - 5400_000 },
          { bidderId: second.id, name: second.name, amount: start + 56 + index * 12, at: Date.now() - 2400_000 },
        ],
        sellerId: 'attic',
        sellerName: 'the_attic_fund',
        mine: false,
        closesAt: Date.now() + 6 * 3600_000,
      };
    }
  );

  // One lot of the player's own, so the "Mine" tab can be looked at without
  // consigning for real (the preview stubs every POST).
  const mineLot = lotById('meme-notes-apology') ?? pool[1] ?? pool[0]!;
  const mineItem = makeItem(mineLot, { salt: 777 });
  const mineAuction: AuctionView = {
    id: 'preview-auction-mine',
    item: mineItem,
    start: 10,
    reserve: 13,
    bids: [
      {
        bidderId: 'mildred',
        name: 'mildred_b',
        amount: 18,
        at: Date.now() - 900_000,
      },
    ],
    sellerId: 'you',
    sellerName: 'You',
    mine: true,
    closesAt: Date.now() + 5 * 3600_000,
  };
  auctions.push(mineAuction);

  const offers: TradeOfferView[] = [
    {
      id: 'preview-offer-1',
      fromId: 'quill',
      fromName: 'quill_and_ink',
      give: seedItem('meme-reply-guy', 41),
      want: items[3] ?? items[0]!,
      crowns: 120,
      note: 'Straight swap. I will add marks for the trouble.',
    },
    {
      id: 'preview-offer-2',
      fromId: 'mildred',
      fromName: 'mildred_b',
      give: seedItem('meme-brunch', 43),
      want: items[4] ?? items[0]!,
      crowns: 0,
      note: 'You have two of that sort. I have none.',
    },
  ];

  void day;
  return {
    crowns: 5400,
    items,
    badges: [items[6]?.uid ?? items[0]!.uid],
    listings,
    wants,
    auctions,
    offers,
    feed: ['The club opens for the day.'],
  };
}
