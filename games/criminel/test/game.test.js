import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CARDS, AREAS, BOARD, CORE, HEIGHT, MAP, ROOMS, SUSPECTS, TUBES, WEAPONS, WIDTH,
  act, createGame, distance, reachable, timeoutAction, viewFor,
} from '../src/engine/index.js';
import { createCriminelPlugin } from '../src/server/index.js';

const IDS = ['A', 'B', 'C', 'D', 'E', 'F'];
const cell = (r, c) => r * WIDTH + c;
const zero = () => 0; // die = 1, first seat = 0
const player = (game, id) => game.players.find((p) => p.id === id);
const posOf = (game, id) => game.pawns[player(game, id).suspect];
const unchanged = (game, fn) => {
  const before = JSON.stringify(game);
  fn();
  assert.equal(JSON.stringify(game), before);
};
const throwsCode = (fn, code) => assert.throws(fn, (e) => e.code === code);

/**
 * A table of `n` players, A to play, with the hands and the file given. Suspects: A = vega,
 * B = okafor, C = tanaka… Other cards are public.
 */
function rig(n, hands, solution = { suspect: 'k7', weapon: 'scalpel', room: 'dock' }) {
  const game = createGame({ playerIds: IDS.slice(0, n), rng: zero });
  game.solution = solution;
  game.players.forEach((p, i) => { p.suspect = SUSPECTS[i]; p.hand = hands[p.id] ?? []; });
  const used = new Set([...Object.values(solution), ...Object.values(hands).flat()]);
  game.publicCards = ALL_CARDS.filter((c) => !used.has(c));
  // Everyone goes on by themselves (the pause between turns has its own test).
  for (const p of game.players) game.autoNext[p.id] = true;
  return game;
}

test('the plan: every module and the core are reachable, tubes link opposite corners', () => {
  assert.ok(MAP.every((row) => row.length === WIDTH));
  assert.equal(MAP.length, HEIGHT);
  assert.deepEqual([...AREAS].sort(), [...ROOMS, CORE].sort());
  for (const a of AREAS) {
    assert.ok(BOARD.areas[a].doors.length >= 1, `${a} has a door`);
    for (const b of AREAS) assert.ok(Number.isFinite(distance(a, b)), `${a} → ${b}`);
  }
  for (const [a, b] of Object.entries(TUBES)) assert.equal(TUBES[b], a);
});

test('moves: at most the die, around pawns, and entering a module ends the move', () => {
  const doors = [cell(8, 9), cell(11, 6), cell(11, 12), cell(14, 9)];
  const one = reachable(CORE, 1);
  assert.deepEqual([...one.cells.keys()].sort(), doors.sort());
  assert.equal(one.areas.size, 0);
  // Out of a module, not back into it on the same move.
  assert.ok(!reachable(CORE, 6).areas.has(CORE));
  // Next to the bridge's door: one step goes in, the path ends before it.
  const near = reachable(cell(5, 9), 1);
  assert.deepEqual(near.areas.get('bridge'), []);
  assert.ok(!near.cells.has(cell(5, 9)));
  // A pawn on the only way blocks it.
  const walled = reachable(cell(5, 9), 2, new Set([cell(5, 8), cell(5, 10), cell(6, 9)]));
  assert.deepEqual([...walled.cells.keys()], []);
  assert.deepEqual([...walled.areas.keys()], ['bridge']);
  // The path of a 3-step move has 3 cells.
  assert.equal(reachable(CORE, 3).cells.get(cell(6, 9)).length, 3);
});

test('the deal: the file, equal hands, the rest shown to all, everyone in the core', () => {
  for (let n = 3; n <= 6; n++) {
    let seed = n;
    const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const game = createGame({ playerIds: IDS.slice(0, n), botIds: ['B'], rng });
    const { suspect, weapon, room } = game.solution;
    assert.ok(SUSPECTS.includes(suspect) && WEAPONS.includes(weapon) && ROOMS.includes(room));
    const all = [suspect, weapon, room, ...game.publicCards, ...game.players.flatMap((p) => p.hand)];
    assert.equal(all.length, 21);
    assert.equal(new Set(all).size, 21);
    assert.equal(game.publicCards.length, 18 % n);
    assert.ok(game.players.every((p) => p.hand.length === Math.floor(18 / n)));
    assert.equal(new Set(game.players.map((p) => p.suspect)).size, n);
    assert.ok(Object.values(game.pawns).every((pos) => pos === CORE));
    assert.equal(new Set(Object.values(game.weapons)).size, 6);
    assert.equal(game.step, 'start');
    assert.ok(player(game, 'B').isBot);
  }
  throwsCode(() => createGame({ playerIds: ['A', 'B'] }), 'PLAYER_COUNT');
  throwsCode(() => createGame({ playerIds: IDS.concat('G') }), 'PLAYER_COUNT');
});

