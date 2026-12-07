// CriminelIO cards: six suspects (the station's crew), six weapons, nine modules.
// One of each category goes into the secret file; the others are dealt.

export const SUSPECTS = ['vega', 'okafor', 'tanaka', 'ravel', 'lindqvist', 'k7'];
export const WEAPONS = ['wrench', 'syringe', 'rivet', 'cable', 'oxygen', 'scalpel'];
export const ROOMS = ['observatory', 'bridge', 'lab', 'greenhouse', 'infirmary', 'quarters', 'mess', 'engine', 'dock'];
export const CATEGORIES = { suspect: SUSPECTS, weapon: WEAPONS, room: ROOMS };
export const ALL_CARDS = [...SUSPECTS, ...WEAPONS, ...ROOMS];

export function categoryOf(card) {
  if (SUSPECTS.includes(card)) return 'suspect';
  if (WEAPONS.includes(card)) return 'weapon';
  if (ROOMS.includes(card)) return 'room';
  return null;
}

/** Fisher-Yates on a copy. */
export function shuffle(list, rng = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
