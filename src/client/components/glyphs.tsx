import type { ReactNode } from 'react';

type G = {
  className?: string | undefined;
  title?: string | undefined;
  size?: number | undefined;
};

type SvgProps = {
  children: ReactNode;
  size?: number | undefined;
  className?: string | undefined;
  label?: string | undefined;
};

function Svg({ children, size = 22, className, label }: SvgProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      aria-hidden={label === undefined}
      role={label === undefined ? undefined : 'img'}
      focusable="false"
    >
      {label !== undefined && <title>{label}</title>}
      {children}
    </svg>
  );
}

const PX = { shapeRendering: 'crispEdges' as const };

/** Loupe: the inspect action. */
export function IconLoupe({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <circle cx="10.5" cy="10.5" r="6.25" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <path d="M15.2 15.2 21 21" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
        <path d="M8.4 9.6h4.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M10.5 7.4v4.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </Svg>
  );
}

/** Pin: wear / insignia. */
export function IconPin({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <circle cx="12" cy="9.4" r="5.4" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1.2" />
        <circle cx="12" cy="9.4" r="2.1" fill="#EFE2C0" />
        <path d="M8.2 15.4 4 22l5.4-3.4z" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1" />
        <path d="M12 14.8v7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </Svg>
  );
}

/** Tag: sell / market. */
export function IconTag({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <path d="M3 5h13l5 7-9 7-9-9z" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1.4" />
        <circle cx="7.4" cy="9.4" r="1.5" fill="#EFE2C0" />
        <path d="M8.6 13.4l3.6-3.6" stroke="#EFE2C0" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </Svg>
  );
}

/** Gavel: auction. */
export function IconGavel({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <path d="M6 2.6 13.4 10" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        <rect x="3.6" y="8.4" width="6.8" height="4.6" rx="1.2" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1.2" />
        <path d="M13.6 10l4.6-4.6 2 2-4.6 4.6z" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1.2" />
        <path d="M7 13.4v4.4M4.4 21h8h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </Svg>
  );
}

/** Clock: closes in / age. */
export function IconClock({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" strokeWidth="2.2" />
        <path d="M12 7.2V12l3.2 2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </g>
    </Svg>
  );
}

/** Boards: leaderboards emblem glyph. */
export function IconBoards({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <path d="M4 18.4V8.8h3.4v9.6zM10.3 18.4V4.8h3.4v13.6zM16.6 18.4v-6.4H20v6.4z" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1.1" />
        <path d="M4 20.2h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M5.6 6.8l1-1.8 1 1.8zM11.9 2.8l1-1.8 1 1.8zM18.2 9.6l1-1.8 1 1.8z" fill="currentColor" />
      </g>
    </Svg>
  );
}

/** Bust: profile emblem glyph. */
export function IconBust({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <circle cx="12" cy="8.8" r="4.6" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1.2" />
        <path d="M4.4 21c0.4-4.6 3.4-7 7.6-7s7.2 2.4 7.6 7z" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1.2" />
        <circle cx="12" cy="8.8" r="1.7" fill="#EFE2C0" />
      </g>
    </Svg>
  );
}

/** Box: collection / lots. */
export function IconBox({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <path d="M3 8.2l9-4.4 9 4.4v7.6l-9 4.4-9-4.4z" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1.3" />
        <path d="M3 8.2l9 4.4 9-4.4" fill="none" stroke="rgba(26,18,13,0.45)" strokeWidth="1.3" />
        <path d="M12 12.6v7.6" stroke="rgba(26,18,13,0.45)" strokeWidth="1.3" />
        <path d="M12 8.2l6.6-3.2" stroke="rgba(26,18,13,0.45)" strokeWidth="1.3" />
      </g>
    </Svg>
  );
}

/** Cabinet case: cabinet value. */
export function IconCabinet({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <rect x="4" y="8" width="16" height="12" rx="1.6" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1.3" />
        <rect x="4" y="3" width="16" height="4.6" rx="1.4" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1.3" />
        <rect x="7" y="11" width="3.4" height="3.4" rx="0.8" fill="#EFE2C0" />
        <rect x="13.6" y="11" width="3.4" height="3.4" rx="0.8" fill="#EFE2C0" />
      </g>
    </Svg>
  );
}

/** Coin: worth / coins. */
export function IconCoin({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <circle cx="12" cy="12" r="8.4" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1.3" />
        <circle cx="12" cy="12" r="5.6" fill="none" stroke="rgba(26,18,13,0.35)" strokeWidth="1.2" />
        <path d="M12 9v6M10 10.4h3a1.4 1.4 0 0 1 0 2.8h-2a1.4 1.4 0 0 0 0 2.8h3" stroke="#EFE2C0" strokeWidth="1.5" strokeLinecap="round" />
      </g>
    </Svg>
  );
}

/** Trend arrow. */
export function IconTrend({ className, size, up = true, title }: G & { up?: boolean }) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <path
          d={up ? 'M4 16l5.4-5.2 3.4 3.2 7-6.6' : 'M4 9l5.4 5.2 3.4-3.2 7 6.6'}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d={up ? 'M16.6 7.4h3.2v3.2' : 'M16.6 16.8h3.2v-3.2'} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </g>
    </Svg>
  );
}

/** Spark: analysis / quality. */
export function IconSpark({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <path d="M12 2.6l1.6 4.2 4.2 1.6-4.2 1.6L12 14.2l-1.6-4.2-4.2-1.6 4.2-1.6z" fill="currentColor" stroke="rgba(26,18,13,0.45)" strokeWidth="1" />
        <path d="M18.8 14.6l0.9 2.3 2.3 0.9-2.3 0.9-0.9 2.3-0.9-2.3-2.3-0.9 2.3-0.9z" fill="currentColor" opacity="0.75" />
        <path d="M5.2 15.4l0.7 1.8 1.8 0.7-1.8 0.7-0.7 1.8-0.7-1.8-1.8-0.7 1.8-0.7z" fill="currentColor" opacity="0.55" />
      </g>
    </Svg>
  );
}

/** Stamp square: authenticity verdict. */
export function IconStamp({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <rect x="3" y="3" width="18" height="18" rx="3" fill="currentColor" stroke="rgba(26,18,13,0.5)" strokeWidth="1.4" />
        <rect x="6.4" y="6.4" width="11.2" height="11.2" rx="1.6" fill="none" stroke="rgba(239,226,192,0.9)" strokeWidth="1.6" />
        <path d="M9.2 12l2 2 3.6-4" fill="none" stroke="#EFE2C0" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </Svg>
  );
}

/** Seal circle: authenticity dot on card. */
export function IconSeal({ className, size, title }: G) {
  return (
    <Svg size={size} className={className} label={title}>
      <g {...PX}>
        <circle cx="12" cy="12" r="8.6" fill="currentColor" stroke="rgba(26,18,13,0.5)" strokeWidth="1.4" />
        <circle cx="12" cy="12" r="5" fill="none" stroke="rgba(239,226,192,0.85)" strokeWidth="1.6" />
        <circle cx="12" cy="12" r="1.7" fill="#EFE2C0" />
      </g>
    </Svg>
  );
}
