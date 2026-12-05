import { IconBoards, IconBust } from './glyphs';
import { IconRostrum } from './RostrumIcon';

type Props = {
  kind: 'leaders' | 'profile' | 'rostrum';
  size?: number;
  className?: string;
};

/** A screen's own medallion. One per club room. */
export function Emblem({ kind, size = 76, className = '' }: Props) {
  const leaders = kind === 'leaders';
  const rostrum = kind === 'rostrum';
  return (
    <span
      className={`emblem ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width={size} height={size}>
        <defs>
          <radialGradient id={`emblem-${kind}`} cx="50%" cy="34%" r="75%">
            <stop offset="0%" stopColor={leaders ? '#E3B763' : rostrum ? '#D48252' : '#C98A5A'} />
            <stop offset="55%" stopColor={rostrum ? '#8F4826' : '#A97A33'} />
            <stop offset="100%" stopColor={rostrum ? '#4E1F14' : '#5C3B17'} />
          </radialGradient>
          <linearGradient id={`emblem-ring-${kind}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F3DFAE" />
            <stop offset="50%" stopColor="#B98F45" />
            <stop offset="100%" stopColor="#6E4A20" />
          </linearGradient>
        </defs>
        <circle cx="12" cy="12" r="11" fill={`url(#emblem-${kind})`} stroke={`url(#emblem-ring-${kind})`} strokeWidth="1.6" />
        <circle cx="12" cy="12" r="8.6" fill="none" stroke="rgba(239,226,192,0.4)" strokeWidth="0.7" strokeDasharray="1.4 1.1" />
        <circle cx="12" cy="12" r="7.1" fill="rgba(26,18,13,0.45)" stroke="rgba(239,226,192,0.28)" strokeWidth="0.6" />
        <g transform="translate(7.7 7.7)" style={{ color: '#EFE2C0' }}>
          {leaders ? <IconBoards size={8.6} /> : rostrum ? <IconRostrum size={8.6} /> : <IconBust size={8.6} />}
        </g>
      </svg>
    </span>
  );
}
