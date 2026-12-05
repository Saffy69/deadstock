import { useState } from 'react';
import type { Item } from '../lib/economy';
import { crowns } from '../lib/economy';
import { STAMP_TEXT } from '../lib/art';
import { Crowns } from '../components/Crowns';
import { ItemCard } from '../components/ItemCard';
import { Sheet } from '../components/Sheet';
import {
  IconBox,
  IconBust,
  IconCoin,
  IconGavel,
  IconLoupe,
  IconPin,
  IconSeal,
  IconSpark,
  IconStamp,
  IconTag,
  IconTrend,
} from '../components/glyphs';

type Props = {
  item: Item;
  onClose: () => void;
  initialOpen?: boolean;
  elevated?: boolean;
  onWear?: () => void;
  wearing?: boolean;
  onList?: (price: number) => void;
  onSellNow?: () => void;
  onAuction?: (start: number, reserve: number) => void;
};

/** Icon for a material keyword. */
function materialIcon(tag: string) {
  const t = tag.toLowerCase();
  if (t.includes('glass')) return <IconSpark />;
  if (t.includes('wood') || t.includes('walnut') || t.includes('timber')) return <IconBox />;
  if (t.includes('paper') || t.includes('note') || t.includes('letter')) return <IconTag />;
  if (t.includes('cloth') || t.includes('felt') || t.includes('linen') || t.includes('silk'))
    return <IconPin />;
  if (t.includes('metal') || t.includes('iron') || t.includes('brass') || t.includes('gold'))
    return <IconCoin />;
  if (t.includes('bone') || t.includes('taxidermy') || t.includes('hide')) return <IconBust />;
  return <IconSpark />;
}

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 1–5 pips from the lot's uid. */
function conditionPips(item: Item): number {
  return 1 + (hash(item.uid + ':cond') % 5);
}

/** Deterministic sparkline and its trend. */
function spark(item: Item): { area: string; line: string; up: boolean } {
  const n = 7;
  let v = 0.5;
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    v = Math.min(0.95, Math.max(0.05, v + ((hash(`${item.uid}:${i}`) % 100) / 100 - 0.5) * 0.55));
    const x = (i * 120) / (n - 1);
    const y = 31 - v * 27;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const line = pts.join(' L');
  const up = Number(pts[pts.length - 1]!.split(',')[1]) < Number(pts[0]!.split(',')[1]);
  return { area: `M0,32 L${line} L120,32 Z`, line: `M${line}`, up };
}

