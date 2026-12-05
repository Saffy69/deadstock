import type { ReactNode } from 'react';
import type { CollectorProfile } from '../lib/economy';
import { crowns, RARITY_WORD } from '../lib/economy';
import { itemCell } from '../lib/art';
import { frameById, themeById, titleById } from '../../shared/profile';
import { IconBox, IconCabinet, IconCoin } from './glyphs';
import { PixelAvatar } from './PixelAvatar';
import { Sprite } from './Sprite';

type Props = {
  collector: CollectorProfile;
  compact?: boolean | undefined;
  action?: ReactNode;
};

/** Styled collector showcase card — shared by Profile studio and Leaderboard viewer. */
export function CollectorCard({ collector, compact = false, action }: Props) {
  const { loadout, worn, finest } = collector;
  const frame = frameById(loadout.frameId);
  const theme = themeById(loadout.themeId);
  const title = titleById(loadout.titleId);

  return (
    <div className={`collector${compact ? ' is-compact' : ''}`}>
      <section
        className={`me me--theme-${theme.id} me--fx-${loadout.effectId}`}
        aria-label={`${collector.name} profile card`}
      >
        <span className="me__bgfx" aria-hidden="true" />
        {loadout.effectId === 'embers' && (
          <span className="me__sparks" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        )}

        <div className="me__avatarwrap">
          <span className={`me__avatar me__avatar--px`}>
            <PixelAvatar avatarId={loadout.avatarId} accent={collector.color} />
          </span>
          <span className={`me__ring me__ring--${frame.id}`} aria-hidden="true" />
          <span className="me__badges">
            {worn.length === 0 && <span className="me__emptybadge">—</span>}
            {worn.map((item) => (
              <span key={item.uid} className={`me__badge me__badge--${item.rarity}`}>
                <Sprite
                  cell={itemCell(item.itemId, item.rarity)}
                  alt={item.name}
                  className="me__badgeart"
                  box={96}
                />
              </span>
            ))}
          </span>
        </div>

        <span className={`me__title me__title--${title.id}`}>{title.name}</span>
        <h2 className="me__name">{collector.name}</h2>
        <span className="me__rank">
          {collector.rank > 0 ? `#${collector.rank} of ${collector.total}` : 'Unranked'}
        </span>

        {action}
      </section>

      <div className="page__stats">
        <div className="stat" aria-label={`${crowns(collector.wealth)} total wealth`}>
          <IconCoin className="stat__icon" />
          <span className="stat__value pixel">{crowns(collector.wealth)}</span>
        </div>
        <div className="stat" aria-label={`${crowns(collector.cabinetValue)} cabinet value`}>
          <IconCabinet className="stat__icon" />
          <span className="stat__value pixel">{crowns(collector.cabinetValue)}</span>
        </div>
        <div className="stat" aria-label={`${collector.lotCount} lots`}>
          <IconBox className="stat__icon" />
          <span className="stat__value pixel">{collector.lotCount}</span>
        </div>
      </div>

      {finest && (
        <div className={`bestfind bestfind--card bestfind--${finest.rarity}`}>
          <span className="bestfind__label">Finest</span>
          <span className={`bestfind__art bestfind__art--${finest.rarity}`}>
            <Sprite
              cell={itemCell(finest.itemId, finest.rarity)}
              alt=""
              className="bestfind__sprite"
              box={180}
            />
          </span>
          <span className="bestfind__meta">
            <span className="bestfind__name">{finest.name}</span>
            <span className="bestfind__sub">
              {RARITY_WORD[finest.rarity]} · {crowns(finest.resale)} crowns
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
