import type { ReactNode } from 'react';

type Props = {
  title: string;
  onBack: () => void;
  right?: ReactNode;
  /** A screen medallion shown before the title. */
  logo?: ReactNode;
};

/** Page header: emblem or back, title, one thing on the right. */
export function BackBar({ title, onBack, right, logo }: Props) {
  return (
    <header className="backbar">
      <button type="button" className="backbar__back" onClick={onBack} aria-label="Back to the club">
        <span aria-hidden="true">‹</span>
      </button>
      {logo && <span className="backbar__logo">{logo}</span>}
      <h1 className="backbar__title">{title}</h1>
      {right && <span className="backbar__right">{right}</span>}
    </header>
  );
}
