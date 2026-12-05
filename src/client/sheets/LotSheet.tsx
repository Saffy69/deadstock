import type { PublicCrate } from '../../shared/api';
import { portraitFor, SEAL_COLOR, SEAL_LABEL, WEIGHT_LABEL } from '../lib/art';
import { Sheet } from '../components/Sheet';
import { Sprite } from '../components/Sprite';

type Props = {
  crate: PublicCrate;
  index: number;
  total: number;
  bid: number;
  /** Highest this lot may go right now: cap and coins remaining. */
  ceiling: number;
  cap: number;
  onChange: (value: number) => void;
  onPass: () => void;
  onClose: () => void;
};

export function LotSheet({
  crate,
  index,
  total,
  bid,
  ceiling,
  cap,
  onChange,
  onPass,
  onClose,
}: Props) {
  // The track always spans the 40-coin rule; the affordable ceiling is enforced
  // by the change handler, so the thumb never implies more than the coins left.
  const suggested = Math.max(0, Math.min(crate.suggestion, cap, ceiling));
  const fill = cap > 0 ? Math.min(100, (bid / cap) * 100) : 0;
  const tick = cap > 0 ? Math.min(100, (suggested / cap) * 100) : 0;

  return (
    <Sheet label={`Lot ${index + 1}, ${crate.consignor}`} onClose={onClose}>
      <div className="lot__head">
        <Sprite
          cell={{ src: portraitFor(crate.consignor) }}
          alt=""
          className="lot__portrait"
          box={120}
        />
        <div className="lot__meta">
          <span className="lot__caption">
            Lot {index + 1} of {total}
          </span>
          <h2 className="sheet__title lot__name">{crate.consignor}</h2>
          <span className="lot__caption">{crate.consignorNote}</span>
        </div>
      </div>

      <div className="lot__chips">
        <span className="chip">
          <span
            className="chip__dot"
            style={{ background: SEAL_COLOR[crate.seal] }}
            aria-hidden="true"
          />
          {SEAL_LABEL[crate.seal]}
        </span>
        <span className="chip">{WEIGHT_LABEL[crate.weight]}</span>
        <span className="chip">{crate.heat} rivals</span>
      </div>

      <div className="lot__rumor bubble">
        <img className="bubble__avatar" src="/assets/scene/concierge.png" alt="" draggable={false} />
        <p className="bubble__text">{crate.rumor}</p>
      </div>

      <div className="lot__bid">
        <span className="lot__amount" aria-hidden="true">
          {bid}
        </span>
        <span className="lot__cap">of {cap} max</span>
      </div>

      <div className="lot__slider">
        <div className="slider__track" aria-hidden="true">
          <div className="slider__fill" style={{ width: `${fill}%` }} />
        </div>
        <span
          className="slider__suggest"
          style={{ left: `calc(4px + (100% - 8px) * ${tick / 100})` }}
          aria-hidden="true"
        />
        <input
          className="slider__input"
          type="range"
          min={0}
          max={cap}
          step={1}
          value={bid}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-label={`Bid for ${crate.consignor}`}
          aria-valuetext={`${bid} of ${cap} coins`}
        />
      </div>

      {suggested > 0 && suggested !== bid && (
        <button type="button" className="lot__suggest-btn" onClick={() => onChange(suggested)}>
          Use suggested bid, {suggested}
        </button>
      )}

      <div className="lot__actions">
        <button type="button" className="btn btn--secondary" onClick={onPass}>
          Pass
        </button>
        <button type="button" className="btn btn--primary" onClick={onClose}>
          Done
        </button>
      </div>
    </Sheet>
  );
}
