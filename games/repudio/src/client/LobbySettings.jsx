import { Segmented, Switch } from '@bgio/ui/components/ui.jsx';
import { BOT_LEVELS } from '../engine/game.js';
import { LEVEL_LABELS } from './i18n.js';

const LEVEL_HINTS = {
  easy: 'Il mise au jugé et oublie que les étoiles comptent partout : on le prend souvent la main dans le sac.',
  normal: 'Il compte ses chances et ne double pas sans raison.',
  hard: 'Il compte, et il lit vos mises : ce que vous annoncez lui dit ce que vous cachez.',
};

/** RepudIO lobby settings (the platform adds the turn time and the table size). */
export default function LobbySettings({ settings, disabled, update }) {
  const toggle = (field) => (on) => !disabled && update({ [field]: on });
  return (
    <>
      <div className="setting">
        <span className="setting__label">Niveau des robots</span>
        <Segmented
          label="Niveau des robots"
          value={settings.botLevel}
          disabled={disabled}
          onChange={(botLevel) => update({ botLevel })}
          options={BOT_LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] }))}
        />
        <span className="hint">{LEVEL_HINTS[settings.botLevel] ?? LEVEL_HINTS.normal}</span>
      </div>
      <div className="setting">
        <Switch icon="target" label="Pile juste" checked={!!settings.calza} onChange={toggle('calza')} disabled={disabled} />
        <span className="hint">
          {settings.calza
            ? 'À son tour, on peut parier que la mise est exacte : juste, on regagne un dé ; faux, on en perd un.'
            : 'On ne peut que surenchérir ou douter.'}
        </span>
      </div>
      <div className="setting">
        <Switch icon="crown" label="Palifico" checked={!!settings.palifico} onChange={toggle('palifico')} disabled={disabled} />
        <span className="hint">
          {settings.palifico
            ? 'Qui tombe à un dé ouvre la manche suivante : les étoiles n’y sont plus jokers et la face ne change plus.'
            : 'Les manches se ressemblent toutes, jusqu’au dernier dé.'}
        </span>
      </div>
    </>
  );
}