test('a turn: roll, walk into a module, the hypothesis is refuted by the first who can', () => {
  const game = rig(4, { A: ['vega', 'wrench'], B: ['bridge'], C: ['tanaka', 'syringe'], D: ['oxygen'] });
  game.pawns.vega = cell(5, 9); // under the bridge's door
  act(game, 'A', { type: 'roll' }, { rng: zero });
  assert.equal(game.die, 1);
  assert.equal(game.step, 'move');
  throwsCode(() => act(game, 'A', { type: 'move', to: cell(10, 0) }), 'UNREACHABLE');
  throwsCode(() => act(game, 'A', { type: 'move', to: '__proto__' }), 'UNREACHABLE');
  act(game, 'A', { type: 'move', to: 'bridge' });
  assert.equal(posOf(game, 'A'), 'bridge');
  assert.equal(game.step, 'suggest');

  // B holds the bridge, the only card asked he has: shown at once.
  act(game, 'A', { type: 'suggest', suspect: 'tanaka', weapon: 'syringe' });
  const s = game.suggestions[0];
  assert.deepEqual([s.refuter, s.card, s.passes], ['B', 'bridge', []]);
  assert.equal(game.turn, 'B');
  // Tanaka (C's pawn) and the syringe were brought to the bridge.
  assert.equal(game.pawns.tanaka, 'bridge');
  assert.equal(game.weapons.syringe, 'bridge');
  assert.equal(player(game, 'C').pulled, true);
  // Everyone sees who showed, only A and B see what.
  assert.equal(viewFor(game, 'A').suggestions[0].card, 'bridge');
  assert.equal(viewFor(game, 'B').suggestions[0].card, 'bridge');
  assert.equal(viewFor(game, 'C').suggestions[0].card, null);
  assert.equal(viewFor(game, 'C').suggestions[0].refuter, 'B');
  assert.equal(viewFor(game, 'D').log.find((e) => e.type === 'show').card, null);
});

test('refuting: players without a card pass, a player with several chooses', () => {
  const game = rig(4, { A: ['vega'], B: ['oxygen'], C: ['tanaka', 'syringe'], D: ['lab'] });
  game.pawns.vega = 'lab';
  game.step = 'suggest';
  act(game, 'A', { type: 'suggest', suspect: 'tanaka', weapon: 'syringe' });
  assert.equal(game.step, 'refute');
  assert.equal(game.turn, 'A');
  assert.deepEqual(game.suggestions[0].passes, ['B']);
  const plugin = createCriminelPlugin();
  assert.equal(plugin.pending(game).playerId, 'C');
  assert.deepEqual(viewFor(game, 'C').query.matching, ['tanaka', 'syringe']);
  assert.equal(viewFor(game, 'B').query.matching, undefined);
  throwsCode(() => act(game, 'A', { type: 'roll' }), 'WAIT_REFUTE');
  throwsCode(() => act(game, 'D', { type: 'show', card: 'lab' }), 'NOT_YOUR_TURN');
  unchanged(game, () => throwsCode(() => act(game, 'C', { type: 'show', card: 'lab' }), 'CANNOT_SHOW'));
  act(game, 'C', { type: 'show', card: 'syringe' });
  assert.equal(game.suggestions[0].card, 'syringe');
  assert.equal(game.turn, 'B');
  assert.equal(game.step, 'start');
});

