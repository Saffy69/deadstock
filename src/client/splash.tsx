import { createRoot } from 'react-dom/client';
import './index.css';
import { requestExpandedMode } from '@devvit/web/client';
import { HALL } from './lib/art';

export function Splash() {
  return (
    <div className="splash">
      <img className="splash__hall" src={HALL} alt="" draggable={false} />
      <div className="splash__scrim" aria-hidden="true" />

      <div className="splash__top">
        <span>Daily auction</span>
        <span>Closes at midnight UTC</span>
      </div>

      <div className="splash__body">
        <span className="splash__word">DEADSTOCK</span>
        <p className="splash__hook">
          Five sealed crates. One hundred coins. Highest bids keep what is inside.
        </p>
        <p className="splash__facts">
          Every crate is sealed, every rarity hidden, every consignor possibly lying.
        </p>
        <button
          type="button"
          className="btn btn--primary splash__cta"
          onClick={(event) => {
            void requestExpandedMode(event.nativeEvent, 'game');
          }}
        >
          Enter the hall
        </button>
      </div>
    </div>
  );
}

const splashRoot = document.getElementById('root');
if (splashRoot) {
  createRoot(splashRoot).render(<Splash />);
}
