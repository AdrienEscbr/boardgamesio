import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  act, actorOf, advance, countRanks, createDeck, createGame, exchangesFor, finalOrder, afterLay, nextSeat, playableRanks, roleOf, timeoutAction, viewFor,
} from '../src/engine/index.js';
import { createPresidioPlugin } from '../src/server/index.js';

const IDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const VARIANTS = { skipEqual: true, twoCloses: true, fourCloses: true, noTwoFinish: true };
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const table = (n = 4, settings = {}) => createGame({ playerIds: IDS.slice(0, n), settings, rng: seeded(11) });
const player = (game, id) => game.players.find((p) => p.id === id);
const cards = (text) => text.split(/\s+/).filter(Boolean);
/** Sets every hand ('' = already out) and gives the lead to `turn`. */
function rig(game, hands, turn = 'A') {
  for (const p of game.players) Object.assign(p, { hand: cards(hands[p.id] ?? ''), passed: false });
  return Object.assign(game, { phase: 'play', trick: [], played: [], finished: [], faults: [], turn });
}
const play = (game, id, text) => act(game, id, { type: 'play', cards: cards(text) });
const pass = (game, id) => act(game, id, { type: 'pass' });
const refuses = (game, fn, code) => {
  const before = JSON.stringify(game);
  assert.throws(fn, { code });
  assert.equal(JSON.stringify(game), before, 'a refused action changes nothing');
};

test('the deal: 52 cards, hands within one card, the queen of hearts opens', () => {
  for (let n = 3; n <= 8; n++) {
    const game = table(n);
    assert.equal(new Set(game.players.flatMap((p) => p.hand)).size, 52);
    const sizes = game.players.map((p) => p.hand.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.equal(game.phase, 'deal');
    refuses(game, () => pass(game, 'A'), 'WRONG_PHASE');
    advance(game);
    assert.equal(game.phase, 'play');
    assert.ok(player(game, game.turn).hand.includes('H12'));
  }
  assert.throws(() => table(2), { code: 'PLAYER_COUNT' });
});

test('rules: playable ranks, next seat, titles, exchanges, final order', () => {
  const counts = countRanks(cards('S3 H3 S9 S15 H15'));
  assert.deepEqual(playableRanks(counts, null), [3, 9, 15]);
  assert.deepEqual(playableRanks(counts, { rank: 9, size: 1 }), [9, 15], 'the same rank may be laid');
  assert.deepEqual(playableRanks(counts, { rank: 4, size: 2 }), [15]);
  assert.equal(nextSeat([true, true, true], 0, 0), 1);
  assert.deepEqual(afterLay([true, true, true], 0, true, () => false), { seat: 2, exact: false, skipped: 1 });
  assert.deepEqual(afterLay([true, true, true], 0, true, () => true), { seat: 1, exact: true, skipped: -1 });
  assert.deepEqual(afterLay([true, true, false], 0, true, () => false), { seat: -1, exact: false, skipped: 1 }, 'the only one left to answer is skipped');
  assert.deepEqual(playableRanks(counts, { rank: 9, size: 1, exact: true }), [9], 'only the same rank');
  assert.equal(nextSeat([true, false, false], 2, 0), -1);
  assert.deepEqual([0, 1, 2].map((i) => roleOf(i, 3)), ['president', 'neutre', 'trou']);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => roleOf(i, 5)), ['president', 'vice', 'neutre', 'viceTrou', 'trou']);
  assert.deepEqual(exchangesFor(3), [[0, 2, 2]]);
  assert.deepEqual(exchangesFor(6), [[0, 5, 2], [1, 4, 1]]);
  assert.deepEqual(finalOrder(['A'], ['B'], ['C', 'D']), ['A', 'B', 'D', 'C'], 'the first at fault is the very last');
});