test('nobody can refute: everyone passed, the turn ends', () => {
  const game = rig(3, { A: ['vega'], B: ['oxygen'], C: ['lab'] });
  game.pawns.vega = 'dock';
  game.step = 'suggest';
  act(game, 'A', { type: 'suggest', suspect: 'k7', weapon: 'scalpel' });
  const s = game.suggestions[0];
  assert.deepEqual([s.passes, s.refuter], [['B', 'C'], null]);
  assert.ok(game.log.some((e) => e.type === 'unrefuted'));
  assert.equal(game.turn, 'B');
});

test('a player pulled into a module may make a hypothesis there without moving', () => {
  const game = rig(3, { A: ['vega'], B: ['lab'], C: ['oxygen'] });
  game.pawns.vega = 'mess';
  game.step = 'suggest';
  act(game, 'A', { type: 'suggest', suspect: 'okafor', weapon: 'cable' }); // B is pulled
  assert.equal(posOf(game, 'B'), 'mess');
  assert.equal(game.turn, 'B');
  assert.deepEqual(viewFor(game, 'B').options, { roll: true, tube: null, suggest: true, accuse: false });
  act(game, 'B', { type: 'suggest', suspect: 'vega', weapon: 'cable' });
  assert.equal(game.suggestions[1].room, 'mess');
  // A was already in the mess: not pulled.
  assert.equal(player(game, 'A').pulled, false);
  // Without being pulled, staying in a module gives no hypothesis.
  assert.equal(game.turn, 'C');
  game.pawns.tanaka = 'lab';
  throwsCode(() => act(game, 'C', { type: 'suggest', suspect: 'vega', weapon: 'cable' }), 'CANNOT_SUGGEST');
});

test('the tubes: from a corner module to the opposite one, then a hypothesis', () => {
  const game = rig(3, { A: ['vega'], B: ['lab'], C: ['oxygen'] });
  throwsCode(() => act(game, 'A', { type: 'tube' }), 'NO_TUBE');
  game.pawns.vega = 'observatory';
  assert.equal(viewFor(game, 'A').options.tube, 'dock');
  act(game, 'A', { type: 'tube' });
  assert.equal(posOf(game, 'A'), 'dock');
  assert.equal(game.step, 'suggest');
  act(game, 'A', { type: 'pass' });
  assert.equal(game.turn, 'B');
});

test('accusing: only from the core; wrong eliminates, right wins', () => {
  const game = rig(3, { A: ['vega'], B: ['lab'], C: ['oxygen'] });
  game.pawns.vega = 'lab';
  throwsCode(() => act(game, 'A', { type: 'accuse', suspect: 'k7', weapon: 'scalpel', room: 'dock' }), 'CANNOT_ACCUSE');
  game.pawns.vega = CORE;
  throwsCode(() => act(game, 'A', { type: 'accuse', suspect: 'k7', weapon: 'scalpel', room: CORE }), 'INVALID_CARDS');
  act(game, 'A', { type: 'accuse', suspect: 'k7', weapon: 'wrench', room: 'dock' });
  assert.equal(player(game, 'A').eliminated, true);
  assert.equal(game.status, 'playing');
  assert.deepEqual(viewFor(game, 'A').solution, game.solution); // A looked into the file
  assert.equal(viewFor(game, 'B').solution, null);
  // A plays no more, but still refutes.
  assert.equal(game.turn, 'B');
  player(game, 'A').hand = ['lab', 'oxygen'];
  player(game, 'B').hand = [];
  player(game, 'C').hand = [];
  game.pawns.okafor = 'lab';
  game.step = 'suggest';
  act(game, 'B', { type: 'suggest', suspect: 'vega', weapon: 'oxygen' });
  assert.equal(game.query.responder, 'A');
  act(game, 'A', { type: 'show', card: 'lab' });
  assert.equal(game.turn, 'C', 'A is skipped');
  game.pawns.tanaka = CORE;
  act(game, 'C', { type: 'accuse', suspect: 'k7', weapon: 'scalpel', room: 'dock' });
  assert.equal(game.status, 'finished');
  assert.equal(game.winnerId, 'C');
  assert.deepEqual(game.results.ranking.map((r) => [r.playerId, r.rank]), [['C', 1], ['A', 2], ['B', 2]]);
  assert.ok(viewFor(game, 'B').players.find((p) => p.id === 'C').hand);
});

