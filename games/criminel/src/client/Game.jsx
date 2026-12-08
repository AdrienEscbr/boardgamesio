import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useApp, serverNow } from '@bgio/ui/lib/store.js';
import { act as sendAction, call } from '@bgio/ui/lib/socket.js';
import { errorMessage } from '@bgio/ui/lib/i18n.js';
import { haptic, sound } from '@bgio/ui/lib/feedback.js';
import { Button, IconButton } from '@bgio/ui/components/ui.jsx';
import Icon from '@bgio/ui/components/Icon.jsx';
import { toast, useToastPlacement } from '@bgio/ui/components/Toaster.jsx';
import SettingsSheet from '@bgio/ui/components/SettingsSheet.jsx';
import LeaveSheet from '@bgio/ui/components/LeaveSheet.jsx';
import { useMediaQuery } from '@bgio/ui/lib/useMediaQuery.js';
import { ROOMS, SUSPECTS, WEAPONS } from '../engine/cards.js';
import { CORE } from '../engine/board.js';
import Board from './Board.jsx';
import { DataCard, DieFace, Glyph, Insignia } from './art.jsx';
import { Calepin, Hand, facts, useNotes } from './Notebook.jsx';
import { PACE } from '../server/index.js';
import RulesSheet from './RulesSheet.jsx';
import { ROOM_INFO, SUSPECT_INFO, WEAPON_INFO, cardName, cardShort, plural, theory } from './i18n.js';
import './criminel.css';

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const centre = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const rectOf = (id) => document.getElementById(id)?.getBoundingClientRect() ?? null;
const uid = () => `${Date.now()}-${Math.random()}`;
const AUTO_NEXT_KEY = 'criminel:autoNext';
/** A player is shown as questioned this long before their answer is told. */
const ASK_LEAD = 650;

/** Time left, as a draining bar (CSS animation, no re-render). */
function TurnTimer({ turn, className = 'cr-timer' }) {
  const [elapsed] = useState(() => (turn?.endsAt ? Math.max(0, turn.durationMs - Math.max(0, turn.endsAt - serverNow())) : 0));
  if (!turn?.endsAt || !turn.durationMs) return null;
  return (
    <span className={className} aria-hidden>
      <span style={{ animationDuration: `${turn.durationMs}ms`, animationDelay: `-${elapsed}ms` }} />
    </span>
  );
}

/** A player in the strip: insignia, name, rank and role, cards held, the clock when it is theirs. */
function Seat({ p, me, active, asked, clock, turn, playing, noting }) {
  const info = SUSPECT_INFO[p.suspect];
  return (
    <div id={`cr-seat-${p.id}`} className={`cr-seat ${active ? 'is-active' : ''} ${asked ? `is-asked is-${asked}` : ''} ${p.eliminated ? 'is-out' : ''} ${p.connected === false ? 'is-away' : ''} ${p.id === me ? 'is-me' : ''}`} style={{ '--c': info.color }}>
      <span className="cr-seat__badge"><Insignia suspect={p.suspect} size={30} dim={p.eliminated} /></span>
      <span className="cr-seat__who">
        <span className="cr-seat__name">{p.id === me ? 'Vous' : p.nickname}{p.isBot && <Icon name="bot" size={12} strokeWidth={2.4} />}</span>
        <span className="cr-seat__role">{p.eliminated ? 'éliminé' : `${info.title} ${info.name}`}</span>
      </span>
      <span className="cr-seat__count" aria-label={plural(p.count, 'carte')}><Glyph name="core" size={10} strokeWidth={2.4} />{p.count}</span>
      {noting && <span className="cr-seat__noting" title="Prend des notes"><Icon name="edit" size={11} strokeWidth={2.6} /></span>}
      {asked && (
        <span className="cr-seat__asked" aria-label="Interrogé">
          {asked === 'pass' ? '✗ rien' : asked === 'show' ? 'montre' : 'interrogé'}
        </span>
      )}
      {clock && playing && <TurnTimer key={`${turn?.key}-${turn?.endsAt}`} turn={turn} className="cr-timer cr-timer--seat" />}
    </div>
  );
}

/**
 * The narrator: under the seats, what is happening now, one event after the other, big enough
 * to be read from across the table. A hypothesis shows its three cards, then each answer joins
 * in turn under it.
 */
