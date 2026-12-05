import type { AvatarId } from '../../shared/profile';

type Props = {
  avatarId: AvatarId;
  accent?: string | undefined;
  className?: string | undefined;
};

type Spec = {
  bg: string;
  skin: string;
  skinShade: string;
  hair: string;
  coat: string;
  coatShade: string;
  shirt: string;
  accessory: 'pin' | 'monocle' | 'pearl' | 'cap' | 'bowler' | 'loupe' | 'hood' | 'tophat';
  hairStyle: 'bangs' | 'parted' | 'bob' | 'short' | 'stache';
};

const SPECS: Record<AvatarId, Spec> = {
  classic: {
    bg: '#10261E',
    skin: '#D6A67D',
    skinShade: '#B6835C',
    hair: '#3E2514',
    coat: '#1E5240',
    coatShade: '#153C2F',
    shirt: '#EFE2C0',
    accessory: 'pin',
    hairStyle: 'bangs',
  },
  archivist: {
    bg: '#1D1824',
    skin: '#E4BA95',
    skinShade: '#C2936D',
    hair: '#D9D2C0',
    coat: '#4A2E1F',
    coatShade: '#321D12',
    shirt: '#A3302A',
    accessory: 'monocle',
    hairStyle: 'parted',
  },
  curator: {
    bg: '#142E25',
    skin: '#DDB089',
    skinShade: '#BB8B65',
    hair: '#7D2F24',
    coat: '#265E4B',
    coatShade: '#1A4235',
    shirt: '#EFE2C0',
    accessory: 'pearl',
    hairStyle: 'bob',
  },
  captain: {
    bg: '#152536',
    skin: '#CFA079',
    skinShade: '#A97852',
    hair: '#4B3A2C',
    coat: '#293E54',
    coatShade: '#1B2A3A',
    shirt: '#C99A3E',
    accessory: 'cap',
    hairStyle: 'short',
  },
  clerk: {
    bg: '#17231E',
    skin: '#E3B994',
    skinShade: '#BF916A',
    hair: '#2D241E',
    coat: '#3C322C',
    coatShade: '#261E19',
    shirt: '#D8CDB0',
    accessory: 'bowler',
    hairStyle: 'short',
  },
  jeweler: {
    bg: '#241416',
    skin: '#D5A379',
    skinShade: '#B17D54',
    hair: '#241B18',
    coat: '#5D2320',
    coatShade: '#3E1513',
    shirt: '#EFE2C0',
    accessory: 'loupe',
    hairStyle: 'stache',
  },
  mystic: {
    bg: '#191326',
    skin: '#C89B7B',
    skinShade: '#9F7457',
    hair: '#1A1526',
    coat: '#36264E',
    coatShade: '#231736',
    shirt: '#4FA58F',
    accessory: 'hood',
    hairStyle: 'bangs',
  },
  dandy: {
    bg: '#231414',
    skin: '#E6BE9B',
    skinShade: '#C49874',
    hair: '#322017',
    coat: '#6F1F1B',
    coatShade: '#4B1210',
    shirt: '#EFE2C0',
    accessory: 'tophat',
    hairStyle: 'parted',
  },
};

