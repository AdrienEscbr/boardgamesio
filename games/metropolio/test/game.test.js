import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GROUP_SPACES, HOUSE_STOCK, JAIL, OWNABLE, SALARY, SPACES, act, actorOf, advance, createGame, netWorth, rentOf, timeoutAction, viewFor,
} from '../src/engine/index.js';
import { createMetropolioPlugin } from '../src/server/index.js';

const IDS = ['A', 'B', 'C', 'D', 'E', 'F'];
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
/** An rng that throws these dice, in order. */
const dice = (...faces) => { const q = [...faces]; return () => ((q.shift() ?? 1) - 0.5) / 6; };
/** A table whose order of play is A, B, C…, everyone on the Spatioport. */
function table(n = 3, settings = {}) {
  const game = createGame({ playerIds: IDS.slice(0, n), settings, rng: seeded(5), now: 0 });
  game.players.sort((a, b) => a.id.localeCompare(b.id));
  game.turn = 'A';
  return game;
}
const player = (game, id) => game.players.find((p) => p.id === id);
const own = (game, id, ...lands) => { for (const i of lands) game.props[i].owner = id; };
const roll = (game, id, a, b) => act(game, id, { type: 'roll' }, { rng: dice(a, b) });
/** Plays the pauses until someone must decide. */
const settle = (game) => { while (game.status === 'playing' && !actorOf(game)) advance(game, {}); };
const refuses = (game, fn, code) => {
  const before = JSON.stringify(game);
  assert.throws(fn, { code });
  assert.equal(JSON.stringify(game), before, 'a refused action changes nothing');
};
const BROWN = GROUP_SPACES[0]; // 1, 3
const SKY = GROUP_SPACES[1]; // 6, 7, 9

test('a new game: 2 to 6 players, 1 500 Ȼ each, the land is free', () => {
  assert.throws(() => createGame({ playerIds: ['A'] }), { code: 'PLAYER_COUNT' });
  assert.throws(() => createGame({ playerIds: [...IDS, 'G'] }), { code: 'PLAYER_COUNT' });
  const game = createGame({ playerIds: IDS.slice(0, 4), settings: { startCash: 2000 }, rng: seeded(3) });
  assert.equal(game.phase, 'roll');
  assert.equal(game.turn, game.players[0].id);
  assert.ok(game.players.every((p) => p.cash === 2000 && p.pos === 0));
  assert.ok(OWNABLE.every((i) => game.props[i].owner === null));
  assert.equal(OWNABLE.length, 28);
  assert.equal(SPACES.filter((s) => s.kind === 'lot').length, 22);
  assert.equal(createGame({ playerIds: ['A', 'B'], settings: { startCash: 7 } }).startCash, 1500);
});

test('dealt lands: each player gets some, never a whole district', () => {
  for (let s = 1; s < 40; s++) {
    const game = createGame({ playerIds: IDS.slice(0, 4), settings: { dealt: 3 }, rng: seeded(s) });
    for (const p of game.players) {
      const mine = OWNABLE.filter((i) => game.props[i].owner === p.id);
      assert.equal(mine.length, 3);
      assert.ok(!GROUP_SPACES.some((g) => g.every((i) => mine.includes(i))));
    }
  }
});

test('the dice move the pawn; a free land is bought; the owner collects the rent', () => {
  const game = table();
  refuses(game, () => act(game, 'B', { type: 'roll' }), 'NOT_YOUR_TURN');
  refuses(game, () => act(game, 'A', { type: 'endTurn' }), 'WRONG_PHASE');
  roll(game, 'A', 1, 2);
  assert.equal(game.phase, 'moving');
  assert.equal(actorOf(game), null);
  settle(game);
  assert.equal(game.phase, 'buy');
  assert.equal(game.offer, 3);
  act(game, 'A', { type: 'buy' });
  assert.equal(game.props[3].owner, 'A');
  assert.equal(player(game, 'A').cash, 1500 - 80);
  assert.equal(game.phase, 'end');
  act(game, 'A', { type: 'endTurn' });
  assert.equal(game.turn, 'B');
  roll(game, 'B', 2, 1);
  settle(game);
  assert.equal(player(game, 'B').cash, 1500 - 4);
  assert.equal(player(game, 'A').cash, 1420 + 4);
  // The trophies at the end read these.
  assert.equal(game.stats.A.bought, 1);
  assert.equal(game.stats.A.rentIn, 4);
  assert.equal(game.stats.A.bestRent, 4);
  assert.equal(game.stats.B.rentOut, 4);
  assert.deepEqual(viewFor(game, 'C').stats, game.stats);
});

