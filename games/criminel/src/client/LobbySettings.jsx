import { Segmented } from '@bgio/ui/components/ui.jsx';
import { BOT_LEVELS } from '../engine/game.js';
import { LEVEL_LABELS } from './i18n.js';

const LEVEL_HINTS = {
  easy: 'Ils ne retiennent que ce qu’on leur montre : de bons figurants.',
  normal: 'Ils notent tout ce qui se dit à table et en tirent les conclusions simples.',
  hard: 'Ils déduisent aussi qui détient quoi d’après les refus et le nombre de cartes.',
};

/** CriminelIO lobby settings (the platform adds the turn time and the table size, 3 to 6). */
export default function LobbySettings({ settings, disabled, update }) {
  return (
    <div className="setting">
      <span className="setting__label">Niveau des robots</span>
      <Segmented
        label="Niveau des robots"
        value={settings.botLevel}
        disabled={disabled}
        onChange={(botLevel) => update({ botLevel })}
        options={BOT_LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] }))}
      />
      <span className="hint">{LEVEL_HINTS[settings.botLevel] ?? LEVEL_HINTS.normal} Les robots n’accusent que lorsqu’ils sont sûrs.</span>
    </div>
  );
}
