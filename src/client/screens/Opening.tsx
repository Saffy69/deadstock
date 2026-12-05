import { useEffect, useMemo, useState } from 'react';
import type { Rarity, SealColor } from '../../shared/api';
import { GENZ_LOTS, MEME_LOTS, SIGNATURE_LOTS } from '../../shared/lots';
import {
  CONFETTI_FRAMES,
  CRATE,
  OPEN_CRATE,
  RARITY_SEAL_CELL,
  RARITY_WAX_COLOR,
  SEAL_COLOR,
  SPARKLE_FRAMES,
  STAMP_TEXT,
} from '../lib/art';
import { editionsFor, estimateResale, RARITY_WORD, type Item } from '../lib/economy';
import { netLine } from '../lib/format';
import { sfx } from '../lib/sfx';
import type { LockedResult } from '../sheets/ResultsSheet';
import { ItemCard } from '../components/ItemCard';
import { GavelFrame } from '../components/GavelFrame';
import { Sprite } from '../components/Sprite';
import { SpriteStrip } from '../components/SpriteStrip';

type Props = {
  result: LockedResult;
  /** The settled day's own crate seals — not today's. */
  seals: SealColor[];
  paused?: boolean;
  onDone: () => void;
  onAnalyze: (item: Item) => void;
};

const SEAL_BY_RARITY: Record<Rarity, SealColor> = {
  common: 'bone',
  rare: 'oxblood',
  legendary: 'gold',
  mythic: 'obsidian',
};

const SHARDS = Array.from({ length: 16 }, (_, index) => index * 22.5 + 6);

const ALL_LOTS = [...SIGNATURE_LOTS, ...MEME_LOTS, ...GENZ_LOTS];

function tagsFor(itemId: string, rarity: Rarity, stamp: Item['stamp']): string[] {
  const seed = ALL_LOTS.find((entry) => entry.id === itemId);
  if (seed && seed.tags.length > 0) return seed.tags;
  return [RARITY_WORD[rarity], STAMP_TEXT[stamp]];
}

function sealedItem(row: LockedResult['results'][number], edition: number): Item {
  const rarity = row.revealed.rarity;
  return {
    uid: `reveal-${row.index}`,
    itemId: row.revealed.itemId,
    name: row.revealed.name,
    rarity,
    stamp: row.revealed.stamp,
    worth: row.revealed.value,
    resale: estimateResale(row.revealed.value, rarity, row.revealed.stamp),
    provenance: row.revealed.provenance,
    tags: tagsFor(row.revealed.itemId, rarity, row.revealed.stamp),
    edition,
    editions: editionsFor(rarity),
    acquired: new Date().toISOString().slice(0, 10),
  };
}

