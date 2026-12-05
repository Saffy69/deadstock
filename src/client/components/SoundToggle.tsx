type Props = {
  on: boolean;
  onToggle: () => void;
};

/** Icon-only sound toggle. Remembers its state across sessions. */
export function SoundToggle({ on, onToggle }: Props) {
  return (
    <button
      type="button"
      className="sound"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={on ? 'Mute sound' : 'Unmute sound'}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <path
          d="M4 9.5h3.2L12 5.6v12.8L7.2 14.5H4z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {on ? (
          <>
            <path d="M15.4 9.2a4 4 0 0 1 0 5.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M17.8 6.8a7.4 7.4 0 0 1 0 10.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </>
        ) : (
          <path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        )}
      </svg>
    </button>
  );
}
