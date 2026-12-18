import { registerErrors } from '@bgio/ui/lib/i18n.js';

/** "1 500 Ȼ" (a narrow space between thousands, a non-breaking one before the sign). */
export const money = (n) => `${Math.round(n).toLocaleString('fr-FR').replace(/\s/g, '\u202f')}\u00a0Ȼ`;
export const signed = (n) => `${n > 0 ? '+' : '−'}${money(Math.abs(n))}`;
export const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
export const LEVEL_LABELS = { easy: 'Apprenti', normal: 'Promoteur', hard: 'Magnat' };

registerErrors({
  PLAYER_COUNT: 'MetropolIO se joue de 2 à 6.',
  WRONG_PHASE: 'Ce n’est pas le moment.',
  NOT_ENOUGH_CASH: 'Pas assez de crédits.',
  NOT_OWNABLE: 'Cette case ne s’achète pas.',
  NOT_A_LOT: 'On ne construit que sur les terrains des quartiers.',
  NOT_YOURS: 'Ce terrain n’est pas à vous.',
  GROUP_INCOMPLETE: 'Il faut tout le quartier pour construire.',
  GROUP_MORTGAGED: 'Levez d’abord l’hypothèque du quartier.',
  FULLY_BUILT: 'La tour est déjà construite.',
  BUILD_EVENLY: 'Construisez de façon égale sur le quartier.',
  SELL_EVENLY: 'Revendez de façon égale sur le quartier.',
  NO_BUILDINGS_LEFT: 'La banque n’a plus de bâtiments de ce genre.',
  NOTHING_TO_SELL: 'Rien à revendre ici.',
  ALREADY_MORTGAGED: 'Ce terrain est déjà hypothéqué.',
  NOT_MORTGAGED: 'Ce terrain n’est pas hypothéqué.',
  SELL_BUILDINGS_FIRST: 'Revendez d’abord les bâtiments du quartier.',
  NOT_IN_JAIL: 'Vous n’êtes pas en Cryo-cellule.',
  NO_JAIL_CARD: 'Vous n’avez pas de code de dégel.',
  BID_TOO_LOW: ({ min } = {}) => `Il faut au moins ${min} Ȼ.`,
  NOTHING_TO_UNDO: 'Il n’y a plus rien à annuler.',
  INVALID_TRADE: 'Échange invalide.',
  TRADE_LIMIT: ({ max } = {}) => `${max} propositions par joueur et par tour, pas plus.`,
  TOO_MANY_COUNTERS: 'Assez négocié : acceptez ou refusez.',
  CAN_PAY: 'Vous pouvez payer : pas de faillite.',
});
