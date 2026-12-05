import type { CollectorProfile } from '../lib/economy';
import { CollectorCard } from '../components/CollectorCard';
import { Sheet } from '../components/Sheet';

type Props = {
  collector: CollectorProfile;
  onClose: () => void;
};

/** Public profile modal when viewing any collector from the Leaderboard. */
export function PlayerProfileSheet({ collector, onClose }: Props) {
  return (
    <Sheet label={`${collector.name} collector profile`} onClose={onClose} className="pv">
      <div className="pv__head">
        <span className="pv__eyebrow">{collector.mine ? 'Your public card' : 'Collector card'}</span>
        <button type="button" className="results__pull" onClick={onClose}>
          <span aria-hidden="true">⌄</span>
          <span>Close</span>
        </button>
      </div>
      <CollectorCard collector={collector} compact />
    </Sheet>
  );
}
