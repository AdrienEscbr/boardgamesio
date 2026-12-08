// Measures CriminelIO robots against each other: whole games between levels.
// Usage: node games/criminel/scripts/arena.js [games=300] [levels=easy,normal,hard]
import { act, createGame, decide, viewFor } from '../src/engine/index.js';

const N = Number(process.argv[2] ?? 300);
const levels = (process.argv[3] ?? 'easy,normal,hard').split(',');
let seed = 4242;
const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

/** Plays a whole game; each seat plays at its own level. */
function play(order) {
  const ids = order.map((_, i) => `P${i}`);
  const game = createGame({ playerIds: ids, botIds: ids, rng });
  const levelOf = Object.fromEntries(ids.map((id, i) => [id, order[i]]));
  const stats = { slowest: 0, rolls: 0 };
  while (game.status === 'playing') {
    const id = game.step === 'refute' ? game.query.responder : game.turn;
    const t0 = performance.now();
    const a = decide(viewFor(game, id), levelOf[id], rng);
    stats.slowest = Math.max(stats.slowest, performance.now() - t0);
    if (a.type === 'roll') stats.rolls += 1;
    act(game, id, a, { rng });
  }
  return { game, levelOf, stats };
}

const wins = Object.fromEntries(levels.map((l) => [l, 0]));
const total = { turns: 0, suggestions: 0, wrong: 0, noWinner: 0, slowest: 0, rolls: 0 };
for (let g = 0; g < N; g++) {
  const order = levels.map((_, i) => levels[(i + g) % levels.length]); // rotate seats
  const { game, levelOf, stats } = play(order);
  if (game.winnerId) wins[levelOf[game.winnerId]] += 1;
  else total.noWinner += 1;
  total.turns += game.turnNumber;
  total.suggestions += game.suggestions.length;
  total.wrong += game.accusations.filter((a) => !a.correct).length;
  total.rolls += stats.rolls;
  total.slowest = Math.max(total.slowest, stats.slowest);
}
console.log(`${N} games, ${levels.join(' vs ')}`);
for (const l of levels) console.log(`  ${l.padEnd(7)} wins ${(100 * wins[l] / N).toFixed(1).padStart(5)}%`);
console.log(`  ${(total.turns / N).toFixed(1)} turns per game (${(total.turns / N / levels.length).toFixed(1)} each), ${(total.suggestions / N).toFixed(1)} hypotheses, ${total.wrong} wrong accusations, ${total.noWinner} without winner`);
console.log(`  slowest decision ${total.slowest.toFixed(2)} ms`);
