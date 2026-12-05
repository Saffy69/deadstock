import type { View } from '../lib/nav';
import { COIN_FRAMES, COIN_TILT, COIN_TILT_BACK, HALL, itemCell } from '../lib/art';
import { Crowns } from '../components/Crowns';
import { RostrumDiorama } from '../components/RostrumIcon';
import { Sprite } from '../components/Sprite';
import { SpriteStrip } from '../components/SpriteStrip';
import { SoundToggle } from '../components/SoundToggle';
import { Emblem } from '../components/Emblem';
import { IconClock } from '../components/glyphs';

type Props = {
  balance: number;
  collectionWorth: number;
  listings: number;
  auctions: number;
  offers: number;
  day: string;
  closes: string;
  locked: boolean;
  /** A settled day is waiting to be opened. */
  pendingResults: boolean;
  onGo: (view: View) => void;
  sound: boolean;
  onSound: () => void;
};

/** The club: one hero door, three lit display cases, two badges. */
export function Menu({
  balance,
  collectionWorth,
  listings,
  auctions,
  offers,
  day,
  closes,
  locked,
  pendingResults,
  onGo,
  sound,
  onSound,
}: Props) {
  return (
    <div className="app menu">
      <header className="menu__top">
        <span className="wordmark">DEADSTOCK</span>
        <span className="menu__tools">
          <SoundToggle on={sound} onToggle={onSound} />
          <span className="wallet" aria-label={`${balance} crowns`}>
            <Crowns value={balance} />
          </span>
        </span>
      </header>

      <div className="menu__body">
        <section className="hero">
          <img className="hero__art" src={HALL} alt="" draggable={false} />
          <span className="hero__scrim" aria-hidden="true" />
          <div className="hero__meta">
            <span className="hero__day">{day}</span>
            <span className="hero__clock">
              <IconClock size={15} />
              {closes}
            </span>
          </div>
          <button type="button" className="btn btn--primary hero__cta" onClick={() => onGo('hall')}>
            <span className="hero__cta-main">{locked ? 'Your sheet is in' : 'Enter the hall'}</span>
            <span className={`hero__cta-sub${pendingResults && !locked ? ' is-hot' : ''}`}>
              {pendingResults
                ? 'Results are in'
                : locked
                  ? 'Results at midnight'
                  : 'Bids close at midnight'}
            </span>
          </button>
        </section>

        <div className="menu__grid">
          <button type="button" className="tile tile--cabinet" onClick={() => onGo('collection')}>
            <span className="tile__chip">
              <Crowns value={collectionWorth} />
            </span>
            <span className="tile__stage" aria-hidden="true">
              <span className="tile__halo" />
              <Sprite
                cell={itemCell('sorry-spoon', 'rare')}
                alt=""
                className="tile__prop tile__prop--back-l"
                box={140}
              />
              <Sprite
                cell={itemCell('goose-monocle', 'legendary')}
                alt=""
                className="tile__prop tile__prop--back-r"
                box={140}
              />
              <Sprite
                cell={itemCell('backwards-clock', 'rare')}
                alt=""
                className="tile__prop tile__prop--main"
                box={200}
              />
              <span className="tile__plank" />
            </span>
            <span className="tile__name">Collection</span>
          </button>

          <button type="button" className="tile tile--market" onClick={() => onGo('market')}>
            {offers > 0 && <span className="tile__dot" aria-label={`${offers} offers`} />}
            <span className="tile__chip">
              <Crowns value={listings} />
            </span>
            <span className="tile__stage" aria-hidden="true">
              <span className="tile__halo tile__halo--brass" />
              <Sprite
                cell={COIN_TILT_BACK}
                alt=""
                className="tile__prop tile__prop--back-l"
                box={120}
              />
              <Sprite cell={COIN_TILT} alt="" className="tile__prop tile__prop--back-r" box={120} />
              <SpriteStrip
                frames={COIN_FRAMES}
                box={180}
                durationMs={920}
                className="tile__prop tile__prop--coin"
              />
              <span className="tile__plank tile__plank--shelf" />
            </span>
            <span className="tile__name">Market</span>
          </button>

          <button type="button" className="tile tile--rostrum" onClick={() => onGo('rostrum')}>
            <span className="tile__chip">
              <span className="tile__live" aria-hidden="true" />
              {auctions}
            </span>
            <span className="tile__stage" aria-hidden="true">
              <span className="tile__halo tile__halo--rostrum" />
              <RostrumDiorama className="tile__prop tile__prop--rostrum" />
              <span className="tile__plank" />
            </span>
            <span className="tile__name">Rostrum</span>
          </button>
        </div>

        <div className="menu__emblems">
          <button type="button" className="emblembtn" onClick={() => onGo('leaders')}>
            <Emblem kind="leaders" size={52} />
            <span className="emblembtn__label">Boards</span>
          </button>
          <button type="button" className="emblembtn" onClick={() => onGo('profile')}>
            <Emblem kind="profile" size={52} />
            <span className="emblembtn__label">You</span>
          </button>
        </div>
      </div>
    </div>
  );
}