test('rents: double on a whole district, houses, stations, utilities, nothing when mortgaged', () => {
  const game = table();
  own(game, 'A', ...BROWN);
  assert.equal(rentOf(game, 1), 4, 'bare rent doubled on a whole district');
  game.props[1].houses = 2;
  assert.equal(rentOf(game, 1), 30);
  own(game, 'B', 5, 15);
  assert.equal(rentOf(game, 5), 50);
  assert.equal(rentOf(game, 5, { stationTimes: 2 }), 100);
  own(game, 'C', 13);
  assert.equal(rentOf(game, 13, { dice: 8 }), 32);
  own(game, 'C', 27);
  assert.equal(rentOf(game, 13, { dice: 8 }), 80);
  game.props[15].mortgaged = true;
  assert.equal(rentOf(game, 15), 0);
});

test('passing the Spatioport pays the salary', () => {
  const game = table();
  player(game, 'A').pos = 36;
  roll(game, 'A', 3, 4); // 36 + 7 = 3
  assert.equal(game.move.salary, true);
  assert.equal(player(game, 'A').cash, 1500 + SALARY);
});

test('declining opens an auction around the table; the best bid wins', () => {
  const game = table(3);
  roll(game, 'A', 1, 2);
  settle(game);
  act(game, 'A', { type: 'decline' });
  assert.equal(game.phase, 'auction');
  assert.deepEqual(game.auction.bidders, ['B', 'C', 'A']);
  assert.equal(actorOf(game), 'B');
  refuses(game, () => act(game, 'B', { type: 'bid', amount: 5 }), 'BID_TOO_LOW');
  refuses(game, () => act(game, 'B', { type: 'bid', amount: 9999 }), 'NOT_ENOUGH_CASH');
  act(game, 'B', { type: 'bid', amount: 10 });
  act(game, 'C', { type: 'bid', amount: 40 });
  act(game, 'A', { type: 'drop' });
  assert.equal(actorOf(game), 'B', 'the leader is not asked');
  act(game, 'B', { type: 'drop' });
  assert.equal(game.props[3].owner, 'C');
  assert.equal(player(game, 'C').cash, 1460);
  assert.equal(game.phase, 'end');
});

test('an auction nobody bids in leaves the land free', () => {
  const game = table(2);
  roll(game, 'A', 1, 2);
  settle(game);
  act(game, 'A', { type: 'decline' });
  act(game, 'B', { type: 'drop' });
  act(game, 'A', { type: 'drop' });
  assert.equal(game.props[3].owner, null);
  assert.equal(game.phase, 'end');
});

test('who cannot outbid leaves the auction by themselves', () => {
  const game = table(3);
  roll(game, 'A', 1, 2);
  settle(game);
  player(game, 'C').cash = 30;
  act(game, 'A', { type: 'decline' });
  act(game, 'B', { type: 'bid', amount: 40 });
  assert.deepEqual(game.auction.bidders, ['B', 'A'], 'C has only 30 Ȼ');
  assert.equal(actorOf(game), 'A');
  assert.ok(game.log.some((e) => e.type === 'drop' && e.playerId === 'C' && e.auto));
  player(game, 'A').cash = 40;
  act(game, 'A', { type: 'drop' });
  assert.equal(game.props[3].owner, 'B');
  // Nobody able to bid at all: the land stays with the bank at once.
  const poor = table(2);
  roll(poor, 'A', 1, 2);
  settle(poor);
  player(poor, 'B').cash = 5;
  player(poor, 'A').cash = 5;
  act(poor, 'A', { type: 'decline' });
  assert.equal(poor.phase, 'end');
  assert.equal(poor.props[3].owner, null);
});