test('the last player left wins when all the others accused wrongly', () => {
  const game = rig(3, { A: ['vega'], B: ['lab'], C: ['oxygen'] });
  for (const s of SUSPECTS) game.pawns[s] = CORE;
  act(game, 'A', { type: 'accuse', suspect: 'vega', weapon: 'scalpel', room: 'dock' });
  act(game, 'B', { type: 'accuse', suspect: 'okafor', weapon: 'scalpel', room: 'dock' });
  assert.equal(game.status, 'finished');
  assert.equal(game.winnerId, 'C');
});

test('refused actions change nothing; the view hides hands and the file', () => {
  const game = rig(3, { A: ['vega', 'wrench'], B: ['lab'], C: ['oxygen'] });
  for (const [id, action] of [
    ['B', { type: 'roll' }],
    ['A', { type: 'move', to: 'lab' }],
    ['A', { type: 'pass' }],
    ['A', { type: 'fly' }],
    ['A', { type: 'show', card: 'vega' }],
    ['Z', { type: 'roll' }],
  ]) unchanged(game, () => assert.throws(() => act(game, id, action)));
  const v = viewFor(game, 'B');
  assert.deepEqual(v.hand, ['lab']);
  assert.equal(v.solution, null);
  assert.ok(v.players.every((p) => p.hand === undefined));
  assert.equal(v.reach, null);
  assert.equal(v.options, null);
});

test('a timeout plays a legal move for the player; the plugin keys change each step', () => {
  const plugin = createCriminelPlugin();
  const game = plugin.createGame({ playerIds: ['A', 'B', 'C'], botIds: [], settings: { botLevel: 'hard' }, rng: zero });
  assert.equal(game.botLevel, 'hard');
  const keys = new Set();
  for (let i = 0; i < 30 && plugin.pending(game); i++) {
    const { key, playerId, autoMs } = plugin.pending(game);
    assert.ok(!keys.has(key));
    keys.add(key);
    if (autoMs != null) plugin.advance(game);
    else plugin.act(game, playerId, timeoutAction(game, playerId), { rng: zero });
  }
  assert.ok(keys.size > 5);
  const base = plugin.defaultSettings;
  assert.equal(plugin.sanitizeSettings(base, { botLevel: 'easy', turnSeconds: 45 }).botLevel, 'easy');
  throwsCode(() => plugin.sanitizeSettings(base, { turnSeconds: 7 }), 'INVALID_SETTINGS');
  throwsCode(() => plugin.sanitizeSettings(base, { maxPlayers: 2 }), 'INVALID_SETTINGS');
  throwsCode(() => plugin.sanitizeSettings(base, { maxPlayers: 4 }, { memberCount: 5 }), 'INVALID_SETTINGS');
});

test('the pace: robots think before each step, the table pauses on the answers to a hypothesis', () => {
  const plugin = createCriminelPlugin();
  const game = rig(4, { A: ['vega'], B: ['oxygen'], C: ['tanaka', 'syringe'], D: ['lab'] });
  assert.ok(plugin.pending(game).botMs >= 1000);
  game.pawns.vega = 'lab';
  game.step = 'suggest';
  plugin.act(game, 'A', { type: 'suggest', suspect: 'tanaka', weapon: 'cable' }, { rng: zero }); // B passes, C shows
  const beat = plugin.pending(game);
  assert.equal(beat.playerId, undefined);
  assert.ok(beat.autoMs >= 4000, 'the hypothesis, one pass, the card shown');
  throwsCode(() => plugin.act(game, 'B', { type: 'roll' }, { rng: zero }), 'WAIT');
  plugin.advance(game);
  assert.equal(plugin.pending(game).playerId, 'B');
  assert.equal(createCriminelPlugin({ pace: 0 }).pending(game).botMs, 0);
});

