import { useState } from 'react';
import type { Item, Listing, TradeOffer, Want } from '../lib/economy';
import type { Rarity } from '../../shared/api';
import { crowns, RARITY_WORD } from '../lib/economy';
import { itemCell } from '../lib/art';
import { Crowns } from '../components/Crowns';
import { BackBar } from '../components/BackBar';
import { ItemTile } from '../components/ItemTile';
import { Sprite } from '../components/Sprite';
import { ItemSheet } from '../sheets/ItemSheet';
import { WantSheet } from '../sheets/WantSheet';
import { IconCoin } from '../components/glyphs';

type Props = {
  balance: number;
  listings: Listing[];
  wants: Want[];
  items: Item[];
  offers: TradeOffer[];
  onBack: () => void;
  onBuy: (listingId: string) => Promise<string | null>;
  onCancel: (listingId: string) => Promise<string | null>;
  onList: (uid: string, price: number) => Promise<string | null>;
  onSellNow: (uid: string) => Promise<string | null>;
  onAccept: (offerId: string) => void;
  onDecline: (offerId: string) => void;
  onWant: (itemId: string, price: number) => Promise<string | null>;
  onUnwant: (id: string) => Promise<string | null>;
  onFulfil: (id: string, uid: string) => Promise<string | null>;
  onToast: (message: string) => void;
};

type Tab = 'buy' | 'sell' | 'wanted' | 'trades';

const TABS: { id: Tab; label: string }[] = [
  { id: 'buy', label: 'Buy' },
  { id: 'sell', label: 'Sell' },
  { id: 'wanted', label: 'Wanted' },
  { id: 'trades', label: 'Trades' },
];

/** Who is selling: the club's own shelf, or another collector. */
function sellerLabel(listing: Listing): string {
  return listing.sellerId === 'house' ? 'The house' : listing.sellerName;
}

/** One row of a market list: art, name, and what you can do about it. */
function LotRow({
  itemId,
  name,
  rarity,
  sub,
  price,
  action,
  disabled = false,
  onAction,
}: {
  itemId: string;
  name: string;
  rarity: Rarity;
  sub: string;
  price: number;
  action: string;
  disabled?: boolean;
  onAction?: () => void;
}) {
  return (
    <li className={`lot lot--${rarity}`}>
      <span className={`lot__art lot__art--${rarity}`}>
        <Sprite cell={itemCell(itemId, rarity)} alt="" className="lot__sprite" box={160} />
      </span>
      <span className="lot__meta">
        <span className="lot__name">{name}</span>
        <span className="lot__sub">
          <span className={`lot__rarity lot__rarity--${rarity}`}>{RARITY_WORD[rarity]}</span>
          {' · '}
          {sub}
        </span>
      </span>
      <span className="lot__right">
        <span className="lot__price">{crowns(price)}</span>
        {onAction && (
          <button type="button" className="mini" disabled={disabled} onClick={onAction}>
            {action}
          </button>
        )}
      </span>
    </li>
  );
}

