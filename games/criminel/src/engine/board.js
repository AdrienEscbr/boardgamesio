// The station's plan: a grid of corridor cells around nine modules and the central core.
//
//   .       corridor cell (one pawn at most)
//   #       bulkhead (nothing)
//   A-Z     inside of a module (or of the core, N)
//   a-z     a door of that module: a corridor cell next to it enters the module
//
// A position is either a corridor cell (its index, row * WIDTH + col) or an area id (a module
// or 'core'). Modules hold any number of pawns; entering one ends the move.

export const MAP = [
  'OOOOO##PPPPP##LLLLL',
  'OOOOO..PPPPP..LLLLL',
  'OOOOO..pPPPp..LLLLL',
  'OOOOO..PPPPP..LLLLL',
  'OOOOo..PPpPP..lLLLL',
  '...................',
  '...................',
  'SSsSS.........IIiII',
  'SSSSs.........iIIII',
  'SSSSS..NNnNN..IIIII',
  'SSSSS..NNNNN..IIIII',
  '.......nNNNn.......',
  'QQQQQ..NNNNN..RRRRR',
  'QQQQq..NNnNN..rRRRR',
  'QQQQQ.........RRRRR',
  'QQqQQ.........RRrRR',
  '...................',
  '...................',
  'MMMmMMMm...aAAAaAAA',
  'MMMMMMMM...AAAAAAAA',
  'MMMMMMMM...AAAAAAAA',
  'MMMMMMMM...AAAAAAAA',
  'MMMMMMMM###AAAAAAAA',
];
export const WIDTH = MAP[0].length;
export const HEIGHT = MAP.length;
export const CORE = 'core';
export const AREA_OF = {
  O: 'observatory', P: 'bridge', L: 'lab', S: 'greenhouse', I: 'infirmary',
  Q: 'quarters', R: 'mess', M: 'engine', A: 'dock', N: CORE,
};
/** Maintenance tubes: from a corner module, straight to the opposite one. */
export const TUBES = { observatory: 'dock', dock: 'observatory', lab: 'engine', engine: 'lab' };
export const DIE_SIDES = 6;

const at = (r, c) => r * WIDTH + c;
export const rowOf = (cell) => Math.floor(cell / WIDTH);
export const colOf = (cell) => cell % WIDTH;
export const isCell = (pos) => typeof pos === 'number';
export const isArea = (pos) => typeof pos === 'string';

function parse() {
  const corridor = new Set();
  const areas = {};
  const area = (id) => (areas[id] ??= { id, cells: [], doors: [] });
  for (let r = 0; r < HEIGHT; r++) {
    for (let c = 0; c < WIDTH; c++) {
      const ch = MAP[r][c];
      if (ch === '.') corridor.add(at(r, c));
      else if (AREA_OF[ch.toUpperCase()]) area(AREA_OF[ch.toUpperCase()]).cells.push(at(r, c));
    }
  }
  const neighbors = new Map();
  const entries = new Map(); // corridor cell → areas it enters
  for (const cell of corridor) {
    const r = rowOf(cell);
    const c = colOf(cell);
    const near = [];
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr < 0 || rr >= HEIGHT || cc < 0 || cc >= WIDTH) continue;
      const ch = MAP[rr][cc];
      if (ch === '.') near.push(at(rr, cc));
      else if (/[a-z]/.test(ch)) {
        const id = AREA_OF[ch.toUpperCase()];
        entries.set(cell, [...(entries.get(cell) ?? []), id]);
        if (!areas[id].doors.includes(cell)) areas[id].doors.push(cell);
      }
    }
    neighbors.set(cell, near);
  }
  return { corridor, areas, neighbors, entries };
}

export const BOARD = parse();
export const AREAS = Object.keys(BOARD.areas);

/**
 * Where a pawn at `from` may go with `steps` moves at most, without crossing a cell of
 * `blocked`. A pawn leaving a module may not come back into it on the same move.
 * Returns `{ cells: Map(cell → path), areas: Map(id → path) }`; a path lists the corridor
 * cells crossed, the destination included (an area destination is not in its path).
 */
export function reachable(from, steps, blocked = new Set()) {
  const cells = new Map();
  const areas = new Map();
  const queue = [];
  if (isArea(from)) {
    for (const d of BOARD.areas[from].doors) {
      if (blocked.has(d) || cells.has(d)) continue;
      cells.set(d, [d]);
      queue.push(d);
    }
  } else {
    cells.set(from, []);
    queue.push(from);
  }
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    const path = cells.get(cell);
    if (path.length >= steps) continue;
    for (const id of BOARD.entries.get(cell) ?? []) {
      if (id !== from && !areas.has(id)) areas.set(id, path);
    }
    for (const next of BOARD.neighbors.get(cell)) {
      if (blocked.has(next) || cells.has(next)) continue;
      cells.set(next, [...path, next]);
      queue.push(next);
    }
  }
  if (isCell(from)) cells.delete(from);
  return { cells, areas };
}

/** Steps from each corridor cell to inside `target` (pawns ignored). */
function distancesTo(target) {
  const dist = new Map();
  const queue = [];
  for (const d of BOARD.areas[target].doors) { dist.set(d, 1); queue.push(d); }
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    for (const next of BOARD.neighbors.get(cell)) {
      if (dist.has(next)) continue;
      dist.set(next, dist.get(cell) + 1);
      queue.push(next);
    }
  }
  return dist;
}
const DIST = Object.fromEntries(AREAS.map((id) => [id, distancesTo(id)]));

/** Steps from `pos` (a cell or an area) to inside area `target`, pawns ignored; tubes not counted. */
export function distance(pos, target) {
  if (pos === target) return 0;
  const map = DIST[target];
  if (isCell(pos)) return map.get(pos) ?? Infinity;
  return 1 + Math.min(...BOARD.areas[pos].doors.map((d) => map.get(d) ?? Infinity));
}
