// What the board looks like: district colours, short names, pawns and player colours.
import { SPACES } from '../engine/board.js';

/** District colours, cheapest first: copper, sky, magenta, neon orange, red, yellow, green, cobalt. */
export const GROUP_COLORS = ['#b8733d', '#5fc4ee', '#e0569f', '#ff8a2a', '#e5484d', '#f2c230', '#3fb36b', '#3d63dd'];

/** Names short enough for a board space. */
const SHORT = {
  1: 'Engrenages', 3: 'Ressorts', 4: 'Redevance', 5: 'Aurore', 6: 'Zeppelins', 7: 'Aérostats', 9: 'Nacelles',
  11: 'Androïdes', 12: 'Servomoteurs', 13: 'Fusion', 14: 'Circuits', 15: 'Zénith', 16: 'Fluorescent', 18: 'Enseignes',
  19: 'Cathodique', 21: 'Atome', 23: 'Isotopes', 24: 'Réacteur', 25: 'Nadir', 26: 'Lancement', 27: 'Hydraulique',
  28: 'Propulseurs', 29: 'Esplanade', 31: 'Serres', 33: 'Lianes', 34: 'Belvédère', 35: 'Éclipse', 37: 'Flèche',
  38: 'Luxe chromé', 39: 'Couronne',
};
export const shortName = (i) => SHORT[i] ?? SPACES[i].name;

/** Six pawns and six colours, by seat. */
export const PAWNS = ['rocket', 'robot', 'saucer', 'airship', 'monowheel', 'robodog'];
export const PAWN_NAMES = { rocket: 'la fusée', robot: 'le robot', saucer: 'la soucoupe', airship: 'le dirigeable', monowheel: 'la monoroue', robodog: 'le chien-robot' };
export const PLAYER_COLORS = ['#ff6b8a', '#2ee6d6', '#ffd34d', '#a78bfa', '#a3e635', '#f1f5f9'];
export const DECK_NAMES = { signal: 'Transmission', civic: 'Fonds civique' };

export const colorOf = (seat) => PLAYER_COLORS[seat % PLAYER_COLORS.length];
export const pawnOf = (seat) => PAWNS[seat % PAWNS.length];