test('between two turns the table waits for every human to be ready; robots never hold it', () => {
  const plugin = createCriminelPlugin();
  const game = createGame({ playerIds: ['A', 'B', 'R'], botIds: ['R'], rng: zero });
  const first = game.turn;
  plugin.act(game, first, { type: 'roll' }, { rng: zero });
  plugin.act(game, first, { type: 'pass' }, { rng: zero }); // stays in the core…
  plugin.act(game, first, { type: 'pass' }, { rng: zero }); // …and does not accuse
  assert.deepEqual(viewFor(game, 'A').waiting, { ready: [], for: ['A', 'B'] });
  const pause = plugin.pending(game);
  assert.deepEqual(pause.waitFor, ['A', 'B']);
  assert.ok(pause.autoMs >= 30_000);
  // Nobody plays meanwhile; getting ready changes neither the key nor the next player's clock.
  throwsCode(() => plugin.act(game, game.turn, { type: 'roll' }, { rng: zero }), 'WAIT');
  const seq = game.seq;
  plugin.act(game, 'A', { type: 'continue' }, { rng: zero });
  plugin.act(game, 'A', { type: 'continue' }, { rng: zero });
  assert.equal(plugin.pending(game).key, pause.key);
  assert.deepEqual(plugin.pending(game).waitFor, ['B']);
  plugin.act(game, 'B', { type: 'continue' }, { rng: zero });
  assert.equal(game.waiting, null);
  assert.equal(game.seq, seq);
  assert.ok(plugin.pending(game).playerId);
  throwsCode(() => plugin.act(game, 'A', { type: 'continue' }, { rng: zero }), 'WRONG_STEP');
  // « Passer automatiquement »: B is not waited for any more; A still is.
  plugin.act(game, 'B', { type: 'autoNext', on: true }, { rng: zero });
  assert.equal(viewFor(game, 'B').autoNext, true);
  assert.equal(viewFor(game, 'A').autoNext, false);
  const next = game.turn;
  plugin.act(game, next, { type: 'roll' }, { rng: zero });
  plugin.act(game, next, { type: 'pass' }, { rng: zero });
  plugin.act(game, next, { type: 'pass' }, { rng: zero });
  assert.deepEqual(plugin.pending(game).waitFor, ['A']);
  // The platform stops waiting (too long, or A is away).
  plugin.advance(game);
  assert.equal(game.waiting, null);
  // Turning it on for the last one waited for ends the pause at once.
  const third = game.turn;
  plugin.act(game, third, { type: 'roll' }, { rng: zero });
  plugin.act(game, third, { type: 'pass' }, { rng: zero });
  plugin.act(game, third, { type: 'pass' }, { rng: zero });
  plugin.act(game, 'A', { type: 'autoNext', on: true }, { rng: zero });
  assert.equal(game.waiting, null);
  // A table of robots never waits.
  const bots = createGame({ playerIds: ['R1', 'R2', 'R3'], botIds: ['R1', 'R2', 'R3'], rng: zero });
  plugin.act(bots, bots.turn, { type: 'roll' }, { rng: zero });
  plugin.act(bots, bots.turn, { type: 'pass' }, { rng: zero });
  assert.equal(bots.waiting, null);
});

test('staying in a module after the roll still allows a hypothesis there; in the core, an accusation', () => {
  const game = rig(3, { A: ['vega'], B: ['oxygen'], C: ['tanaka'] });
  game.pawns.vega = 'lab';
  act(game, 'A', { type: 'roll' }, { rng: zero });
  assert.equal(game.step, 'move');
  act(game, 'A', { type: 'pass' });
  assert.equal(game.turn, 'A');
  assert.equal(game.step, 'suggest');
  assert.equal(game.pawns.vega, 'lab');
  assert.equal(game.log.at(-1).type, 'stay');
  act(game, 'A', { type: 'suggest', suspect: 'okafor', weapon: 'rivet' }, { rng: zero });
  assert.equal(game.suggestions.at(-1).room, 'lab');
  // In the core: stay, then accuse (or pass).
  const g2 = rig(3, { A: ['vega'], B: ['oxygen'], C: ['tanaka'] });
  act(g2, 'A', { type: 'roll' }, { rng: zero });
  act(g2, 'A', { type: 'pass' });
  assert.equal(g2.step, 'accuse');
  act(g2, 'A', { type: 'pass' });
  assert.equal(g2.turn, 'B');
  // In a corridor: staying ends the turn.
  const g3 = rig(3, { A: ['vega'], B: ['oxygen'], C: ['tanaka'] });
  g3.pawns.vega = 5 * 19 + 3;
  act(g3, 'A', { type: 'roll' }, { rng: zero });
  act(g3, 'A', { type: 'pass' });
  assert.equal(g3.turn, 'B');
});
