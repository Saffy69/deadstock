# Deadstock — backend

A daily sealed-crate auction for Reddit, built on Devvit Web. Five crates, 100
coins, hidden rarity, a blind auction, and a persistent crown economy for
everything you keep.

This file documents the server: what it owns, how it is stored, and what a
reviewer or a future maintainer needs to know.

## Layers

| Layer | Path | Runs |
| --- | --- | --- |
| Client | `src/client` | Reddit iframe (browser globals only) |
| Server | `src/server` | Devvit serverless (Redis, Reddit API) |
| Shared | `src/shared` | Pure types and rules used by both |

The server is the only writer of game state. The client renders what the server
sends and asks for changes; it never computes a balance, a price or a result.

## Daily game

A day is a blind auction with a one-day delay. Nobody learns anything while the
book is open.

- One `DayRecord` per UTC day, written once at `deadstock:day:<day>`. It holds the
  five crates with their hidden truth (worth, rarity, curse/forgery rolls), the
  frozen ghost bidders, and the suggested split.
- Only `PublicCrate` ever crosses to the client: seal colour, weight tell,
  consignor note, rumour, live heat, suggested opening bid.
- `POST /api/lock` validates the sheet (`validateBids`) and claims the player's
  slot with `HSETNX` (atomic, no read-check-write window), then bumps heat. It
  returns `{ type: 'placed' }` and **no results** — the crates stay sealed.
- At 00:05 UTC the rollover (`dailyRollover`) settles the closed day once, over
  everyone who took part. Each player's finished sheet is written to
  `deadstock:sheet:<day>:<userId>`, wins are granted to cabinets by derived uid,
  and the profit is booked.
- The next visit reads those sheets: `/api/init` settles any recent closed day
  that a missed cron left behind (`ensureDaySettled`, idempotent), then returns
  the newest sheet of this player's within the last three days. The hall shows
  "View the results"; the crates open on that tap, as a playback of a decision
  already made.

Why the delay: settling at lock-in means the last player to arrive rewrites the
outcome for everyone who went before, and the reveal becomes a calculation
instead of a result. One settlement, after close, is the only version where
everyone's bid was in the book.

### What the day does about itself

Settlement is also the point where the game talks to Reddit, in `digest.ts`:

- **A scoreboard comment** on the hall post, posted as the app: every bidder
  ranked by net, wins and the rarity they landed, runs of 2+ days marked, and the
  best read of the room named. The post id is stored in `deadstock:daily-post` when
  the hall is created, because a scheduled job has no `context.postId`.
- **A user flair per player**, carrying their net and win count. Kept under 64
  characters and free of commas, which reddit rejects.

Both are best-effort by design. The lots are granted and the day is booked
*before* either call, and every call is wrapped: a locked thread, a subreddit with
flair disabled, or a plain API hiccup leaves a settled day alone. `finalizeDay`
reports what happened in `result.digest` so the moderator menu can print it.

`POST /internal/menu/settle-day` (`settleOutstanding`) runs the same settlement by
hand. It closes yesterday first — the normal case — and then **today**, because a
moderator testing the game has bid today and has no way to make a day pass. `/api/init`
deliberately never settles today on read (that would end the auction whenever
someone opened the app), but it does *search* today for a sheet, so a day closed by
hand can still be opened in the hall.

### Streaks

`streaks.ts` stores the days a player actually bid, not a counter — a counter
cannot tell yesterday from last Tuesday. `POST /api/lock` appends today (idempotent,
so bidding twice cannot count twice), and `/api/init` returns the current run and
the all-time best. The hall shows "Day 4 in a row" once the sheet is in, and
"Day 4 on the line" while today is still open.

## Crown economy

All of it lives in Redis and is written through `src/server/game/ledger.ts`.

```
deadstock:crowns            hash    userId -> integer balance
deadstock:name              hash    userId -> display name
deadstock:seed              hash    userId -> '1' once the starter cabinet is granted
deadstock:cab:<userId>      hash    item.uid -> item JSON
deadstock:badges:<userId>   string  JSON string[] (max 3, worn on the profile)
deadstock:feed:<userId>     string  JSON string[] (last 14 notices)
deadstock:market            hash    listingId -> listing JSON
deadstock:wants             hash    wantId -> demand JSON (buy orders)
deadstock:rostrum           hash    auctionId -> auction JSON
deadstock:offers:<userId>   hash    offerId -> offer JSON
deadstock:board:wealth      zset    userId -> crowns
deadstock:board:collection  zset    userId -> cabinet resale total
deadstock:board:today:<day> zset    userId -> profit booked today
deadstock:house:shelf:<day> string  '1' once the house has put its shelf out
deadstock:profile:<userId>  string  JSON ProfileLoadout
deadstock:day:<day>         string  JSON DayRecord
deadstock:final:<day>       string  '1' once the day has been settled
deadstock:sheet:<day>:<id>  string  JSON Sheet — that player's finished day
deadstock:streak:<id>       string  JSON { days: string[] } — every day bid on
deadstock:daily-post        string  JSON { id, day, subreddit } — the hall post
```

### Atomicity

Every mutation that moves value runs a `WATCH` / `MULTI` / `EXEC` block over the
exact keys it touches (`src/server/game/market.ts`). A balance check and the
matching debit commit together or not at all; `exec()` returning `null` means a
watched key moved, and the block is retried. A failed purchase cannot debit the
buyer, and a double-clicked auction cannot be paid for twice.

