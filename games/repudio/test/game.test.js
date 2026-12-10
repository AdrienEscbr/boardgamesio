import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  START_DICE, act, advance, bidError, countFace, createGame, minCount, timeoutAction, totalDice, viewFor,
} from '../src/engine/index.js';
import { createRepudioPlugin } from '../src/server/index.js';

const IDS = ['A', 'B', 'C', 'D'];
/** rng = 0: seat 0 (A) opens the first round, every die rolls a 1. */
const table = (n = 3, settings = {}, botIds = []) => createGame({ playerIds: IDS.slice(0, n), botIds, settings, rng: () => 0 });
const player = (game, id) => game.players.find((p) => p.id === id);
/** Sets everyone's dice (`{ A: '2 3 3', B: '1 6' }`), with no bid yet and `turn` to play. */
function rig(game, dice, { turn = 'A', palifico = false } = {}) {
  for (const [id, text] of Object.entries(dice)) player(game, id).dice = text.split(' ').map(Number);
  game.bid = null;
  game.bids = [];
  game.palifico = palifico;
  game.turnSeat = game.players.findIndex((p) => p.id === turn);
  game.turn = turn;
  return game;
}
const unchanged = (game, fn) => {
  const before = JSON.stringify(game);
  fn();
  assert.equal(JSON.stringify(game), before);
};
const bid = (game, id, count, face) => act(game, id, { type: 'bid', count, face });
const readyAll = (game) => { for (const p of game.players) if (!p.ready) act(game, p.id, { type: 'ready' }); };

test('a new game: five dice each, rolled and sorted, the first player opens', () => {
  const game = createGame({ playerIds: ['A', 'B', 'C'], rng: () => 0.5 });
  assert.equal(game.phase, 'bid');
  assert.equal(totalDice(game), 15);
  for (const p of game.players) assert.deepEqual(p.dice, [4, 4, 4, 4, 4]);
  assert.equal(game.turn, 'B'); // floor(0.5 * 3) = seat 1
  assert.throws(() => createGame({ playerIds: ['A'] }), { code: 'PLAYER_COUNT' });
  assert.throws(() => createGame({ playerIds: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }), { code: 'PLAYER_COUNT' });
});

test('counting a face: pacos are wild, except for pacos themselves and in palifico', () => {
  const dice = [[1, 2, 3], [1, 3, 6]];
  assert.equal(countFace(dice, 3), 4);
  assert.equal(countFace(dice, 1), 2);
  assert.equal(countFace(dice, 3, { wild: false }), 2);
});

test('bid order: count up, or same count and a higher face; pacos halve, back doubles plus one', () => {
  const total = 20;
  const ok = (prev, next, palifico = false) => bidError(prev, next, { total, palifico }) === null;
  assert.ok(ok(null, { count: 3, face: 4 }));
  assert.equal(bidError(null, { count: 2, face: 1 }, { total }), 'NO_PACO_OPENING');
  assert.ok(ok(null, { count: 2, face: 1 }, true), 'a palifico may open on pacos');
  const p = { count: 5, face: 4 };
  assert.ok(ok(p, { count: 5, face: 6 }));
  assert.ok(ok(p, { count: 6, face: 2 }));
  assert.ok(!ok(p, { count: 5, face: 3 }));
  assert.ok(!ok(p, { count: 4, face: 6 }));
  assert.ok(!ok(p, { count: 5, face: 4 }));
  assert.ok(ok(p, { count: 3, face: 1 }), '5 → ceil(5/2) = 3 pacos');
  assert.ok(!ok(p, { count: 2, face: 1 }));
  assert.ok(ok({ count: 4, face: 4 }, { count: 2, face: 1 }));
  assert.ok(ok({ count: 3, face: 1 }, { count: 4, face: 1 }));
  assert.ok(ok({ count: 3, face: 1 }, { count: 7, face: 2 }), 'back from 3 pacos: 7');
  assert.ok(!ok({ count: 3, face: 1 }, { count: 6, face: 6 }));
  assert.equal(bidError(p, { count: 21, face: 6 }, { total }), 'INVALID_BID');
  assert.equal(bidError(p, { count: 6, face: 7 }, { total }), 'INVALID_BID');
  assert.equal(bidError(p, { count: 6.5, face: 3 }, { total }), 'INVALID_BID');
  // Palifico: the face is fixed, only the count rises.
  assert.equal(bidError(p, { count: 6, face: 5 }, { total, palifico: true }), 'PALIFICO_FACE');
  assert.ok(ok(p, { count: 6, face: 4 }, true));
  assert.ok(!ok(p, { count: 5, face: 4 }, true));
  assert.equal(minCount(p, 1, { total }), 3);
  assert.equal(minCount(p, 3, { total }), 6);
  assert.equal(minCount({ count: 20, face: 6 }, 6, { total }), null);
});

