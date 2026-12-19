import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOUSE_STOCK, JAIL_CARD_IDS, LANDING_ODDS, OWNABLE, TOWER, TOWER_STOCK, createGame, decide, viewFor } from '../src/engine/index.js';
import { createMetropolioPlugin } from '../src/server/index.js';

let seed = 7;
const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const plugin = createMetropolioPlugin();
const nickname = (id) => id;

function invariants(game) {
  let houses = 0;
  let towers = 0;
  for (const i of OWNABLE) {
    const p = game.props[i];
    if (p.houses === TOWER) towers += 1;
    else houses += p.houses;
    if (p.houses) assert.ok(p.owner && !p.mortgaged, 'buildings stand on owned, unmortgaged land');
    if (p.owner) assert.ok(!game.players.find((x) => x.id === p.owner).bankrupt, 'no land for the bankrupt');
  }
  assert.equal(houses + game.bank.houses, HOUSE_STOCK, 'every house is somewhere');
  assert.equal(towers + game.bank.towers, TOWER_STOCK, 'every tower is somewhere');
  for (const p of game.players) assert.ok(p.cash >= 0, 'no one holds less than nothing');
  const cards = game.players.flatMap((p) => p.jailCards);
  // A Cryo-cellule card being shown is in nobody's hand yet.
  if (game.phase === 'card' && JAIL_CARD_IDS.includes(game.card.id)) cards.push(game.card.id);
  assert.equal(game.decks.signal.length + game.decks.civic.length + cards.length, 32, 'every card is somewhere');
}

/** Plays a game the way the platform does: pauses, robots, and timeouts for the humans. */
function run(game, { humans = [], maxSteps = 40_000 } = {}) {
  let now = 0;
  for (let steps = 0; plugin.pending(game); steps++) {
    if (steps > maxSteps) return false;
    now += 2000;
    const pending = plugin.pending(game);
    if (pending.autoMs != null) {
      plugin.advance(game, { rng, now });
    } else {
      const id = pending.playerId;
      const action = humans.includes(id)
        ? plugin.timeoutAction(game, id)
        : plugin.bot(plugin.view(game, id, { turn: null, nickname }), id, rng);
      plugin.act(game, id, action, { rng, now });
    }
    assert.notEqual(plugin.pending(game)?.key, pending.key, 'a new decision, a new key');
    invariants(game);
  }
  return true;
}

test('robots always play legal moves, at every level and option, and quick games end', () => {
  for (const botLevel of ['easy', 'normal', 'hard']) {
    for (const [limit, pot, dealt] of [['r10', false, 0], ['r20', true, 2], ['m30', false, 3]]) {
      for (const n of [2, 4, 6]) {
        const ids = Array.from({ length: n }, (_, i) => `R${i}`);
        const game = plugin.createGame({ playerIds: ids, botIds: ids, settings: { botLevel, limit, pot, dealt }, rng, now: 0 });
        assert.ok(run(game), `${botLevel} ${limit} ${n} players`);
        assert.equal(game.status, 'finished');
        assert.ok(game.results.ranking.length === n);
      }
    }
  }
});

test('a normal game between robots ends with one player left', () => {
  let finished = 0;
  for (let g = 0; g < 6; g++) {
    const ids = ['R0', 'R1', 'R2', 'R3'];
    const game = plugin.createGame({ playerIds: ids, botIds: ids, settings: { botLevel: g % 2 ? 'hard' : 'normal' }, rng, now: 0 });
    if (run(game)) {
      finished += 1;
      assert.equal(game.results.reason, 'last');
      assert.equal(game.players.filter((p) => !p.bankrupt).length, 1);
    }
  }
  assert.ok(finished >= 5, `${finished} of 6 games ended`);
});

test('humans who time out keep the game going', () => {
  const ids = ['H0', 'R1', 'H2'];
  const game = plugin.createGame({ playerIds: ids, botIds: ['R1'], settings: { limit: 'r10' }, rng, now: 0 });
  assert.ok(run(game, { humans: ['H0', 'H2'] }));
  assert.equal(game.status, 'finished');
});

test('robots trade: an offer for the last land of a district, priced to be accepted', () => {
  const game = createGame({ playerIds: ['A', 'B', 'C'], rng: () => 0.3, now: 0 });
  game.players.sort((a, b) => a.id.localeCompare(b.id));
  game.turn = 'A';
  game.round = 3; // (round + seat) % 3 === 0 for A: a round where A thinks of trades
  for (const i of [6, 7]) game.props[i].owner = 'A';
  game.props[9].owner = 'B';
  game.props[21].owner = 'B';
  const offer = decide(viewFor(game, 'A'), 'normal', rng);
  assert.equal(offer.type, 'propose');
  assert.equal(offer.to, 'B');
  assert.deepEqual(offer.get.lands, [9]);
  game.phase = 'trade';
  game.trade = { from: 'A', to: 'B', give: { cards: [], lands: [], ...offer.give }, get: { cash: 0, cards: [], ...offer.get }, version: 1, back: 'roll' };
  assert.equal(decide(viewFor(game, 'B'), 'normal', rng).type, 'accept');
  game.trade.give = { cash: 0, lands: [], cards: [] };
  assert.equal(decide(viewFor(game, 'B'), 'normal', rng).type, 'refuse', 'not for nothing');
});

test('where pawns stop: the Cryo-cellule most, the Contrôle robotique never', () => {
  const odds = LANDING_ODDS();
  assert.ok(Math.abs(odds.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(odds[30], 0);
  assert.equal(odds.indexOf(Math.max(...odds)), 10);
});
