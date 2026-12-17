import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { rankOf } from '../engine/cards.js';
import { cardImage } from './art.js';
import { setName } from './i18n.js';

const RATIO = 1.4;

function useSize(ref) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const read = () => setSize({ w: ref.current.clientWidth, h: ref.current.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/**
 * My hand, one column per rank (suits never matter): the cards of a rank peek out above one
 * another. A column is one button; the parent decides what a tap selects.
 * @param {{ cards: string[], selected: Set<string>, playable: Set<number>|null, fresh: Set<string>,
 *   dealKey: string, disabled?: boolean, onPick: (rank: number) => void }} props
 * `playable`: ranks to keep bright (null = all).
 */
export default function Hand({ cards, selected, playable, fresh, dealKey, disabled, onPick }) {
  const ref = useRef();
  const { w, h } = useSize(ref);
  const columns = useMemo(() => {
    const by = new Map();
    for (const c of cards) by.set(rankOf(c), [...(by.get(rankOf(c)) ?? []), c]);
    return [...by.entries()].sort((a, b) => a[0] - b[0]);
  }, [cards]);

  // Two rows on a phone when the ranks would be too tight to tap.
  const rows = w && w < 600 && columns.length > 7
    ? [columns.slice(0, Math.ceil(columns.length / 2)), columns.slice(Math.ceil(columns.length / 2))]
    : [columns];
  const extra = rows.map((r) => Math.max(0, ...r.map(([, cs]) => cs.length - 1)));
  const lift = 10;
  const gapY = 4;
  const room = h - lift - gapY * (rows.length - 1);
  const cardW = Math.max(40, Math.min(92, (room / rows.length - 14) / RATIO, rows.length > 1 ? 52 : 92));
  const cardH = cardW * RATIO;
  const peek = Math.min(cardH * 0.24, Math.max(5, (room - cardH * rows.length) / Math.max(1, extra.reduce((a, b) => a + b, 0))));
  const heights = extra.map((e) => cardH + e * peek);

  return (
    <div className={`pi-hand${disabled ? ' is-idle' : ''}`} ref={ref} role="group" aria-label="Votre main">
      {w > 0 && rows.map((row, ri) => {
        const bottom = rows.length > 1 && ri === 0 ? heights[1] + gapY : 0;
        const pitch = row.length > 1 ? Math.min(cardW + 8, (w - cardW) / (row.length - 1)) : 0;
        const left = (w - (cardW + pitch * (row.length - 1))) / 2;
        return row.map(([rank, cs], i) => {
          const picked = cs.filter((c) => selected.has(c)).length;
          const dim = playable && !playable.has(rank);
          return (
            <button
              key={`${dealKey}-${rank}`}
              type="button"
              className={`pi-col${picked ? ' is-picked' : ''}${dim ? ' is-dim' : ''}`}
              style={{ left: left + i * pitch, bottom, width: cardW, height: cardH + (cs.length - 1) * peek, zIndex: ri * 20 + i, animationDelay: `${(ri * rows[0].length + i) * 55}ms` }}
              aria-pressed={picked > 0}
              aria-label={`${setName(rank, cs.length)}${picked ? `, ${picked} choisie${picked > 1 ? 's' : ''}` : ''}${dim ? ', trop faible' : ''}`}
              onClick={() => onPick(rank)}
            >
              {cs.map((c, j) => (
                <span
                  key={c}
                  className={`pi-card${selected.has(c) ? ' is-on' : ''}${fresh.has(c) ? ' is-fresh' : ''}`}
                  style={{ bottom: (cs.length - 1 - j) * peek, height: cardH, backgroundImage: `url(${cardImage(c)})` }}
                />
              ))}
            </button>
          );
        });
      })}
    </div>
  );
}