test('turns go clockwise; illegal moves change nothing', () => {
  const game = rig(table(3), { A: '2 2 3 4 5', B: '1 3 3 6 6', C: '4 4 5 5 6' });
  unchanged(game, () => assert.throws(() => bid(game, 'B', 2, 3), { code: 'NOT_YOUR_TURN' }));
  unchanged(game, () => assert.throws(() => act(game, 'A', { type: 'dudo' }), { code: 'NO_BID' }));
  unchanged(game, () => assert.throws(() => act(game, 'A', { type: 'calza' }), { code: 'NO_BID' }));
  unchanged(game, () => assert.throws(() => bid(game, 'A', 2, 1), { code: 'NO_PACO_OPENING' }));
  unchanged(game, () => assert.throws(() => act(game, 'A', { type: 'ready' }), { code: 'WRONG_PHASE' }));
  unchanged(game, () => assert.throws(() => act(game, 'Z', { type: 'dudo' }), { code: 'NOT_IN_GAME' }));
  bid(game, 'A', 3, 2);
  assert.equal(game.turn, 'B');
  unchanged(game, () => assert.throws(() => bid(game, 'B', 3, 2), { code: 'BID_TOO_LOW' }));
  bid(game, 'B', 3, 6);
  bid(game, 'C', 2, 1);
  assert.equal(game.turn, 'A');
  assert.deepEqual(game.bids.map((b) => `${b.count}x${b.face}`), ['3x2', '3x6', '2x1']);
});

test('dudo: a wrong bid costs the bidder a die, a right one the doubter; the loser opens next', () => {
  // Sixes: B 1 6 6, C 6 → 4 with the paco.
  let game = rig(table(3), { A: '2 2 3 4 5', B: '1 3 3 6 6', C: '4 4 5 5 6' });
  bid(game, 'A', 5, 6);
  act(game, 'B', { type: 'dudo' });
  assert.equal(game.phase, 'reveal');
  assert.equal(game.roundResult.actual, 4);
  assert.equal(game.roundResult.loserId, 'A');
  assert.equal(player(game, 'A').dice.length, 4);
  assert.deepEqual(game.roundResult.dice.B, [1, 3, 3, 6, 6]);
  readyAll(game);
  assert.equal(game.phase, 'bid');
  assert.equal(game.round, 2);
  assert.equal(game.turn, 'A');

  game = rig(table(3), { A: '2 2 3 4 5', B: '1 3 3 6 6', C: '4 4 5 5 6' });
  bid(game, 'A', 4, 6);
  act(game, 'B', { type: 'dudo' });
  assert.equal(game.roundResult.loserId, 'B', 'exactly the count: the bid holds');
  assert.equal(player(game, 'B').dice.length, 4);
});

