import { registerErrors } from '@bgio/ui/lib/i18n.js';
import { categoryOf } from '../engine/cards.js';

/** The crew: each suspect has a colour (their pawn) and a rank. */
export const SUSPECT_INFO = {
  vega: { name: 'Vega', title: 'Commandante', color: '#ff5f57' },
  okafor: { name: 'Okafor', title: 'Docteur', color: '#38d9a0' },
  tanaka: { name: 'Tanaka', title: 'Ingénieure', color: '#ffcf3d' },
  ravel: { name: 'Ravel', title: 'Pilote', color: '#4f9dff' },
  lindqvist: { name: 'Lindqvist', title: 'Biologiste', color: '#b78bff' },
  k7: { name: 'K-7', title: 'Androïde', color: '#e6eef8' },
};

export const WEAPON_INFO = {
  wrench: { name: 'Clé dynamométrique', short: 'Clé', with: 'avec la clé dynamométrique' },
  syringe: { name: 'Seringue de sédatif', short: 'Seringue', with: 'avec la seringue de sédatif' },
  rivet: { name: 'Pistolet à rivets', short: 'Riveteuse', with: 'avec le pistolet à rivets' },
  cable: { name: 'Câble haute tension', short: 'Câble', with: 'avec le câble haute tension' },
  oxygen: { name: 'Bouteille d’oxygène', short: 'Oxygène', with: 'avec la bouteille d’oxygène' },
  scalpel: { name: 'Scalpel laser', short: 'Scalpel', with: 'avec le scalpel laser' },
};

export const ROOM_INFO = {
  observatory: { name: 'Observatoire', short: 'Observatoire', in: 'dans l’observatoire' },
  bridge: { name: 'Passerelle', short: 'Passerelle', in: 'sur la passerelle' },
  lab: { name: 'Laboratoire', short: 'Laboratoire', in: 'au laboratoire' },
  greenhouse: { name: 'Serre hydroponique', short: 'Serre', in: 'dans la serre hydroponique' },
  infirmary: { name: 'Infirmerie', short: 'Infirmerie', in: 'à l’infirmerie' },
  quarters: { name: 'Quartiers', short: 'Quartiers', in: 'dans les quartiers' },
  mess: { name: 'Réfectoire', short: 'Réfectoire', in: 'au réfectoire' },
  engine: { name: 'Salle des machines', short: 'Machines', in: 'en salle des machines' },
  dock: { name: 'Sas d’arrimage', short: 'Arrimage', in: 'au sas d’arrimage' },
  core: { name: 'Noyau central', short: 'Noyau', in: 'au noyau' },
};

export const CATEGORY_LABELS = { suspect: 'Suspect', weapon: 'Arme', room: 'Module' };
export const LEVEL_LABELS = { easy: 'Facile', normal: 'Normal', hard: 'Difficile' };

/** "Commandante Vega", "Seringue de sédatif", "Observatoire". */
export function cardName(card) {
  const cat = categoryOf(card);
  if (cat === 'suspect') return `${SUSPECT_INFO[card].title} ${SUSPECT_INFO[card].name}`;
  if (cat === 'weapon') return WEAPON_INFO[card].name;
  return ROOM_INFO[card]?.name ?? card;
}
/** "Vega", "Seringue", "Serre". */
export function cardShort(card) {
  const cat = categoryOf(card);
  if (cat === 'suspect') return SUSPECT_INFO[card].name;
  if (cat === 'weapon') return WEAPON_INFO[card].short;
  return ROOM_INFO[card]?.short ?? card;
}
/** "Okafor, avec la seringue de sédatif, au laboratoire". */
export const theory = ({ suspect, weapon, room }) => `${SUSPECT_INFO[suspect].name}, ${WEAPON_INFO[weapon].with}, ${ROOM_INFO[room].in}`;

export const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

registerErrors({
  PLAYER_COUNT: (d) => `Il faut entre ${d?.min ?? 3} et ${d?.max ?? 6} joueurs.`,
  WRONG_STEP: 'Ce n’est pas le moment.',
  WAIT_REFUTE: 'On attend la réponse à l’hypothèse.',
  NO_TUBE: 'Pas de tube de maintenance ici.',
  UNREACHABLE: 'Trop loin pour ce lancer de dé.',
  CANNOT_SUGGEST: 'Une hypothèse se fait dans le module où l’on vient d’entrer.',
  INVALID_CARDS: 'Choisissez un suspect, une arme et un module.',
  CANNOT_SHOW: 'Montrez une des cartes demandées.',
  CANNOT_ACCUSE: 'On n’accuse que depuis le noyau central.',
});
