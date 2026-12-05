import { useState } from 'react';
import type { CollectorProfile, EconomyState, Item } from '../lib/economy';
import { crowns } from '../lib/economy';
import {
  AVATAR_PRESETS,
  PROFILE_EFFECTS,
  PROFILE_FRAMES,
  PROFILE_THEMES,
  PROFILE_TITLES,
  hasUnlocked,
  type AvatarId,
  type CustomOption,
  type CustomSlot,
} from '../../shared/profile';
import { BackBar } from '../components/BackBar';
import { CollectorCard } from '../components/CollectorCard';
import { Crowns } from '../components/Crowns';
import { Emblem } from '../components/Emblem';
import { ItemTile } from '../components/ItemTile';
import { PixelAvatar } from '../components/PixelAvatar';
import { Sheet } from '../components/Sheet';
import { IconPin, IconSpark } from '../components/glyphs';

type Props = {
  collector: CollectorProfile;
  balance: number;
  items: Item[];
  badges: string[];
  state: EconomyState;
  onBack: () => void;
  onWear: (uid: string) => void;
  onSelectAvatar: (avatarId: AvatarId) => void;
  onCustomize: (slot: CustomSlot, id: string) => boolean;
  onToast: (message: string) => void;
};

type ShopTab = 'avatars' | CustomSlot;

const TABS: { id: ShopTab; label: string }[] = [
  { id: 'avatars', label: 'Avatars' },
  { id: 'frame', label: 'Frames' },
  { id: 'theme', label: 'Salons' },
  { id: 'title', label: 'Titles' },
  { id: 'effect', label: 'Effects' },
];

/** You: public showcase preview, free default avatars, and crown tailor shop. */
export function Profile({
  collector,
  balance,
  items,
  badges,
  state,
  onBack,
  onWear,
  onSelectAvatar,
  onCustomize,
  onToast,
}: Props) {
  const [sheet, setSheet] = useState<'none' | 'insignia' | 'custom'>('none');
  const [shopTab, setShopTab] = useState<ShopTab>('avatars');
  const { profile } = state;

  const equippedFor = (slot: CustomSlot): string => {
    if (slot === 'frame') return profile.frameId;
    if (slot === 'theme') return profile.themeId;
    if (slot === 'title') return profile.titleId;
    return profile.effectId;
  };

  const optionsFor = (slot: CustomSlot): CustomOption[] => {
    if (slot === 'frame') return PROFILE_FRAMES;
    if (slot === 'theme') return PROFILE_THEMES;
    if (slot === 'title') return PROFILE_TITLES;
    return PROFILE_EFFECTS;
  };

  return (
    <div className="app page">
      <BackBar
        title={collector.name}
        onBack={onBack}
        right={<Crowns value={balance} />}
        logo={<Emblem kind="profile" size={44} />}
      />

      <div className="page__body">
        <CollectorCard
          collector={collector}
          action={
            <div className="me__actions">
              <button
                type="button"
                className="btn btn--secondary me__edit"
                onClick={() => setSheet('custom')}
              >
                <IconSpark size={16} />
                Customize
              </button>
              <button
                type="button"
                className="btn btn--secondary me__edit"
                onClick={() => setSheet('insignia')}
              >
                <IconPin size={16} />
                Insignia
              </button>
            </div>
          }
        />
      </div>

      {sheet === 'custom' && (
        <Sheet label="Customize collector profile" onClose={() => setSheet('none')} className="tailor">
          <div className="pv__head">
            <h2 className="sheet__title" style={{ margin: 0 }}>Customize Profile</h2>
            <Crowns value={balance} />
          </div>

          <div className="tailor__tabs" role="tablist" aria-label="Customization category">
            {TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={shopTab === entry.id}
                className={`tailor__tab${shopTab === entry.id ? ' is-on' : ''}`}
                onClick={() => setShopTab(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>

          {shopTab === 'avatars' ? (
            <div key={shopTab} className="avatargrid">
              {AVATAR_PRESETS.map((preset) => {
                const active = profile.avatarId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`avataropt${active ? ' is-on' : ''}`}
                    aria-pressed={active}
                    onClick={() => {
                      onSelectAvatar(preset.id);
                      onToast(`Equipped ${preset.name} portrait.`);
                    }}
                  >
                    <span className="avataropt__pic">
                      <PixelAvatar avatarId={preset.id} accent={preset.accent} />
                    </span>
                    <span className="avataropt__name">{preset.name}</span>
                    <span className="avataropt__cost">{active ? 'Equipped' : 'Free'}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <ul key={shopTab} className="optlist">
              {optionsFor(shopTab).map((opt) => {
                const equipped = equippedFor(shopTab) === opt.id;
                const unlocked = hasUnlocked(profile, shopTab, opt.id) || opt.cost === 0;
                const affordable = balance >= opt.cost;
                return (
                  <li key={opt.id} className={`optrow${equipped ? ' is-on' : ''}`}>
                    <span className={`optrow__swatch optrow__swatch--${shopTab}-${opt.id}`} aria-hidden="true" />
                    <span className="optrow__meta">
                      <span className="optrow__name">{opt.name}</span>
                      <span className="optrow__note">{opt.note}</span>
                    </span>
                    <button
                      type="button"
                      className={`mini${equipped ? ' is-equipped' : ''}`}
                      disabled={equipped || (!unlocked && !affordable)}
                      onClick={() => {
                        if (onCustomize(shopTab, opt.id)) {
                          onToast(
                            unlocked ? `Equipped ${opt.name}.` : `Unlocked & equipped ${opt.name}!`
                          );
                        } else {
                          onToast('Not enough crowns.');
                        }
                      }}
                    >
                      {equipped ? 'Equipped' : unlocked ? 'Equip' : crowns(opt.cost)}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Sheet>
      )}

      {sheet === 'insignia' && (
        <Sheet label="Insignia" onClose={() => setSheet('none')}>
          <h2 className="sheet__title">Insignia</h2>
          {items.length === 0 ? (
            <p className="empty">Nothing to wear yet.</p>
          ) : (
            <div className="grid grid--items">
              {items.map((item) => (
                <ItemTile
                  key={item.uid}
                  item={item}
                  worn={badges.includes(item.uid)}
                  selected={badges.includes(item.uid)}
                  onClick={() => onWear(item.uid)}
                />
              ))}
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}