test('a trick: as many cards, same rank or higher; a pass is final; the winner leads', () => {
  const game = rig(table(3), { A: 'S5 H5 S10', B: 'S7 H7 S3 S4', C: 'D5 S9 H9 D9' });
  refuses(game, () => pass(game, 'A'), 'MUST_LEAD');
  refuses(game, () => play(game, 'B', 'S7'), 'NOT_YOUR_TURN');
  refuses(game, () => play(game, 'A', 'S5 S10'), 'SAME_RANK');
  refuses(game, () => play(game, 'A', 'S5 S5'), 'INVALID_CARDS');
  refuses(game, () => play(game, 'A', 'S15'), 'NOT_IN_HAND');
  play(game, 'A', 'S5 H5');
  refuses(game, () => play(game, 'B', 'S7'), 'WRONG_COUNT');
  play(game, 'B', 'S7 H7');
  pass(game, 'C');
  pass(game, 'A');
  assert.equal(game.phase, 'sweep');
  assert.equal(actorOf(game), null);
  advance(game);
  assert.equal(game.turn, 'B');
  assert.ok(game.players.every((p) => !p.passed));
  play(game, 'B', 'S4');
  play(game, 'C', 'S9');
  play(game, 'A', 'S10');
  refuses(game, () => play(game, 'B', 'S3'), 'TOO_LOW');
});

test('the same rank makes the next player lose their turn, only with the option', () => {
  const hands = { A: 'S5 S11', B: 'H5 H11', C: 'S6 S12', D: 'S7 S13' };
  const game = rig(table(4, VARIANTS), hands);
  play(game, 'A', 'S5');
  assert.equal(game.turn, 'B');
  play(game, 'B', 'H5');
  assert.equal(game.turn, 'D');
  assert.deepEqual(game.log.filter((e) => e.type === 'skip').map((e) => e.playerId), ['C']);
  play(game, 'D', 'S7');
  pass(game, 'A');
  play(game, 'B', 'H11');
  assert.equal(game.turn, 'C', 'C lost a turn, not the trick');
  const plain = rig(table(4), hands);
  play(plain, 'A', 'S5');
  play(plain, 'B', 'H5');
  assert.equal(plain.turn, 'C');
});

test('the next player holding the same rank may lay it, and only it, instead of being skipped', () => {
  const game = rig(table(5, VARIANTS), { A: 'S6 S3', B: 'H6 S4', C: 'D6 S12 S13', D: 'S9 S10', E: 'C6 S11 S14' });
  play(game, 'A', 'S6');
  play(game, 'B', 'H6');
  assert.equal(game.turn, 'C', 'C holds a six: not skipped');
  assert.equal(viewFor(game, 'C').toBeat.exact, true);
  refuses(game, () => play(game, 'C', 'S12'), 'MUST_MATCH');
  play(game, 'C', 'D6');
  assert.equal(game.turn, 'E', 'D holds no six: skipped');
  assert.deepEqual(game.log.filter((e) => e.type === 'skip').map((e) => e.playerId), ['D']);
  assert.equal(game.exact, false, 'E plays freely');
  play(game, 'E', 'S11');
  assert.equal(game.turn, 'A');

  const declined = rig(table(4, VARIANTS), { A: 'S6 S3', B: 'H6 S4', C: 'D6 S12', D: 'S9 S10' });
  play(declined, 'A', 'S6');
  play(declined, 'B', 'H6');
  pass(declined, 'C');
  assert.equal(declined.turn, 'D', 'C chose to lose their turn');
  assert.equal(declined.players[2].passed, false, 'C stays in the trick');
  play(declined, 'D', 'S9');
  pass(declined, 'A');
  pass(declined, 'B');
  assert.equal(declined.turn, 'C');
});

test('a two closes the trick at once, only with the option', () => {
  const hands = { A: 'S5 S11', B: 'S15 S3', C: 'H15 S12' };
  const closing = rig(table(3, VARIANTS), hands);
  play(closing, 'A', 'S5');
  play(closing, 'B', 'S15');
  assert.equal(closing.phase, 'sweep');
  advance(closing);
  assert.equal(closing.turn, 'B');
  const open = rig(table(3), hands);
  play(open, 'A', 'S5');
  play(open, 'B', 'S15');
  play(open, 'C', 'H15');
  assert.equal(open.turn, 'A', 'without it, another two may answer');
});

