import { useMemo, useState } from 'react';
import type { Rarity } from '../../shared/api';
import type { Item } from '../lib/economy';
import { collectionValue, crowns } from '../lib/economy';

/** The chip row is fixed width at 360px, so the long word is shortened. */
const FILTER_WORD: Record<Filter, string> = {
  all: 'All',
  common: 'Common',
  rare: 'Rare',
  legendary: 'Legend',
  mythic: 'Mythic',
};
import { Crowns } from '../components/Crowns';
import { IconBox, IconCabinet, IconStamp } from '../components/glyphs';
import { ItemTile } from '../components/ItemTile';
import { BackBar } from '../components/BackBar';
import { ItemSheet } from '../sheets/ItemSheet';

type Props = {
  items: Item[];
  balance: number;
  badges: string[];
  onBack: () => void;
  onWear: (uid: string) => void;
  onList: (uid: string, price: number) => void;
  onSellNow: (uid: string) => void;
  onAuction: (uid: string, start: number, reserve: number) => void;
};

type Filter = 'all' | Rarity;

const FILTERS: Filter[] = ['all', 'common', 'rare', 'legendary', 'mythic'];

export function Collection({
  items,
  balance,
  badges,
  onBack,
  onWear,
  onList,
  onSellNow,
  onAuction,
}: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Item | null>(null);

  const shown = useMemo(
    () =>
      (filter === 'all' ? items : items.filter((item) => item.rarity === filter))
        .slice()
        .sort((a, b) => b.resale - a.resale),
    [items, filter]
  );

  const worth = collectionValue(items);

  return (
    <div className="app page">
      <BackBar title="Collection" onBack={onBack} right={<Crowns value={balance} />} />

      <div className="page__body">
        <div className="page__stats">
          <div className="stat" aria-label={`${items.length} lots owned`}>
            <IconBox className="stat__icon" />
            <span className="stat__value pixel">{items.length}</span>
          </div>
          <div className="stat" aria-label={`${crowns(worth)} crowns in the cabinet`}>
            <IconCabinet className="stat__icon" />
            <span className="stat__value pixel">{crowns(worth)}</span>
          </div>
          <div className="stat" aria-label={`${items.filter((item) => item.stamp !== 'AUTHENTIC').length} doubtful lots`}>
            <IconStamp className="stat__icon" />
            <span className="stat__value pixel">
              {items.filter((item) => item.stamp !== 'AUTHENTIC').length}
            </span>
          </div>
        </div>

        <div className="chips chips--scroll" role="tablist" aria-label="Filter by rarity">
          {FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              className={`chip chip--tab chip--${value}${filter === value ? ' is-on' : ''}`}
              onClick={() => setFilter(value)}
            >
              {FILTER_WORD[value]}
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <p className="empty">Nothing here yet. Win a lot, buy one, or trade for it.</p>
        ) : (
          <div key={filter} className="grid grid--items">
            {shown.map((item) => (
              <ItemTile
                key={item.uid}
                item={item}
                worn={badges.includes(item.uid)}
                onClick={() => setOpen(item)}
              />
            ))}
          </div>
        )}
      </div>

      {open && (
        <ItemSheet
          item={open}
          onClose={() => setOpen(null)}
          onWear={() => onWear(open.uid)}
          wearing={badges.includes(open.uid)}
          onList={(price) => onList(open.uid, price)}
          onSellNow={() => {
            onSellNow(open.uid);
            setOpen(null);
          }}
          onAuction={(start, reserve) => onAuction(open.uid, start, reserve)}
        />
      )}
    </div>
  );
}
