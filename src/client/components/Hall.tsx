import type { CrateResultView, PublicCrate } from '../../shared/api';
import { AVATAR_COLORS, CRATE, HALL, OPEN_CRATE, SEATS, SEAL_LABEL, WEIGHT_LABEL } from '../lib/art';
import { Sprite } from './Sprite';

type Props = {
  crates: PublicCrate[];
  bids: number[];
  active: number | null;
  locked: boolean;
  results?: CrateResultView[] | null | undefined;
  now: Date;
  onOpen: (index: number) => void;
  onInspectResult?: ((row: CrateResultView) => void) | undefined;
};

function clockHands(now: Date): { hour: number; minute: number } {
  const minutes = now.getUTCMinutes();
  const hours = now.getUTCHours() % 12;
  return {
    hour: (hours + minutes / 60) * 30,
    minute: minutes * 6,
  };
}

/** The hall: static pixel room, five lots standing in it. */
export function Hall({
  crates,
  bids,
  active,
  locked,
  results = null,
  now,
  onOpen,
  onInspectResult,
}: Props) {
  const hands = clockHands(now);

  return (
    <div className="scene">
      <div className="art">
        <img className="art__hall" src={HALL} alt="" draggable={false} />
        <div
          className="clock"
          style={{ left: '30.9%', top: '22.7%', width: '9.1%' }}
          aria-hidden="true"
        >
          {/* crispEdges keeps the hands aliased so they stay on the pixel grid. */}
          <svg className="clock__face" viewBox="0 0 20 20" shapeRendering="crispEdges">
            <rect
              x="9"
              y="4"
              width="2"
              height="6"
              fill="#3b2e22"
              transform={`rotate(${hands.hour} 10 10)`}
            />
            <rect
              x="9"
              y="2"
              width="2"
              height="8"
              fill="var(--ink)"
              transform={`rotate(${hands.minute} 10 10)`}
            />
          </svg>
        </div>

        {crates.map((crate, index) => {
          const seat = SEATS[index];
          if (!seat) return null;
          const bid = bids[index] ?? 0;
          const faces = Math.min(crate.heat, 5);
          const isOpen = active === index;
          const settledRow = results?.find((entry) => entry.index === crate.index);
          const settled = Boolean(settledRow && locked);

          return (
            <div
              key={crate.index}
              className={`seat seat--${seat.row}${isOpen ? ' is-open' : ''}${
                settled ? (settledRow?.won ? ' is-won' : ' is-lost') : ''
              }`}
              style={{
                left: `${seat.left * 100}%`,
                bottom: `${seat.bottom * 100}%`,
                width: `${seat.width * 100}%`,
              }}
            >
              <button
                type="button"
                className="seat__hit"
                onClick={() => {
                  if (settled && settledRow && onInspectResult) {
                    onInspectResult(settledRow);
                    return;
                  }
                  if (!locked) onOpen(index);
                }}
                disabled={locked && !settled}
                aria-label={
                  settled && settledRow
                    ? `Lot ${index + 1}. ${settledRow.won ? 'Won' : 'Passed'}: ${settledRow.revealed.name}. Tap to inspect.`
                    : `Lot ${index + 1}. ${SEAL_LABEL[crate.seal]}. ${WEIGHT_LABEL[crate.weight]}. ${crate.heat} rivals bidding. Your bid ${bid}.`
                }
              >
                {!settled && crate.heat > 0 && (
                  <span className="stack" aria-hidden="true">
                    <span className="stack__faces">
                      {Array.from({ length: faces }, (_, face) => (
                        <span
                          key={face}
                          className="stack__face"
                          style={{
                            background:
                              AVATAR_COLORS[(index + face) % AVATAR_COLORS.length] ?? AVATAR_COLORS[0],
                          }}
                        />
                      ))}
                    </span>
                    <span className="stack__count">{crate.heat}</span>
                  </span>
                )}
                <span className="seat__shadow" aria-hidden="true" />
                <Sprite
                  cell={settled ? OPEN_CRATE : CRATE[crate.seal]}
                  alt=""
                  className={`seat__crate${settled ? ' is-opened' : ''}`}
                  box={420}
                />
                {settled && settledRow ? (
                  <span className={`seat__chip seat__chip--settled${settledRow.won ? ' is-won' : ' is-passed'}`}>
                    {settledRow.won ? `+${settledRow.revealed.value}` : 'Outbid'}
                  </span>
                ) : (
                  <span className={`seat__chip${bid > 0 ? '' : ' is-empty'}`}>
                    {bid > 0 ? bid : '—'}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
