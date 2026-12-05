# Devpost submission — paste-ready

Deadline: **Dec 8, 2026, 6:00 pm PST** = Dec 9, 07:45 GMT+5:45.

## The two links Devpost wants

| Field | Value |
| --- | --- |
| App listing | `https://developers.reddit.com/apps/deadstock-game` |
| Demo post | `https://www.reddit.com/r/TheDeadstock/` → the hall post |

The demo post must be **public** and the subreddit **under 200 members**. If the
subreddit is private, install Reddit's `dr-admin-approve` app so judges can join
themselves, or they cannot play and the entry scores nothing on stage one.

---

## Name

Deadstock

## Tagline (one line, ~140 chars)

Five sealed crates go under the hammer every day. You have 100 coins, everyone
bids blind, and nobody finds out what was inside until the morning.

## Inspiration

Auctions are the best game design already invented: incomplete information, a
hard deadline, and someone else's money on the line. Reddit runs on the same
thing — a thread is a room full of strangers who each know a little and will
happily tell you what they think it's worth.

*Deadstock* is the trade word for stock nobody wants: the boxes that sat at the
back of the shop for a decade, contents described as "misc". Five of them are
consigned every day.

## What it does

**One shared hall per day.** Everybody in the subreddit bids on the same five
crates, so results are comparable and worth arguing about.

- **The tells are honest but incomplete.** Each crate shows a wax seal colour, a
  weight tell ("feels light", "rattles", "heavy"), a consignor note and how many
  rivals have already bid. A gold seal really does suggest something better. But
  consignors lie about provenance, some lots are cursed, and some are outright
  forgeries — you only learn which from the stamp on the card afterwards. Reading
  the tells is the skill. Trusting them is the trap.
- **Blind bidding, overnight.** You split 100 coins across five crates, 40 per
  crate. Slide to lock in and your sheet is sealed — nothing is revealed, because
  everyone else has until midnight to bid. Bidding against a room you cannot see
  is the whole game.
- **The hammer falls at 00:05 UTC.** The day settles once, over every entrant.
  Come back and the hall tells you the day is in. Tap **View the results** and
  the crates open: wax breaking, curtains parting, cards rising.
- **The run continues.** Wins land in a cabinet that persists. Crowns buy frames,
  titles and card effects. Lots can be sold to the house, listed on the market,
  sold into another collector's standing demand, or sent to the rostrum.

## How it uses Reddit — not just hosted on it

This was the criterion we built for last, deliberately:

- **The app comments on the daily post** when the day settles, as the app. A
  scoreboard: every bidder ranked by net, mythic and legendary pulls marked, runs
  of 2+ days flagged, the best read of the room named. The thread gets something
  to argue with, which is the entire point of a comment section.
- **Every player gets a flair** carrying their result — `+44 today · 2/5 lots`.
  Your name in the subreddit carries yesterday around with it.
- **Streaks.** The hall counts consecutive days bid ("day 4 in a row"), shows the
  best run you have ever managed, and starts over honestly if you skip one.

A daily game with a persistent economy but no platform integration is just a web
game in an iframe. The comment and the flair are the difference.

## How we built it

Devvit Web: React 19 + Vite client in the iframe, Hono server in the serverless
runtime, Devvit Redis as the single source of truth.

- **The server is the only writer.** The client never computes a balance, a price
  or a result. Every mutation that moves value runs `WATCH`/`MULTI`/`EXEC` over
  the keys it touches, so a balance check and its debit commit together or not at
  all — no Lua, no conditional MULTI, just the retry-on-`exec() === null` pattern.
- **One settlement, after close.** `POST /api/lock` records the sheet and returns
  nothing else. Settling at lock-in would let the last arrival rewrite the outcome
  for players who had already been shown theirs — so the day settles once, over
  everyone, and each player's finished sheet is stored and played back tomorrow.
  A missed cron is covered by settling lazily on read.
- **Nothing invented on screen.** Every number the player sees came from the
  server. There is no preview economy, no seeded rivals, no fabricated
  leaderboard — an empty wallet renders an empty club.

## Challenges

The hardest part was the settlement model. Our first build settled at lock-in so
the reveal was instant, which felt great and was wrong twice over: the reveal is
the payoff of a blind auction and cannot happen before the auction closes, and two
players locking at different times each settled against a different room and could
both keep the same lot. Moving to one settlement after close, with a stored
per-player sheet collected on the next visit, made the game fair and the reveal
mean something.

The second was resisting fake data. A mock payload is how you judge a UI without a
server, and it is also how a demo cabinet belonging to nobody ships to production.
We ended up treating "a number the player did not cause" as a bug.

## What's next

Cross-collector trades with a real offer inbox, a season-long edition ladder so
early finds stay rare, and a weekly "house special" crate with a known-tempting
lie on it.

## Built with

`React` `TypeScript` `Vite` `Hono` `Devvit` `Devvit Redis` `Tailwind CSS`