test('calza: exact wins a die back (at most five), wrong loses one; the option may be off', () => {
  let game = rig(table(3), { A: '2 2 3 4', B: '1 3 3 6 6', C: '4 4 5 5 6' }, { turn: 'B' });
  bid(game, 'B', 3, 6);
  bid(game, 'C', 4, 4); // 4s: A 4, C 4 4, B's paco → 4
  act(game, 'A', { type: 'calza' });
  assert.equal(game.roundResult.winnerId, 'A');
  assert.equal(player(game, 'A').dice.length, 4 + 1);
  readyAll(game);
  assert.equal(game.turn, 'A', 'the caller opens');

  game = rig(table(3), { A: '2 2 3 4 5', B: '1 3 3 6 6', C: '4 4 5 5 6' });
  bid(game, 'A', 4, 4);
  act(game, 'B', { type: 'calza' }); // 4 is right, 5 dice already: no die above five
  assert.equal(player(game, 'B').dice.length, START_DICE);
  game = rig(table(3), { A: '2 2 3 4 5', B: '1 3 3 6 6', C: '4 4 5 5 6' });
  bid(game, 'A', 5, 4);
  act(game, 'B', { type: 'calza' });
  assert.equal(game.roundResult.loserId, 'B');
  assert.equal(player(game, 'B').dice.length, 4);

  game = rig(table(3, { calza: false }), { A: '2 2 3 4 5', B: '1 3 3 6 6', C: '4 4 5 5 6' });
  bid(game, 'A', 3, 4);
  unchanged(game, () => assert.throws(() => act(game, 'B', { type: 'calza' }), { code: 'NO_CALZA' }));
});

test('palifico: falling to one die sets up a round with no wild pacos and a fixed face, once', () => {
  const game = rig(table(3), { A: '2 2', B: '1 3 3 6 6', C: '4 4 5 5 6' });
  bid(game, 'A', 9, 6);
  act(game, 'B', { type: 'dudo' });
  assert.equal(game.roundResult.nextPalifico, true);
  readyAll(game);
  assert.equal(game.palifico, true);
  assert.equal(game.turn, 'A');
  rig(game, { A: '5', B: '1 3 3 6 6', C: '1 4 5 5 6' }, { palifico: true });
  bid(game, 'A', 1, 1); // a palifico may open on pacos
  unchanged(game, () => assert.throws(() => bid(game, 'B', 2, 3), { code: 'PALIFICO_FACE' }));
  bid(game, 'B', 2, 1);
  act(game, 'C', { type: 'dudo' });
  assert.equal(game.roundResult.actual, 2);
  assert.equal(game.roundResult.loserId, 'C');
  readyAll(game);
  assert.equal(game.palifico, false);

  // Sixes without wild pacos: A 6, B 6 6 → 3, not 5.
  rig(game, { A: '6', B: '1 1 3 6 6', C: '1 4 5 5' }, { turn: 'C', palifico: true });
  bid(game, 'C', 4, 6);
  act(game, 'A', { type: 'dudo' });
  assert.equal(game.roundResult.actual, 3);
  assert.equal(game.roundResult.loserId, 'C');
  readyAll(game);
  // A falls to one die again later: no second palifico for A.
  assert.equal(player(game, 'A').hadPalifico, true);

  const off = rig(table(3, { palifico: false }), { A: '2 2', B: '1 3 3 6 6', C: '4 4 5 5 6' });
  bid(off, 'A', 9, 6);
  act(off, 'B', { type: 'dudo' });
  assert.equal(off.roundResult.nextPalifico, false);
});

test('no palifico when only two players are left', () => {
  const game = rig(table(2), { A: '2 2', B: '1 3 3 6 6' });
  bid(game, 'A', 6, 6);
  act(game, 'B', { type: 'dudo' });
  assert.equal(player(game, 'A').dice.length, 1);
  assert.equal(game.roundResult.nextPalifico, false);
});

test('losing the last die knocks a player out; the next one opens; the last one standing wins', () => {
  const game = rig(table(3), { A: '2', B: '1 3', C: '4 4 5 5 6' });
  bid(game, 'A', 6, 6);
  act(game, 'B', { type: 'dudo' });
  assert.equal(player(game, 'A').out, true);
  assert.equal(game.roundResult.eliminatedId, 'A');
  readyAll(game);
  assert.equal(game.turn, 'B', 'A is out: the next seat opens');
  assert.equal(totalDice(game), 7);
  rig(game, { B: '3', C: '4 4 5 5 6' }, { turn: 'B' });
  bid(game, 'B', 6, 3);
  act(game, 'C', { type: 'dudo' });
  readyAll(game);
  assert.equal(game.status, 'finished');
  assert.equal(game.winnerId, 'C');
  assert.deepEqual(game.results.ranking.map((r) => r.playerId), ['C', 'B', 'A']);
  assert.throws(() => act(game, 'C', { type: 'ready' }), { code: 'GAME_OVER' });
});

