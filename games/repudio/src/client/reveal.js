// The reveal and roll timelines, shared by the 3D scene (what moves) and the screen (sounds,
// counter, verdict), so both stay in step.

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Milliseconds. The server waits ROLL_MS (1.4 s) before the first bid. */
export const ROLL = { lift: 220, shakeEnd: 1000, slam: 1060, peek: 1250 };

export function revealTiming() {
  const fast = reduced();
  return { first: fast ? 150 : 950, step: fast ? 40 : 300, pad: fast ? 100 : 500 };
}

/** Whether a die counts for the bid's face. */
export const counts = (value, face, wild) => value === face || (wild && face !== 1 && value === 1);

/**
 * The dice counted at the reveal, seat after seat (`order`: ids, me first), with the moment
 * each lights up, and when the verdict falls.
 */
export function revealPlan(result, order) {
  if (!result) return { lit: [], verdictAt: 0 };
  const { first, step, pad } = revealTiming();
  const lit = [];
  for (const id of order) {
    (result.dice[id] ?? []).forEach((value, index) => {
      if (counts(value, result.bid.face, result.wild)) lit.push({ id, index, at: first + lit.length * step });
    });
  }
  return { lit, verdictAt: first + lit.length * step + pad };
}