/** Sharp 24x24 pixel-art collector portrait matching Deadstock's hall characters. */
export function PixelAvatar({ avatarId, accent, className = '' }: Props) {
  const s = SPECS[avatarId] ?? SPECS.classic;
  const bg = accent ? `${s.bg}` : s.bg;

  return (
    <svg
      viewBox="0 0 24 24"
      className={`pxavatar ${className}`.trim()}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* Background & soft corner shade */}
      <rect x="0" y="0" width="24" height="24" fill={bg} />
      {accent && <rect x="0" y="0" width="24" height="2" fill={accent} opacity="0.28" />}

      {/* Coat & shoulders */}
      <rect x="4" y="16" width="16" height="8" fill={s.coat} />
      <rect x="5" y="18" width="2" height="6" fill={s.coatShade} />
      <rect x="17" y="18" width="2" height="6" fill={s.coatShade} />

      {/* Cravat / shirt vee */}
      <rect x="10" y="16" width="4" height="2" fill={s.shirt} />
      <rect x="11" y="18" width="2" height="3" fill={s.shirt} />

      {/* Neck & face */}
      <rect x="9" y="14" width="6" height="2" fill={s.skinShade} />
      <rect x="7" y="7" width="10" height="8" fill={s.skin} />
      <rect x="6" y="10" width="1" height="2" fill={s.skinShade} />
      <rect x="17" y="10" width="1" height="2" fill={s.skinShade} />

      {/* Eyes & brow */}
      <rect x="9" y="9" width="2" height="2" fill="#1A120D" />
      <rect x="13" y="9" width="2" height="2" fill="#1A120D" />
      <rect x="10" y="13" width="4" height="1" fill="#8C593C" />

      {/* Hair styles */}
      {s.hairStyle === 'bangs' && (
        <>
          <rect x="6" y="4" width="12" height="4" fill={s.hair} />
          <rect x="7" y="3" width="10" height="1" fill={s.hair} />
          <rect x="6" y="8" width="2" height="2" fill={s.hair} />
          <rect x="16" y="8" width="2" height="2" fill={s.hair} />
        </>
      )}
      {s.hairStyle === 'parted' && (
        <>
          <rect x="7" y="4" width="10" height="3" fill={s.hair} />
          <rect x="8" y="3" width="8" height="1" fill={s.hair} />
          <rect x="6" y="6" width="2" height="4" fill={s.hair} />
          <rect x="16" y="6" width="2" height="4" fill={s.hair} />
          <rect x="11" y="5" width="1" height="2" fill="#FFFFFF" opacity="0.22" />
        </>
      )}
      {s.hairStyle === 'bob' && (
        <>
          <rect x="6" y="4" width="12" height="3" fill={s.hair} />
          <rect x="8" y="3" width="8" height="1" fill={s.hair} />
          <rect x="5" y="6" width="2" height="7" fill={s.hair} />
          <rect x="17" y="6" width="2" height="7" fill={s.hair} />
        </>
      )}
      {s.hairStyle === 'short' && (
        <>
          <rect x="7" y="5" width="10" height="2" fill={s.hair} />
          <rect x="6" y="7" width="1" height="3" fill={s.hair} />
          <rect x="17" y="7" width="1" height="3" fill={s.hair} />
        </>
      )}
      {s.hairStyle === 'stache' && (
        <>
          <rect x="7" y="4" width="10" height="3" fill={s.hair} />
          <rect x="6" y="7" width="1" height="3" fill={s.hair} />
          <rect x="17" y="7" width="1" height="3" fill={s.hair} />
          <rect x="9" y="12" width="6" height="1" fill={s.hair} />
        </>
      )}

      {/* Signature accessories */}
      {s.accessory === 'pin' && (
        <>
          <rect x="15" y="19" width="2" height="2" fill="#C99A3E" />
          <rect x="15" y="19" width="1" height="1" fill="#F3DFAE" />
        </>
      )}
      {s.accessory === 'monocle' && (
        <>
          <rect x="12" y="8" width="4" height="4" fill="none" stroke="#C99A3E" strokeWidth="1" />
          <rect x="13" y="9" width="2" height="2" fill="#9EE2D0" opacity="0.35" />
          <rect x="15" y="12" width="1" height="4" fill="#C99A3E" />
        </>
      )}
      {s.accessory === 'pearl' && (
        <>
          <rect x="6" y="12" width="1" height="2" fill="#F3DFAE" />
          <rect x="17" y="12" width="1" height="2" fill="#F3DFAE" />
          <rect x="15" y="18" width="2" height="2" fill="#C99A3E" />
        </>
      )}
      {s.accessory === 'cap' && (
        <>
          <rect x="6" y="3" width="12" height="3" fill="#1C2C3D" />
          <rect x="5" y="6" width="14" height="1" fill="#111A24" />
          <rect x="11" y="4" width="2" height="1" fill="#F3DFAE" />
          <rect x="9" y="13" width="6" height="2" fill={s.hair} />
          <rect x="5" y="16" width="2" height="1" fill="#C99A3E" />
          <rect x="17" y="16" width="2" height="1" fill="#C99A3E" />
        </>
      )}
      {s.accessory === 'bowler' && (
        <>
          <rect x="8" y="2" width="8" height="3" fill="#2A201B" />
          <rect x="5" y="5" width="14" height="1" fill="#1A120D" />
          <rect x="8" y="4" width="8" height="1" fill="#A3302A" />
          <rect x="9" y="9" width="2" height="2" fill="#77B9A8" opacity="0.3" />
          <rect x="13" y="9" width="2" height="2" fill="#77B9A8" opacity="0.3" />
        </>
      )}
      {s.accessory === 'loupe' && (
        <>
          <rect x="7" y="8" width="11" height="1" fill="#1A120D" />
          <rect x="13" y="8" width="3" height="3" fill="#C99A3E" />
          <rect x="14" y="9" width="2" height="2" fill="#5ED4B8" />
        </>
      )}
      {s.accessory === 'hood' && (
        <>
          <rect x="5" y="3" width="14" height="3" fill="#231736" />
          <rect x="5" y="5" width="2" height="11" fill="#2D1E45" />
          <rect x="17" y="5" width="2" height="11" fill="#2D1E45" />
          <rect x="11" y="18" width="2" height="2" fill="#F3DFAE" />
        </>
      )}
      {s.accessory === 'tophat' && (
        <>
          <rect x="8" y="1" width="8" height="4" fill="#1A120D" />
          <rect x="8" y="4" width="8" height="1" fill="#A3302A" />
          <rect x="5" y="5" width="14" height="1" fill="#2D241E" />
          <rect x="15" y="18" width="2" height="3" fill="#F3DFAE" />
        </>
      )}
    </svg>
  );
}
