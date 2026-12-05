import { COIN_FRAMES } from '../lib/art';
import { SpriteStrip } from './SpriteStrip';

type Props = {
  remaining: number;
  budget: number;
  pulse: boolean;
};

/** The status island: the one piece of chrome that is always in the world. */
export function Island({ remaining, budget, pulse }: Props) {
  const pct = budget > 0 ? Math.max(0, Math.min(100, (remaining / budget) * 100)) : 0;
  return (
    <div
      className={`island${pulse ? ' is-pulsing' : ''}`}
      role="status"
      aria-label={`${remaining} of ${budget} coins left`}
    >
      <div className="island__row">
        <SpriteStrip
          frames={COIN_FRAMES}
          box={72}
          durationMs={840}
          className="island__coin"
        />
        <span className="island__count">{remaining}</span>
        <span className="island__label">left</span>
      </div>
      <div className="island__bar" aria-hidden="true">
        <div className="island__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
