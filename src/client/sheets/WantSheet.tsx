import { useMemo, useState } from 'react';
import type { Item, Want } from '../lib/economy';
import { catalogLots, crowns, makeItem, RARITY_WORD } from '../lib/economy';
import type { Rarity } from '../../shared/api';
import { Crowns } from '../components/Crowns';
import { ItemTile } from '../components/ItemTile';
import { Sheet } from '../components/Sheet';

type Props = {
  /** Your own open demands, so a second copy cannot be stacked. */
  mine: Want[];
  onClose: () => void;
  onPost: (itemId: string, price: number) => Promise<string | null>;
};

type Filter = 'all' | 'common' | 'rare' | 'higher';

const FILTERS: { id: Filter; label: string; tone: string }[] = [
  { id: 'all', label: 'All', tone: 'all' },
  { id: 'common', label: 'Common', tone: 'common' },
  { id: 'rare', label: 'Rare', tone: 'rare' },
  { id: 'higher', label: 'Higher', tone: 'legendary' },
];

/** Cheapest first, so the common end of the catalogue leads. */
const ORDER: Record<Rarity, number> = { common: 0, rare: 1, legendary: 2, mythic: 3 };

/**
 * Ask the club for a lot: pick it from the catalogue, name your ceiling, post it.
 * The catalogue is the same one the crates draw from, so a demand can only ever
 * name a lot that exists.
 */
export function WantSheet({ mine, onClose, onPost }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [picked, setPicked] = useState<Item | null>(null);
  const [price, setPrice] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const lots = useMemo(() => {
    const rows = catalogLots().map((lot) => makeItem(lot, { salt: 1 }));
    return rows
      .filter((item) => {
        if (filter === 'all') return true;
        if (filter === 'higher') return item.rarity !== 'common' && item.rarity !== 'rare';
        return item.rarity === filter;
      })
      .sort((a, b) => {
        const rank = ORDER[a.rarity] - ORDER[b.rarity];
        return rank !== 0 ? rank : a.resale - b.resale;
      });
  }, [filter]);

  const asking = useMemo(
    () => new Set(mine.map((want) => want.itemId)),
    [mine]
  );

  const pick = (item: Item): void => {
    setPicked(item);
    setPrice(item.resale);
    setNote(null);
  };

  const step = picked ? Math.max(1, Math.round(picked.resale * 0.08)) : 1;

  const post = async (): Promise<void> => {
    if (!picked || busy) return;
    setBusy(true);
    const refusal = await onPost(picked.itemId, price);
    setBusy(false);
    if (refusal) {
      setNote(refusal);
      return;
    }
    onClose();
  };

  return (
    <Sheet label="Ask the club for a lot" onClose={onClose} className="wantsheet">
      <h2 className="wantsheet__title">Ask for a lot</h2>
      <p className="wantsheet__sub">Name a lot and your ceiling. Whoever holds a spare sells into it.</p>

      <div className="chips chips--scroll" role="tablist" aria-label="Rarity">
        {FILTERS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={filter === entry.id}
            className={`chip chip--tab chip--${entry.tone}${filter === entry.id ? ' is-on' : ''}`}
            onClick={() => setFilter(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <div className="grid grid--items wantsheet__grid">
        {lots.map((item) => (
          <ItemTile
            key={item.itemId}
            item={item}
            selected={picked?.itemId === item.itemId}
            onClick={() => pick(item)}
          />
        ))}
      </div>

      {picked && (
        <div className={`trade wantsheet__bar wantsheet__bar--${picked.rarity}`}>
          <div className="trade__head">
            <span>
              {picked.name}
              <em className={`wantsheet__rarity wantsheet__rarity--${picked.rarity}`}>
                {RARITY_WORD[picked.rarity]}
              </em>
            </span>
            <strong>
              <Crowns value={price} />
            </strong>
          </div>

          <div className="stepper">
            <button type="button" onClick={() => setPrice((value) => Math.max(1, value - step))}>
              −
            </button>
            <span className="stepper__value">
              <Crowns value={price} />
            </span>
            <button type="button" onClick={() => setPrice((value) => value + step)}>
              +
            </button>
          </div>

          {asking.has(picked.itemId) ? (
            <p className="wantsheet__note">
              You are already asking for this one — posting again moves your ceiling.
            </p>
          ) : null}
          {note && <p className="wantsheet__note wantsheet__note--bad">{note}</p>}

          <div className="trade__actions">
            <button type="button" className="btn btn--secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void post()}>
              {busy ? 'Posting…' : `Post it · ${crowns(price)}`}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
