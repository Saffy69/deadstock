import type { Item } from '../lib/economy';
import { crowns, RARITY_WORD } from '../lib/economy';
import { itemCell } from '../lib/art';
import { Sprite } from './Sprite';

type Props = {
  item: Item;
  onClick?: () => void;
  selected?: boolean;
  worn?: boolean;
};

/** Cabinet tile: art first, numbers second. */
export function ItemTile({ item, onClick, selected = false, worn = false }: Props) {
  return (
    <button
      type="button"
      className={`itile itile--${item.rarity}${selected ? ' is-selected' : ''}`}
      onClick={onClick}
      aria-pressed={selected}
    >
      <span className="itile__art">
        <Sprite cell={itemCell(item.itemId, item.rarity)} alt="" className="itile__sprite" box={220} />
        {worn && <span className="itile__worn">Worn</span>}
      </span>
      <span className="itile__name">{item.name}</span>
      <span className="itile__foot">
        <span className="itile__rarity">{RARITY_WORD[item.rarity]}</span>
        <span className="itile__value">{crowns(item.resale)}</span>
      </span>
    </button>
  );
}
