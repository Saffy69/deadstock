import { crowns } from '../lib/economy';

type Props = {
  value: number;
  className?: string;
};

/** The persistent currency mark: a small brass crown. */
export function Crowns({ value, className = '' }: Props) {
  return (
    <span className={`crowns ${className}`.trim()}>
      <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true" focusable="false">
        <path
          d="M3 7.2l3.1 2.2L10 4l3.9 5.4L17 7.2v6.4H3z"
          fill="currentColor"
          stroke="rgba(26,18,13,0.55)"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </svg>
      <span>{crowns(value)}</span>
    </span>
  );
}
