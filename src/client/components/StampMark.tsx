import type { Stamp } from '../../shared/api';

type Props = {
  stamp: Stamp;
  className?: string;
};

const WORD: Record<Stamp, string> = {
  AUTHENTIC: 'Authentic',
  CURSED: 'Cursed',
  FORGERY: 'Forgery',
};

/** The wax verdict, slammed onto a card. */
export function StampMark({ stamp, className = '' }: Props) {
  return (
    <span
      className={`stampmark stampmark--${stamp.toLowerCase()} ${className}`.trim()}
      aria-label={WORD[stamp]}
    >
      {WORD[stamp]}
    </span>
  );
}