Items are minted from `src/shared/items.ts`, a pure function of (lot, salt), so
the server and the client derive identical item JSON without shipping the rules
twice. Wins use a derived uid (`w-<day>-<index>-<userId>`), so a retried grant
is a no-op.

### Endpoints

All economy responses return the caller's full wallet, so the client applies one
shape and never reconciles a partial update.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/init` | crates, heat, locked state, result, wallet, profile |
| POST | `/api/lock` | lock today's sheet, settle provisionally |
| POST | `/api/profile` | re-equip an already-owned loadout |
| GET | `/api/economy` | wallet snapshot (also seeds a new player) |
| POST | `/api/economy/list` | put a cabinet lot on the market |
| POST | `/api/economy/buy` | buy a listing |
| POST | `/api/economy/cancel` | withdraw your listing |
| POST | `/api/economy/want` | post a demand: a lot and a ceiling price |
| POST | `/api/economy/unwant` | withdraw your demand |
| POST | `/api/economy/fulfil` | sell a lot into somebody's demand |
| POST | `/api/economy/sell` | sell to the house at 86% of estimate |
| POST | `/api/economy/consign` | send a lot to the rostrum |
| POST | `/api/economy/settle` | seller closes their own lot early |
| POST | `/api/economy/bid` | bid on a rostrum lot |
| POST | `/api/economy/offer` | offer a trade |
| POST | `/api/economy/accept` | take a trade (swaps both lots + crowns) |
| POST | `/api/economy/decline` | decline a trade |
| POST | `/api/economy/wear` | pin up to 3 badges |
| POST | `/api/economy/customize` | buy and equip a frame/theme/title/effect |
| GET | `/api/economy/boards` | wealth, cabinets, today |

### Trust boundaries

- `context.userId` identifies the caller; nothing in a request body may name a
  different acting user.
- Bid, price and crown amounts are validated server-side against stored state.
- `POST /api/profile` filters `unlockedIds` down to what the server already sold
  the player, so a crafted body cannot unlock the catalogue.
- Auction winners are charged at settlement; if the balance no longer covers the
  bid the lot returns to the seller rather than going negative.

## Scheduled jobs

Declared in `devvit.json`, implemented in `src/server/game/tick.ts`.

| Task | Cron | Does |
| --- | --- | --- |
| `marketTick` | `*/15 * * * *` | close due auctions, expire 14-day listings and 10-day demands, restock the house shelf |
| `dailyRollover` | `5 0 * * *` | finalise yesterday, warm today, then a full market tick |

Both are idempotent: they can be retried or re-run by hand from the moderator
menu ("Close finished auctions") without moving a lot twice.

## Resetting today's hall

A day is generated once and then frozen, so a code change to the hall has no
effect until midnight. There are two ways to force it, and both share
`src/server/game/reset.ts`:

**From the terminal** — bump the hall's build tag and deploy. The app compares
the tag it shipped with the tag stored in `deadstock:hall:tag` on the next
request and rebuilds the day when they differ:

```
npm run reset:hall                            # bump src/server/game/hall-tag.ts
npm run reset:hall -- --deploy                # bump, upload and install
npm run reset:hall -- --deploy --sub=SubName  # ship to another subreddit
```

With `npm run dev` (playtest) running, saving the file is enough: the session
reloads and the next refresh of the post shows the new hall. A warm instance
re-checks the tag at most once a minute, so a deploy lands within a minute at
worst and immediately on a cold start.

**From the subreddit** — the moderator menu item **"Rebuild today's hall"**.
Same reset, no deploy.

What a reset clears: today's crates, bids, heat and the settled marker. What it
never touches: a day that has already settled (a result a player has seen is not
rewritten), any earlier day (midnight's finalize still needs those bids), and
cabinets, crowns or market state.

## Local development

Redis, the scheduler and the Reddit API only exist on-platform.

```sh
npm run login          # once
npm run dev            # devvit playtest: real Redis, real scheduler, real user
```

Without a Reddit login the UI can still be judged: `bash tools/preview.sh`
builds, mocks `/api/init` and `/api/lock` from the real engine, and serves
`dist/client` at `http://localhost:8123/preview.html?screen=bid`. The preview
runs the client's local economy fallback because there is no wallet in the mock
payload — production always runs server-backed.

## Gates

```sh
npm run test:types     # tsc --build
npm run lint           # eslint
npm run test:unit      # node --test over src/**/*.test.ts
npm run build          # vite build
```

`src/server/game/market.test.ts` runs the whole economy against an in-memory
Redis (`fakeRedis.ts`) with real WATCH/MULTI/EXEC semantics: purchases, trades,
auctions, settlement, double-spend attempts and the midnight reconciliation.

## Submitting

1. `npm run login` (if the token expired).
2. `npm run deploy` — types, lint, unit tests, build, `devvit upload`, then
   `devvit install` to the subreddit in `devvit.json` (`dev.subreddit`), or to
   the name given: `npm run deploy -- TheDeadstock`. The install step is not
   optional: `devvit upload` only files a version in the app directory and
   leaves the subreddit on whatever build it already had.
3. Playtest in a private subreddit: install, create a post from the moderator
   menu, confirm the wallet seeds and a lock grants a lot at rollover.
4. `npm run launch` — uploads and publishes.

The app icon, listing copy and privacy policy are set in the developer portal,
not in `devvit.json`. No external HTTP is used (`permissions.http.enable` is
`false`), so no domain allowlist is required.
