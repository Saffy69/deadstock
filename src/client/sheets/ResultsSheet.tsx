import { showToast } from '@devvit/web/client';
import type { LockResponse, SealColor } from '../../shared/api';
import { SEAL_COLOR } from '../lib/art';
import { collectorsEye, dayLabel, eyeLine, shareText, signed } from '../lib/format';
import { useCountUp } from '../lib/hooks';
import { Sheet } from '../components/Sheet';

export type LockedResult = Extract<LockResponse, { type: 'locked' }>;

type Props = {
  result: LockedResult;
  day: string;
  seals: SealColor[];
  bids: number[];
  onReplay: () => void;
  onPullDown: () => void;
};

async function copy(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function ResultsSheet({ result, day, seals, bids, onReplay, onPullDown }: Props) {
  const net = useCountUp(result.profit);
  const won = result.results.filter((row) => row.won).length;
  const eye = collectorsEye(bids, result.results.map((row) => row.revealed.value));

  return (
    <Sheet
      label="Settled result"
      onClose={onPullDown}
      dismissible
      className="results"
    >
      <div className="results__head">
        <p className="results__eyebrow">
          Settled {dayLabel(result.day)}. Every bid on the day was in the book.
        </p>
        <button
          type="button"
          className="results__pull"
          onClick={onPullDown}
          aria-label="Pull results down to view opened crates"
        >
          <span aria-hidden="true">⌄</span>
          <span>Hall</span>
        </button>
      </div>

      <div className="results__hero">
        <span className={`results__net${result.profit < 0 ? ' is-loss' : ''}`} aria-hidden="true">
          {signed(net)}
        </span>
        <span className="results__unit">
          coins today · {won} of {result.results.length} won · {dayLabel(day)}
        </span>
      </div>

      <ul className="results__rows">
        {result.results.map((row, index) => (
          <li
            key={row.index}
            className={`results__row results__row--${row.revealed.rarity}${row.won ? ' is-won' : ''}`}
            style={{ animationDelay: `${index * 110}ms` }}
          >
            <span
              className="results__dot"
              style={{ background: SEAL_COLOR[seals[row.index] ?? 'bone'] }}
              aria-hidden="true"
            />
            <span className="results__name" title={row.revealed.name}>
              {row.revealed.name}
            </span>
            <span className={`results__state${row.won ? ' is-won' : ''}`}>
              {row.won ? 'Won' : 'Passed'}
            </span>
            <span className="results__net-cell">{row.won ? signed(row.profit) : '0'}</span>
          </li>
        ))}
      </ul>

      <div className="results__eye">
        <span className="results__eye-num">{eye}</span>
        <div>
          <span className="results__unit">Collector&rsquo;s Eye</span>
          <p className="results__eye-line">{eyeLine(eye)}</p>
        </div>
      </div>

      <div className="results__actions">
        <button type="button" className="btn btn--secondary" onClick={onReplay}>
          Replay
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => {
            const text = shareText(day, result, seals);
            void copy(text).then((ok) => {
              showToast(ok ? 'Daily haul copied' : 'Could not copy the haul');
            });
          }}
        >
          Share daily haul
        </button>
      </div>
    </Sheet>
  );
}
