import { useState } from 'react';
import type { BoardsState, CollectorProfile, EconomyState, LeaderRow } from '../lib/economy';
import { collectorProfileFor } from '../lib/economy';
import { titleById } from '../../shared/profile';
import { BackBar } from '../components/BackBar';
import { Crowns } from '../components/Crowns';
import { Emblem } from '../components/Emblem';
import { PixelAvatar } from '../components/PixelAvatar';
import { PlayerProfileSheet } from '../sheets/PlayerProfileSheet';

type Props = {
  balance: number;
  username: string;
  /** Server boards. Null in local preview, where only the player's own row exists. */
  boards: BoardsState | null;
  wealth: LeaderRow[];
  cabinets: LeaderRow[];
  state: EconomyState;
  yourNet: number;
  onBack: () => void;
};

type Tab = 'wealth' | 'cabinet' | 'daily';

function Value({ row, unit }: { row: LeaderRow; unit: 'crowns' | 'coins' }) {
  if (unit === 'crowns') return <Crowns value={row.value} />;
  return (
    <span className={`pnum${row.value < 0 ? ' is-loss' : ''}`}>
      {row.value > 0 ? '+' : ''}
      {row.value}
    </span>
  );
}

/**
 * Preview fallback for the today board: with no server there is nobody to rank,
 * so it holds only the player and their real net for the day.
 */
function scoreOwnDay(
  wealth: LeaderRow[],
  yourNet: number,
  username: string,
  state: EconomyState
): LeaderRow[] {
  const self = wealth.find((row) => row.mine);
  return [
    {
      id: 'you',
      rank: 1,
      name: username,
      color: '#E0645C',
      value: yourNet,
      mine: true,
      avatarId: state.profile.avatarId,
      frameId: state.profile.frameId,
      themeId: state.profile.themeId,
      titleId: state.profile.titleId,
      effectId: state.profile.effectId,
    },
    ...(self ? [] : []),
  ];
}

