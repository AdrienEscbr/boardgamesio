import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDeck, createGame, decide, rankOf, viewFor } from '../src/engine/index.js';
import { createPresidioPlugin } from '../src/server/index.js';

let seed = 7;
const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const plugin = createPresidioPlugin();
const nickname = (id) => id;

/** Plays a game the way the platform does: pauses, robots, and timeouts for the humans. */
function run(game, { humans = [] } = {}) {
  for (let steps = 0; plugin.pending(game); steps++) {
    if (steps > 20_000) throw new Error('the game never ends');
    const pending = plugin.pending(game);
    if (pending.autoMs != null) {
      plugin.advance(game, { rng });
    } else {
      const id = pending.playerId;
      const action = humans.includes(id)
        ? plugin.timeoutAction(game, id)
        : plugin.bot(plugin.view(game, id, { turn: null, nickname }), id, rng);
      plugin.act(game, id, action, { rng });
    }
    assert.notEqual(plugin.pending(game)?.key, pending.key, 'a new decision, a new key');
    const all = [...game.played, ...game.players.flatMap((p) => p.hand)];
    assert.equal(all.length, 52, 'every card is somewhere');
    assert.equal(new Set(all).size, 52, 'once');
  }
}

test('robots always play legal moves, at every level and option, and every game ends', () => {
  for (const botLevel of ['easy', 'normal', 'hard']) {
    for (let bits = 0; bits < 16; bits++) {
      const settings = { botLevel, rounds: 3, skipEqual: !!(bits & 1), twoCloses: !!(bits & 2), noTwoFinish: !!(bits & 4), fourCloses: !!(bits & 8) };
      for (const n of botLevel === 'hard' ? [4] : [3, 5, 8]) {
        const ids = Array.from({ length: n }, (_, i) => `R${i}`);
        const game = plugin.createGame({ playerIds: ids, botIds: ids, settings, rng });
        run(game);
        assert.equal(game.status, 'finished');
        assert.equal(game.history.length, 3);
        assert.equal(game.players.reduce((s, p) => s + p.total, 0), 3 * (n * (n - 1)) / 2);
      }
    }
  }
});

test('timeouts carry a whole game of absent humans', () => {
  const game = plugin.createGame({ playerIds: ['H1', 'H2', 'R1'], botIds: ['R1'], settings: plugin.defaultSettings, rng });
  run(game, { humans: ['H1', 'H2'] });
  assert.equal(game.status, 'finished');
});

/** A hand-made position, seen by A whose turn it is; B and C hold five cards each. */
function position({ hand, trick = '' }) {
  const game = createGame({ playerIds: ['A', 'B', 'C'], settings: { skipEqual: true, twoCloses: true, noTwoFinish: true }, rng });
  const mine = hand.split(' ');
  const laid = trick.split(' ').filter(Boolean);
  const rest = createDeck().filter((c) => !mine.includes(c) && !laid.includes(c));
  game.players[0].hand = mine;
  game.players[1].hand = rest.splice(0, 5);
  game.players[2].hand = rest.splice(0, 5);
  return viewFor(Object.assign(game, {
    phase: 'play',
    turn: 'A',
    played: [...laid, ...rest],
    trick: laid.length ? [{ playerId: 'C', cards: laid, rank: rankOf(laid[0]) }] : [],
  }), 'A');
}

test('robots: pass without an answer, finish when they can, never keep only a two', () => {
  for (const level of ['normal', 'hard']) {
    assert.deepEqual(decide(position({ hand: 'S3 S4', trick: 'H9' }), level, rng), { type: 'pass' });
    assert.deepEqual(decide(position({ hand: 'S9 H9', trick: 'S5 H5' }), level, rng).cards, ['S9', 'H9']);
    assert.deepEqual(decide(position({ hand: 'S8 S15' }), level, rng).cards, ['S15'], 'the two first, then the last card');
    assert.deepEqual(decide(position({ hand: 'S8 S15', trick: 'H5' }), level, rng).cards, ['S15']);
  }
  assert.deepEqual(decide(position({ hand: 'S3 H3 S4 S10 S11 S12 S13' }), 'normal', rng).cards, ['S3', 'H3'], 'whole groups');
});
