import { useMemo, useState } from 'react';
import type { Auction, Item } from '../lib/economy';
import { crowns, RARITY_WORD } from '../lib/economy';
import { itemCell } from '../lib/art';
import { Crowns } from '../components/Crowns';
import { BackBar } from '../components/BackBar';
import { Emblem } from '../components/Emblem';
import { ItemTile } from '../components/ItemTile';
import { Sprite } from '../components/Sprite';
import { ItemSheet } from '../sheets/ItemSheet';

type Props = {
  balance: number;
  auctions: Auction[];
  items: Item[];
  onBack: () => void;
  onBid: (auctionId: string, amount: number) => void;
  onSettle: (auctionId: string) => Promise<string | null>;
  onAuction: (uid: string, start: number, reserve: number) => void;
  onToast: (message: string) => void;
};

type Tab = 'live' | 'mine';

function topOf(auction: Auction): number {
  const last = auction.bids[auction.bids.length - 1];
  return last ? last.amount : 0;
}

function minNext(auction: Auction): number {
  const top = topOf(auction);
  return (top > 0 ? top : auction.start - 1) + 5;
}

/** The rostrum: member lots, member money, settled at midnight. */
export function Rostrum({
  balance,
  auctions,
  items,
  onBack,
  onBid,
  onSettle,
  onAuction,
  onToast,
}: Props) {
  const [tab, setTab] = useState<Tab>('live');
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<Item | null>(null);

  const live = useMemo(() => auctions.filter((auction) => !auction.mine), [auctions]);
  const mine = useMemo(() => auctions.filter((auction) => auction.mine), [auctions]);

  return (
    <div className="app page">
      <BackBar
        title="Rostrum"
        onBack={onBack}
        right={<Crowns value={balance} />}
        logo={<Emblem kind="rostrum" size={44} />}
      />

      <div className="tabs" role="tablist" aria-label="Rostrum">
        {(['live', 'mine'] as Tab[]).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            className={`tab${tab === value ? ' is-on' : ''}`}
            onClick={() => setTab(value)}
          >
            {value === 'live' ? `Live · ${live.length}` : `Mine · ${mine.length}`}
          </button>
        ))}
      </div>

      <div className="page__body">
        {tab === 'live' && (
          <ul className="aucs">
            {live.map((auction) => {
              const top = topOf(auction);
              const topBid = auction.bids[auction.bids.length - 1];
              const next = minNext(auction);
              const open = openId === auction.id;
              const value = draft[auction.id] ?? next;
              return (
                <li key={auction.id} className={`auc auc--${auction.item.rarity}`}>
                  <span className="auc__bgfx" aria-hidden="true">
                    <span className="auc__sheen" />
                    <span className="auc__embers">
                      <i />
                      <i />
                      <i />
                    </span>
                  </span>
                  <button
                    type="button"
                    className="auc__main"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : auction.id)}
                  >
                    <span className="auc__art">
                      <span className="auc__halo" aria-hidden="true" />
                      <Sprite
                        cell={itemCell(auction.item.itemId, auction.item.rarity)}
                        alt=""
                        className="auc__sprite"
                        box={200}
                      />
                    </span>
                    <span className="auc__meta">
                      <span className="auc__name">{auction.item.name}</span>
                      <span className="auc__sub">
                        <span className="auc__live" aria-hidden="true" />
                        {RARITY_WORD[auction.item.rarity]} · {auction.sellerName}
                      </span>
                      <span className="auc__bidrow">
                        <span className="auc__bidlabel">{top > 0 ? 'Top bid' : 'Opening'}</span>
                        <span className="auc__bid pixel">{crowns(top > 0 ? top : auction.start)}</span>
                        <span className="auc__count">{auction.bids.length} bids</span>
                      </span>
                    </span>
                    <span className="auc__chev" aria-hidden="true">{open ? '▴' : '▾'}</span>
                  </button>

                  {open && (
                    <div className="auc__more">
                      <span className="auc__facts">
                        Reserve {crowns(auction.reserve)} · closes at midnight
                      </span>
                      <div className="auc__bidlist">
                        {auction.bids.length > 3 && (
                          <span className="auc__none">Latest three of {auction.bids.length} bids</span>
                        )}
                        {auction.bids.length === 0 && <span className="auc__none">No bids yet.</span>}
                        {auction.bids.slice(-3).map((bid) => (
                          <span
                            key={`${bid.rivalId}-${bid.at}`}
                            className={`auc__biditem${bid.rivalId === 'you' ? ' is-you' : ''}`}
                          >
                            {bid.rivalId === 'you' ? 'You' : bid.name}
                            <strong>{crowns(bid.amount)}</strong>
                          </span>
                        ))}
                        {topBid && topBid.rivalId === 'you' && (
                          <span className="auc__lead">You are winning this lot.</span>
                        )}
                      </div>

                      <span className="auc__facts">Your bid</span>
                      <div className="stepper stepper--wide">
                        <button
                          type="button"
                          disabled={value <= next}
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, [auction.id]: Math.max(next, value - 5) }))
                          }
                          aria-label="Lower the bid"
                        >
                          −
                        </button>
                        <span className="stepper__value">
                          <Crowns value={value} />
                        </span>
                        <button
                          type="button"
                          onClick={() => setDraft((prev) => ({ ...prev, [auction.id]: value + 5 }))}
                          aria-label="Raise the bid"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn btn--primary auc__bidbtn"
                        disabled={value > balance || value < next}
                        onClick={() => {
                          onBid(auction.id, value);
                          onToast(`Bid ${crowns(value)} on ${auction.item.name}.`);
                        }}
                      >
                        {value > balance ? 'Not enough crowns' : `Bid ${crowns(value)}`}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {tab === 'mine' && (
          <>
            {mine.length === 0 && (
              <p className="empty">Nothing of yours on the rostrum.</p>
            )}

            {mine.length > 0 && (
              <ul className="aucs">
                {mine.map((auction) => {
                  const top = topOf(auction);
                  const lead = auction.bids[auction.bids.length - 1];
                  return (
                    <li key={auction.id} className={`auc auc--${auction.item.rarity}`}>
                      <span className="auc__bgfx" aria-hidden="true">
                        <span className="auc__sheen" />
                        <span className="auc__embers">
                          <i />
                          <i />
                          <i />
                        </span>
                      </span>
                      <div className="auc__main auc__main--static">
                        <span className="auc__art">
                          <span className="auc__halo" aria-hidden="true" />
                          <Sprite
                            cell={itemCell(auction.item.itemId, auction.item.rarity)}
                            alt=""
                            className="auc__sprite"
                            box={200}
                          />
                        </span>
                        <span className="auc__meta">
                          <span className="auc__name">{auction.item.name}</span>
                          <span className="auc__sub">
                            Reserve {crowns(auction.reserve)} · opens {crowns(auction.start)}
                          </span>
                          <span className="auc__bidrow">
                            <span className="auc__bidlabel">{top > 0 ? 'Top bid' : 'No bids'}</span>
                            <span className="auc__bid pixel">{top > 0 ? crowns(top) : '—'}</span>
                            {lead && <span className="auc__count">{lead.name}</span>}
                          </span>
                        </span>
                      </div>

                      <div className="auc__more">
                        {top > 0 && top < auction.reserve && (
                          <span className="auc__none">Under reserve. It comes back to you.</span>
                        )}
                        <button
                          type="button"
                          className={`btn ${confirming === auction.id ? 'btn--primary' : 'btn--secondary'} auc__bidbtn`}
                          onClick={() => {
                            if (confirming !== auction.id) {
                              setConfirming(auction.id);
                              return;
                            }
                            // Report what the server actually did. The old code
                            // toasted success before the round-trip, so a refusal
                            // still read as "closed".
                            setConfirming(null);
                            setBusy(auction.id);
                            void onSettle(auction.id).then((refusal) => {
                              setBusy(null);
                              onToast(refusal ?? `Closed at ${crowns(top)}.`);
                            });
                          }}
                          disabled={busy === auction.id}
                        >
                          {busy === auction.id
                            ? 'Closing…'
                            : confirming === auction.id
                              ? 'Tap again to close it'
                              : 'Close the lot early'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <button type="button" className="btn btn--primary auc__new" onClick={() => setPicking(true)}>
              Send a lot to the rostrum
            </button>
          </>
        )}
      </div>

      {picking && (
        <div className="picker">
          <BackBar title="Pick a lot" onBack={() => setPicking(false)} />
          <div className="page__body">
            {items.length === 0 ? (
              <p className="empty">Your cabinet is empty.</p>
            ) : (
              <div className="grid grid--items">
                {items.map((item) => (
                  <ItemTile
                    key={item.uid}
                    item={item}
                    onClick={() => {
                      setChosen(item);
                      setPicking(false);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {chosen && (
        <ItemSheet
          item={chosen}
          onClose={() => setChosen(null)}
          onAuction={(start, reserve) => onAuction(chosen.uid, start, reserve)}
        />
      )}
    </div>
  );
}
