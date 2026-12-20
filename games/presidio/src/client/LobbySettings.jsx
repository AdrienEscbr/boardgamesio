import { Segmented, Switch } from '@bgio/ui/components/ui.jsx';
import { BOT_LEVELS, ROUNDS } from '../engine/game.js';
import { LEVEL_LABELS } from './i18n.js';

const LEVEL_HINTS = {
  easy: 'Il pose un peu au hasard et gaspille ses 2 : on le détrône sans peine.',
  normal: 'Il garde ses paires et ses fortes pour le bon moment.',
  hard: 'Il devine les cartes qui restent et joue chaque fin de manche jusqu’au bout.',
};
const ROUND_HINTS = { 3: 'Une partie courte.', 5: 'Le temps de voir le pouvoir changer de mains.', 10: 'Une longue législature.' };

/** PresidIO lobby settings (the platform adds the turn time and the table size). */
export default function LobbySettings({ settings, disabled, update }) {
  const toggle = (field) => (on) => !disabled && update({ [field]: on });
  return (
    <>
      <div className="setting">
        <span className="setting__label">Manches</span>
        <Segmented
          label="Nombre de manches"
          value={settings.rounds}
          disabled={disabled}
          onChange={(rounds) => update({ rounds })}
          options={ROUNDS.map((value) => ({ value, label: String(value) }))}
        />
        <span className="hint">Chaque joueur battu dans une manche rapporte un point. {ROUND_HINTS[settings.rounds] ?? ''}</span>
      </div>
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
        <Switch icon="skip" label="Même valeur : on saute" checked={!!settings.skipEqual} onChange={toggle('skipEqual')} disabled={disabled} />
        <span className="hint">
          {settings.skipEqual
            ? 'Poser la même valeur que la carte précédente fait sauter le tour du joueur suivant, sauf s’il pose lui aussi cette valeur.'
            : 'On peut poser la même valeur, sans conséquence.'}
        </span>
      </div>
      <div className="setting">
        <Switch icon="lock" label="Le 2 ferme le pli" checked={!!settings.twoCloses} onChange={toggle('twoCloses')} disabled={disabled} />
        <span className="hint">
          {settings.twoCloses
            ? 'Un 2 termine le pli aussitôt : celui qui l’a posé rejoue.'
            : 'Un 2 se bat comme les autres : un autre 2 peut encore suivre.'}
        </span>
      </div>
      <div className="setting">
        <Switch icon="cards" label="Carré fermé" checked={!!settings.fourCloses} onChange={toggle('fourCloses')} disabled={disabled} />
        <span className="hint">
          {settings.fourCloses
            ? 'Les quatre cartes d’une valeur réunies dans un pli joué à une ou deux cartes le terminent : celui qui complète le carré rejoue.'
            : 'Réunir les quatre cartes d’une valeur ne change rien.'}
        </span>
      </div>
      <div className="setting">
        <Switch icon="target" label="Pas de fin sur un 2" checked={!!settings.noTwoFinish} onChange={toggle('noTwoFinish')} disabled={disabled} />
        <span className="hint">
          {settings.noTwoFinish
            ? 'Qui pose sa dernière carte avec un 2 finit dernier de la manche.'
            : 'On peut finir sur un 2.'}
        </span>
      </div>
    </>
  );
}
