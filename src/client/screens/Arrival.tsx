import { useEffect, useState } from 'react';

type Props = {
  quick: boolean;
  onDone: () => void;
};

/** Doors open on the hall. Skippable at any point. */
export function Arrival({ quick, onDone }: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const a = window.setTimeout(() => setOpen(true), quick ? 150 : 650);
    const b = window.setTimeout(onDone, quick ? 1100 : 3000);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [quick, onDone]);

  return (
    <div
      className={`arrival${open ? ' is-open' : ''}`}
      role="button"
      tabIndex={0}
      onClick={onDone}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onDone();
        }
      }}
      aria-label="Enter the hall"
    >
      <span className="arrival__glow" aria-hidden="true" />
      <span className="arrival__center">
        <span className="arrival__word">DEADSTOCK</span>
        <span className="arrival__sub">Private auction · doors open at midnight</span>
      </span>
      <div className="arrival__doors" aria-hidden="true">
        <div className="arrival__door arrival__door--l" />
        <div className="arrival__door arrival__door--r" />
      </div>
    </div>
  );
}
