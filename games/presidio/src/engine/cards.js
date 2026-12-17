// The 52-card deck of PresidIO. Pure data, shared by server and client.
//
// Card ids: a suit (S pique, H cœur, D carreau, C trèfle) then a rank. Ranks are the order of
// the game, 3 (lowest) to 15: 11 valet, 12 dame, 13 roi, 14 as, 15 the two, the strongest.
// 'H12' is the queen of hearts, 'S15' the two of spades. Suits never matter in play.

export const SUITS = ['S', 'H', 'D', 'C'];
export const LOWEST = 3;
export const ACE = 14;
export const TWO = 15;
/** Its holder opens the first round. */
export const OPENER = 'H12';

export const suitOf = (card) => card[0];
export const rankOf = (card) => Number(card.slice(1));

export function createDeck() {
  const deck = [];
  for (let r = LOWEST; r <= TWO; r++) for (const s of SUITS) deck.push(`${s}${r}`);
  return deck;
}

/** Lowest first; suits only keep the order stable. */
export const byRank = (a, b) => rankOf(a) - rankOf(b) || SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b));
export const sortHand = (cards) => [...cards].sort(byRank);

/** How many cards of each rank, indexed by rank (0 to 15). */
export function countRanks(cards) {
  const counts = new Array(TWO + 1).fill(0);
  for (const c of cards) counts[rankOf(c)] += 1;
  return counts;
}

export function shuffle(cards, rng = Math.random) {
  const a = [...cards];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