test('the view hides the other cups until the reveal', () => {
  const game = rig(table(3), { A: '2 2 3 4 5', B: '1 3 3 6 6', C: '4 4 5 5 6' });
  const v = viewFor(game, 'A');
  assert.deepEqual(v.dice, [2, 2, 3, 4, 5]);
  assert.equal(v.roundResult, null);
  assert.ok(!JSON.stringify(v).includes('"dice":[1,3,3,6,6]'));
  assert.deepEqual(v.players.map((p) => p.diceCount), [5, 5, 5]);
  bid(game, 'A', 3, 2);
  act(game, 'B', { type: 'dudo' });
  const after = viewFor(game, 'C');
  assert.deepEqual(after.roundResult.dice.B, [1, 3, 3, 6, 6]);
  readyAll(game);
  assert.equal(viewFor(game, 'A').roundResult, null, 'new round: cups closed again');
  assert.ok(!JSON.stringify(viewFor(game, 'A').history).includes('dice'));
});

test('timeout: a robot plays for the player, then readies them', () => {
  const game = rig(table(3), { A: '2 2 3 4 5', B: '1 3 3 6 6', C: '4 4 5 5 6' });
  const a = timeoutAction(game, 'A');
  assert.equal(a.type, 'bid');
  act(game, 'A', a);
  bid(game, 'B', 15, 6);
  assert.equal(timeoutAction(game, 'C').type, 'dudo');
  act(game, 'C', { type: 'dudo' });
  assert.deepEqual(timeoutAction(game, 'A'), { type: 'ready' });
});

test('plugin: settings, the rolling pause, the reveal pause that waits for humans', () => {
  const plugin = createRepudioPlugin({ revealMs: 0, rollMs: 0 });
  const base = plugin.defaultSettings;
  assert.deepEqual(plugin.sanitizeSettings(base, { calza: false, palifico: false, turnSeconds: 0 }), { ...base, calza: false, palifico: false, turnSeconds: 0 });
  assert.throws(() => plugin.sanitizeSettings(base, { maxPlayers: 7 }), { code: 'INVALID_SETTINGS' });
  assert.throws(() => plugin.sanitizeSettings(base, { maxPlayers: 2 }, { memberCount: 3 }), { code: 'INVALID_SETTINGS' });
  assert.throws(() => plugin.sanitizeSettings(base, { turnSeconds: 7 }), { code: 'INVALID_SETTINGS' });

  const game = plugin.createGame({ playerIds: ['A', 'B'], botIds: ['B'], settings: base, rng: () => 0 });
  assert.equal(plugin.pending(game).autoMs, 0, 'the cups shake first');
  assert.throws(() => plugin.act(game, 'A', { type: 'bid', count: 1, face: 2 }, { rng: () => 0 }), { code: 'ROLLING' });
  plugin.advance(game, { rng: () => 0 });
  const p = plugin.pending(game);
  assert.equal(p.playerId, 'A');
  plugin.act(game, 'A', { type: 'bid', count: 1, face: 2 }, { rng: () => 0 });
  assert.notEqual(plugin.pending(game).key, p.key);
  plugin.act(game, 'B', { type: 'dudo' }, { rng: () => 0 });
  assert.deepEqual(plugin.pending(game).waitFor, ['A'], 'robots are ready at once');
  plugin.advance(game, { rng: () => 0 });
  assert.equal(game.round, 2);
  assert.equal(plugin.pending(game).key, 'r2-roll');
  const v = plugin.view(game, 'A', { turn: null, nickname: (id) => `nick-${id}` });
  assert.equal(v.players[1].nickname, 'nick-B');
  advance(game); // nothing to advance in a bid phase
  assert.equal(game.round, 2);
});