/** Where collectors trade: the club's shelf, each other's lots, and open demands. */
export function Market({
  balance,
  listings,
  wants,
  items,
  offers,
  onBack,
  onBuy,
  onCancel,
  onList,
  onSellNow,
  onAccept,
  onDecline,
  onWant,
  onUnwant,
  onFulfil,
  onToast,
}: Props) {
  const [tab, setTab] = useState<Tab>('buy');
  const [open, setOpen] = useState<Item | null>(null);
  const [asking, setAsking] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const forSale = listings.filter((listing) => !listing.mine);
  const mine = listings.filter((listing) => listing.mine);
  const myWants = wants.filter((want) => want.mine);

  /** Cheapest spare copy of a wanted lot, if this collector has one. */
  const spareFor = (want: Want): Item | null =>
    [...items]
      .filter((item) => item.itemId === want.itemId)
      .sort((a, b) => a.resale - b.resale)[0] ?? null;

  const buy = async (listing: Listing): Promise<void> => {
    setBusyId(listing.id);
    const refusal = await onBuy(listing.id);
    setBusyId(null);
    onToast(refusal ?? `${listing.item.name} is in your cabinet.`);
  };

  const pull = async (listing: Listing): Promise<void> => {
    const refusal = await onCancel(listing.id);
    onToast(refusal ?? 'Back in your cabinet.');
  };

  const fulfil = async (want: Want): Promise<void> => {
    const spare = spareFor(want);
    if (!spare) return;
    setBusyId(want.id);
    const refusal = await onFulfil(want.id, spare.uid);
    setBusyId(null);
    onToast(refusal ?? `Sold ${spare.name} for ${crowns(want.maxPrice)}.`);
  };

  const withdraw = async (want: Want): Promise<void> => {
    const refusal = await onUnwant(want.id);
    onToast(refusal ?? 'Demand withdrawn.');
  };

  return (
    <div className="app page">
      <BackBar title="Market" onBack={onBack} right={<Crowns value={balance} />} />

      <div className="tabs" role="tablist" aria-label="Market">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            className={`tab${tab === entry.id ? ' is-on' : ''}`}
            onClick={() => setTab(entry.id)}
          >
            {entry.label}
            {/* A dot rather than a number: four labels have to fit one phone row. */}
            {entry.id === 'wanted' && wants.length > 0 ? <span className="tab__dot" aria-hidden="true" /> : null}
            {entry.id === 'trades' && offers.length > 0 ? <span className="tab__dot" aria-hidden="true" /> : null}
          </button>
        ))}
      </div>

      <div className="page__body">
        <div key={tab} className="page__tabbody">
          {tab === 'buy' && (
            <>
              {forSale.length === 0 ? (
                <p className="empty">
                  Nothing on the shelf. Post a demand, or list a lot from your cabinet and let the
                  club come to you.
                </p>
              ) : (
                <ul className="lots">
                  {forSale.map((listing) => (
                    <LotRow
                      key={listing.id}
                      itemId={listing.item.itemId}
                      name={listing.item.name}
                      rarity={listing.item.rarity}
                      sub={sellerLabel(listing)}
                      price={listing.price}
                      action={
                        busyId === listing.id
                          ? '…'
                          : balance < listing.price
                            ? 'Too dear'
                            : 'Buy'
                      }
                      disabled={balance < listing.price || busyId === listing.id}
                      onAction={() => void buy(listing)}
                    />
                  ))}
                </ul>
              )}
            </>
          )}

          {tab === 'sell' && (
            <>
              {mine.length > 0 && (
                <>
                  <h2 className="page__subhead">Listed by you</h2>
                  <ul className="lots">
                    {mine.map((listing) => (
                      <LotRow
                        key={listing.id}
                        itemId={listing.item.itemId}
                        name={listing.item.name}
                        rarity={listing.item.rarity}
                        sub="Listed"
                        price={listing.price}
                        action="Pull"
                        onAction={() => void pull(listing)}
                      />
                    ))}
                  </ul>
                </>
              )}

              <h2 className="page__subhead">Your cabinet</h2>
              {items.length === 0 ? (
                <p className="empty">Nothing to sell yet.</p>
              ) : (
                <div className="grid grid--items">
                  {items.map((item) => (
                    <ItemTile key={item.uid} item={item} onClick={() => setOpen(item)} />
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'wanted' && (
            <>
              <div className="wantbar">
                <span className="wantbar__text">
                  {myWants.length > 0
                    ? `You have ${myWants.length} lot${myWants.length === 1 ? '' : 's'} on your want list.`
                    : 'Ask the club for a lot you are missing.'}
                </span>
                <button type="button" className="mini" onClick={() => setAsking(true)}>
                  Ask
                </button>
              </div>

              {wants.length === 0 ? (
                <p className="empty">
                  Nobody is asking for anything yet. Be the first: name a lot and what you will pay.
                </p>
              ) : (
                <ul className="lots">
                  {wants.map((want) => {
                    const spare = spareFor(want);
                    return (
                      <LotRow
                        key={want.id}
                        itemId={want.itemId}
                        name={want.name}
                        rarity={want.rarity}
                        sub={want.mine ? 'Yours' : want.buyerName}
                        price={want.maxPrice}
                        action={
                          want.mine
                            ? 'Withdraw'
                            : busyId === want.id
                              ? '…'
                              : spare
                                ? 'Sell'
                                : 'None'
                        }
                        disabled={!want.mine && !spare}
                        onAction={() => void (want.mine ? withdraw(want) : fulfil(want))}
                      />
                    );
                  })}
                </ul>
              )}
            </>
          )}

          {tab === 'trades' && (
            <>
              {offers.length === 0 ? (
                <p className="empty">No offers yet.</p>
              ) : (
                <ul className="offers">
                  {offers.map((offer) => (
                    <li key={offer.id} className={`offer offer--${offer.give.rarity}`}>
                      <div className="offer__head">
                        <span className="offer__avatar" style={{ background: offer.fromColor }} aria-hidden="true" />
                        <span className="offer__from">{offer.fromName}</span>
                      </div>
                      <p className="offer__note">{offer.note}</p>

                      <div className="offer__swap">
                        <div className={`offer__side offer__side--${offer.give.rarity}`}>
                          <span className={`offer__art offer__art--${offer.give.rarity}`}>
                            <Sprite
                              cell={itemCell(offer.give.itemId, offer.give.rarity)}
                              alt=""
                              className="offer__sprite"
                              box={140}
                            />
                          </span>
                          <span className="offer__label">They give</span>
                          <span className="offer__name">{offer.give.name}</span>
                        </div>

                        <div className="offer__mid">
                          <span className="offer__arrows" aria-hidden="true">⇄</span>
                          {offer.crowns > 0 && (
                            <span className="offer__crowns" aria-label={`plus ${offer.crowns} crowns`}>
                              <IconCoin size={15} />
                              <span className="pnum">{offer.crowns}</span>
                            </span>
                          )}
                        </div>

                        <div className={`offer__side offer__side--${offer.want.rarity}`}>
                          <span className={`offer__art offer__art--${offer.want.rarity}`}>
                            <Sprite
                              cell={itemCell(offer.want.itemId, offer.want.rarity)}
                              alt=""
                              className="offer__sprite"
                              box={140}
                            />
                          </span>
                          <span className="offer__label">You give</span>
                          <span className="offer__name">{offer.want.name}</span>
                        </div>
                      </div>

                      <div className="offer__actions">
                        <button type="button" className="btn btn--secondary" onClick={() => onDecline(offer.id)}>
                          Pass
                        </button>
                        <button
                          type="button"
                          className="btn btn--primary"
                          onClick={() => {
                            onAccept(offer.id);
                            onToast(`Traded for ${offer.give.name}.`);
                          }}
                        >
                          Accept
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>

      {open && (
        <ItemSheet
          item={open}
          onClose={() => setOpen(null)}
          onList={(price) => {
            void onList(open.uid, price).then((refusal) => {
              onToast(refusal ?? 'Listed on the market.');
            });
          }}
          onSellNow={() => {
            void onSellNow(open.uid).then((refusal) => {
              onToast(refusal ?? 'The house took it.');
            });
            setOpen(null);
          }}
        />
      )}

      {asking && (
        <WantSheet
          mine={myWants}
          onClose={() => setAsking(false)}
          onPost={async (itemId, price) => {
            const refusal = await onWant(itemId, price);
            if (!refusal) onToast('On the want board.');
            return refusal;
          }}
        />
      )}
    </div>
  );
}
