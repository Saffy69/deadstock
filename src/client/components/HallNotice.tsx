import type { Sheet } from '../../shared/api';
import { dayLabel } from '../../shared/days';

type Props = {
  /** A settled day waiting to be opened, or null. */
  result: Sheet | null;
  /** Days bid in a row, counting today. */
  streak: number;
  best: number;
  /** True once today's sheet is in, so the run is banked rather than pending. */
  locked: boolean;
  /** Already opened this result once; the button goes quiet. */
  seen: boolean;
  onOpenResults: () => void;
};

/**
 * The club's notice board.
 *
 * One card, not two: the settled day and the run are the same piece of news —
 * "here is where you stand today" — and two stacked pixel frames read as clutter
 * and push the hall down. Two rows on one plate stay legible at a third of the
 * height, and the single frame makes the block read as one centred object
 * instead of two left-heavy boxes.
 */
export function HallNotice({ result, streak, best, locked, seen, onOpenResults }: Props) {
  const count = Math.max(0, streak);
  const notches = Math.min(5, count);
  const wonCount = result ? result.results.filter((row) => row.won).length : 0;

  const streakLabel =
    count === 0
      ? 'No run yet'
      : locked
        ? `Day ${count} in a row`
        : `Day ${count} on the line`;

  if (!result && count === 0) return null;

  return (
    <div
      className={`notice${result ? ' has-result' : ''}${seen ? ' is-seen' : ''}`}
      role="status"
    >
      {result && (
        <div className="notice__row">
          <span className="notice__seal" aria-hidden="true" />
          <span className="notice__body">
            <span className="notice__eyebrow">{dayLabel(result.day)} settled</span>
            <span className="notice__line">
              {wonCount > 0
                ? `${wonCount} lot${wonCount === 1 ? '' : 's'} came to you`
                : 'Nothing came to you'}
            </span>
          </span>
          <button
            type="button"
            className="notice__cta"
            onClick={onOpenResults}
            aria-label={`Open the ${dayLabel(result.day)} results`}
          >
            Open
          </button>
        </div>
      )}

      {result && count > 0 && <span className="notice__rule" aria-hidden="true" />}

      {count > 0 && (
        <div className="notice__row notice__row--streak">
          <span className="notice__notches" aria-hidden="true">
            {Array.from({ length: 5 }, (_, notch) => (
              <span key={notch} className={`notice__notch${notch < notches ? ' is-lit' : ''}`} />
            ))}
          </span>
          <span className="notice__body">
            <span className="notice__streaklabel">{streakLabel}</span>
          </span>
          {best > count && <span className="notice__best">Best {best}</span>}
        </div>
      )}
    </div>
  );
}