test('the four cards of a rank close a trick played by one or by two, only with the option', () => {
  const hands = { A: 'S13 H13 S3', B: 'D13 C13 S4', C: 'S14 H14 S5' };
  const pairs = rig(table(3, VARIANTS), hands);
  play(pairs, 'A', 'S13 H13');
  play(pairs, 'B', 'D13 C13');
  assert.equal(pairs.phase, 'sweep');
  assert.equal(pairs.closedBy, 'four');
  assert.equal(pairs.log.filter((e) => e.type === 'skip').length, 0, 'the trick is over: nobody is skipped');
  advance(pairs);
  assert.equal(pairs.turn, 'B', 'who closed it leads');
  assert.equal(pairs.closedBy, null);

  const singles = rig(table(3, { fourCloses: true }), { A: 'S9 H9 S3', B: 'D9 S4', C: 'C9 S5' });
  play(singles, 'A', 'S9');
  play(singles, 'B', 'D9');
  play(singles, 'C', 'C9');
  assert.equal(singles.phase, 'play');
  assert.equal(viewFor(singles, 'A').toBeat.same, 3);
  play(singles, 'A', 'H9');
  assert.equal(singles.phase, 'sweep');

  const plain = rig(table(3), hands);
  play(plain, 'A', 'S13 H13');
  play(plain, 'B', 'D13 C13');
  assert.equal(plain.turn, 'C');
  // Four cards at once: a higher four may still answer.
  const four = rig(table(3, VARIANTS), { A: 'S9 H9 D9 C9 S3', B: 'S10 H10 D10 C10 S4', C: 'S5 S6' });
  play(four, 'A', 'S9 H9 D9 C9');
  assert.equal(four.turn, 'B');
});

test('closing with my last card: I am out, the next player leads', () => {
  const game = rig(table(3, VARIANTS), { A: 'S9 H9 S3', B: 'D9 C9', C: 'S5 S6' });
  play(game, 'A', 'S9 H9');
  play(game, 'B', 'D9 C9');
  assert.deepEqual(game.finished, ['B']);
  advance(game);
  assert.equal(game.turn, 'C');
});

test('finishing: the others may answer, then the next player leads; titles and points', () => {
  const game = rig(table(4), { A: 'S9', B: 'S3 S10', C: 'S4 S5', D: 'S6 S7' });
  play(game, 'A', 'S9');
  assert.deepEqual(game.finished, ['A']);
  assert.equal(game.turn, 'B');
  pass(game, 'B');
  pass(game, 'C');
  pass(game, 'D');
  advance(game);
  assert.equal(game.turn, 'B', 'A has no cards left: the next player leads');
  play(game, 'B', 'S3');
  play(game, 'C', 'S4');
  play(game, 'D', 'S6');
  play(game, 'B', 'S10');
  pass(game, 'C');
  pass(game, 'D');
  advance(game);
  play(game, 'C', 'S5');
  assert.equal(game.phase, 'reveal');
  assert.deepEqual(game.roundResult.order, ['A', 'B', 'C', 'D']);
  assert.deepEqual(game.roundResult.points, { A: 3, B: 2, C: 1, D: 0 });
  assert.deepEqual(game.roundResult.hands, { D: ['S7'] });
  assert.equal(player(game, 'D').role, 'trou');
});

test('finishing on a two: last with the option, first without', () => {
  const hands = { A: 'S15', B: 'S3', C: 'S4 S5' };
  const strict = rig(table(3, VARIANTS), hands);
  play(strict, 'A', 'S15');
  advance(strict);
  play(strict, 'B', 'S3');
  assert.deepEqual(strict.roundResult.order, ['B', 'C', 'A']);
  assert.deepEqual(strict.roundResult.faults, ['A']);
  const plain = rig(table(3), hands);
  play(plain, 'A', 'S15');
  assert.deepEqual(plain.finished, ['A']);
});