test('a double throws again; a third one sends to the Cryo-cellule', () => {
  const game = table();
  game.decks.civic = ['c14', ...game.decks.civic.filter((c) => c !== 'c14')];
  roll(game, 'A', 1, 1); // 2: Fonds civique, +15
  settle(game);
  assert.equal(game.phase, 'roll', 'the space is settled, then a new throw');
  roll(game, 'A', 2, 2); // 6: a free land
  settle(game);
  act(game, 'A', { type: 'buy' });
  assert.equal(game.phase, 'roll');
  roll(game, 'A', 3, 3);
  assert.equal(player(game, 'A').pos, JAIL);
  assert.equal(player(game, 'A').jailed, true);
  assert.equal(game.phase, 'end');
});

test('the Cryo-cellule: a double frees, or pay, or a card; the third failure costs the fine', () => {
  const game = table();
  Object.assign(player(game, 'A'), { pos: JAIL, jailed: true });
  roll(game, 'A', 1, 2);
  assert.equal(game.phase, 'end');
  assert.equal(player(game, 'A').pos, JAIL);
  act(game, 'A', { type: 'endTurn' });
  game.turn = 'A';
  game.phase = 'roll';
  roll(game, 'A', 3, 4);
  game.phase = 'roll';
  roll(game, 'A', 5, 6);
  assert.equal(player(game, 'A').jailed, false);
  assert.equal(player(game, 'A').cash, 1450);
  assert.equal(player(game, 'A').pos, 21);

  const g2 = table();
  Object.assign(player(g2, 'A'), { pos: JAIL, jailed: true, jailCards: ['s12'] });
  refuses(g2, () => act(g2, 'B', { type: 'useJailCard' }), 'NOT_YOUR_TURN');
  act(g2, 'A', { type: 'useJailCard' });
  assert.equal(player(g2, 'A').jailed, false);
  assert.equal(g2.decks.signal.at(-1), 's12', 'the card goes back under its deck');
  roll(g2, 'A', 2, 2);
  assert.equal(g2.again, true, 'free, then a normal throw');

  const g3 = table();
  Object.assign(player(g3, 'A'), { pos: JAIL, jailed: true });
  act(g3, 'A', { type: 'payJail' });
  assert.equal(player(g3, 'A').cash, 1450);
  refuses(g3, () => act(g3, 'A', { type: 'payJail' }), 'NOT_IN_JAIL');
});

test('cards: a trip with the salary, the next station at double rent, repairs, gifts from each', () => {
  const game = table(3);
  player(game, 'A').pos = 33;
  game.decks.signal = ['s1', ...game.decks.signal.filter((c) => c !== 's1')];
  roll(game, 'A', 1, 2); // 36: Transmission
  advance(game, {});
  assert.equal(game.phase, 'card');
  assert.equal(game.card.id, 's1');
  advance(game, {});
  advance(game, {});
  assert.equal(player(game, 'A').pos, 0);
  assert.equal(player(game, 'A').cash, 1500 + SALARY);
  assert.equal(game.decks.signal.at(-1), 's1');

  const g2 = table(3);
  own(g2, 'B', 15);
  player(g2, 'A').pos = 5;
  g2.decks.signal = ['s6', ...g2.decks.signal.filter((c) => c !== 's6')];
  roll(g2, 'A', 1, 2); // 8: Transmission → next station, 15
  settle(g2);
  assert.equal(player(g2, 'A').pos, 15);
  assert.equal(player(g2, 'B').cash, 1500 + 50);

  const g3 = table(3);
  own(g3, 'A', ...BROWN);
  g3.props[1].houses = 1;
  g3.props[3].houses = 1;
  g3.decks.civic = ['c13', ...g3.decks.civic.filter((c) => c !== 'c13')];
  roll(g3, 'A', 1, 1); // 2: Fonds civique, repairs 35 per house
  settle(g3);
  assert.equal(player(g3, 'A').cash, 1500 - 70);

  const g4 = table(3);
  g4.decks.civic = ['c7', ...g4.decks.civic.filter((c) => c !== 'c7')];
  player(g4, 'C').cash = 5;
  roll(g4, 'A', 1, 1);
  settle(g4);
  assert.equal(g4.phase, 'debt', 'C cannot give 15 Ȼ');
  assert.equal(actorOf(g4), 'C');
  assert.equal(player(g4, 'B').cash, 1485);
});