/** The opening: settle, rarity wax break, open crate + emerging card. */
export function Opening({ result, seals, paused = false, onDone, onAnalyze }: Props) {
  const [lot, setLot] = useState(0);
  const [beat, setBeat] = useState(0);

  const row = result.results[lot];
  const won = row?.won ?? false;

  // Beat 0 holds the moment, beat 1 cracks the rarity wax seal, beat 2 opens the box & raises the card.
  useEffect(() => {
    if (paused || beat >= 2) return;
    const wait = beat === 0 ? (won ? 1050 : 620) : won ? 850 : 480;
    const id = window.setTimeout(() => setBeat((value) => value + 1), wait);
    return () => window.clearTimeout(id);
  }, [beat, lot, won, paused]);

  // The tension starts with the crate, not with the crack: it has to be running
  // underneath the wait for it to do anything.
  useEffect(() => {
    if (beat !== 0 || !won) return;
    const id = window.setTimeout(() => sfx('tension'), 140);
    return () => window.clearTimeout(id);
  }, [beat, lot, won]);

  // One cue per beat: the seal cracking, the crate opening, then the verdict.
  useEffect(() => {
    if (beat === 1) sfx('wax');
    if (beat !== 2) return;
    sfx('burst');
    if (!won) {
      const lose = window.setTimeout(() => sfx('knell'), 340);
      return () => window.clearTimeout(lose);
    }
    const shimmer = window.setTimeout(() => sfx('sting'), 280);
    const award = window.setTimeout(() => sfx('fanfare'), 520);
    return () => {
      window.clearTimeout(shimmer);
      window.clearTimeout(award);
    };
  }, [beat, won]);

  const advance = (): void => {
    if (paused) return;
    if (beat < 2) {
      setBeat(2);
      return;
    }
    if (lot + 1 < result.results.length) {
      setLot(lot + 1);
      setBeat(0);
      return;
    }
    onDone();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (paused) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        advance();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const item = useMemo(
    () =>
      row
        ? sealedItem(row, 1 + ((row.index * 7) % editionsFor(row.revealed.rarity)))
        : null,
    [row]
  );

  if (!row || !item) return null;

  const boxSeal = seals[row.index] ?? SEAL_BY_RARITY[item.rarity];
  const raritySeal = SEAL_BY_RARITY[item.rarity];
  const rarityWax = RARITY_WAX_COLOR[item.rarity];
  const waxSplitColor = SEAL_COLOR[raritySeal];
  const value = row.revealed.value;
  const cardUp = beat >= 2;

  return (
    <div
      className={`opening opening--${item.rarity}${cardUp ? ' is-open' : ''}`}
      onClick={advance}
      role="presentation"
    >
      <div className="opening__spot" aria-hidden="true" />
      <div className="opening__rail" aria-hidden="true" />
      <div className="opening__valance" aria-hidden="true" />
      <div className="opening__curtain opening__curtain--l" aria-hidden="true">
        <span className="opening__tassel" />
      </div>
      <div className="opening__curtain opening__curtain--r" aria-hidden="true">
        <span className="opening__tassel" />
      </div>

      <button
        type="button"
        className="opening__skip"
        onClick={(event) => {
          event.stopPropagation();
          onDone();
        }}
      >
        Skip
      </button>

      <div className="opening__head">
        {cardUp ? (
          <>
            <span className="opening__title">{won ? 'You won it' : 'What you missed'}</span>
            <span className="opening__hint">
              Lot {lot + 1} of {result.results.length}
            </span>
          </>
        ) : (
          <>
            <span className="opening__title opening__title--quiet">
              Lot {lot + 1} of {result.results.length}
            </span>
            <span className="opening__hint">
              {beat === 0
                ? 'The clerk sets it down.'
                : `${RARITY_WORD[item.rarity]} seal breaking…`}
            </span>
          </>
        )}
      </div>

      <div className={`opening__stage${cardUp && won ? ' opening__shake' : ''}`}>
        {cardUp && won && (
          <>
            <span className="boom" aria-hidden="true" />
            <span className="boom__ring" style={{ borderColor: rarityWax }} aria-hidden="true" />
            <span className="boom__shards" aria-hidden="true">
              {SHARDS.map((angle) => (
                <span key={angle} className="shard" style={{ transform: `rotate(${angle}deg)` }}>
                  <i className="shard__bit" style={{ background: rarityWax }} />
                </span>
              ))}
            </span>
            {(item.rarity === 'legendary' || item.rarity === 'mythic') && (
              <SpriteStrip
                frames={CONFETTI_FRAMES}
                box={240}
                durationMs={680}
                loop={false}
                className="opening__confetti"
              />
            )}
          </>
        )}

        {!cardUp && (
          <div className={`cratebox${beat === 1 ? ' is-cracking' : ''}${won ? '' : ' is-lost'}`}>
            <span
              className={`opening__suspense${beat === 1 ? ' is-hot' : ''}`}
              style={
                beat === 1
                  ? {
                      background: `radial-gradient(closest-side, ${rarityWax}55, transparent)`,
                    }
                  : undefined
              }
              aria-hidden="true"
            />
            <div className="crateframe">
              {/* Untrimmed cell: sealed & open crates share the exact 1024x571 grid. */}
              <Sprite
                key={`${lot}-sealed`}
                cell={CRATE[beat === 1 ? raritySeal : boxSeal]}
                alt=""
                className="opening__crate"
                box={420}
                trim={false}
              />
              {beat === 0 && <GavelFrame className="opening__gavel" />}
              {beat === 1 && (
                <span className={`waxcrack waxcrack--${item.rarity}`} aria-hidden="true">
                  <Sprite
                    cell={CRATE[raritySeal]}
                    alt=""
                    box={420}
                    trim={false}
                    className="waxcrack__copy waxcrack__copy--l"
                  />
                  <Sprite
                    cell={CRATE[raritySeal]}
                    alt=""
                    box={420}
                    trim={false}
                    className="waxcrack__copy waxcrack__copy--r"
                  />
                  <span
                    className="waxcrack__badge"
                    style={{ filter: `drop-shadow(0 0 8px ${rarityWax})` }}
                  >
                    <Sprite
                      cell={RARITY_SEAL_CELL[item.rarity]}
                      alt=""
                      box={96}
                      className="waxcrack__seal-l"
                    />
                    <Sprite
                      cell={RARITY_SEAL_CELL[item.rarity]}
                      alt=""
                      box={96}
                      className="waxcrack__seal-r"
                    />
                  </span>
                  <span
                    className="waxcrack__flash"
                    style={{
                      background: `radial-gradient(closest-side, ${waxSplitColor}, rgba(255, 244, 210, 0))`,
                    }}
                  />
                  <SpriteStrip
                    frames={SPARKLE_FRAMES}
                    box={110}
                    durationMs={620}
                    loop={false}
                    className="waxcrack__spark"
                  />
                </span>
              )}
            </div>
          </div>
        )}

        {cardUp && (
          <div className="unbox">
            <div className={`unbox__crate${won ? '' : ' is-lost'}`}>
              <span
                className="unbox__beam"
                style={{
                  background: `linear-gradient(180deg, transparent 0%, ${rarityWax}33 55%, ${rarityWax}88 100%)`,
                }}
                aria-hidden="true"
              />
              <Sprite
                key={`${lot}-open`}
                cell={OPEN_CRATE}
                alt=""
                className="unbox__box"
                box={420}
                trim={false}
              />
              {won && (
                <SpriteStrip
                  frames={SPARKLE_FRAMES}
                  box={120}
                  durationMs={800}
                  className="unbox__sparkles"
                />
              )}
            </div>

            <div className="cardwrap cardwrap--from-crate">
              <ItemCard
                item={{
                  itemId: item.itemId,
                  name: item.name,
                  rarity: item.rarity,
                  stamp: item.stamp,
                  worth: item.worth,
                  edition: item.edition,
                  editions: item.editions,
                }}
                stamped={won}
                className={won ? 'is-slammed' : 'is-flat'}
              />
            </div>
          </div>
        )}
      </div>

      <div className="opening__foot" onClick={(event) => event.stopPropagation()}>
        {cardUp ? (
          <>
            <p className="opening__net">
              {won
                ? netLine(row.paid, value, row.profit)
                : `Outbid at ${row.cutoff}. Worth ${value}.`}
            </p>
            <div className="opening__row">
              <button
                type="button"
                className="btn btn--secondary opening__analyze"
                onClick={(event) => {
                  event.stopPropagation();
                  onAnalyze(item);
                }}
              >
                Analyze
              </button>
              <button
                type="button"
                className="btn btn--primary opening__next"
                onClick={(event) => {
                  event.stopPropagation();
                  advance();
                }}
              >
                Next
              </button>
            </div>
          </>
        ) : (
          <p className="opening__hint">
            {beat === 0
              ? 'The clerk sets the lot down.'
              : won
                ? `The ${RARITY_WORD[item.rarity].toLowerCase()} seal gives.`
                : 'The seal is broken for someone else.'}
          </p>
        )}
      </div>
    </div>
  );
}
