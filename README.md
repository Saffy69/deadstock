# Deadstock

A daily sealed-crate auction for Reddit.

*Deadstock* is the trade word for stock nobody wants — the boxes that sat in the
back of the shop for a decade, the contents described as "misc". Five of them are
consigned to the club every day. You have 100 coins, everyone else is bidding
blind, and nobody knows what is inside. The highest bidders win the lot. Then the
wax comes off.

Built with [Devvit Web](https://developers.reddit.com/) — an interactive post that
runs inside Reddit, on a serverless Node runtime with Devvit Redis.

---

## How to play

1. **Enter the hall.** Five crates stand in it. Each shows a wax seal colour, a
   weight tell ("feels light", "rattles", "heavy"), a consignor note, and how many
   rivals have already bid on it.
2. **Place your bids.** 100 coins to split across the crates, 40 per crate. Bid
   high on the crate you believe, or spread thin across all five.
3. **Lock in.** Slide to confirm. Your sheet is sealed — you cannot change it,
   and nothing is revealed yet. Everyone else has until midnight to bid.
4. **Come back tomorrow.** The hall says the day has settled, and how long your
   run is. Tap **View the results** and the crates open: the wax breaks, the card
   rises, and you see what you actually bought.
5. **Live with it.** Wins land in your cabinet and stay there.

The result is one clear card: what you paid, what it was worth, your net for the
day, and how good your read of the room was. Bidding blind and waiting a night is
the game — the tells are your only evidence, and everyone reads them differently.

### The tells are honest, but incomplete

A gold seal really does suggest something better than bone. A heavy crate really
does weigh more. But consignors lie about provenance, some lots are cursed, and
some are outright forgeries — the stamp on the card tells you which, after the
fact. Reading the tells well is the skill. Trusting them completely is the trap.

### After the auction

- **Collection** — everything you own, filterable by rarity, worth, and stamp.
- **Market** — buy other members' lots, or list your own. The house will always
  buy at a discount if you want out immediately.
- **Rostrum** — send a lot to auction. The highest bid above your reserve takes it
  when the clock runs out.
- **Trades** — other members offer lot-for-lot, sometimes with crowns attached.
- **Boards** — wealth, cabinet value and today's profit, across the club.
- **You** — your profile: one of eight free avatars, plus frames, titles and card
  effects you can buy with crowns.

---

## Why it is a daily game

- **One shared hall per day.** Everybody bids on the same five crates, so results
  are comparable and worth arguing about in the comments.
- **The club argues about it.** When the day settles, the app posts a scoreboard
  to the thread — every bidder ranked by net, the mythic pulls marked, the best
  read of the room named. Right after that, every player's flair is set to their
  result, so the subreddit carries yesterday around with it.
- **A run to keep.** Bidding on consecutive days builds a streak. The hall counts
  it ("day 4 in a row"), shows the best run you have ever managed, and remembers
  it across a missed day by starting over — nothing is lost but the number.
- **A fresh set every midnight UTC.** New crates, new seals, new lies. The old
  day's lots are finalised at 00:05 UTC and stay in your cabinet forever.
- **A persistent collection.** Crowns and lots carry over, so a bad day is a
  setback rather than a reset. Every lot you keep can be traded, sold, or
  auctioned on to somebody else.
- **Bite-sized.** A full round takes under a minute.

---

## Architecture

| Layer | Path | Runs on |
| --- | --- | --- |
| Client | `src/client` | Reddit iframe — React 19, Vite |
| Server | `src/server` | Devvit serverless — Hono |
| Shared | `src/shared` | Types and pure game rules |

The server is the only writer of game state. Redis, the scheduler and the Reddit
API only exist on-platform, so the client never computes a balance, a price or a
result — it renders what the server sends and asks for changes.

- **Daily game:** one `DayRecord` per UTC day holds the five crates with their
  hidden truth (worth, rarity, curse/forgery roll) plus frozen ghost bidders. Only
  the public tells ever reach the client.
- **One settlement, after close:** `POST /api/lock` only records the sheet. At
  00:05 UTC the day is settled once over every entrant, each player's finished
  sheet is stored, and wins are granted. The next visit plays that stored sheet
  back. Settling at lock-in would let the last arrival rewrite a result somebody
  had already been shown — and would make the reveal a calculation instead of a
  result.
- **Economy:** crowns, cabinet, market, rostrum, trades, badges and boards live in
  Redis. Every mutation that moves value runs `WATCH`/`MULTI`/`EXEC` over the keys
  it touches, so a balance check and its debit commit together or not at all.
- **Scheduled work:** close due auctions, expire stale listings and restock house
  lots every 15 minutes; finalise yesterday and warm today at 00:05 UTC.

Full detail: [`docs/BACKEND.md`](docs/BACKEND.md).

---

## Running it

```sh
npm install
npm run login          # once, links the CLI to your Reddit account
npm run dev            # devvit playtest: real Redis, real scheduler
```

`npm run dev` installs the app to your private test subreddit and streams logs.
Once installed, use the subreddit's moderator menu:

- **Create today's hall post** — posts a fresh Deadstock hall.
- **Close finished auctions** — settles every rostrum lot whose clock has run out.
- **Settle yesterday now** — runs the midnight settlement by hand: books the day,
  grants the lots, posts the scoreboard comment and sets the flairs. The only way
  to see that side of the game without waiting a night.
- **Rebuild today's hall** — clears today's crates and bids so a balance or copy
  change can be tested without waiting for midnight. Refuses once more than one
  player has locked in.

Shipping, and forcing a fresh hall after a code change:

```sh
npm run deploy                 # gates, build, upload, install to dev.subreddit
npm run deploy -- TheDeadstock # …or to a named subreddit
npm run reset:hall             # bump the hall's build tag (next request rebuilds)
npm run reset:hall -- --deploy # bump, then upload and install
```

`devvit upload` alone only files a version — the subreddit keeps running whatever
was installed last, so the install step is not optional. Do **not** run
`npm run launch`: it chains `devvit publish`, and app review is for production
launches, not hackathon entries.

### Without a Reddit login

The UI can be judged locally, with the game engine mocked:

```sh
bash tools/preview.sh
# then serve dist/client and open:
# http://localhost:8123/preview.html?screen=bid
```

`tools/mock.ts` builds the payload from the real engine and supplies a furnished
`wallet` (its own fixture, in `tools/preview-wallet.ts`), so the app renders with
the same server-backed shapes it gets in production. Nothing in `src/client`
invents state: if a wallet never arrives, the club is empty.

`?screen=result` shows the next-day state — a settled day waiting to be opened.

### Checks

```sh
npm run test:types     # tsc --build
npm run lint           # eslint
npm run test:unit      # node --test, includes the economy against a fake Redis
npm run build          # vite build
```

The unit suite covers the whole crown economy — purchases, trades, auctions,
settlement, double-spend attempts and the midnight reconciliation — against an
in-memory Redis with real `WATCH`/`MULTI`/`EXEC` semantics.

---

## Credits

Pixel art, UI chrome and the hall scene are generated for this project
(`tools/gen_scene.py`, `tools/gen_px_ui.py`). Font: Pixelify Sans (SIL OFL).

Every sound is **synthesised at runtime** with the Web Audio API
(`src/client/lib/audio.ts`, `sfx.ts`). The app ships no audio files and uses no
third-party recordings, so there is nothing to license or attribute.

Sound effects are on by default (the speaker button mutes them). Every button
press answers with a wooden knock, and a crate gets a quiet riser underneath it
before the wax breaks. There is **no
background music**: a calm F-major hall bed and a tenser D-minor reveal figure
were written in `src/client/lib/music.ts`, but the module is deliberately not
imported, so it is tree-shaken out of the bundle. Wire it back in from
`game.tsx` if you ever want the score.