test('building: whole district, evenly, from the stock; selling evenly at half price; towers', () => {
  const game = table();
  own(game, 'A', 6, 7);
  refuses(game, () => act(game, 'A', { type: 'build', index: 6 }), 'GROUP_INCOMPLETE');
  own(game, 'A', 9);
  act(game, 'A', { type: 'build', index: 6 });
  refuses(game, () => act(game, 'A', { type: 'build', index: 6 }), 'BUILD_EVENLY');
  act(game, 'A', { type: 'build', index: 7 });
  act(game, 'A', { type: 'build', index: 9 });
  assert.equal(game.bank.houses, HOUSE_STOCK - 3);
  assert.equal(player(game, 'A').cash, 1500 - 180);
  refuses(game, () => act(game, 'A', { type: 'mortgage', index: 6 }), 'SELL_BUILDINGS_FIRST');
  for (let k = 0; k < 3; k++) for (const i of SKY) act(game, 'A', { type: 'build', index: i });
  act(game, 'A', { type: 'build', index: 6 });
  assert.equal(game.props[6].houses, 5, 'a tower');
  assert.equal(game.bank.towers, 11);
  assert.equal(game.bank.houses, HOUSE_STOCK - 8);
  refuses(game, () => act(game, 'A', { type: 'sell', index: 7 }), 'SELL_EVENLY');
  const cash = player(game, 'A').cash;
  act(game, 'A', { type: 'sell', index: 6 });
  assert.equal(game.props[6].houses, 4);
  assert.equal(player(game, 'A').cash, cash + 30);
  game.bank.towers = 0;
  refuses(game, () => act(game, 'A', { type: 'build', index: 7 }), 'NO_BUILDINGS_LEFT');
  // A tower sold without four houses in stock comes down whole.
  game.bank.towers = 1;
  act(game, 'A', { type: 'build', index: 7 });
  game.bank.houses = 1;
  const before = player(game, 'A').cash;
  act(game, 'A', { type: 'sell', index: 7 });
  assert.equal(game.props[7].houses, 1);
  assert.equal(player(game, 'A').cash, before + 30 * 4);
});

test('mortgages: half the price, lifted for 10 % more; no building on a mortgaged district', () => {
  const game = table();
  own(game, 'A', ...BROWN);
  act(game, 'A', { type: 'mortgage', index: 1 });
  assert.equal(player(game, 'A').cash, 1530);
  refuses(game, () => act(game, 'A', { type: 'build', index: 3 }), 'GROUP_MORTGAGED');
  refuses(game, () => act(game, 'A', { type: 'mortgage', index: 1 }), 'ALREADY_MORTGAGED');
  refuses(game, () => act(game, 'A', { type: 'mortgage', index: 6 }), 'NOT_YOURS');
  act(game, 'A', { type: 'unmortgage', index: 1 });
  assert.equal(player(game, 'A').cash, 1530 - 33);
});

