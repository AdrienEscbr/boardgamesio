import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_CARDS, knowledge, viewFor } from '../src/engine/index.js';
import { createCriminelPlugin } from '../src/server/index.js';

let seed = 7;
const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const plugin = createCriminelPlugin({ pace: 0 });
const nickname = (id) => id;

/** Where each card truly is: a player id, 'file', or null (public). */
function truth(game) {
  const out = Object.fromEntries(ALL_CARDS.map((c) => [c, null]));
  for (const p of game.players) for (const c of p.hand) out[c] = p.id;
  for (const c of Object.values(game.solution)) out[c] = 'file';
  return out;
}

/** Plays a game the way the platform does; checks every robot's deductions as it goes. */
function run(game, { humans = [], levels = {} } = {}) {
  let steps = 0;
  const real = truth(game);
  while (plugin.pending(game)) {
    if (++steps > 20_000) throw new Error('the game never ends');
    const pending = plugin.pending(game);
    if (pending.autoMs != null) { plugin.advance(game, { rng }); continue; }
    const id = pending.playerId;
    const view = plugin.view(game, id, { turn: null, nickname });
    if (steps % 7 === 0) {
      // Deductions are sound: the true holder of a card is always among its possible holders.
      const know = knowledge(view, levels[id] ?? game.botLevel);
      for (const c of ALL_CARDS) if (real[c]) assert.ok(know.owners[c].has(real[c]), `${c} is with ${real[c]}`);
    }
    const action = humans.includes(id) ? plugin.timeoutAction(game, id) : plugin.bot(view, id, rng);
    plugin.act(game, id, action, { rng });
  }
  return steps;
}

test('robots always play legal moves, at every level and table size, and every game ends', () => {
  for (const botLevel of ['easy', 'normal', 'hard']) {
    for (let n = 3; n <= 6; n++) {
      const ids = Array.from({ length: n }, (_, i) => `R${i}`);
      const game = plugin.createGame({ playerIds: ids, botIds: ids, settings: { botLevel }, rng });
      run(game);
      assert.equal(game.status, 'finished');
      assert.ok(game.winnerId, 'someone found it');
      assert.equal(game.results.ranking[0].playerId, game.winnerId);
      // Robots accuse only when sure.
      assert.ok(game.accusations.every((a) => a.correct));
    }
  }
});

test('timeouts and robots share a table', () => {
  const game = plugin.createGame({ playerIds: ['H1', 'R1', 'H2', 'R2'], botIds: ['R1', 'R2'], settings: { botLevel: 'hard' }, rng });
  run(game, { humans: ['H1', 'H2'] });
  assert.equal(game.status, 'finished');
});

test('a hard robot deduces more than an easy one from the same view', () => {
  const ids = ['A', 'B', 'C', 'D'];
  const game = plugin.createGame({ playerIds: ids, botIds: ids, settings: { botLevel: 'normal' }, rng });
  for (let i = 0; i < 60 && game.status === 'playing'; i++) {
    if (plugin.pending(game).autoMs != null) { plugin.advance(game, { rng }); continue; }
    const id = plugin.pending(game).playerId;
    plugin.act(game, id, plugin.bot(viewFor(game, id), id, rng), { rng });
  }
  const view = viewFor(game, 'A');
  const open = (level) => Object.values(knowledge(view, level).owners).reduce((s, set) => s + set.size, 0);
  assert.ok(open('hard') <= open('normal'));
  assert.ok(open('normal') <= open('easy'));
  assert.ok(open('hard') < open('easy'));
});
