import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atLeast, createGame, decide, exactly, totalDice, viewFor } from '../src/engine/index.js';
import { createRepudioPlugin } from '../src/server/index.js';

let seed = 7;
const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const plugin = createRepudioPlugin({ revealMs: 0, rollMs: 0 });
const nickname = (id) => id;

/** Plays a game the way the platform does: pauses, robots, and timeouts for the humans. */
function run(game, { humans = [] } = {}) {
  let steps = 0;
  const dice = totalDice(game);
  while (plugin.pending(game)) {
    if (++steps > 20_000) throw new Error('the game never ends');
    const pending = plugin.pending(game);
    if (pending.autoMs != null) {
      for (const id of pending.waitFor ?? []) plugin.act(game, id, plugin.timeoutAction(game, id), { rng });
      if (plugin.pending(game)?.key === pending.key) plugin.advance(game, { rng });
      continue;
    }
    const id = pending.playerId;
    const action = humans.includes(id)
      ? plugin.timeoutAction(game, id)
      : plugin.bot(plugin.view(game, id, { turn: null, nickname }), id, rng);
    plugin.act(game, id, action, { rng });
    assert.ok(totalDice(game) <= dice);
  }
  return steps;
}

test('binomial helpers', () => {
  assert.equal(atLeast(5, 0, 0.3), 1);
  assert.equal(atLeast(5, 6, 0.3), 0);
  assert.ok(Math.abs(atLeast(3, 1, 0.5) - 0.875) < 1e-9);
  assert.ok(Math.abs(exactly(3, 2, 0.5) - 0.375) < 1e-9);
  let sum = 0;
  for (let k = 0; k <= 10; k++) sum += exactly(10, k, 1 / 3);
  assert.ok(Math.abs(sum - 1) < 1e-9);
});

test('robots always play legal moves, at every level and option, and every game ends', () => {
  for (const botLevel of ['easy', 'normal', 'hard']) {
    for (const [calza, palifico] of [[true, true], [false, false], [true, false]]) {
      for (const n of [2, 4, 6]) {
        const ids = Array.from({ length: n }, (_, i) => `R${i}`);
        const game = plugin.createGame({ playerIds: ids, botIds: ids.slice(1), settings: { botLevel, calza, palifico }, rng });
        run(game, { humans: ['R0'] });
        assert.equal(game.status, 'finished');
        assert.equal(game.players.filter((p) => !p.out).length, 1);
        assert.equal(game.results.ranking.length, n);
        assert.equal(game.results.ranking[0].playerId, game.winnerId);
      }
    }
  }
});

test('a robot doubts an impossible bid and never opens on pacos', () => {
  const game = createGame({ playerIds: ['A', 'B'], rng: () => 0.5 });
  game.players[0].dice = [2, 3, 4, 5, 6];
  game.players[1].dice = [2, 2, 3, 3, 4];
  for (let i = 0; i < 50; i++) {
    const a = decide(viewFor(game, game.turn), 'easy', rng);
    assert.equal(a.type, 'bid');
    assert.notEqual(a.face, 1);
  }
  game.bid = { count: 9, face: 6, playerId: 'B' };
  game.turn = 'A';
  game.turnSeat = 0;
  for (const level of ['easy', 'normal', 'hard']) assert.equal(decide(viewFor(game, 'A'), level, rng).type, 'dudo');
});

test('a robot raises a bid its own dice already cover', () => {
  const game = createGame({ playerIds: ['A', 'B', 'C'], rng: () => 0.5 });
  game.players[1].dice = [1, 4, 4, 4, 4];
  game.bid = { count: 3, face: 4, playerId: 'A' };
  game.turn = 'B';
  game.turnSeat = 1;
  for (const level of ['normal', 'hard']) assert.equal(decide(viewFor(game, 'B'), level, rng).type, 'bid');
});
