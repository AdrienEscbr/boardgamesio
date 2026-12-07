// The investigation sheet: one row per card, one column per player. Only my own cards and the
// public ones are filled in; every other cell is mine to fill, up to 4 characters (✗, ?, an
// initial…), kept on this device. The log lists every hypothesis.
import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES } from '../engine/cards.js';
import { DataCard, Glyph, Insignia } from './art.jsx';
import { CATEGORY_LABELS, SUSPECT_INFO, cardName, cardShort, theory } from './i18n.js';

export const NOTE_MAX = 4;

/** Notes kept per game on this device: `{ card: { playerId: text } }`. */
export function useNotes(key) {
  const [notes, setNotes] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? '{}'); } catch { return {}; }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(notes)); } catch { /* private mode */ }
  }, [key, notes]);
  const write = (card, col, text) => setNotes((n) => ({ ...n, [card]: { ...n[card], [col]: String(text).slice(0, NOTE_MAX) } }));
  return [notes, write];
}

/** What the sheet fills in by itself: my cards, and the public ones. */
export function facts(v) {
  const out = {};
  for (const c of v.publicCards) out[c] = 'public';
  for (const c of v.hand) out[c] = v.me;
  return out;
}

/** The cards shown to me so far, newest first: `[{ card, by, turn }]`. */
export function shownToMe(v) {
  return v.suggestions.filter((s) => s.by === v.me && s.card).map((s) => ({ card: s.card, by: s.refuter, turn: s.turn })).reverse();
}

export function Sheet({ v, players, me, notes, onWrite, highlight }) {
  const known = useMemo(() => facts(v), [v]);
  return (
    <div className="cr-sheet" style={{ '--cols': players.length }}>
      <div className="cr-sheet__head">
        <span />
        {players.map((p) => (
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
            return (
              <div key={card} className={`cr-sheet__row ${holder ? 'is-out' : ''} ${highlight?.includes(card) ? 'is-hl' : ''}`}>
                <span className="cr-sheet__card">
                  {cat === 'suspect'
                    ? <span className="cr-dot" style={{ background: SUSPECT_INFO[card].color }} />
                    : <Glyph name={card} size={14} strokeWidth={2} />}
                  <span className="cr-sheet__name">{cardShort(card)}</span>
                  {holder === 'public' && <span className="cr-sheet__pub">public</span>}
                </span>
                {players.map((p) => {
                  const who = p.id === me ? 'moi' : p.nickname;
                  if (holder === p.id) return <span key={p.id} className="cr-sheet__cell is-auto" aria-label={`${cardName(card)} : ma carte`}>✓</span>;
                  if (holder === 'public') return <span key={p.id} className="cr-sheet__cell is-pub" aria-hidden />;
                  return (
                    <input
                      key={p.id}
                      className="cr-sheet__cell"
                      value={notes[card]?.[p.id] ?? ''}
                      maxLength={NOTE_MAX}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      enterKeyHint="next"
                      onChange={(e) => onWrite(card, p.id, e.target.value)}
                      onFocus={(e) => e.target.select()}
                      aria-label={`${cardName(card)}, ${who} : note`}
                    />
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

/** The cards shown to me, as evidence: each with who showed it. */
export function Evidence({ v, nameOf, size = 54 }) {
  const list = shownToMe(v);
  if (!list.length) return <span className="cr-notebook__none">Personne ne vous a encore montré de carte.</span>;
  return (
    <div className="cr-mycards">
      {list.map((e) => (
        <span key={`${e.card}-${e.turn}`} className="cr-evidence">
          <DataCard card={e.card} size={size} />
          <small>{nameOf(e.by)}</small>
        </span>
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
