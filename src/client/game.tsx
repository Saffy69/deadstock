import { createRoot } from 'react-dom/client';
import './index.css';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { showToast } from '@devvit/web/client';
import type {
  InitResponse,
  PlaceResponse,
  PublicCrate,
  SealColor,
  WeightTell,
} from '../shared/api';
import { Hall } from './components/Hall';
import { Island } from './components/Island';
import { SlideToLock } from './components/SlideToLock';
import { SoundToggle } from './components/SoundToggle';
import { HallNotice } from './components/HallNotice';
import { LotSheet } from './sheets/LotSheet';
import { ResultsSheet, type LockedResult } from './sheets/ResultsSheet';
import { ItemSheet } from './sheets/ItemSheet';
import { Opening } from './screens/Opening';
import { Arrival } from './screens/Arrival';
import { Menu } from './screens/Menu';
import { Collection } from './screens/Collection';
import { Market } from './screens/Market';
import { Rostrum } from './screens/Rostrum';
import { Leaders } from './screens/Leaders';
import { Profile } from './screens/Profile';
import { CRATE, GAVEL, OPEN_CRATE } from './lib/art';
import { spriteUrl } from './lib/sprite';
import { dayLabel, shortClock } from './lib/format';
import { IconClock } from './components/glyphs';
import { useNow, usePulse } from './lib/hooks';
import { setSfxEnabled, sfx } from './lib/sfx';
import { resumeAudio, suspendAudio } from './lib/audio';
import {
  collectionBoard,
  collectionValue,
  collectorProfileFor,
  editionsFor,
  estimateResale,
  EconomyProvider,
  useEconomy,
  wealthBoard,
  type Item,
} from './lib/economy';
import { GENZ_LOTS, MEME_LOTS, SIGNATURE_LOTS } from '../shared/lots';
import { normalizeLoadout, type ProfileLoadout } from '../shared/profile';
import { isWalletView, type WalletView } from '../shared/economy';
import { isSheet } from '../shared/api';
import type { View } from './lib/nav';

type Phase = 'boot' | 'lobby' | 'opening' | 'results' | 'error';

