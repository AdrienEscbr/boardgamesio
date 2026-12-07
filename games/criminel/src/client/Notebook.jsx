// The investigator's notebook: a spiral pad of ruled paper laid over the station. Page « Fiche »:
// one row per card, one column per player; only my own cards and the public ones are printed in,
// every other cell is mine to fill by hand (4 characters at most), kept on this device. Page
// « Journal »: every hypothesis and its answers, as written down during the game.
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CATEGORIES } from '../engine/cards.js';
import { DataCard, Insignia } from './art.jsx';
import { SUSPECT_INFO, WEAPON_INFO, ROOM_INFO, cardName, cardShort } from './i18n.js';

export const NOTE_MAX = 4;
const GROUPS = { suspect: 'Qui ?', weapon: 'Avec quoi ?', room: 'Où ?' };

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

/** What is printed in by itself: my cards, and the public ones. */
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

function Grid({ v, players, me, notes, onWrite, highlight }) {
  const known = useMemo(() => facts(v), [v]);
  return (
    <div className="cp-grid" style={{ '--cols': players.length }}>
      <div className="cp-row cp-row--head">
        <span />
        {players.map((p) => (
          <span key={p.id} className={`cp-who ${p.id === me ? 'is-me' : ''}`} title={p.nickname}>
            <i style={{ background: SUSPECT_INFO[p.suspect].color }} />
            {p.id === me ? 'moi' : p.nickname.slice(0, 7)}
          </span>
        ))}
      </div>
      {Object.entries(CATEGORIES).map(([cat, cards]) => (
        <div key={cat} className={`cp-group is-${cat}`}>
          <span className="cp-cat">{GROUPS[cat]}</span>
          {cards.map((card) => {
            const holder = known[card];
            return (
              <div key={card} className={`cp-row ${holder ? 'is-out' : ''} ${highlight?.includes(card) ? 'is-hl' : ''}`}>
                <span className="cp-card">
                  {cat === 'suspect' && <i className="cp-dot" style={{ background: SUSPECT_INFO[card].color }} />}
                  {cardShort(card)}
                </span>
                {players.map((p) => {
                  if (holder === p.id) return <span key={p.id} className="cp-cell is-stamp" aria-label={`${cardName(card)} : ma carte`}>✓</span>;
                  if (holder === 'public') return <span key={p.id} className="cp-cell is-pub" title="Carte visible de tous" aria-hidden />;
                  return (
                    <input
                      key={p.id}
                      className="cp-cell"
                      value={notes[card]?.[p.id] ?? ''}
                      maxLength={NOTE_MAX}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      enterKeyHint="next"
                      onChange={(e) => onWrite(card, p.id, e.target.value)}
                      onFocus={(e) => e.target.select()}
                      aria-label={`${cardName(card)}, ${p.id === me ? 'moi' : p.nickname} : note`}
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

const short = { suspect: (c) => SUSPECT_INFO[c].name, weapon: (c) => WEAPON_INFO[c].short.toLowerCase(), room: (c) => ROOM_INFO[c].short.toLowerCase() };

function Journal({ v, nameOf, me }) {
  const items = [
    ...v.suggestions.map((s) => ({ ...s, kind: 'suggest' })),
    ...v.accusations.map((a, i) => ({ ...a, kind: 'accuse', id: `a${i}` })),
  ].sort((a, b) => b.turn - a.turn);
  if (!items.length) return <p className="cp-empty">Rien à signaler pour l’instant.</p>;
  return (
    <ol className="cp-journal">
      {items.map((s) => (
        <li key={s.id} className={`${s.by === me ? 'is-mine' : ''} is-${s.kind}`}>
          <span className="cp-turn">T{s.turn}</span>
          <span className="cp-entry">
            <b>{nameOf(s.by)}</b>
            {s.kind === 'accuse' ? ' accuse : ' : ' : '}
            {short.suspect(s.suspect)}, {short.weapon(s.weapon)}, {short.room(s.room)}
            {s.kind === 'accuse' ? (
              <em className={s.correct ? 'is-right' : 'is-wrong'}>{s.correct ? ' — juste !' : ' — faux, éliminé'}</em>
            ) : (
              <span className="cp-answers">
                {' → '}
                {s.passes.map((id) => <span key={id} className="is-pass">{nameOf(id)} ✗ </span>)}
                {s.refuter
                  ? <span className="is-show">{nameOf(s.refuter)} montre{s.card ? <> <u>{cardShort(s.card)}</u></> : ''}</span>
                  : <span className="is-none">personne !</span>}
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The notebook, laid over the game. Full screen on a phone, a tall pad on the right of a wide
 * screen. Escape or the clip closes it.
 */
export function Calepin({ open, onClose, v, players, me, notes, onWrite, nameOf, highlight, wide, split = false }) {
  const [page, setPage] = useState('grid');
  const meP = players.find((p) => p.id === me);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div key="calepin" className={`cp-layer ${wide ? 'is-wide' : ''} ${split ? 'is-split' : ''}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
          {wide && !split && <button type="button" className="cp-away" aria-label="Fermer le calepin" onClick={onClose} />}
          <motion.section
            className="cp"
            role="dialog"
            aria-label="Calepin d’enquête"
            initial={wide ? { x: 60, rotate: 1.5, opacity: 0 } : { y: 80, rotate: -1, opacity: 0 }}
            animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
            exit={wide ? { x: 60, opacity: 0, transition: { duration: 0.2 } } : { y: 60, opacity: 0, transition: { duration: 0.2 } }}
            transition={{ type: 'spring', bounce: 0.22, duration: 0.5 }}
          >
            <div className="cp-spiral" aria-hidden />
            <header className="cp-head">
              <span className="cp-title">Calepin d’enquête</span>
              {meP && <span className="cp-owner"><Insignia suspect={meP.suspect} size={18} /> {SUSPECT_INFO[meP.suspect].name}</span>}
              <button type="button" className="cp-close" onClick={onClose} aria-label="Fermer le calepin">✕</button>
            </header>
            <nav className="cp-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={page === 'grid'} className={page === 'grid' ? 'is-on' : ''} onClick={() => setPage('grid')}>Fiche</button>
              <button type="button" role="tab" aria-selected={page === 'log'} className={page === 'log' ? 'is-on' : ''} onClick={() => setPage('log')}>Journal <small>{v.suggestions.length}</small></button>
            </nav>
            <div className="cp-page">
              {page === 'grid'
                ? <Grid v={v} players={players} me={me} notes={notes} onWrite={onWrite} highlight={highlight} />
                : <Journal v={v} nameOf={nameOf} me={me} />}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** My cards and, after a divider, the cards shown to me (with who showed them). */
export function Hand({ v, nameOf, size }) {
  const shown = shownToMe(v);
  return (
    <div className="cr-hand" style={{ '--cw': `${size}px` }}>
      <div className="cr-hand__set">
        <span className="cr-hand__label">Mes cartes</span>
        <div className="cr-hand__cards">{v.hand.map((c) => <DataCard key={c} card={c} size={size} />)}</div>
      </div>
      <div className="cr-hand__set is-shown">
        <span className="cr-hand__label">On m’a montré</span>
        <div className="cr-hand__cards">
          {shown.length
            ? shown.map((e) => (
              <span key={`${e.card}-${e.turn}`} className="cr-hand__seen">
                <DataCard card={e.card} size={size} />
                <small>{nameOf(e.by)}</small>
              </span>
            ))
            : <span className="cr-hand__none">rien encore</span>}
        </div>
      </div>
    </div>
  );
}
