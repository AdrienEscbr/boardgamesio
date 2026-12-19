// MetropolIO rules that only read a state: rents, what may be built, sold or mortgaged, worth.
// They work on the game and on a player's view alike (both carry `props`, `bank`, `players`).

import {
  GROUPS, GROUP_SPACES, OWNABLE, SPACES, STATIONS, STATION_RENTS, TOWER, UTILITIES, UTILITY_TIMES, mortgageValue, unmortgageCost,
} from './board.js';

export const prop = (state, index) => state.props[index];
export const ownerOf = (state, index) => state.props[index]?.owner ?? null;
export const ownedBy = (state, id) => OWNABLE.filter((i) => state.props[i].owner === id);
export const groupOf = (index) => (SPACES[index].kind === 'lot' ? SPACES[index].group : null);
export const houseCost = (index) => GROUPS[SPACES[index].group].house;
export const ownsGroup = (state, id, group) => GROUP_SPACES[group].every((i) => state.props[i].owner === id);
/** Houses standing on the district of `index` (a tower counts 5), 0 for stations and utilities. */
export const groupBuildings = (state, index) => {
  const g = groupOf(index);
  return g == null ? 0 : GROUP_SPACES[g].reduce((n, i) => n + state.props[i].houses, 0);
};

/**
 * What landing on `index` costs. `dice` is the total thrown; a card may double a station's rent
 * (`stationTimes: 2`) or ask 10 × the dice for a utility (`utilityTen`).
 */
export function rentOf(state, index, { dice = 7, stationTimes = 1, utilityTen = false } = {}) {
  const p = state.props[index];
  if (!p?.owner || p.mortgaged) return 0;
  const space = SPACES[index];
  if (space.kind === 'station') {
    const n = STATIONS.filter((i) => state.props[i].owner === p.owner).length;
    return STATION_RENTS[n - 1] * stationTimes;
  }
  if (space.kind === 'utility') {
    const n = UTILITIES.filter((i) => state.props[i].owner === p.owner).length;
    return dice * (utilityTen ? 10 : UTILITY_TIMES[n - 1]);
  }
  if (p.houses > 0) return space.rents[p.houses];
  return space.rents[0] * (ownsGroup(state, p.owner, space.group) ? 2 : 1);
}

/** Why `id` may not build on `index`, or null. */
export function cannotBuild(state, id, index, cash) {
  const p = state.props[index];
  if (groupOf(index) == null) return 'NOT_A_LOT';
  if (p.owner !== id) return 'NOT_YOURS';
  const group = GROUP_SPACES[groupOf(index)];
  if (!ownsGroup(state, id, groupOf(index))) return 'GROUP_INCOMPLETE';
  if (group.some((i) => state.props[i].mortgaged)) return 'GROUP_MORTGAGED';
  if (p.houses >= TOWER) return 'FULLY_BUILT';
  if (p.houses > Math.min(...group.map((i) => state.props[i].houses))) return 'BUILD_EVENLY';
  if (p.houses === TOWER - 1 ? state.bank.towers < 1 : state.bank.houses < 1) return 'NO_BUILDINGS_LEFT';
  if (cash < houseCost(index)) return 'NOT_ENOUGH_CASH';
  return null;
}

/** Why `id` may not sell a building of `index`, or null. */
export function cannotSell(state, id, index) {
  const p = state.props[index];
  if (groupOf(index) == null) return 'NOT_A_LOT';
  if (p.owner !== id) return 'NOT_YOURS';
  if (p.houses === 0) return 'NOTHING_TO_SELL';
  const group = GROUP_SPACES[groupOf(index)];
  // A tower without four houses left in stock comes down whole: the evenness rule waits.
  const whole = p.houses === TOWER && state.bank.houses < TOWER - 1;
  if (!whole && p.houses < Math.max(...group.map((i) => state.props[i].houses))) return 'SELL_EVENLY';
  return null;
}

/** What selling one building of `index` does: houses left on it, and the refund. */
export function saleOf(state, index) {
  const p = state.props[index];
  const half = houseCost(index) / 2;
  if (p.houses !== TOWER) return { houses: p.houses - 1, refund: half };
  const left = Math.min(TOWER - 1, state.bank.houses);
  return { houses: left, refund: half * (1 + (TOWER - 1 - left)) };
}

export function cannotMortgage(state, id, index) {
  const p = state.props[index];
  if (!p) return 'NOT_OWNABLE';
  if (p.owner !== id) return 'NOT_YOURS';
  if (p.mortgaged) return 'ALREADY_MORTGAGED';
  if (groupBuildings(state, index) > 0) return 'SELL_BUILDINGS_FIRST';
  return null;
}

export function cannotUnmortgage(state, id, index, cash) {
  const p = state.props[index];
  if (!p) return 'NOT_OWNABLE';
  if (p.owner !== id) return 'NOT_YOURS';
  if (!p.mortgaged) return 'NOT_MORTGAGED';
  if (cash < unmortgageCost(index)) return 'NOT_ENOUGH_CASH';
  return null;
}

/** Buildings of a player: for the repair cards. */
export function buildingsOf(state, id) {
  let houses = 0;
  let towers = 0;
  for (const i of ownedBy(state, id)) {
    const h = state.props[i].houses;
    if (h === TOWER) towers += 1;
    else houses += h;
  }
  return { houses, towers };
}

/** Cash, lands (half when mortgaged) and what the buildings cost: the quick-game ranking. */
export function netWorth(state, player) {
  let worth = player.cash;
  for (const i of ownedBy(state, player.id)) {
    const p = state.props[i];
    worth += p.mortgaged ? mortgageValue(i) : SPACES[i].price;
    if (p.houses) worth += p.houses * houseCost(i);
  }
  return worth;
}

/** The most cash a player could raise from the bank: every building sold, every land mortgaged. */
export function raisable(state, id) {
  let total = 0;
  for (const i of ownedBy(state, id)) {
    const p = state.props[i];
    if (p.houses) total += (p.houses * houseCost(i)) / 2;
    if (!p.mortgaged) total += mortgageValue(i);
  }
  return total;
}

/** Lands may change hands only when their district carries no building. */
export const tradeable = (state, index) => !!state.props[index] && groupBuildings(state, index) === 0;
export { mortgageValue, unmortgageCost };