const SEALS: SealColor[] = ['bone', 'oxblood', 'gold', 'obsidian'];
const WEIGHTS: WeightTell[] = ['light', 'rattling', 'heavy'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isIn<T extends string>(list: T[], value: unknown): value is T {
  return typeof value === 'string' && list.some((item) => item === value);
}

function isPublicCrate(value: unknown): value is PublicCrate {
  if (!isRecord(value)) return false;
  return (
    typeof value.index === 'number' &&
    isIn(SEALS, value.seal) &&
    isIn(WEIGHTS, value.weight) &&
    typeof value.consignor === 'string' &&
    typeof value.consignorNote === 'string' &&
    typeof value.rumor === 'string' &&
    typeof value.heat === 'number' &&
    typeof value.suggestion === 'number'
  );
}

function isInit(value: unknown): value is InitResponse {
  if (!isRecord(value)) return false;
  if (value.type === 'error') return typeof value.message === 'string';
  if (value.type !== 'init') return false;
  return (
    typeof value.day === 'string' &&
    (value.username === null || typeof value.username === 'string') &&
    (value.profile === undefined || typeof value.profile === 'object') &&
    (value.wallet === undefined || isWalletView(value.wallet)) &&
    Array.isArray(value.crates) &&
    value.crates.every(isPublicCrate) &&
    typeof value.budget === 'number' &&
    typeof value.cap === 'number' &&
    typeof value.locked === 'boolean' &&
    typeof value.streak === 'number' &&
    typeof value.bestStreak === 'number' &&
    (value.result === null || isSheet(value.result))
  );
}

/** Bids placed today. The result is a separate thing, delivered tomorrow. */
function isPlace(value: unknown): value is PlaceResponse {
  if (!isRecord(value)) return false;
  if (value.type === 'error') return typeof value.message === 'string';
  return (
    value.type === 'placed' &&
    typeof value.day === 'string' &&
    typeof value.players === 'number' &&
    typeof value.totalBid === 'number' &&
    typeof value.streak === 'number'
  );
}

const gavelProbe = new Image();
gavelProbe.src = GAVEL;

/** Fill the day with sensible bids without exceeding budget or cap. */
/**
 * Every day starts with an empty sheet. Bids belong to the player: pre-filling
 * them made the hall look like somebody had already bid on every crate.
 */
function emptySheet(crates: PublicCrate[]): number[] {
  return crates.map(() => 0);
}

/** Revealed crate promoted to an inspectable collector Item. */
const ALL_CATALOG_LOTS = [...SIGNATURE_LOTS, ...MEME_LOTS, ...GENZ_LOTS];

function revealedToItem(row: LockedResult['results'][number], day: string): Item {
  const rarity = row.revealed.rarity;
  const editions = editionsFor(rarity);
  const seed = ALL_CATALOG_LOTS.find((entry) => entry.id === row.revealed.itemId);
  return {
    uid: `won-${day}-${row.index}`,
    itemId: row.revealed.itemId,
    name: row.revealed.name,
    rarity,
    stamp: row.revealed.stamp,
    worth: row.revealed.value,
    resale: estimateResale(row.revealed.value, rarity, row.revealed.stamp),
    provenance: row.revealed.provenance,
    tags: seed?.tags ?? [],
    edition: 1 + ((row.index * 5 + day.length) % editions),
    editions,
    acquired: day,
  };
}

type ShellProps = {
  day: string;
  username: string;
  crates: PublicCrate[];
  bids: number[];
  budget: number;
  cap: number;
  locked: boolean;
  streak: number;
  bestStreak: number;
  busy: boolean;
  active: number | null;
  result: LockedResult | null;
  /** The day `result` belongs to; today's hall is a different day. */
  resultDay: string | null;
  /** Cosmetic: has this player already opened this result once? */
  seenResult: boolean;
  onSeenResult: () => void;
  phase: Phase;
  failure: string;
  onOpenLot: (index: number) => void;
  onCloseLot: () => void;
  onBid: (index: number, value: number) => void;
  onPass: (index: number) => void;
  onLock: () => void;
  onPhase: (phase: Phase) => void;
  onToast: (message: string) => void;
  sound: boolean;
  onSound: () => void;
  arrived: boolean;
  onArrived: () => void;
};

function Shell(props: ShellProps) {
  const {
    day,
    username,
    crates,
    bids,
    budget,
    cap,
    locked,
    streak,
    bestStreak,
    busy,
    active,
    result,
    resultDay,
    seenResult,
    onSeenResult,
    phase,
    onOpenLot,
    onCloseLot,
    onBid,
    onPass,
    onLock,
    onPhase,
    onToast,
    sound,
    onSound,
    arrived,
    onArrived,
  } = props;

  const eco = useEconomy();
  // The club is always the front door; the arrival plays over it once.
  const [view, setView] = useState<View>('menu');
  const [analyzed, setAnalyzed] = useState<Item | null>(null);

  // Opening a screen is the moment to re-read the wallet: someone may have
  // bought a lot off you, or filled one of your demands, while you were away.
  const refreshWallet = eco.refreshWallet;
  useEffect(() => {
    refreshWallet();
  }, [view, refreshWallet]);

  const now = useNow(15_000);
  const spent = useMemo(() => bids.reduce((sum, bid) => sum + bid, 0), [bids]);
  const remaining = Math.max(0, budget - spent);
  const pulse = usePulse(remaining);

  // Server boards when they exist; otherwise only the player's own row, computed
  // from their wallet. Local preview has no other collectors at all.
  const wealth = useMemo(
    () => eco.boards?.wealth ?? wealthBoard(eco.state, username),
    [eco.boards, eco.state, username]
  );
  const cabinets = useMemo(
    () => eco.boards?.cabinets ?? collectionBoard(eco.state, username),
    [eco.boards, eco.state, username]
  );
  const rank = wealth.find((row) => row.mine)?.rank ?? 0;
  const selfCollector = useMemo(
    () => collectorProfileFor('you', username, eco.state, rank, wealth.length),
    [username, eco.state, rank, wealth.length]
  );

  const activeCrate = active !== null ? crates[active] : undefined;
  const message = locked
    ? 'Your sheet is in. The hammer falls at midnight.'
    : spent === 0
      ? 'Five crates, one hundred coins. Tap one.'
      : remaining === 0
        ? 'Every coin is committed. Slide to lock in.'
        : `${remaining} coins left. Tap a crate.`;

  const go = useCallback((next: View) => {
    setView(next);
  }, []);

  if (view === 'menu') {
    return (
      <div className="app-shell">
        <Menu
          balance={eco.state.crowns}
          collectionWorth={collectionValue(eco.state.items)}
          listings={eco.state.listings.length}
          auctions={eco.state.auctions.length}
          offers={eco.state.offers.length}
          day={dayLabel(day)}
          closes={shortClock(now)}
          locked={locked}
          pendingResults={Boolean(result)}
          onGo={go}
          sound={sound}
          onSound={onSound}
        />
        {!arrived && <Arrival quick={false} onDone={onArrived} />}
      </div>
    );
  }

  if (view === 'collection') {
    return (
      <>
        <Collection
          items={eco.state.items}
          balance={eco.state.crowns}
          badges={eco.state.badges}
          onBack={() => go('menu')}
          onWear={(uid) => eco.wear(uid)}
          onList={(uid, price) => {
            void eco.list(uid, price).then((refusal) => {
              onToast(refusal ?? 'Listed on the market.');
            });
          }}
          onSellNow={(uid) => {
            void eco.sellNow(uid).then((refusal) => {
              onToast(refusal ?? 'The house took it.');
            });
          }}
          onAuction={(uid, start, reserve) => {
            eco.auction(uid, start, reserve);
            onToast('The lot is on the rostrum.');
          }}
        />
        {analyzed && <ItemSheet item={analyzed} onClose={() => setAnalyzed(null)} />}
      </>
    );
  }

  if (view === 'market') {
    return (
      <Market
        balance={eco.state.crowns}
        listings={eco.state.listings}
        wants={eco.state.wants}
        items={eco.state.items}
        offers={eco.state.offers}
        onBack={() => go('menu')}
        onBuy={eco.buy}
        onCancel={eco.cancel}
        onList={eco.list}
        onSellNow={eco.sellNow}
        onAccept={eco.accept}
        onDecline={eco.decline}
        onWant={eco.want}
        onUnwant={eco.unwant}
        onFulfil={eco.fulfil}
        onToast={onToast}
      />
    );
  }

  if (view === 'rostrum') {
    return (
      <Rostrum
        balance={eco.state.crowns}
        auctions={eco.state.auctions}
        items={eco.state.items}
        onBack={() => go('menu')}
        onBid={eco.bid}
        onSettle={eco.settle}
        onAuction={(uid, start, reserve) => {
          eco.auction(uid, start, reserve);
          onToast('The lot is on the rostrum.');
        }}
        onToast={onToast}
      />
    );
  }

  if (view === 'leaders') {
    return (
      <Leaders
        balance={eco.state.crowns}
        username={username}
        boards={eco.boards}
        wealth={wealth}
        cabinets={cabinets}
        state={eco.state}
        yourNet={result?.profit ?? 0}
        onBack={() => go('menu')}
      />
    );
  }

  if (view === 'profile') {
    return (
      <Profile
        collector={selfCollector}
        balance={eco.state.crowns}
        items={eco.state.items}
        badges={eco.state.badges}
        state={eco.state}
        onBack={() => go('menu')}
        onWear={eco.wear}
        onSelectAvatar={(avatarId) => eco.setAvatar(avatarId)}
        onCustomize={(slot, id) => eco.buyOrEquip(slot, id)}
        onToast={onToast}
      />
    );
  }

  return (
    <div className="app">
      <Hall
        crates={crates}
        bids={bids}
        active={active}
        locked={locked || phase !== 'lobby'}
        // Today's crates are sealed all day: nothing settles until the hammer.
        results={null}
        now={now}
        onOpen={onOpenLot}
        onInspectResult={(row) => setAnalyzed(revealedToItem(row, resultDay ?? day))}
      />

      {phase === 'lobby' && (
        <div className="hallstack">
          <HallNotice
            result={result}
            streak={streak}
            best={bestStreak}
            locked={locked}
            seen={seenResult}
            onOpenResults={() => {
              onSeenResult();
              onPhase('opening');
            }}
          />
        </div>
      )}

      <div className="topbar">
        <button
          type="button"
          className="wordmark wordmark--btn"
          onClick={() => go('menu')}
          aria-label="Back to club menu"
        >
          DEADSTOCK
        </button>
        <Island remaining={remaining} budget={budget} pulse={pulse} />
        <span className="topbar__right">
          <span className="closes" aria-label={`Closes in ${shortClock(now)}`}>
            <IconClock size={13} />
            {shortClock(now)}
          </span>
          <SoundToggle on={sound} onToggle={onSound} />
        </span>
      </div>

      <div className={`dock${phase !== 'lobby' ? ' is-hidden' : ''}`}>
        <div className="bubble">
          <img
            className="bubble__avatar"
            src="/assets/scene/concierge.png"
            alt=""
            draggable={false}
          />
          <p className="bubble__text">{message}</p>
        </div>
        {locked ? (
          <div className="dock__after">
            <span className="dock__sealed">
              <span className="dock__sealed-dot" aria-hidden="true" />
              Sheet in · settled at midnight
            </span>
          </div>
        ) : (
          <SlideToLock onLock={onLock} busy={busy} done={locked} />
        )}
      </div>

      {activeCrate && active !== null && (
        <LotSheet
          crate={activeCrate}
          index={active}
          total={crates.length}
          bid={bids[active] ?? 0}
          ceiling={remaining + (bids[active] ?? 0)}
          cap={cap}
          onChange={(value) => onBid(active, value)}
          onPass={() => onPass(active)}
          onClose={onCloseLot}
        />
      )}

      {phase === 'opening' && result && (
        <Opening
          result={result}
          seals={result.seals}
          paused={Boolean(analyzed)}
          onDone={() => onPhase('results')}
          onAnalyze={(item) => setAnalyzed(item)}
        />
      )}

      {phase === 'results' && result && (
        <ResultsSheet
          result={result}
          day={result.day}
          seals={result.seals}
          bids={result.bids}
          onReplay={() => onPhase('opening')}
          onPullDown={() => onPhase('lobby')}
        />
      )}

      {analyzed && (
        <ItemSheet
          item={analyzed}
          initialOpen
          elevated
          onClose={() => setAnalyzed(null)}
        />
      )}
    </div>
  );
}

export function Game() {
  const [phase, setPhase] = useState<Phase>('boot');
  const [failure, setFailure] = useState('The hall did not open.');
  const [day, setDay] = useState('');
  const [username, setUsername] = useState('You');
  const [initialProfile, setInitialProfile] = useState<ProfileLoadout | undefined>(undefined);
  const [initialWallet, setInitialWallet] = useState<WalletView | undefined>(undefined);
  const [crates, setCrates] = useState<PublicCrate[]>([]);
  const [bids, setBids] = useState<number[]>([]);
  const [budget, setBudget] = useState(100);
  const [cap, setCap] = useState(40);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [result, setResult] = useState<LockedResult | null>(null);
  const [resultDay, setResultDay] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [seenResult, setSeenResult] = useState(false);
  const [arrived, setArrived] = useState(() => window.localStorage.getItem('deadstock:arrived') === '1');
  // Sound effects are on by default; only an explicit mute turns them off.
  // Background music is off entirely (see lib/music.ts) — the score is written
  // but not wired up, because it competes with the game's own cues.
  const [sound, setSound] = useState(() => {
    const saved = window.localStorage.getItem('deadstock:sound');
    const on = saved !== '0';
    setSfxEnabled(on);
    return on;
  });

  useEffect(() => {
    let live = true;
    fetch('/api/init')
      .then((response) => response.json())
      .then((payload: unknown) => {
        if (!live) return;
        if (!isInit(payload)) {
          setFailure('The hall did not answer.');
          setPhase('error');
          return;
        }
        if (payload.type === 'error') {
          setFailure(payload.message);
          setPhase('error');
          return;
        }
        setDay(payload.day);
        setUsername(payload.username && payload.username.trim() ? payload.username.trim() : 'You');
        if (payload.profile) {
          setInitialProfile(normalizeLoadout(payload.profile));
        }
        if (payload.wallet) {
          setInitialWallet(payload.wallet);
        }
        setCrates(payload.crates);
        // Key the crates and the opening props while the lobby is still empty,
        // so the reveal never waits on the canvas.
        for (const crate of payload.crates) {
          void spriteUrl(CRATE[crate.seal], 420).catch(() => undefined);
        }
        void spriteUrl(OPEN_CRATE, 300).catch(() => undefined);
        setBudget(payload.budget);
        setCap(payload.cap);
        setStreak(payload.streak);
        setBestStreak(payload.bestStreak);
        // Yesterday's settled sheet, waiting to be opened. It is never today's
        // business: today is still open for bidding.
        if (payload.result) {
          setResult(payload.result);
          setResultDay(payload.resultDay);
          setSeenResult(window.localStorage.getItem(`deadstock:seen:${payload.result.day}`) === '1');
        }
        setBids(emptySheet(payload.crates));
        setLocked(payload.locked);
        setPhase('lobby');
      })
      .catch(() => {
        if (!live) return;
        setFailure('The hall did not answer.');
        setPhase('error');
      });
    return () => {
      live = false;
    };
  }, []);

  const setBid = (index: number, value: number): void => {
    const current = bids[index] ?? 0;
    const spent = bids.reduce((sum, bid) => sum + bid, 0);
    const remaining = Math.max(0, budget - spent);
    const ceiling = Math.min(cap, remaining + current);
    const next = Math.max(0, Math.min(Math.round(value), ceiling));
    setBids((prev) => prev.map((bid, at) => (at === index ? next : bid)));
  };

  /**
   * Put the sheet in. That is all this does — the crates stay sealed, because
   * the rest of the room has until midnight to bid. The result arrives on the
   * next visit, through /api/init.
   */
  const placeBids = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch('/api/lock', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ bids }),
      });
      const payload: unknown = await response.json();
      if (isPlace(payload) && payload.type === 'placed') {
        setStreak(payload.streak);
        setBestStreak((best) => Math.max(best, payload.streak));
        setLocked(true);
        setActive(null);
        setPhase('lobby');
        window.localStorage.setItem('deadstock:arrived', '1');
        showToast('Sheet in. The hammer falls at midnight.');
        return;
      }
      if (isPlace(payload) && payload.type === 'error') {
        showToast(payload.message);
      } else {
        showToast('Could not place the sheet. Try again.');
      }
    } catch {
      showToast('Could not place the sheet. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const finishArrival = useCallback(() => {
    setArrived(true);
    window.localStorage.setItem('deadstock:arrived', '1');
  }, []);

  // Every press gets the same wooden knock. One delegated listener covers the
  // whole app, so new buttons inherit it for free. Elements that already carry
  // their own cue opt out with data-silent.
  useEffect(() => {
    const onDown = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest('button');
      if (!button || button.disabled || button.dataset['silent'] !== undefined) return;
      sfx('wood');
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, []);

  // A game in a hidden tab should not keep playing to an empty room.
  useEffect(() => {
    const onVisibility = (): void => {
      if (document.hidden) suspendAudio();
      else resumeAudio();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  if (phase === 'boot') {
    return (
      <div className="app">
        <div className="scene">
          <p className="boot is-boot">Opening the hall…</p>
        </div>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="app">
        <div className="scene">
          <p className="boot is-boot">{failure}</p>
        </div>
      </div>
    );
  }

  return (
    <EconomyProvider
      // Remount once the day and wallet arrive, so the reducer starts from the
      // server's numbers instead of a stale local seed.
      key={day || 'boot'}
      day={day}
      initialProfile={initialProfile}
      initialWallet={initialWallet}
    >
      <Shell
        day={day}
        username={username}
        crates={crates}
        bids={bids}
        budget={budget}
        cap={cap}
        locked={locked}
        streak={streak}
        bestStreak={bestStreak}
        busy={busy}
        active={active}
        result={result}
        resultDay={resultDay}
        seenResult={seenResult}
        onSeenResult={() => {
          setSeenResult(true);
          if (resultDay) window.localStorage.setItem(`deadstock:seen:${resultDay}`, '1');
        }}
        phase={phase}
        failure={failure}
        sound={sound}
        onSound={() => {
          const next = !sound;
          setSound(next);
          setSfxEnabled(next);
          window.localStorage.setItem('deadstock:sound', next ? '1' : '0');
        }}
        arrived={arrived}
        onArrived={finishArrival}
        onOpenLot={(index) => {
          if (locked) return;
          setActive(index);
          sfx('coin');
        }}
        onCloseLot={() => setActive(null)}
        onBid={setBid}
        onPass={(index) => {
          setBid(index, 0);
          setActive(null);
        }}
        onLock={() => void placeBids()}
        onPhase={setPhase}
        onToast={showToast}
      />
    </EconomyProvider>
  );
}

const gameRoot = document.getElementById('root');
if (gameRoot) {
  createRoot(gameRoot).render(<Game />);
}
