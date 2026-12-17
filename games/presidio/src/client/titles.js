// What sets each title apart: its wax seal (glyph on a -14..14 box), and the decree that names it.
export const TITLES = {
  president: {
    wax: '#d8a93e', glyph: '#4a2c06', path: 'M-7 5 L-8 -4 L-3.6 0 L0 -7 L3.6 0 L8 -4 L7 5 Z',
    name: 'Président', line: 'Que tout le monde se lève !', confetti: 130,
  },
  vice: {
    wax: '#b9c0d2', glyph: '#28304c', path: 'M0 -7.5 L1.9 -2.4 L7.2 -2.3 L3 1 L4.5 6.2 L0 3.1 L-4.5 6.2 L-3 1 L-7.2 -2.3 L-1.9 -2.4 Z',
    name: 'Vice-président', line: 'À un souffle du trône.', confetti: 45,
  },
  neutre: {
    wax: '#6d7f9c', glyph: '#f2f4f8', path: 'M-6 -1.6 H6 V1.6 H-6 Z',
    name: 'Neutre', line: 'Ni courbettes, ni corvées.', confetti: 0,
  },
  viceTrou: {
    wax: '#9a6a3f', glyph: '#fff0da', path: 'M-6 -3 L0 4 L6 -3 L3.6 -3 L0 1 L-3.6 -3 Z',
    name: 'Vice-trou', line: 'Il y a pire. De peu.', confetti: 0,
  },
  trou: {
    wax: '#8e1f2b', glyph: '#ffd9cf', path: 'M0 -6.5 A6.5 6.5 0 1 0 0 6.5 A6.5 6.5 0 1 0 0 -6.5 Z M0 -3 A3 3 0 1 1 0 3 A3 3 0 1 1 0 -3 Z',
    name: 'Trou', line: 'Le tabouret vous attend.', confetti: 0,
  },
};

/** A blob of wax, on the same box as the glyphs. */
export const WAX = 'M0 -13 C4 -14 6 -11 9 -10 C13 -8 12 -4 13 0 C14 4 11 6 10 9 C8 13 4 12 0 13 C-4 14 -6 11 -9 10 C-13 8 -12 4 -13 0 C-14 -4 -11 -6 -10 -9 C-8 -13 -4 -12 0 -13 Z';

/** The naming ceremony, in ms from the end of the round: my decree, then everyone's seat. */
export const DECREE = { open: 260, stamp: 1250, leave: 3100, rest: 3650 };
export const SEATS_STEP = 300;