function Herald({ h, nameOf, players, cardSize }) {
  const p = players.find((x) => x.id === h?.playerId);
  const color = p ? SUSPECT_INFO[p.suspect].color : '#7cf3ff';
  return (
    <div className="cr-herald" aria-live="polite">
      <AnimatePresence mode="popLayout" initial={false}>
        {h && (
          <motion.div
            key={h.key}
            className={`cr-herald__in is-${h.kind} ${h.cards ? 'has-cards' : ''}`}
            style={{ '--c': color }}
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', bounce: 0.3, duration: 0.45 }}
          >
            {p && <span className="cr-herald__who"><Insignia suspect={p.suspect} size={34} /></span>}
            <span className="cr-herald__text">
              <strong>{h.title}</strong>
              {h.caption && <small>{h.caption}</small>}
              {h.answers && (
                <span className="cr-herald__answers">
                  {h.answers.map((a) => (
                    <motion.span key={a.key} className={`cr-ans is-${a.kind}`} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', bounce: 0.5, duration: 0.4 }}>
                      {a.kind === 'pass' && <>{nameOf(a.id)} <b>✗</b></>}
                      {a.kind === 'show' && <>{nameOf(a.id)} montre{a.card ? <> <b>{cardShort(a.card)}</b></> : ' une carte'}</>}
                      {a.kind === 'none' && <>Personne ne réfute !</>}
                    </motion.span>
                  ))}
                </span>
              )}
            </span>
            {h.die && <span className="cr-herald__die"><RollingDie value={h.die} color={color} /></span>}
            {h.cards && (
              <span className="cr-herald__cards">
                {h.cards.map((c, i) => (
                  <motion.span key={c} initial={reduced() ? { opacity: 0 } : { opacity: 0, y: 20, rotateY: 90 }} animate={{ opacity: 1, y: 0, rotateY: 0 }} transition={{ delay: 0.15 + i * 0.18, duration: 0.4 }}>
                    <DataCard card={c} size={cardSize} className={h.answers?.some((a) => a.kind === 'none') ? 'is-unrefuted' : ''} />
                  </motion.span>
                ))}
              </span>
            )}
            {h.glyph && <span className="cr-herald__glyph"><Glyph name={h.glyph} size={34} strokeWidth={1.6} /></span>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The die, tumbling for a moment before it settles on its value. */
function RollingDie({ value, color }) {
  const [face, setFace] = useState(reduced() ? value : 1);
  const [rolling, setRolling] = useState(!reduced());
  useEffect(() => {
    if (reduced()) return undefined;
    let k = 0;
    const iv = setInterval(() => { k += 1; setFace(1 + ((value + k * 4) % 6)); }, 70);
    const t = setTimeout(() => { clearInterval(iv); setFace(value); setRolling(false); }, 650);
    return () => { clearInterval(iv); clearTimeout(t); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <span className={rolling ? 'is-rolling' : ''}><DieFace value={face} size={48} color={color} /></span>;
}

/** A card shown between two other players: it flies face down from one seat to the other. */
function Flight({ f, onDone }) {
  const [path] = useState(() => {
    const a = rectOf(`cr-seat-${f.from}`);
    const b = rectOf(`cr-seat-${f.to}`);
    return a && b ? { a: centre(a), b: centre(b) } : null;
  });
  useEffect(() => {
    const t = setTimeout(onDone, 1300);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!path || reduced()) return null;
  const { a, b } = path;
  return (
    <motion.div
      className="cr-flight"
      initial={{ x: a.x, y: a.y, opacity: 0 }}
      animate={{ x: [a.x, (a.x + b.x) / 2, b.x], y: [a.y, Math.max(a.y, b.y) + 60, b.y], scale: [0.3, 0.6, 0.3], opacity: [0, 1, 0] }}
      transition={{ duration: 1.1, times: [0, 0.5, 1], ease: 'easeInOut' }}
      aria-hidden
    >
      <span className="cr-flight__inner"><DataCard card={f.card} back={!f.card} size={92} /></span>
    </motion.div>
  );
}

/**
 * A card shown to me: it comes from the seat of whoever shows it, turns over, and stays in
 * front of me, big, until I tap « Noté ». Only I see it.
 */
function ShownToMe({ ev, from, onClose }) {
  const [off] = useState(() => {
    const r = rectOf(`cr-seat-${ev.by}`);
    if (!r) return { x: 0, y: -200 };
    const c = centre(r);
    return { x: c.x - window.innerWidth / 2, y: c.y - window.innerHeight * 0.4 };
  });
  return (
    <motion.div className="cr-shown" role="dialog" aria-label={`${from} vous montre ${cardName(ev.card)}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
      <motion.div
        className="cr-shown__card"
        initial={reduced() ? { opacity: 0 } : { x: off.x, y: off.y, scale: 0.25, rotateY: 180 }}
        animate={{ x: 0, y: 0, scale: 1, rotateY: 0, opacity: 1 }}
        exit={{ y: 30, scale: 0.9, opacity: 0, transition: { duration: 0.2 } }}
        transition={{ type: 'spring', bounce: 0.3, duration: 0.8 }}
      >
        <span className="cr-shown__from"><Insignia suspect={ev.suspect} size={22} /> {from} vous montre</span>
        <DataCard card={ev.card} size={150} />
        <button type="button" className="cr-btn is-primary" onClick={onClose} autoFocus>Noté</button>
      </motion.div>
    </motion.div>
  );
}

/** Choosing a suspect, a weapon (and a module, to accuse). Cards I know are out are marked. */
function Composer({ mode, room, known, me, nameOf, value, onChange, onSubmit, onCancel, onPad, pad, busy }) {
  const [confirm, setConfirm] = useState(false);
  const rows = [
    ['suspect', 'Qui ?', SUSPECTS],
    ['weapon', 'Avec quoi ?', WEAPONS],
    ...(mode === 'accuse' ? [['room', 'Où ?', ROOMS]] : []),
  ];
  const ready = value.suspect && value.weapon && (mode !== 'accuse' || value.room);
  const tag = (c) => {
    const h = known[c];
    if (!h) return null;
    return h === 'public' ? 'public' : h === me ? 'à moi' : nameOf(h);
  };
  return (
    <motion.section
      className={`cr-composer is-${mode}`}
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 30, opacity: 0, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', bounce: 0.3, duration: 0.45 }}
      aria-label={mode === 'accuse' ? 'Accusation' : 'Hypothèse'}
    >
      <header className="cr-composer__head">
        <span className="cr-composer__title">
          {mode === 'accuse' ? <><Glyph name="core" size={18} /> Accusation</> : <><Glyph name={room} size={18} /> Hypothèse {ROOM_INFO[room].in}</>}
        </span>
        <span className="cr-composer__tools">
          <button type="button" className={`cr-btn cr-btn--pad cr-btn--sm ${pad ? 'is-on' : ''}`} onClick={onPad} aria-pressed={pad}><Icon name="edit" size={14} strokeWidth={2.4} /> Calepin</button>
          {onCancel && <button type="button" className="cr-link" onClick={onCancel}>{mode === 'accuse' ? 'Ne pas accuser' : 'Passer'}</button>}
        </span>
      </header>
      {rows.map(([field, label, cards]) => (
        <div key={field} className="cr-pick" role="radiogroup" aria-label={label}>
          <span className="cr-pick__label">{label}</span>
          <div className="cr-pick__row">
            {cards.map((c) => {
              const t = tag(c);
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={value[field] === c}
                  className={`cr-chip ${value[field] === c ? 'is-on' : ''} ${t ? 'is-known' : ''}`}
                  style={field === 'suspect' ? { '--c': SUSPECT_INFO[c].color } : undefined}
                  onClick={() => { sound('pick'); setConfirm(false); onChange({ ...value, [field]: c }); }}
                  title={cardName(c)}
                >
                  {field === 'suspect' ? <Insignia suspect={c} size={22} /> : <Glyph name={c} size={20} />}
                  <span className="cr-chip__name">{cardShort(c)}</span>
                  {t && <span className="cr-chip__tag">{t}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <footer className="cr-composer__foot">
        <p className="cr-composer__sum">{ready ? theory({ room, ...value }) : mode === 'accuse' ? 'Désignez le coupable, l’arme et le module.' : 'Choisissez un suspect et une arme.'}</p>
        {mode === 'accuse' ? (
          <button type="button" className={`cr-btn ${confirm ? 'is-danger' : 'is-primary'}`} disabled={!ready || busy} onClick={() => { if (confirm) onSubmit(); else { setConfirm(true); haptic('medium'); } }}>
            {confirm ? 'Confirmer : une erreur élimine' : 'Accuser'}
          </button>
        ) : (
          <button type="button" className="cr-btn is-primary" disabled={!ready || busy} onClick={onSubmit}>Émettre l’hypothèse</button>
        )}
      </footer>
    </motion.section>
  );
}

/** I must refute: the hypothesis, my matching cards to tap. */
function Refute({ query, nameOf, onShow, busy }) {
  const asked = [query.suspect, query.weapon, query.room];
  return (
    <motion.section className="cr-refute" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0, transition: { duration: 0.18 } }} transition={{ type: 'spring', bounce: 0.3, duration: 0.45 }}>
      <p className="cr-refute__ask"><strong>{nameOf(query.by)}</strong> soupçonne {theory(query)}.</p>
      <p className="cr-refute__hint">Vous avez plusieurs de ces cartes : montrez-en une (seul {nameOf(query.by)} la verra).</p>
      <div className="cr-refute__cards">
        {asked.map((c) => {
          const ok = query.matching?.includes(c);
          return (
            <button key={c} type="button" className={`cr-refute__card ${ok ? 'is-ok' : ''}`} disabled={!ok || busy} onClick={() => onShow(c)} aria-label={ok ? `Montrer ${cardName(c)}` : `${cardName(c)} (pas dans votre main)`}>
              <DataCard card={c} size={88} state={ok ? null : 'absent'} />
              {ok && <span className="cr-refute__go">Montrer</span>}
            </button>
          );
        })}
      </div>
    </motion.section>
  );
}

/** An accusation: the file opens over the core, its three cards turn over one by one. */
function FileReveal({ a, solution, who, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, a.correct ? 4200 : 3600);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [at] = useState(() => {
    const r = rectOf(`cr-area-${CORE}`);
    return r ? centre(r) : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  });
  const said = [a.suspect, a.weapon, a.room];
  const truth = solution ? [solution.suspect, solution.weapon, solution.room] : null;
  return (
    <motion.div className={`cr-file ${a.correct ? 'is-right' : 'is-wrong'}`} style={{ left: at.x, top: at.y }} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.3 } }} transition={{ type: 'spring', bounce: 0.35, duration: 0.5 }} role="status">
      <span className="cr-file__title">{who} accuse</span>
      <span className="cr-file__cards">
        {said.map((c, i) => {
          const hit = truth ? truth[i] === c : null;
          return (
            <motion.span key={c} className={`cr-file__slot ${hit === true ? 'is-hit' : hit === false ? 'is-miss' : ''}`} initial={{ rotateY: 180 }} animate={{ rotateY: 0 }} transition={{ delay: 0.5 + i * 0.45, duration: 0.5 }}>
              <DataCard card={c} size={70} />
            </motion.span>
          );
        })}
      </span>
      <motion.span className="cr-file__verdict" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2 }}>
        {a.correct ? 'Affaire résolue !' : 'Erreur : éliminé de l’enquête'}
      </motion.span>
    </motion.div>
  );
}

/** The end: the file, open, and who solved it. */
function Ending({ v, nameOf, me, onNext }) {
  const s = v.results?.solution ?? v.solution;
  const won = v.winnerId === me;
  return (
    <motion.div className="cr-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="dialog" aria-label="Fin de la partie">
      <motion.div className="cr-end__card" initial={{ y: 40, scale: 0.94 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', bounce: 0.3, duration: 0.55, delay: 0.2 }}>
        <span className="eyebrow">Dossier ouvert</span>
        <h2 className="cr-end__title">{!v.winnerId ? 'Affaire classée sans suite' : won ? 'Vous avez résolu l’affaire' : `${nameOf(v.winnerId)} a résolu l’affaire`}</h2>
        {s && (
          <>
            <div className="cr-end__cards">
              {[s.suspect, s.weapon, s.room].map((c, i) => (
                <motion.span key={c} initial={{ rotateY: 180, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 0.5 + i * 0.3, duration: 0.5 }}>
                  <DataCard card={c} size={86} />
                </motion.span>
              ))}
            </div>
            <p className="cr-end__theory">{theory(s)}.</p>
          </>
        )}
        {onNext && <button type="button" className="cr-btn is-primary" onClick={onNext}>Voir les résultats</button>}
      </motion.div>
    </motion.div>
  );
}


/**
 * The station. `local` (design review page) replaces the server: `{ me, act(action), togglePause?, onFinished? }`.
 */
export default function Game({ room, readOnly = false, onExitBoard, local }) {
  const navigate = useNavigate();
  const sessionId = useApp((s) => s.session?.playerId);
  const me = local?.me ?? sessionId;
  const v = room.game;
  const turn = room.turn;
  const isHost = room.hostId === me;
  const wide = useMediaQuery('(min-width: 960px)');
  const [sheet, setSheet] = useState(null);
  const [pad, setPad] = useState(false); // the notebook, laid over the game
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);
  const [tubeHint, setTubeHint] = useState(null); // the dock's tube button is pointed at
  const [draft, setDraft] = useState({});
  const [opened, setOpened] = useState(null); // 'suggest' | 'accuse' opened from the start step
  const [herald, setHerald] = useState(null);
  const [flights, setFlights] = useState([]);
  const [reveal, setReveal] = useState(null);
  const [shown, setShown] = useState(null); // a card shown to me, until I close it
  const [ending, setEnding] = useState(v.status === 'finished'); // after the file's reveal
  useToastPlacement('top');

  const players = v.players.map((p) => {
    const rp = room.players.find((x) => x.id === p.id);
    return { ...p, nickname: rp?.nickname ?? p.nickname ?? '—', connected: rp?.connected ?? true };
  });
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const meP = byId[me];
  const nameOf = (id) => (id === me ? 'Vous' : byId[id]?.nickname ?? '—');
  // « Vous lancez » / « Ada lance ».
  const says = (id, you, they) => (id === me ? `Vous ${you}` : `${nameOf(id)} ${they}`);
  const hostPaused = !!turn?.pausedByHost;
  const playing = !readOnly && room.status === 'playing' && v.status === 'playing';
  // Between two turns: the table takes notes until everyone has pressed « Continuer ».
  const waiting = playing && v.waiting ? v.waiting.for : null;
  const myTurn = playing && !hostPaused && !waiting && v.turn === me;
  const responder = playing && !hostPaused && !waiting && v.step === 'refute' && v.query?.responder === me;
  const myPos = meP ? v.pawns[meP.suspect] : null;
  const known = useMemo(() => facts(v), [v]);
  const [notes, writeNote] = useNotes(`criminel-notes:${room.id}:${me}:${[...v.hand].sort().join(',')}`);
  // The strip starts with me: the others follow in the order they answer my hypotheses.
  const mySeat = Math.max(0, v.mySeat);
  const order = players.map((_, k) => players[(mySeat + k) % players.length]);

  const mode = !myTurn ? null
    : v.step === 'suggest' || (v.step === 'start' && opened === 'suggest') ? 'suggest'
      : v.step === 'accuse' || (v.step === 'start' && opened === 'accuse') ? 'accuse' : null;
  useEffect(() => { setOpened(null); setSelected(null); setDraft({}); }, [v.turnNumber, v.step]);

  // ---- talking to the server --------------------------------------------------------
  const send = async (action) => {
    if (busy) return false;
    setBusy(true);
    try {
      await (local ? local.act(action) : sendAction(room.id, action));
      return true;
    } catch (e) {
      sound('error');
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const rollDie = () => { if (myTurn && v.step === 'start') { haptic('medium'); send({ type: 'roll' }); } };
  const takeTube = () => { if (myTurn && v.options?.tube) { haptic('medium'); send({ type: 'tube' }); } };
  const pass = () => { sound('back'); send({ type: 'pass' }); };
  const goTo = (to, pointer) => {
    if (!myTurn || v.step !== 'move') return;
    // Touch: a first tap previews the path, a second one goes.
    if (pointer !== 'mouse' && selected !== to) { setSelected(to); sound('tick'); haptic('light'); return; }
    setSelected(null);
    send({ type: 'move', to });
  };
  const submit = () => {
    if (mode === 'suggest') { sound('join'); haptic('medium'); send({ type: 'suggest', suspect: draft.suspect, weapon: draft.weapon }); }
    if (mode === 'accuse') { haptic('heavy'); send({ type: 'accuse', suspect: draft.suspect, weapon: draft.weapon, room: draft.room }); }
  };
  const showCard = (card) => { sound('flip'); haptic('medium'); send({ type: 'show', card }); };
  const iWait = !!waiting && waiting.includes(me) && !hostPaused;
  const goOn = () => { sound('pick'); haptic('light'); send({ type: 'continue' }); return true; };
  // « Passer automatiquement »: kept on this device, for the next games too.
  const setAutoNext = (on) => {
    try { localStorage.setItem(AUTO_NEXT_KEY, on ? '1' : '0'); } catch { /* private mode */ }
    send({ type: 'autoNext', on });
  };
  const autoSent = useRef(false);
  useEffect(() => {
    if (autoSent.current || !playing || v.autoNext) return;
    autoSent.current = true;
    let stored = null;
    try { stored = localStorage.getItem(AUTO_NEXT_KEY); } catch { /* private mode */ }
    if (stored === '1') (local ? local.act({ type: 'autoNext', on: true }) : sendAction(room.id, { type: 'autoNext', on: true })).catch(() => {});
  }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps
  // The dock's height, for the notebook to stop above it while I compose.
  const tableRef = useRef(null);
  const dockRef = useRef(null);
  useEffect(() => {
    const dock = dockRef.current;
    if (!dock || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => tableRef.current?.style.setProperty('--dock-h', `${dock.offsetHeight}px`));
    ro.observe(dock);
    return () => ro.disconnect();
  }, []);
  const togglePad = () => { sound(pad ? 'back' : 'pick'); setPad((o) => !o); };

  // Keyboard: D roll the die, T the tube, N the notebook, Escape closes a composer.
  const keys = useRef({});
  keys.current = { rollDie, takeTube, togglePad, goOn: () => iWait && !telling && goOn() };
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = keys.current;
      const key = e.key.toLowerCase();
      if (key === 'd') k.rollDie();
      if (key === 't') k.takeTube();
      if (key === 'n') k.togglePad();
      if ((key === 'enter' || key === ' ') && !e.target.closest?.('button')) { if (k.goOn()) e.preventDefault(); }
      if (key === 'escape') { setOpened(null); setSelected(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- telling the table what happens, one thing after the other ------------------------
  // The server waits as long as these take (PACE) before the next robot moves.
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms, fn) => { if (ms <= 0) fn(); else timers.current.push(setTimeout(fn, ms)); };
  const announce = (h) => setHerald({ key: uid(), ...h });
  // Who is being asked for a card right now, and what they answered: { id, result }.
  const [asking, setAsking] = useState(null);
  const question = (id, result = null, onlyIf) => setAsking((q) => (onlyIf && q?.id !== onlyIf ? q : id ? { id, result } : null));
  const answer = (a) => setHerald((h) => (h?.kind === 'suggest' ? { ...h, answers: [...h.answers, { key: uid(), ...a }] } : h));
  const lastEvent = useRef(v.log.at(-1)?.id ?? 0);
  const queueEnd = useRef(0);
  const [telling, setTelling] = useState(false); // the narrator is still telling what happened
  useEffect(() => {
    const news = v.log.filter((e) => e.id > lastEvent.current);
    lastEvent.current = v.log.at(-1)?.id ?? lastEvent.current;
    if (!news.length) return;
    // One thing after the other, even across updates: a refuter (or a quick robot) may answer
    // before the earlier answers have been told.
    let t = Math.min(6000, Math.max(0, queueEnd.current - Date.now()));
    for (const e of news) {
      const id = e.playerId;
      const mine = id === me;
      const who = byId[id];
      const at = t;
      if (e.type === 'roll') {
        later(at, () => {
          sound('shuffle');
          announce({ kind: 'roll', playerId: id, title: says(id, 'lancez le dé', 'lance le dé'), caption: `${plural(e.die, 'case')} au plus`, die: e.die });
        });
        t += 700;
      } else if (e.type === 'stuck') {
        const where = v.pawns[who?.suspect];
        later(at, () => announce({ kind: 'muted', playerId: id, title: says(id, 'êtes bloqué', 'est bloqué'), caption: typeof where === 'string' ? `Aucune case libre : reste ${ROOM_INFO[where].in}.` : 'Aucune case libre : le tour passe.' }));
        t += 600;
      } else if (e.type === 'stay') {
        later(at, () => announce({ kind: 'muted', playerId: id, title: typeof e.at === 'string' ? says(id, `restez ${ROOM_INFO[e.at].in}`, `reste ${ROOM_INFO[e.at].in}`) : says(id, 'restez sur place', 'reste sur place'), glyph: typeof e.at === 'string' ? e.at : null }));
        t += 400;
      } else if (e.type === 'move') {
        const steps = e.path.length + (typeof e.to === 'string' ? 1 : 0);
        for (let i = 0; i < steps; i++) later(at + i * 150, () => sound(i === steps - 1 && typeof e.to === 'string' ? 'place' : 'tick'));
        if (typeof e.to === 'string') {
          later(at + steps * 150, () => announce({ kind: 'move', playerId: id, title: says(id, `entrez ${ROOM_INFO[e.to].in}`, `entre ${ROOM_INFO[e.to].in}`), glyph: e.to }));
        } else {
          later(at, () => announce({ kind: 'move', playerId: id, title: says(id, 'avancez', 'avance'), caption: `dans les coursives · ${plural(steps, 'case')}` }));
        }
        t += steps * 150;
      } else if (e.type === 'tube') {
        later(at, () => {
          sound('whiff');
          announce({ kind: 'move', playerId: id, title: says(id, 'prenez le tube', 'prend le tube'), caption: `→ ${ROOM_INFO[e.to].name}`, glyph: 'tube' });
        });
        t += 600;
      } else if (e.type === 'pass') {
        later(at, () => announce({ kind: 'muted', playerId: id, title: says(id, 'passez la main', 'passe la main') }));
      } else if (e.type === 'suggest') {
        later(at, () => {
          sound('join');
          announce({ kind: 'suggest', playerId: id, title: says(id, 'soupçonnez', 'soupçonne'), cards: [e.suspect, e.weapon, e.room], room: e.room, answers: [] });
        });
        t += PACE.hypothesis;
      } else if (e.type === 'noCard') {
        later(at - ASK_LEAD, () => question(id));
        later(at, () => { sound('tick'); answer({ kind: 'pass', id }); question(id, 'pass'); });
        t += PACE.pass;
      } else if (e.type === 'show') {
        const toMe = e.to === me;
        later(at - ASK_LEAD, () => question(id));
        later(at + 1600, () => question(null, null, id));
        later(at, () => {
          question(id, 'show');
          sound('flip');
          answer({ kind: 'show', id, card: toMe || mine ? e.card : null });
          if (toMe) {
            haptic('success');
            later(450, () => sound('success'));
            setShown({ key: e.id, card: e.card, by: id, suspect: who?.suspect });
          } else if (!mine) {
            setFlights((f) => [...f, { id: uid(), from: id, to: e.to }]);
          }
        });
        t += PACE.answer;
      } else if (e.type === 'unrefuted') {
        later(at, () => { sound('whistle'); answer({ kind: 'none', id }); question(null); });
        t += PACE.answer;
      } else if (e.type === 'accuse') {
        later(at, () => {
          sound('join');
          announce({ kind: 'accuse', playerId: id, title: says(id, 'accusez !', 'accuse !'), caption: 'Le dossier s’ouvre au noyau…', glyph: 'core' });
          setReveal({ key: e.id, a: e, who: nameOf(id) });
          later(2000, () => { sound(e.correct ? 'bingo' : 'boom'); haptic(e.correct ? 'success' : 'error'); });
          if (!e.correct) later(2400, () => announce({ kind: 'out', playerId: id, title: says(id, 'êtes éliminé', 'est éliminé'), caption: mine ? 'Vous continuez à réfuter les hypothèses.' : 'Il ne joue plus, mais réfute toujours.' }));
        });
        t += PACE.accuse;
      } else if (e.type === 'end') {
        later(t + 300, () => setEnding(true));
      }
    }
    queueEnd.current = Date.now() + t;
    if (t > 0) {
      setTelling(true);
      later(t + 250, () => { if (Date.now() >= queueEnd.current) setTelling(false); });
    }
  }, [v.log]); // eslint-disable-line react-hooks/exhaustive-deps

  // My turn after a wait, or a hypothesis to refute: a call.
  const wasMine = useRef(false);
  useEffect(() => {
    const now = myTurn || responder;
    if (now && !wasMine.current) { sound('turn'); haptic('turn'); }
    wasMine.current = now;
  }, [myTurn, responder]);

  const togglePause = async () => {
    if (local) { local.togglePause?.(); return; }
    try {
      await call(hostPaused ? 'room:resume' : 'room:pause', { roomId: room.id });
      haptic('light');
    } catch (e) {
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
    }
  };

  // ---- what to say -----------------------------------------------------------------------
  const finished = v.status === 'finished';
  let status;
  if (readOnly || finished) status = 'Partie terminée.';
  else if (hostPaused) status = 'Partie en pause.';
  else if (v.step === 'refute') status = responder ? 'Montrez une carte.' : `${nameOf(v.query.responder)} choisit la carte à montrer…`;
  else if (myTurn) {
    status = {
      start: myPos === CORE ? 'Au noyau : lancez le dé, ou accusez.' : v.options?.suggest ? `Vous avez été amené ${ROOM_INFO[myPos].in} : hypothèse sur place, ou lancez le dé.` : 'À vous : lancez le dé.',
      move: selected != null ? 'Touchez encore pour y aller.'
        : typeof myPos === 'string' && myPos !== CORE ? `${plural(v.die, 'case')} au plus : touchez une case ou un module allumé, ou restez pour une hypothèse ici.`
          : `${plural(v.die, 'case')} au plus : touchez une case ou un module allumé.`,
      suggest: `Vous êtes ${ROOM_INFO[myPos]?.in ?? ''} : formulez une hypothèse.`,
      accuse: 'Vous êtes au noyau : accusez, ou repartez.',
    }[v.step];
  } else if (waiting) status = `En attente de ${waiting.filter((id) => id !== me).map(nameOf).join(', ')}…`;
  else if (meP?.eliminated) status = `Éliminé · ${nameOf(v.turn)} joue…`;
  else status = `${nameOf(v.turn)} ${v.step === 'move' ? 'se déplace…' : v.step === 'suggest' ? 'réfléchit à une hypothèse…' : 'joue…'}`;

  const clock = turn?.endsAt && turn.durationMs >= 2000 ? turn : null;
  // The player whose turn it is stays lit; the one questioned stands out beside them (as told by
  // the narrator, or, once it has caught up, the one the table waits for).
  const activeId = v.turn;
  const clockId = v.step === 'refute' ? v.query?.responder : v.turn;
  const asked = asking ?? (playing && v.step === 'refute' && !telling ? { id: v.query.responder, result: null } : null);
  const highlight = v.query ? [v.query.suspect, v.query.weapon, v.query.room] : herald?.kind === 'suggest' ? herald.cards : null;
  const heraldShown = herald ?? { key: 'start', kind: 'muted', playerId: v.turn, title: 'L’enquête commence', caption: `${nameOf(v.turn)} ouvre le bal.` };
  const cardSize = wide ? 92 : 46;

  return (
    <div className={`cr-table ${wide ? 'is-wide' : ''}`} ref={tableRef}>
      <header className="cr-bar">
        <IconButton icon="settings" label="Réglages" onClick={() => setSheet('menu')} className="cr-icon" />
        <div className="cr-bar__title">
          <span className="cr-bar__name">CriminelIO</span>
          <span className="cr-bar__chip">Tour {v.turnNumber}</span>
        </div>
        <div className="cr-bar__side">
          {isHost && !readOnly && room.status === 'playing' && (
            <IconButton icon={hostPaused ? 'play' : 'pause'} label={hostPaused ? 'Reprendre la partie' : 'Mettre en pause'} onClick={togglePause} className="cr-icon" />
          )}
          <IconButton icon="book" label="Règles" onClick={() => setSheet('rules')} className="cr-icon" />
        </div>
      </header>

      <div className="cr-seats" style={{ '--n': order.length }}>
        {order.map((p) => <Seat key={p.id} p={p} me={me} active={playing && !waiting && p.id === activeId} asked={asked?.id === p.id ? asked.result ?? 'asked' : null} clock={playing && !waiting && p.id === clockId} turn={clock} playing={!hostPaused} noting={waiting?.includes(p.id)} />)}
      </div>

      <Herald h={heraldShown} nameOf={nameOf} players={players} cardSize={cardSize} />

      <main className="cr-stage">
        <Board
          v={v}
          players={players}
          me={me}
          targets={myTurn && v.step === 'move' ? v.reach : null}
          selected={selected}
          onTarget={goTo}
          tube={myTurn && v.step === 'start' ? v.options?.tube : null}
          onTube={takeTube}
          tubeHint={tubeHint}
          focus={herald?.kind === 'suggest' ? herald.room : mode === 'suggest' ? myPos : null}
        />
      </main>

      <footer className="cr-dock" ref={dockRef}>
        {clock && (myTurn || responder) && <TurnTimer key={`${clock.key}-${clock.endsAt}`} turn={clock} />}
        <AnimatePresence mode="wait">
          {mode ? (
            <Composer
              key={`c-${mode}`}
              mode={mode}
              room={mode === 'accuse' ? draft.room : myPos}
              known={known}
              me={me}
              nameOf={nameOf}
              value={draft}
              onChange={setDraft}
              onSubmit={submit}
              onCancel={v.step === 'start' ? () => setOpened(null) : pass}
              onPad={togglePad}
              pad={pad}
              busy={busy}
            />
          ) : iWait && !telling ? (
            <motion.section key="notes" className="cr-goon" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0, transition: { duration: 0.15 } }} transition={{ type: 'spring', bounce: 0.3, duration: 0.45 }}>
              <p className="cr-goon__text">
                <strong>Le temps de prendre des notes</strong>
                <small>Ensuite : {v.turn === me ? 'à vous de jouer' : `au tour de ${nameOf(v.turn)}`}.</small>
              </p>
              <div className="cr-goon__row">
                <button type="button" className="cr-btn cr-btn--pad" onClick={togglePad}><Icon name="edit" size={16} strokeWidth={2.2} /> Calepin</button>
                <button type="button" className="cr-btn is-primary" onClick={goOn} disabled={busy} autoFocus>Continuer</button>
              </div>
              <label className="cr-switch">
                <input type="checkbox" checked={!!v.autoNext} onChange={(e) => setAutoNext(e.target.checked)} />
                <span className="cr-switch__track" aria-hidden><span /></span>
                Passer automatiquement
              </label>
            </motion.section>
          ) : responder ? (
            <Refute key="refute" query={v.query} nameOf={nameOf} onShow={showCard} busy={busy} />
          ) : (
            <motion.div key="dock" className="cr-dock__row" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="cr-dock__top">
                <p className={`cr-status ${myTurn ? 'is-mine' : ''}`} role="status" aria-live="polite">{status}</p>
                <div className="cr-actions">
                  {myTurn && v.step === 'start' && (
                    <>
                      <button type="button" className="cr-btn is-primary cr-roll" onClick={rollDie} disabled={busy}>
                        <DieFace value={5} size={22} /> Lancer le dé
                      </button>
                      {v.options?.tube && <button type="button" className="cr-btn" onClick={takeTube} disabled={busy} onPointerEnter={() => setTubeHint(myPos)} onPointerLeave={() => setTubeHint(null)} onFocus={() => setTubeHint(myPos)} onBlur={() => setTubeHint(null)}><Glyph name="tube" size={18} /> Tube → {ROOM_INFO[v.options.tube].short}</button>}
                      {v.options?.suggest && <button type="button" className="cr-btn" onClick={() => setOpened('suggest')} disabled={busy}><Glyph name={myPos} size={18} /> Hypothèse ici</button>}
                      {v.options?.accuse && <button type="button" className="cr-btn is-accuse" onClick={() => setOpened('accuse')} disabled={busy}><Glyph name="core" size={18} /> Accuser</button>}
                    </>
                  )}
                  {myTurn && v.step === 'move' && (
                    <>
                      {selected != null && <button type="button" className="cr-btn is-primary" onClick={() => goTo(selected, 'mouse')} disabled={busy}>Y aller</button>}
                      <button type="button" className="cr-btn" onClick={pass} disabled={busy}>
                        {typeof myPos === 'string' ? <><Glyph name={myPos} size={18} /> Rester {ROOM_INFO[myPos].in}</> : 'Ne pas bouger'}
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="cr-dock__hand">
                <Hand v={v} nameOf={nameOf} size={wide ? 76 : 56} />
                <button type="button" className="cr-padbtn" onClick={togglePad} aria-label="Ouvrir le calepin (N)">
                  <span className="cr-padbtn__pad" aria-hidden><Icon name="edit" size={18} strokeWidth={2.2} /></span>
                  <span>Calepin</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </footer>

      <AnimatePresence>
        {shown && <ShownToMe key={shown.key} ev={shown} from={nameOf(shown.by)} onClose={() => { sound('back'); setShown(null); }} />}
      </AnimatePresence>
      {flights.map((f) => <Flight key={f.id} f={f} onDone={() => setFlights((all) => all.filter((x) => x.id !== f.id))} />)}
      <AnimatePresence>
        {reveal && <FileReveal key={reveal.key} a={reveal.a} who={reveal.who} solution={v.solution ?? (reveal.a.correct ? reveal.a : null)} onDone={() => setReveal(null)} />}
      </AnimatePresence>
      <AnimatePresence>
        {finished && ending && !reveal && !readOnly && <Ending key="end" v={v} nameOf={nameOf} me={me} onNext={local?.onFinished ?? (room.status === 'playing' ? null : onExitBoard)} />}
      </AnimatePresence>

      {/* While I choose a hypothesis (or a card to show), the notebook leaves the dock free. */}
      <Calepin open={pad} onClose={() => setPad(false)} v={v} players={order} me={me} notes={notes} onWrite={writeNote} nameOf={nameOf} highlight={mode ? [draft.suspect, draft.weapon, mode === 'accuse' ? draft.room : myPos].filter(Boolean) : highlight} wide={wide} split={!!(mode || responder)} />

      <AnimatePresence>
        {hostPaused && room.status === 'playing' && (
          <motion.div key="pause" className="cr-paused" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="status">
            <motion.div className="cr-paused__card" initial={{ scale: 0.92, y: 10 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', bounce: 0.3, duration: 0.45 }}>
              <strong>Partie en pause</strong>
              <span>{isHost ? 'Les chronos et les robots sont arrêtés.' : `${nameOf(room.hostId)} a mis la partie en pause.`}</span>
              {isHost && <button type="button" className="cr-btn is-primary" onClick={togglePause} autoFocus><Icon name="play" size={18} strokeWidth={2.4} /> Reprendre</button>}
              <button type="button" className="paused-leave" onClick={() => setSheet('leave')}><Icon name="logout" size={16} strokeWidth={2.2} /> Quitter la partie</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <SettingsSheet open={sheet === 'menu'} onClose={() => setSheet(null)}>
        <div className="settings__group">
          <span className="eyebrow">Partie · salon {room.id}</span>
          <Button variant="secondary" icon="edit" onClick={() => { setSheet(null); setPad(true); }}>Ouvrir le calepin</Button>
          {!readOnly && room.status === 'playing' && (
            <label className="cr-switch cr-switch--sheet">
              <input type="checkbox" checked={!!v.autoNext} onChange={(e) => setAutoNext(e.target.checked)} />
              <span className="cr-switch__track" aria-hidden><span /></span>
              Passer automatiquement d’un joueur à l’autre
            </label>
          )}
          <Button variant="secondary" icon="book" onClick={() => setSheet('rules')}>Règles de CriminelIO</Button>
          {isHost && room.status === 'playing' && !readOnly && (
            <Button variant="secondary" icon={hostPaused ? 'play' : 'pause'} onClick={() => { setSheet(null); togglePause(); }}>
              {hostPaused ? 'Reprendre la partie' : 'Mettre la partie en pause'}
            </Button>
          )}
          {readOnly
            ? <Button variant="secondary" icon="back" onClick={() => { setSheet(null); onExitBoard?.(); }}>Retour aux résultats</Button>
            : <Button variant="danger" icon="logout" onClick={() => setSheet('leave')}>Quitter la partie</Button>}
        </div>
      </SettingsSheet>
      <RulesSheet open={sheet === 'rules'} onClose={() => setSheet(null)} />
      <LeaveSheet open={sheet === 'leave'} onClose={() => setSheet(null)} room={room} onLeave={() => navigate('/')}>
        Votre place est gardée : vous pourrez revenir depuis l’accueil. En votre absence, un robot joue vos tours.
      </LeaveSheet>
    </div>
  );
}
