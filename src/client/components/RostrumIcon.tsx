type DioramaProps = {
  className?: string | undefined;
};

type IconProps = {
  size?: number | undefined;
  className?: string | undefined;
};

/**
 * Pixel-art auction rostrum diorama for the Menu display case: walnut lectern,
 * crimson velvet runner, engraved brass plaque, open ledger, and gleaming bell.
 */
export function RostrumDiorama({ className = '' }: DioramaProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={`rostrum-art ${className}`.trim()}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* Brass sounding bell & raised mallet resting on the lectern desk */}
      <rect x="12" y="8" width="6" height="1" fill="#1A120D" />
      <rect x="11" y="9" width="8" height="4" fill="#C99A3E" />
      <rect x="13" y="9" width="2" height="3" fill="#F3DFAE" />
      <rect x="14" y="7" width="2" height="2" fill="#F3DFAE" />
      <rect x="10" y="13" width="10" height="2" fill="#6E4A20" />

      {/* Open crimson & cream lot ledger beside the bell */}
      <rect x="21" y="10" width="9" height="5" fill="#1A120D" />
      <rect x="22" y="11" width="3" height="3" fill="#EFE2C0" />
      <rect x="26" y="11" width="3" height="3" fill="#D8C9A3" />
      <rect x="25" y="11" width="1" height="3" fill="#A3302A" />

      {/* Slanted walnut lectern top molding */}
      <rect x="8" y="15" width="24" height="2" fill="#1A120D" />
      <rect x="9" y="16" width="22" height="2" fill="#7A5136" />
      <rect x="10" y="18" width="20" height="2" fill="#4A2E1F" />
      <rect x="10" y="18" width="20" height="1" fill="#C99A3E" />

      {/* Main mahogany column */}
      <rect x="11" y="20" width="18" height="12" fill="#1A120D" />
      <rect x="12" y="20" width="16" height="12" fill="#4A2E1F" />
      <rect x="12" y="20" width="2" height="12" fill="#6B4630" />
      <rect x="26" y="20" width="2" height="12" fill="#2F1C12" />

      {/* Draped oxblood velvet runner down the center + brass plaque */}
      <rect x="16" y="19" width="8" height="11" fill="#A3302A" />
      <rect x="16" y="19" width="2" height="11" fill="#6F1F1B" />
      <rect x="22" y="19" width="2" height="11" fill="#6F1F1B" />
      <rect x="17" y="30" width="2" height="1" fill="#C99A3E" />
      <rect x="21" y="30" width="2" height="1" fill="#C99A3E" />
      <rect x="17" y="22" width="6" height="4" fill="#C99A3E" />
      <rect x="18" y="23" width="4" height="2" fill="#F3DFAE" />

      {/* Stepped oak & brass plinth base */}
      <rect x="9" y="32" width="22" height="2" fill="#6B4630" />
      <rect x="8" y="34" width="24" height="2" fill="#2F1C12" />
      <rect x="7" y="36" width="26" height="1" fill="#1A120D" />

      {/* Brass glint */}
      <rect x="8" y="8" width="1" height="2" fill="#F3DFAE" />
      <rect x="7" y="9" width="3" height="1" fill="#F3DFAE" />
      <rect x="30" y="7" width="1" height="2" fill="#C99A3E" />
      <rect x="29" y="8" width="3" height="1" fill="#C99A3E" />
    </svg>
  );
}

/** Crisp emblem-size lectern + auction bell silhouette for Rostrum headers. */
export function IconRostrum({ size = 22, className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {/* Sounding bell cap */}
      <rect x="10" y="3" width="4" height="1" fill="currentColor" />
      <rect x="9" y="4" width="6" height="3" fill="currentColor" />
      <rect x="8" y="7" width="8" height="1" fill="currentColor" />
      {/* Lectern desk rim */}
      <rect x="4" y="9" width="16" height="2" fill="currentColor" />
      {/* Pedestal column & runner inset */}
      <rect x="6" y="11" width="12" height="8" fill="currentColor" />
      <rect x="10" y="12" width="4" height="5" fill="#1A120D" opacity="0.45" />
      <rect x="11" y="13" width="2" height="2" fill="#EFE2C0" />
      {/* Stepped base */}
      <rect x="4" y="19" width="16" height="2" fill="currentColor" />
    </svg>
  );
}