test('the exchange: best cards up, cards of their choice down, in any order; the Trou leads', () => {
  const plugin = createPresidioPlugin();
  const game = table(4);
  Object.assign(game, { phase: 'reveal', order: ['C', 'A', 'D', 'B'] });
  advance(game, { rng: seeded(5) });
  assert.equal(game.round, 2);
  const before = Object.fromEntries(game.players.map((p) => [p.id, [...p.hand]]));
  advance(game);
  assert.equal(game.phase, 'exchange');
  assert.deepEqual(game.exchange[0].received, before.B.slice(-2));
  assert.deepEqual(game.exchange[1].received, before.D.slice(-1));
  assert.equal(player(game, 'C').hand.length, 15);
  refuses(game, () => act(game, 'B', { type: 'give', cards: player(game, 'B').hand.slice(0, 2) }), 'NOTHING_TO_GIVE');
  refuses(game, () => act(game, 'C', { type: 'give', cards: player(game, 'C').hand.slice(0, 1) }), 'GIVE_COUNT');
  // Only the two players concerned know the cards.
  assert.deepEqual(viewFor(game, 'B').exchange[0].received, before.B.slice(-2));
  assert.equal(viewFor(game, 'A').exchange[0].received, undefined);
  const { key } = plugin.pending(game);
  act(game, 'A', { type: 'give', cards: player(game, 'A').hand.slice(0, 1) });
  assert.equal(plugin.pending(game).key, key, 'the Président keeps their clock');
  assert.equal(actorOf(game), 'C');
  act(game, 'C', { type: 'give', cards: player(game, 'C').hand.slice(0, 2) });
  assert.equal(game.phase, 'play');
  assert.equal(game.turn, 'B');
  assert.deepEqual(game.players.map((p) => p.hand.length), [13, 13, 13, 13]);
});

test('the game ends after the chosen rounds; ties go to the most presidencies', () => {
  const game = table(3, { rounds: 3 });
  game.round = 3;
  player(game, 'B').total = 3;
  player(game, 'C').total = 2;
  rig(game, { A: 'S9 S3', B: 'S4', C: 'S10' }, 'C');
  play(game, 'C', 'S10');
  pass(game, 'A');
  pass(game, 'B');
  advance(game);
  play(game, 'A', 'S3');
  play(game, 'B', 'S4');
  assert.deepEqual(game.roundResult.order, ['C', 'B', 'A']);
  for (const id of ['A', 'B', 'C']) act(game, id, { type: 'ready' });
  assert.equal(game.status, 'finished');
  assert.deepEqual(game.results.ranking.map((r) => [r.playerId, r.rank, r.total]), [['C', 1, 4], ['B', 2, 4], ['A', 3, 0]]);
  refuses(game, () => act(game, 'A', { type: 'ready' }), 'GAME_OVER');
});

test('the view never shows the cards of the others', () => {
  const game = table(4);
  Object.assign(game, { phase: 'reveal', order: ['C', 'A', 'D', 'B'] });
  advance(game, { rng: seeded(5) });
  advance(game);
  for (const id of ['A', 'C']) act(game, id, timeoutAction(game, id));
  play(game, 'B', player(game, 'B').hand[0]);
  for (const viewer of game.players) {
    const text = JSON.stringify(viewFor(game, viewer.id));
    const known = game.exchange.filter((x) => x.from === viewer.id || x.to === viewer.id).flatMap((x) => [...x.received, ...x.given]);
    for (const c of createDeck()) {
      const visible = viewer.hand.includes(c) || game.played.includes(c) || known.includes(c);
      assert.equal(text.includes(`"${c}"`), visible, `${c} for ${viewer.id}`);
    }
  }
});

test('settings are validated', () => {
  const plugin = createPresidioPlugin();
  const base = plugin.defaultSettings;
  assert.equal(plugin.sanitizeSettings(base, { rounds: 10, skipEqual: false }).skipEqual, false);
  for (const bad of [{ rounds: 4 }, { twoCloses: 'yes' }, { maxPlayers: 9 }, { maxPlayers: 2 }, { turnSeconds: 5 }]) {
    assert.throws(() => plugin.sanitizeSettings(base, bad), { code: 'INVALID_SETTINGS' });
  }
  assert.throws(() => plugin.sanitizeSettings(base, { maxPlayers: 3 }, { memberCount: 4 }), { code: 'INVALID_SETTINGS' });
});
