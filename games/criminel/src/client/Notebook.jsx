// The investigation sheet: one row per card, one column per player. What I know for sure is
// filled in by itself (my cards, the public ones, the cards shown to me); my own marks cycle
// ✗ → ? → ✓ → empty with a tap, and are kept on this device. The log lists every hypothesis.
import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES } from '../engine/cards.js';
import { DataCard, Glyph, Insignia } from './art.jsx';
import { CATEGORY_LABELS, SUSPECT_INFO, cardName, cardShort, theory } from './i18n.js';

const CYCLE = ['', 'x', '?', 'v'];
const MARK = { x: '✗', '?': '?', v: '✓' };

/** Notes kept per game on this device. */
export function useNotes(key) {
  const [notes, setNotes] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? '{}'); } catch { return {}; }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(notes)); } catch { /* private mode */ }
  }, [key, notes]);
  const cycle = (card, col) => setNotes((n) => {
    const now = n[card]?.[col] ?? '';
    return { ...n, [card]: { ...n[card], [col]: CYCLE[(CYCLE.indexOf(now) + 1) % CYCLE.length] } };
  });
  return [notes, cycle];
}

/** What I know for sure about each card: who holds it (or 'public'). */
export function facts(v) {
  const out = {};
  for (const c of v.publicCards) out[c] = 'public';
  for (const c of v.hand) out[c] = v.me;
  for (const s of v.suggestions) if (s.by === v.me && s.card) out[s.card] = s.refuter;
  return out;
}

export function Sheet({ v, players, me, notes, onCycle, highlight }) {
  const known = useMemo(() => facts(v), [v]);
  const cols = players;
  return (
    <div className="cr-sheet" style={{ '--cols': cols.length }}>
      <div className="cr-sheet__head">
        <span />
        {cols.map((p) => (
          <span key={p.id} className={`cr-sheet__who ${p.id === me ? 'is-me' : ''}`} title={p.nickname}>
            <Insignia suspect={p.suspect} size={18} dim={p.eliminated} />
            <small>{p.id === me ? 'Moi' : p.nickname.slice(0, 4)}</small>
          </span>
        ))}
      </div>
      {Object.entries(CATEGORIES).map(([cat, cards]) => (
        <div key={cat} className="cr-sheet__group">
          <span className="cr-sheet__cat">{CATEGORY_LABELS[cat]}s</span>
          {cards.map((card) => {
            const holder = known[card];
            const out = !!holder;
            return (
              <div key={card} className={`cr-sheet__row ${out ? 'is-out' : ''} ${highlight?.includes(card) ? 'is-hl' : ''}`}>
                <span className="cr-sheet__card">
                  {cat === 'suspect'
                    ? <span className="cr-dot" style={{ background: SUSPECT_INFO[card].color }} />
                    : <Glyph name={card} size={14} strokeWidth={2} />}
                  <span className="cr-sheet__name">{cardShort(card)}</span>
                  {holder === 'public' && <span className="cr-sheet__pub">public</span>}
                </span>
                {cols.map((p) => {
                  const auto = holder === p.id;
                  const mark = auto ? 'v' : notes[card]?.[p.id] ?? '';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`cr-sheet__cell ${auto ? 'is-auto' : ''} is-${mark === '?' ? 'maybe' : mark || 'none'}`}
                      disabled={auto || holder === 'public'}
                      onClick={() => onCycle(card, p.id)}
                      aria-label={`${cardName(card)}, ${p.id === me ? 'moi' : p.nickname} : ${auto ? 'détient la carte' : mark ? { x: 'ne l’a pas', '?': 'peut-être', v: 'l’a' }[mark] : 'inconnu'}`}
                    >
                      {MARK[mark] ?? ''}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function Journal({ v, nameOf, me }) {
  const items = [...v.suggestions].reverse();
  if (!items.length && !v.accusations.length) return <p className="cr-journal__empty">Aucune hypothèse pour l’instant.</p>;
  return (
    <ol className="cr-journal">
      {v.accusations.slice().reverse().map((a) => (
        <li key={`a${a.turn}-${a.by}`} className={`cr-journal__item is-accuse ${a.correct ? 'is-right' : 'is-wrong'}`}>
          <span className="cr-journal__turn">T{a.turn}</span>
          <span><strong>{nameOf(a.by)}</strong> accuse : {theory(a)} — {a.correct ? 'juste !' : 'faux, éliminé'}</span>
        </li>
      ))}
      {items.map((s) => (
        <li key={s.id} className={`cr-journal__item ${s.by === me ? 'is-mine' : ''}`}>
          <span className="cr-journal__turn">T{s.turn}</span>
          <span>
            <strong>{nameOf(s.by)}</strong> : {theory(s)}.
            <span className="cr-journal__answers">
              {s.passes.map((id) => <span key={id} className="cr-answer is-pass">{nameOf(id)} passe</span>)}
              {s.refuter
                ? <span className="cr-answer is-show">{nameOf(s.refuter)} montre {s.card ? <b>{cardShort(s.card)}</b> : 'une carte'}</span>
                : <span className="cr-answer is-none">personne ne réfute</span>}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** My cards, in a row. */
export function MyCards({ hand, size = 64 }) {
  return (
    <div className="cr-mycards">
      {hand.map((c) => <DataCard key={c} card={c} size={size} />)}
    </div>
  );
}