/** One lot, its appraisal, and whatever you can do with it. */
export function ItemSheet({
  item,
  onClose,
  initialOpen = false,
  elevated = false,
  onWear,
  wearing = false,
  onList,
  onSellNow,
  onAuction,
}: Props) {
  const [open, setOpen] = useState(initialOpen);
  const [mode, setMode] = useState<'none' | 'sell' | 'auction'>('none');
  const [price, setPrice] = useState(item.resale);
  const [start, setStart] = useState(Math.max(1, Math.round(item.resale * 0.7)));
  const [reserve, setReserve] = useState(Math.max(1, Math.round(item.resale * 0.9)));

  const step = Math.max(1, Math.round(item.resale * 0.05));
  const pips = conditionPips(item);
  const trend = spark(item);
  const stamp = item.stamp.toLowerCase();

  return (
    <Sheet
      label={item.name}
      onClose={onClose}
      elevated={elevated}
      className={`itemsheet itemsheet--${item.rarity}`}
    >
      <div className="item__cardwrap">
        <ItemCard
          item={{
            itemId: item.itemId,
            name: item.name,
            rarity: item.rarity,
            stamp: item.stamp,
            worth: item.worth,
            edition: item.edition,
            editions: item.editions,
          }}
        />
      </div>

      <div className="item__pills">
        <span className="pill">
          <IconTag size={14} />
          <strong className="pill__num">{crowns(item.resale)}</strong>
        </span>
        <span className={`pill pill--${item.stamp === 'AUTHENTIC' ? 'good' : 'bad'}`}>
          <IconSeal size={14} />
          {STAMP_TEXT[item.stamp]}
        </span>
      </div>

      <div className="acts">
        <button
          type="button"
          className={`act${open ? ' is-on' : ''}`}
          aria-expanded={open}
          aria-label={open ? 'Hide the appraisal' : 'Analyze this lot'}
          title={open ? 'Hide the appraisal' : 'Analyze this lot'}
          onClick={() => setOpen((value) => !value)}
        >
          <IconLoupe size={20} />
          <span className="act__label">{open ? 'Hide' : 'Look'}</span>
        </button>
        {onWear && (
          <button
            type="button"
            className={`act${wearing ? ' is-on' : ''}`}
            aria-pressed={wearing}
            title={wearing ? 'Remove from your avatar' : 'Wear as insignia'}
            onClick={onWear}
          >
            <IconPin size={20} />
            <span className="act__label">{wearing ? 'Worn' : 'Wear'}</span>
          </button>
        )}
        {onList && (
          <button
            type="button"
            className={`act${mode === 'sell' ? ' is-on' : ''}`}
            aria-expanded={mode === 'sell'}
            title="Sell or list"
            onClick={() => setMode(mode === 'sell' ? 'none' : 'sell')}
          >
            <IconTag size={20} />
            <span className="act__label">Sell</span>
          </button>
        )}
        {onAuction && (
          <button
            type="button"
            className={`act act--primary${mode === 'auction' ? ' is-on' : ''}`}
            aria-expanded={mode === 'auction'}
            title="Auction on the rostrum"
            onClick={() => setMode(mode === 'auction' ? 'none' : 'auction')}
          >
            <IconGavel size={20} />
            <span className="act__label">Auction</span>
          </button>
        )}
      </div>

      {open && (
        <div className="dex">
          <div className={`dex__verdict dex__verdict--${stamp}`}>
            <IconStamp size={22} />
            <span className="dex__verdictword">{STAMP_TEXT[item.stamp]}</span>
          </div>

          <div className="dex__grid">
            <section className="dex__cell dex__cell--wide">
              <span className="dex__label">Materials</span>
              <span className="dex__chips">
                {item.tags.slice(0, 4).map((tag) => (
                  <span key={tag} className="dex__chip">
                    {materialIcon(tag)}
                    {tag}
                  </span>
                ))}
              </span>
            </section>

            <section className="dex__cell">
              <span className="dex__label">Condition</span>
              <span className="meter" aria-label={`${pips} of 5`}>
                {Array.from({ length: 5 }, (_, index) => (
                  <span key={index} className={`meter__pip${index < pips ? ' is-on' : ''}`} />
                ))}
              </span>
            </section>

            <section className="dex__cell">
              <span className="dex__label">Market</span>
              <span className="dex__market">
                <svg className="dex__spark" viewBox="0 0 120 32" aria-hidden="true">
                  <path d={trend.area} fill="currentColor" opacity="0.14" />
                  <path
                    d={trend.line}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                </svg>
                <span className="dex__price">
                  <strong>{crowns(item.resale)}</strong>
                  <IconTrend up={trend.up} size={14} />
                </span>
              </span>
            </section>

            <section className="dex__cell">
              <span className="dex__label">Printed worth</span>
              <span className="dex__worth">
                <IconCoin size={16} />
                {item.worth}
                <em>
                  No. {item.edition} / {item.editions}
                </em>
              </span>
            </section>
          </div>

          <p className="dex__story">
            <span className="dex__q" aria-hidden="true">“</span>
            {item.provenance}
          </p>
        </div>
      )}

      {mode === 'sell' && onList && (
        <div className="trade">
          <div className="trade__head">
            <span>List on the market</span>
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
          <div className="trade__actions">
            {onSellNow && (
              <button type="button" className="btn btn--secondary" onClick={onSellNow}>
                House offer {crowns(Math.round(item.resale * 0.86))}
              </button>
            )}
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                onList(price);
                onClose();
              }}
            >
              List it
            </button>
          </div>
        </div>
      )}

      {mode === 'auction' && onAuction && (
        <div className="trade">
          <div className="trade__head">
            <span>Send to the rostrum</span>
            <strong>Closes at midnight</strong>
          </div>
          <label className="field">
            <span>Opening bid</span>
            <div className="stepper">
              <button type="button" onClick={() => setStart((value) => Math.max(1, value - step))}>
                −
              </button>
              <span className="stepper__value">
                <Crowns value={start} />
              </span>
              <button type="button" onClick={() => setStart((value) => value + step)}>
                +
              </button>
            </div>
          </label>
          <label className="field">
            <span>Reserve</span>
            <div className="stepper">
              <button
                type="button"
                onClick={() => setReserve((value) => Math.max(start, value - step))}
              >
                −
              </button>
              <span className="stepper__value">
                <Crowns value={reserve} />
              </span>
              <button type="button" onClick={() => setReserve((value) => value + step)}>
                +
              </button>
            </div>
          </label>
          <button
            type="button"
            className="btn btn--primary trade__submit"
            onClick={() => {
              onAuction(start, Math.max(start, reserve));
              onClose();
            }}
          >
            Open the lot
          </button>
        </div>
      )}
    </Sheet>
  );
}
