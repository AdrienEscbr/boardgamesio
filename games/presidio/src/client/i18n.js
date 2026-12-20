import { registerErrors } from '@bgio/ui/lib/i18n.js';

export const LEVEL_LABELS = { easy: 'Stagiaire', normal: 'Député', hard: 'Ministre' };
export const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
export const ordinal = (n) => (n === 1 ? '1er' : `${n}e`);

const RANKS = { 11: ['un valet', 'valets'], 12: ['une dame', 'dames'], 13: ['un roi', 'rois'], 14: ['un as', 'as'], 15: ['un 2', '2'] };
const SETS = { 2: 'une paire', 3: 'un brelan', 4: 'un carré' };
/** "une dame", "une paire de 7", "un brelan d’as". */
export function setName(rank, size) {
  const [one, many] = RANKS[rank] ?? [`un ${rank}`, `${rank}`];
  return size === 1 ? one : `${SETS[size]} ${rank === 14 ? 'd’' : 'de '}${many}`;
}

/** Cards told together: "une paire d’as", "un roi et un 2". */
export function listName(ranks) {
  if (ranks.every((r) => r === ranks[0])) return setName(ranks[0], ranks.length);
  return ranks.map((r) => setName(r, 1)).join(' et ');
}

registerErrors({
  PLAYER_COUNT: 'PresidIO se joue de 3 à 8.',
  NOT_YOUR_TURN: 'Ce n’est pas votre tour.',
  WRONG_PHASE: 'Ce n’est pas le moment.',
  MUST_LEAD: 'Vous entamez le pli : posez au moins une carte.',
  SAME_RANK: 'Posez des cartes de même valeur.',
  WRONG_COUNT: ({ count }) => `Il faut poser ${plural(count, 'carte')}.`,
  TOO_LOW: 'Trop faible : même valeur ou plus.',
  MUST_MATCH: ({ rank }) => `Même valeur : seulement ${setName(rank, 1)}, ou passez.`,
  GIVE_COUNT: ({ count }) => `Choisissez ${plural(count, 'carte')} à rendre.`,
  NOTHING_TO_GIVE: 'Vous n’avez rien à rendre.',
  INVALID_CARDS: 'Cartes invalides.',
  NOT_IN_HAND: 'Cette carte n’est pas dans votre main.',
});
