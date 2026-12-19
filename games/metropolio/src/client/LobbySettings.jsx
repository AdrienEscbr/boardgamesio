import { Segmented, Switch } from '@bgio/ui/components/ui.jsx';
import { BOT_LEVELS, DEALT, LIMITS, START_CASH, parseLimit } from '../engine/game.js';
import { LEVEL_LABELS, money } from './i18n.js';

const LEVEL_HINTS = {
  easy: 'Il achète tout ce qu’il croise et brade ses échanges : une proie facile.',
  normal: 'Il vise les quartiers, garde une réserve et négocie à son avantage.',
  hard: 'Il calcule chaque loyer, construit au bon moment et ne lâche rien en échange.',
};
const KINDS = [
  { value: 'none', label: 'Sans limite' },
  { value: 'r', label: 'En tours' },
  { value: 'm', label: 'En minutes' },
];
// The first value of each kind, when the kind is picked.
const FIRST = { none: 'none', r: LIMITS.find((l) => l[0] === 'r'), m: LIMITS.find((l) => l[0] === 'm') };

/** MetropolIO lobby settings (the platform adds the turn time and the table size). */
export default function LobbySettings({ settings, disabled, update }) {
  const limit = settings.limit ?? 'none';
  const kind = limit === 'none' ? 'none' : limit[0];
  const parsed = parseLimit(limit);
  return (
    <>
      <div className="setting">
        <span className="setting__label">Durée de la partie</span>
        <Segmented label="Durée de la partie" value={kind} disabled={disabled} onChange={(k) => update({ limit: FIRST[k] })} options={KINDS} />
        {kind !== 'none' && (
          <Segmented
            label={kind === 'r' ? 'Nombre de tours' : 'Nombre de minutes'}
            value={limit}
            disabled={disabled}
            onChange={(l) => update({ limit: l })}
            options={LIMITS.filter((l) => l[0] === kind).map((l) => ({ value: l, label: l.slice(1) }))}
          />
        )}
        <span className="hint">
          {kind === 'none'
            ? 'On joue jusqu’à la ruine de tous les autres : la partie peut être longue.'
            : `Au bout de ${parsed.rounds ? `${parsed.rounds} tours` : `${parsed.minutes} minutes`}, le plus gros patrimoine l’emporte (crédits, terrains, constructions).`}
        </span>
      </div>
      <div className="setting">
        <span className="setting__label">Crédits de départ</span>
        <Segmented label="Crédits de départ" value={settings.startCash} disabled={disabled} onChange={(startCash) => update({ startCash })} options={START_CASH.map((value) => ({ value, label: money(value) }))} />
      </div>
      <div className="setting">
        <span className="setting__label">Terrains distribués</span>
        <Segmented label="Terrains distribués au départ" value={settings.dealt} disabled={disabled} onChange={(dealt) => update({ dealt })} options={DEALT.map((value) => ({ value, label: value ? String(value) : 'Aucun' }))} />
        <span className="hint">
          {settings.dealt
            ? `Chacun reçoit ${settings.dealt} terrains tirés au hasard (jamais un quartier entier) : la partie démarre plus vite.`
            : 'Tous les terrains sont à acheter.'}
        </span>
      </div>
      <div className="setting">
        <Switch icon="bag" label="Cagnotte du Parc des Comètes" checked={!!settings.pot} onChange={(pot) => !disabled && update({ pot })} disabled={disabled} />
        <span className="hint">
          {settings.pot
            ? 'Taxes, amendes et cartes à payer alimentent la cagnotte : qui s’arrête au Parc la ramasse.'
            : 'Le Parc des Comètes est une simple halte.'}
        </span>
      </div>
      <div className="setting">
        <span className="setting__label">Niveau des robots</span>
        <Segmented label="Niveau des robots" value={settings.botLevel} disabled={disabled} onChange={(botLevel) => update({ botLevel })} options={BOT_LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] }))} />
        <span className="hint">{LEVEL_HINTS[settings.botLevel] ?? LEVEL_HINTS.normal}</span>
      </div>
    </>
  );
}