test('the last build, sale or mortgage can be taken back, until anything else happens', () => {
  const game = table();
  own(game, 'A', ...BROWN);
  refuses(game, () => act(game, 'A', { type: 'undo' }), 'NOTHING_TO_UNDO');
  const before = JSON.stringify({ props: game.props, bank: game.bank, cash: player(game, 'A').cash });
  act(game, 'A', { type: 'mortgage', index: 1 });
  assert.equal(viewFor(game, 'B').undo.type, 'mortgage');
  refuses(game, () => act(game, 'B', { type: 'undo' }), 'NOT_YOUR_TURN');
  act(game, 'A', { type: 'undo' });
  assert.equal(JSON.stringify({ props: game.props, bank: game.bank, cash: player(game, 'A').cash }), before, 'no interest, nothing lost');
  refuses(game, () => act(game, 'A', { type: 'undo' }), 'NOTHING_TO_UNDO');
  act(game, 'A', { type: 'build', index: 1 });
  act(game, 'A', { type: 'undo' });
  assert.equal(game.props[1].houses, 0);
  assert.equal(game.bank.houses, HOUSE_STOCK);
  act(game, 'A', { type: 'mortgage', index: 3 });
  roll(game, 'A', 2, 3);
  settle(game);
  refuses(game, () => act(game, 'A', { type: 'undo' }), 'NOTHING_TO_UNDO');
});

test('trades: offer, counter, accept; three offers per player and turn; terms stay private', () => {
  const game = table(3);
  own(game, 'A', 6);
  own(game, 'B', 7, 9);
  refuses(game, () => act(game, 'A', { type: 'propose', to: 'B', give: { lands: [7] }, get: {} }), 'NOT_YOURS');
  refuses(game, () => act(game, 'A', { type: 'propose', to: 'A', give: { cash: 10 }, get: {} }), 'INVALID_TRADE');
  act(game, 'A', { type: 'propose', to: 'B', give: { cash: 100 }, get: { lands: [7, 9] } });
  assert.equal(game.phase, 'trade');
  assert.equal(actorOf(game), 'B');
  assert.equal(viewFor(game, 'C').trade.give, undefined, 'others do not see the terms');
  assert.deepEqual(viewFor(game, 'B').trade.get.lands, [7, 9]);
  act(game, 'B', { type: 'counter', give: { lands: [7, 9] }, get: { cash: 300 } });
  assert.equal(actorOf(game), 'A');
  act(game, 'A', { type: 'accept' });
  assert.equal(game.phase, 'roll', 'back where the trade started');
  assert.deepEqual(SKY.map((i) => game.props[i].owner), ['A', 'A', 'A']);
  assert.equal(player(game, 'A').cash, 1200);
  assert.equal(player(game, 'B').cash, 1800);

  for (let k = 0; k < 3; k++) {
    act(game, 'A', { type: 'propose', to: 'C', give: { cash: 1 }, get: {} });
    act(game, 'C', { type: 'refuse' });
  }
  refuses(game, () => act(game, 'A', { type: 'propose', to: 'C', give: { cash: 1 }, get: {} }), 'TRADE_LIMIT');
  game.props[6].houses = 1;
  refuses(game, () => act(game, 'A', { type: 'propose', to: 'B', give: { lands: [9] }, get: {} }), 'SELL_BUILDINGS_FIRST');
});

test('a debt: raise funds then pay, or go bankrupt; the creditor takes everything', () => {
  const game = table(3);
  own(game, 'B', ...BROWN);
  game.props[3].houses = 0;
  own(game, 'A', 6);
  player(game, 'A').cash = 2;
  roll(game, 'A', 1, 2); // 3: rent 8 on a whole district
  settle(game);
  assert.equal(game.phase, 'debt');
  refuses(game, () => act(game, 'A', { type: 'pay' }), 'NOT_ENOUGH_CASH');
  act(game, 'A', { type: 'mortgage', index: 6 });
  act(game, 'A', { type: 'pay' });
  assert.equal(player(game, 'A').cash, 2 + 50 - 8);
  assert.equal(game.phase, 'end');

  const g2 = table(3);
  own(g2, 'B', ...BROWN);
  own(g2, 'A', 6);
  g2.props[6].mortgaged = true;
  player(g2, 'A').cash = 2;
  player(g2, 'A').jailCards = ['c5'];
  roll(g2, 'A', 1, 2);
  settle(g2);
  act(g2, 'A', { type: 'bankrupt' });
  assert.equal(player(g2, 'A').bankrupt, true);
  assert.equal(g2.props[6].owner, 'B');
  assert.equal(g2.props[6].mortgaged, true, 'mortgages stay');
  assert.deepEqual(player(g2, 'B').jailCards, ['c5']);
  assert.equal(player(g2, 'B').cash, 1502);
  assert.equal(g2.turn, 'B', 'the next player');
  assert.equal(g2.status, 'playing');
});

