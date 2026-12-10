import { registerErrors } from '@bgio/ui/lib/i18n.js';

export const LEVEL_LABELS = { easy: 'Pigeon', normal: 'Habitué', hard: 'Requin' };
export const FACE_NAMES = { 1: 'étoiles', 2: 'deux', 3: 'trois', 4: 'quatre', 5: 'cinq', 6: 'six' };
export const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
/** "7 cinq", "1 étoile", "3 six": a bid in words. */
export const bidWords = ({ count, face }) => `${count} ${face === 1 && count === 1 ? 'étoile' : FACE_NAMES[face]}`;

registerErrors({
  PLAYER_COUNT: 'RepudIO se joue de 2 à 6.',
  NOT_YOUR_TURN: 'Ce n’est pas votre tour.',
  WRONG_PHASE: 'Ce n’est pas le moment.',
  ROLLING: 'Les gobelets sont encore secoués.',
  INVALID_BID: 'Mise invalide.',
  BID_TOO_LOW: 'Mise trop basse : plus de dés, ou une face plus haute.',
  NO_PACO_OPENING: 'On n’ouvre pas sur les étoiles.',
  PALIFICO_FACE: 'Palifico : la face ne change plus, seul le nombre monte.',
  NO_BID: 'Personne n’a encore misé.',
  NO_CALZA: '« Pile juste » n’est pas joué à cette table.',
});
