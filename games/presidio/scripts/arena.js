// Measures PresidIO robots against each other: whole games between levels.
// Usage: node games/presidio/scripts/arena.js [games=200] [levels=easy,normal,hard] [skipEqual=1] [twoCloses=1] [noTwoFinish=1] [fourCloses=1]
import { act, actorOf, advance, createGame, decide, shuffle, viewFor } from '../src/engine/index.js';

const N = Number(process.argv[2] ?? 200);
const levels = (process.argv[3] ?? 'easy,normal,hard').split(',');
const [skipEqual, twoCloses, noTwoFinish, fourCloses] = [4, 5, 6, 7].map((i) => process.argv[i] !== '0');
let seed = 4242;
const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const names = [...new Set(levels)];
const stat = () => Object.fromEntries(names.map((l) => [l, 0]));
const wins = stat();
const points = stat();
const faults = stat();
let rounds = 0;
let moves = 0;
let slowest = 0;
for (let g = 0; g < N; g++) {
  const ids = levels.map((_, i) => `P${i}`);
  // Who plays after whom matters a lot: seats are drawn for each game.
  const order = shuffle(levels, rng);
  const levelOf = Object.fromEntries(ids.map((id, i) => [id, order[i]]));
  const game = createGame({ playerIds: ids, botIds: ids, settings: { rounds: 5, skipEqual, twoCloses, noTwoFinish, fourCloses }, rng });
  for (let guard = 0; game.status === 'playing'; guard++) {
    if (guard > 50_000) throw new Error('stuck');
    const id = actorOf(game);
    if (!id) { advance(game, { rng }); continue; }
    const t0 = performance.now();
    const action = decide(viewFor(game, id), levelOf[id], rng);
    slowest = Math.max(slowest, performance.now() - t0);
    act(game, id, action, { rng });
    moves += 1;
  }
  wins[levelOf[game.winnerId]] += 1;
  for (const p of game.players) points[levelOf[p.id]] += p.total;
  for (const r of game.history) for (const id of r.faults) faults[levelOf[id]] += 1;
  rounds += game.round;
}
console.log(`${N} games, ${levels.join(' vs ')} (skipEqual ${skipEqual}, twoCloses ${twoCloses}, noTwoFinish ${noTwoFinish}, fourCloses ${fourCloses})`);
for (const l of names) {
  const played = rounds * levels.filter((x) => x === l).length;
  console.log(`  ${l.padEnd(7)} wins ${(100 * wins[l] / N).toFixed(1).padStart(5)}%   ${(points[l] / played).toFixed(2)} points per round   ${(100 * faults[l] / played).toFixed(1)}% finished on a two`);
}
console.log(`  ${(moves / rounds).toFixed(1)} moves per round, slowest decision ${slowest.toFixed(1)} ms`);
