// Measures MetropolIO robots against each other: whole games between levels.
// Usage: node games/metropolio/scripts/arena.js [games=100] [levels=easy,normal,hard] [limit=none] [pot=0] [dealt=0]
import { act, actorOf, advance, createGame, decide, shuffle, viewFor } from '../src/engine/index.js';

const N = Number(process.argv[2] ?? 100);
const levels = (process.argv[3] ?? 'easy,normal,hard').split(',');
const limit = process.argv[4] ?? 'none';
const pot = process.argv[5] === '1';
const dealt = Number(process.argv[6] ?? 0);
let seed = 4242;
const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const names = [...new Set(levels)];
const wins = Object.fromEntries(names.map((l) => [l, 0]));
const rounds = [];
let unfinished = 0;
let moves = 0;
let trades = 0;
let auctions = 0;
let slowest = 0;
const MAX_ROUNDS = 400; // a safety net: a game this long counts as unfinished
for (let g = 0; g < N; g++) {
  const ids = levels.map((_, i) => `P${i}`);
  const order = shuffle(levels, rng);
  const levelOf = Object.fromEntries(ids.map((id, i) => [id, order[i]]));
  let now = 0;
  const game = createGame({ playerIds: ids, botIds: ids, settings: { limit, pot, dealt }, rng, now });
  for (let guard = 0; game.status === 'playing'; guard++) {
    if (guard > 400_000) throw new Error('stuck');
    if (game.round > MAX_ROUNDS) break;
    now += 1500;
    const id = actorOf(game);
    if (!id) { advance(game, { now }); continue; }
    const t0 = performance.now();
    const action = decide(viewFor(game, id), levelOf[id], rng);
    slowest = Math.max(slowest, performance.now() - t0);
    try {
      act(game, id, action, { rng, now });
    } catch (e) {
      console.error('illegal', levelOf[id], game.phase, JSON.stringify(action), e.code);
      throw e;
    }
    moves += 1;
    if (action.type === 'propose') trades += 1;
    if (action.type === 'decline') auctions += 1;
  }
  if (game.status !== 'finished') { unfinished += 1; continue; }
  wins[levelOf[game.winnerId]] += 1;
  rounds.push(game.round);
}
rounds.sort((a, b) => a - b);
const median = rounds[Math.floor(rounds.length / 2)];
console.log(`${N} games, ${levels.join(' vs ')} (limit ${limit}, pot ${pot}, dealt ${dealt})`);
for (const l of names) console.log(`  ${l.padEnd(7)} wins ${(100 * wins[l] / N).toFixed(1).padStart(5)}%`);
console.log(`  rounds: median ${median}, 10% ${rounds[Math.floor(rounds.length * 0.1)]}, 90% ${rounds[Math.floor(rounds.length * 0.9)]}; unfinished after ${MAX_ROUNDS}: ${unfinished}`);
console.log(`  ${(trades / N).toFixed(1)} trade offers and ${(auctions / N).toFixed(1)} auctions per game, ${(moves / N).toFixed(0)} actions per game, slowest decision ${slowest.toFixed(1)} ms`);
