// Measures RepudIO robots against each other: whole games between levels.
// Usage: node games/repudio/scripts/arena.js [games=500] [levels=easy,normal,hard] [calza=1] [palifico=1]
import { act, advance, createGame, decide, viewFor } from '../src/engine/index.js';

const N = Number(process.argv[2] ?? 500);
const levels = (process.argv[3] ?? 'easy,normal,hard').split(',');
const calza = process.argv[4] !== '0';
const palifico = process.argv[5] !== '0';
let seed = 4242;
const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

/** Plays a whole game; each seat plays at its own level. */
function play(order) {
  const ids = order.map((_, i) => `P${i}`);
  const game = createGame({ playerIds: ids, botIds: ids, settings: { calza, palifico }, rng });
  const levelOf = Object.fromEntries(ids.map((id, i) => [id, order[i]]));
  const stats = { bids: 0, dudos: 0, calzas: 0, calzasWon: 0, slowest: 0 };
  for (let guard = 0; game.status === 'playing'; guard++) {
    if (guard > 100_000) throw new Error('stuck');
    if (game.phase === 'reveal') { advance(game, { rng }); continue; }
    const t0 = performance.now();
    const a = decide(viewFor(game, game.turn), levelOf[game.turn], rng);
    stats.slowest = Math.max(stats.slowest, performance.now() - t0);
    act(game, game.turn, a, { rng });
    if (a.type === 'bid') stats.bids += 1;
    if (a.type === 'dudo') stats.dudos += 1;
    if (a.type === 'calza') { stats.calzas += 1; if (game.roundResult.winnerId) stats.calzasWon += 1; }
  }
  return { game, levelOf, stats };
}

const wins = Object.fromEntries(levels.map((l) => [l, 0]));
const total = { rounds: 0, bids: 0, dudos: 0, calzas: 0, calzasWon: 0, slowest: 0 };
for (let g = 0; g < N; g++) {
  const order = levels.map((_, i) => levels[(i + g) % levels.length]); // rotate seats
  const { game, levelOf, stats } = play(order);
  wins[levelOf[game.winnerId]] += 1;
  total.rounds += game.round;
  for (const k of ['bids', 'dudos', 'calzas', 'calzasWon']) total[k] += stats[k];
  total.slowest = Math.max(total.slowest, stats.slowest);
}
const opts = [calza && 'calza', palifico && 'palifico'].filter(Boolean).join(', ') || 'no option';
console.log(`${N} games, ${levels.join(' vs ')}, ${opts}`);
for (const l of levels) console.log(`  ${l.padEnd(7)} wins ${(100 * wins[l] / N).toFixed(1).padStart(5)}%`);
console.log(`  ${(total.rounds / N).toFixed(1)} rounds per game, ${(total.bids / total.rounds).toFixed(1)} bids per round`);
console.log(`  ${total.calzas} calzas (${total.calzasWon} right), slowest decision ${total.slowest.toFixed(2)} ms`);
