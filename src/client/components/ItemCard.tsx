import type { Rarity, SealColor, Stamp } from '../../shared/api';
import { itemCell, SEAL_COLOR, SEAL_LABEL } from '../lib/art';
import { RARITY_WORD } from '../lib/economy';
import { StampMark } from './StampMark';
import { Sprite } from './Sprite';

export type CardItem = {
  itemId: string;
  name: string;
  rarity: Rarity;
  stamp: Stamp;
  worth: number;
  edition?: number;
  editions?: number;
};

const SEAL_BY_RARITY: Record<Rarity, SealColor> = {
  common: 'bone',
  rare: 'oxblood',
  legendary: 'gold',
  mythic: 'obsidian',
};

type Props = {
  item: CardItem;
  /** Show the wax-stamp slam. */
  stamped?: boolean;
  className?: string;
};

/** The collectible card. One shape for every rarity; only the trim changes. */
export function ItemCard({ item, stamped = false, className = '' }: Props) {
  const seal = SEAL_BY_RARITY[item.rarity];
  return (
    <article className={`itemcard itemcard--${item.rarity}${stamped ? ' is-stamped' : ''} ${className}`.trim()}>
      <header className="itemcard__head">
        <span className="itemcard__rarity">{RARITY_WORD[item.rarity]}</span>
        <span className="itemcard__edition">
          No. {item.edition ?? 1} / {item.editions ?? 40}
        </span>
      </header>

      <div className="itemcard__art">
        <span className="itemcard__tick itemcard__tick--tl" aria-hidden="true" />
        <span className="itemcard__tick itemcard__tick--tr" aria-hidden="true" />
        <span className="itemcard__tick itemcard__tick--bl" aria-hidden="true" />
        <span className="itemcard__tick itemcard__tick--br" aria-hidden="true" />
        <Sprite
          cell={itemCell(item.itemId, item.rarity)}
          alt=""
          className="itemcard__sprite"
          box={360}
        />
        {(item.rarity === 'legendary' || item.rarity === 'mythic') && (
          <span className="itemcard__foil" aria-hidden="true" />
        )}
        {stamped && (
          <StampMark stamp={item.stamp} className={`itemcard__stamp stamp--${item.stamp.toLowerCase()}`} />
        )}
      </div>

      <h2 className="itemcard__name">{item.name}</h2>

      <footer className="itemcard__foot">
        <span className="itemcard__worth">
          <span className="itemcard__worth-label">Worth</span>
          <span className="itemcard__worth-value">{item.worth}</span>
        </span>
        <span className="itemcard__seal">
          <span
            className="itemcard__dot"
            style={{ background: SEAL_COLOR[seal] }}
            aria-hidden="true"
          />
          {SEAL_LABEL[seal]}
        </span>
      </footer>
    </article>
  );
}