test('bankrupt to the bank: lands go back free; the last one standing wins', () => {
  const game = table(2);
  own(game, 'A', 6, 7);
  game.props[6].mortgaged = true;
  player(game, 'A').cash = 10;
  player(game, 'A').pos = 1;
  roll(game, 'A', 1, 2); // 4: tax 150
  settle(game);
  assert.equal(game.phase, 'debt');
  act(game, 'A', { type: 'autoRaise' });
  assert.equal(player(game, 'A').bankrupt, true);
  assert.equal(game.props[6].owner, null);
  assert.equal(game.props[6].mortgaged, false);
  assert.equal(game.status, 'finished');
  assert.equal(game.winnerId, 'B');
  assert.deepEqual(game.results.ranking.map((r) => r.id), ['B', 'A']);
});

test('the pot option: what is paid for spaces and cards waits on the park', () => {
  const game = table(2, { pot: true });
  player(game, 'A').pos = 1;
  roll(game, 'A', 1, 2); // 4: tax 150
  settle(game);
  assert.equal(game.pot, 150);
  act(game, 'A', { type: 'endTurn' });
  player(game, 'B').pos = 17;
  roll(game, 'B', 1, 2); // 20: the park
  settle(game);
  assert.equal(player(game, 'B').cash, 1650);
  assert.equal(game.pot, 0);
  const off = table(2);
  player(off, 'A').pos = 1;
  roll(off, 'A', 1, 2);
  settle(off);
  assert.equal(off.pot, 0);
});

test('a limit in rounds or minutes: the round ends, then the largest worth wins', () => {
  const game = table(2, { limit: 'r10' });
  game.round = 10;
  own(game, 'B', 39);
  game.phase = 'end';
  act(game, 'A', { type: 'endTurn' });
  assert.equal(game.status, 'playing', 'B still plays the last round');
  game.phase = 'end';
  act(game, 'B', { type: 'endTurn' });
  assert.equal(game.status, 'finished');
  assert.equal(game.winnerId, 'B');
  assert.equal(game.results.ranking[0].worth, 1500 + 400);
  assert.equal(netWorth(game, player(game, 'A')), 1500);

  const timed = table(2, { limit: 'm30' });
  timed.phase = 'end';
  act(timed, 'A', { type: 'endTurn' }, { now: 10 * 60_000 });
  timed.phase = 'end';
  act(timed, 'B', { type: 'endTurn' }, { now: 20 * 60_000 });
  assert.equal(timed.status, 'playing');
  timed.phase = 'end';
  act(timed, 'A', { type: 'endTurn' }, { now: 30 * 60_000 });
  timed.phase = 'end';
  act(timed, 'B', { type: 'endTurn' }, { now: 31 * 60_000 });
  assert.equal(timed.status, 'finished');
  assert.equal(timed.results.reason, 'limit');
});

test('timeouts: the shortest way on', () => {
  const game = table(3);
  assert.deepEqual(timeoutAction(game, 'A'), { type: 'roll' });
  roll(game, 'A', 1, 2);
  settle(game);
  assert.ok(['buy', 'decline'].includes(timeoutAction(game, 'A').type));
  act(game, 'A', { type: 'buy' });
  assert.deepEqual(timeoutAction(game, 'A'), { type: 'endTurn' });
  act(game, 'A', { type: 'propose', to: 'B', give: { cash: 5 }, get: {} });
  assert.deepEqual(timeoutAction(game, 'B'), { type: 'refuse' });
});