/** Top three on pedestals. */
function Podium({
  rows,
  unit,
  onSelect,
}: {
  rows: LeaderRow[];
  unit: 'crowns' | 'coins';
  onSelect: (row: LeaderRow) => void;
}) {
  const order = [rows[1], rows[0], rows[2]].filter((row): row is LeaderRow => row !== undefined);
  const tiers = [{ c: 'h2', k: 'a' }, { c: 'h1', k: 'b' }, { c: 'h3', k: 'c' }];
  return (
    <div className="podium">
      {order.map((row, index) => {
        const tier = tiers[index] ?? tiers[2]!;
        const title = titleById(row.titleId);
        return (
          <button
            type="button"
            key={`${row.rank}-${row.id}`}
            className={`podium__block ${tier.c} me--theme-${row.themeId} me--fx-${row.effectId}${row.mine ? ' is-mine' : ''}`}
            onClick={() => onSelect(row)}
          >
            <span className="me__bgfx" aria-hidden="true" />
            {row.effectId === 'embers' && (
              <span className="me__sparks" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            )}
            <span className={`podium__medal${row.rank <= 3 ? ` is-top-${row.rank}` : ''}`}>
              {row.rank}
            </span>
            <span className={`avatar avatar--lg avatar--frame-${row.frameId}`}>
              <PixelAvatar avatarId={row.avatarId} accent={row.color} />
            </span>
            <span className="podium__name">{row.name}</span>
            <span className="podium__title">{title.name}</span>
            <span className="podium__value">
              <Value row={row} unit={unit} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Ranks 4+ as slim avatar rows, with your pin if you sit below. */
function RankList({
  rows,
  unit,
  onSelect,
}: {
  rows: LeaderRow[];
  unit: 'crowns' | 'coins';
  onSelect: (row: LeaderRow) => void;
}) {
  const head = rows.slice(3, 7);
  const mine = rows.find((row) => row.mine);
  const mineBelow = mine !== undefined && !head.some((row) => row.mine);
  return (
    <ol className="ranks">
      {head.map((row) => (
        <li
          key={`${row.rank}-${row.id}`}
          className={`ranks__row me--theme-${row.themeId} me--fx-${row.effectId}${row.mine ? ' is-mine' : ''}`}
        >
          <span className="me__bgfx" aria-hidden="true" />
          {row.effectId === 'embers' && (
            <span className="me__sparks" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
          <button type="button" className="ranks__hit" onClick={() => onSelect(row)}>
            <span className="ranks__rank">{row.rank}</span>
            <span className={`avatar avatar--frame-${row.frameId}`}>
              <PixelAvatar avatarId={row.avatarId} accent={row.color} />
            </span>
            <span className="ranks__name">{row.name}</span>
            {row.mine && <span className="ranks__you">you</span>}
            <span className="ranks__value">
              <Value row={row} unit={unit} />
            </span>
          </button>
        </li>
      ))}
      {mineBelow && mine && (
        <>
          {mine.rank > head.length + 4 && <li className="ranks__gap" aria-hidden="true">···</li>}
          <li className={`ranks__row me--theme-${mine.themeId} me--fx-${mine.effectId} is-mine`}>
            <span className="me__bgfx" aria-hidden="true" />
            {mine.effectId === 'embers' && (
              <span className="me__sparks" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            )}
            <button type="button" className="ranks__hit" onClick={() => onSelect(mine)}>
              <span className="ranks__rank">{mine.rank}</span>
              <span className={`avatar avatar--frame-${mine.frameId}`}>
                <PixelAvatar avatarId={mine.avatarId} accent={mine.color} />
              </span>
              <span className="ranks__name">{mine.name}</span>
              <span className="ranks__you">you</span>
              <span className="ranks__value">
                <Value row={mine} unit={unit} />
              </span>
            </button>
          </li>
        </>
      )}
    </ol>
  );
}

/** Three boards, one room. Tap any collector to inspect their tailored profile. */
export function Leaders({
  balance,
  username,
  boards,
  wealth,
  cabinets,
  state,
  yourNet,
  onBack,
}: Props) {
  const [tab, setTab] = useState<Tab>('wealth');
  const [inspecting, setInspecting] = useState<CollectorProfile | null>(null);

  // Today's board is whatever the club actually booked today. Before anyone has
  // traded it is simply empty, and says so.
  const daily: LeaderRow[] = boards ? boards.today : scoreOwnDay(wealth, yourNet, username, state);

  const active = tab === 'wealth' ? wealth : tab === 'cabinet' ? cabinets : daily;
  const unit = tab === 'daily' ? 'coins' : 'crowns';

  const openCollector = (row: LeaderRow): void => {
    setInspecting(
      collectorProfileFor(row.id, row.mine ? username : row.name, state, row.rank, active.length, row.value, {
        avatarId: row.avatarId,
        frameId: row.frameId,
        themeId: row.themeId,
        titleId: row.titleId,
        effectId: row.effectId,
        unlockedIds: [],
      })
    );
  };

  return (
    <div className="app page">
      <BackBar
        title="Boards"
        onBack={onBack}
        right={<Crowns value={balance} />}
        logo={<Emblem kind="leaders" size={44} />}
      />

      <div className="tabs" role="tablist" aria-label="Boards">
        {(['wealth', 'cabinet', 'daily'] as Tab[]).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            className={`tab${tab === value ? ' is-on' : ''}`}
            onClick={() => setTab(value)}
          >
            {value === 'wealth' ? 'Wealth' : value === 'cabinet' ? 'Cabinets' : 'Today'}
          </button>
        ))}
      </div>

      <div className="page__body">
        <div key={tab} className="page__tabbody">
          {active.length === 0 ? (
            <p className="empty">
              {tab === 'daily'
                ? 'Nobody has booked a profit today yet. Lock in a sheet and be first.'
                : tab === 'cabinet'
                  ? 'No cabinets yet. Win a crate and yours appears here.'
                  : 'No collectors yet. Yours appears as soon as you hold a crown.'}
            </p>
          ) : (
            <>
              <Podium rows={active.slice(0, 3)} unit={unit} onSelect={openCollector} />
              <RankList rows={active} unit={unit} onSelect={openCollector} />
            </>
          )}
        </div>
      </div>

      {inspecting && <PlayerProfileSheet collector={inspecting} onClose={() => setInspecting(null)} />}
    </div>
  );
}