test('an offer to answer stops the turn clock (a long limit only)', () => {
  const plugin = createMetropolioPlugin({ tradeMs: 300_000 });
  const game = table(2);
  assert.equal(plugin.pending(game).durationMs, undefined, 'the table’s own clock');
  roll(game, 'A', 1, 2);
  settle(game);
  if (game.phase === 'buy') act(game, 'A', { type: 'decline' });
  while (game.phase === 'auction') act(game, game.auction.at, { type: 'drop' });
  act(game, 'A', { type: 'propose', to: 'B', give: { cash: 5 }, get: {} });
  const p = plugin.pending(game);
  assert.equal(p.playerId, 'B');
  assert.equal(p.durationMs, 300_000);
});

test('putting an offer together stops the turn clock until it is sent or dropped', () => {
  const plugin = createMetropolioPlugin({ tradeMs: 300_000 });
  const game = table(2);
  const before = plugin.pending(game);
  assert.throws(() => act(game, 'B', { type: 'draft' }), { code: 'NOT_YOUR_TURN' });
  act(game, 'A', { type: 'draft' });
  const drafting = plugin.pending(game);
  assert.notEqual(drafting.key, before.key, 'the clock is rearmed');
  assert.equal(drafting.durationMs, 300_000);
  assert.equal(viewFor(game, 'B').drafting, 'A', 'the table sees it');
  const again = game.seq;
  act(game, 'A', { type: 'draft' });
  assert.equal(game.seq, again, 'saying it twice changes nothing');
  act(game, 'A', { type: 'draft', on: false });
  assert.equal(plugin.pending(game).durationMs, undefined, 'dropped: the table’s clock again');
  act(game, 'A', { type: 'draft' });
  assert.throws(() => act(game, 'A', { type: 'propose', to: 'B', give: {}, get: {} }), { code: 'INVALID_TRADE' });
  assert.equal(game.drafting, 'A', 'a refused offer keeps the clock stopped');
  act(game, 'A', { type: 'propose', to: 'B', give: { cash: 5 }, get: {} });
  assert.equal(game.drafting, null, 'sent');
  act(game, 'B', { type: 'refuse' });
  act(game, 'A', { type: 'draft' });
  roll(game, 'A', 1, 2);
  assert.equal(game.drafting, null, 'a throw ends it');
});

test('the plugin: settings, a new key for every decision, pauses for walks and cards', () => {
  const plugin = createMetropolioPlugin();
  const base = plugin.defaultSettings;
  assert.equal(plugin.sanitizeSettings(base, { limit: 'm45', pot: true, dealt: 2 }).limit, 'm45');
  assert.throws(() => plugin.sanitizeSettings(base, { limit: 'forever' }), { code: 'INVALID_SETTINGS' });
  assert.throws(() => plugin.sanitizeSettings(base, { maxPlayers: 7 }), { code: 'INVALID_SETTINGS' });
  assert.throws(() => plugin.sanitizeSettings(base, { maxPlayers: 2 }, { memberCount: 3 }), { code: 'INVALID_SETTINGS' });
  const game = table(2);
  const first = plugin.pending(game);
  assert.equal(first.playerId, 'A');
  roll(game, 'A', 1, 2);
  const walk = plugin.pending(game);
  assert.ok(walk.autoMs > 0);
  assert.notEqual(walk.key, first.key);
  plugin.advance(game, {});
  assert.notEqual(plugin.pending(game).key, walk.key);
  const v = plugin.view(game, 'A', { turn: null, nickname: (id) => `n${id}` });
  assert.equal(v.players[0].nickname, 'nA');
  assert.equal(typeof v.decks.signal, 'number', 'the order of the decks stays hidden');
});
