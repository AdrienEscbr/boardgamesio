import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useApp, serverNow } from '@bgio/ui/lib/store.js';
import { act as sendAction, call } from '@bgio/ui/lib/socket.js';
import { errorMessage } from '@bgio/ui/lib/i18n.js';
import { haptic, sound } from '@bgio/ui/lib/feedback.js';
import { Button, IconButton, Sheet as BottomSheet } from '@bgio/ui/components/ui.jsx';
import Icon from '@bgio/ui/components/Icon.jsx';
import { toast, useToastPlacement } from '@bgio/ui/components/Toaster.jsx';
import SettingsSheet from '@bgio/ui/components/SettingsSheet.jsx';
import LeaveSheet from '@bgio/ui/components/LeaveSheet.jsx';
import { useMediaQuery } from '@bgio/ui/lib/useMediaQuery.js';
import { ROOMS, SUSPECTS, WEAPONS } from '../engine/cards.js';
import { CORE } from '../engine/board.js';
import Board from './Board.jsx';
import { DataCard, DieFace, Glyph, Insignia } from './art.jsx';
import { Evidence, Journal, MyCards, Sheet, facts, useNotes } from './Notebook.jsx';
import RulesSheet from './RulesSheet.jsx';
import { ROOM_INFO, SUSPECT_INFO, WEAPON_INFO, cardName, cardShort, plural, theory } from './i18n.js';
import './criminel.css';

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const centre = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const rectOf = (id) => document.getElementById(id)?.getBoundingClientRect() ?? null;
const uid = () => `${Date.now()}-${Math.random()}`;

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
function Seat({ p, me, active, turn, playing }) {
  const info = SUSPECT_INFO[p.suspect];
  return (
    <div id={`cr-seat-${p.id}`} className={`cr-seat ${active ? 'is-active' : ''} ${p.eliminated ? 'is-out' : ''} ${p.connected === false ? 'is-away' : ''} ${p.id === me ? 'is-me' : ''}`} style={{ '--c': info.color }}>
      <span className="cr-seat__badge"><Insignia suspect={p.suspect} size={30} dim={p.eliminated} /></span>
      <span className="cr-seat__who">
        <span className="cr-seat__name">{p.id === me ? 'Vous' : p.nickname}{p.isBot && <Icon name="bot" size={12} strokeWidth={2.4} />}</span>
        <span className="cr-seat__role">{p.eliminated ? 'éliminé' : `${info.title} ${info.name}`}</span>
      </span>
      <span className="cr-seat__count" aria-label={plural(p.count, 'carte')}><Glyph name="core" size={10} strokeWidth={2.4} />{p.count}</span>
      {active && playing && <TurnTimer key={`${turn?.key}-${turn?.endsAt}`} turn={turn} className="cr-timer cr-timer--seat" />}
    </div>
  );
}

/** What a player just did, hung under their seat. */
function SeatBubble({ id, bubble }) {
  const [at] = useState(() => {
    const r = rectOf(`cr-seat-${id}`);
    if (!r) return null;
    const x = centre(r).x;
    const left = Math.min(Math.max(x, 64), window.innerWidth - 64);
    return { left, top: r.bottom + 6, tail: x - left };
  });
  if (!at) return null;
  return (
    <motion.span
      className={`cr-bubble is-${bubble.tone ?? 'info'}`}
      style={{ left: at.left, top: at.top, '--tail': `${at.tail}px` }}
      initial={{ opacity: 0, y: -8, scale: 0.7 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.9 }}
      transition={{ type: 'spring', bounce: 0.45, duration: 0.4 }}
    >
      {bubble.text}
    </motion.span>
  );
}

/** A hypothesis, projected as three holographic cards over the module where it is made. */
function Projection({ fx }) {
  const [at] = useState(() => {
    const r = rectOf(`cr-area-${fx.room}`);
    if (!r) return null;
    const c = centre(r);
    return { x: Math.min(Math.max(c.x, 120), window.innerWidth - 120), y: Math.max(r.top + 8, 70) };
  });
  if (!at) return null;
  const cards = [fx.suspect, fx.weapon, fx.room];
  return (
    <motion.div className="cr-proj" style={{ left: at.x, top: at.y }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.35 } }} aria-hidden>
      <span className="cr-proj__beam" />
      <span className="cr-proj__cards">
        {cards.map((c, i) => (
          <motion.span
            key={c}
            initial={reduced() ? { opacity: 0 } : { opacity: 0, y: 30, scale: 0.4, rotateX: 70 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0, rotate: (i - 1) * 5 }}
            transition={{ type: 'spring', bounce: 0.4, duration: 0.6, delay: 0.08 * i }}
          >
            <DataCard card={c} size={52} className={fx.unrefuted ? 'is-unrefuted' : ''} />
          </motion.span>
        ))}
      </span>
      {fx.unrefuted && <motion.span className="cr-proj__alert" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: fx.alertDelay / 1000 }}>Personne ne réfute !</motion.span>}
    </motion.div>
  );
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

/** The die in its tray at the corner of the plan: it tumbles when someone rolls. */
function DiceTray({ roll, keep }) {
  const [face, setFace] = useState(roll?.value ?? 1);
  const [fresh, setFresh] = useState(false);
  const [spinning, setSpinning] = useState(false);
  useEffect(() => {
    if (!roll) return undefined;
    setFresh(true);
    const off = setTimeout(() => setFresh(false), 2600);
    if (reduced()) { setFace(roll.value); return () => clearTimeout(off); }
    setSpinning(true);
    let k = 0;
    const iv = setInterval(() => { k += 1; setFace(1 + ((roll.value + k * 4) % 6)); }, 70);
    const t = setTimeout(() => { clearInterval(iv); setFace(roll.value); setSpinning(false); }, 620);
    return () => { clearInterval(iv); clearTimeout(t); clearTimeout(off); };
  }, [roll?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // Shown while the roll is fresh, or while its mover still has to move.
  if (!roll || !(fresh || keep)) return null;
  const color = SUSPECT_INFO[roll.suspect]?.color ?? '#7cf3ff';
  return (
    <div className={`cr-dice ${spinning ? 'is-rolling' : ''}`} aria-live="polite" aria-label={`${roll.who} : ${roll.value}`}>
      <span className="cr-dice__face"><DieFace value={face} size={38} color={color} /></span>
      <span className="cr-dice__who">{roll.who}</span>
    </div>
  );
}

/** Choosing a suspect, a weapon (and a module, to accuse). Cards I know are out are marked. */
function Composer({ mode, room, known, me, nameOf, value, onChange, onSubmit, onCancel, busy }) {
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
        {onCancel && <button type="button" className="cr-link" onClick={onCancel}>{mode === 'accuse' ? 'Ne pas accuser' : 'Passer'}</button>}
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
  const [tab, setTab] = useState('sheet');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);
  const [draft, setDraft] = useState({});
  const [opened, setOpened] = useState(null); // 'suggest' | 'accuse' opened from the start step
  const [bubbles, setBubbles] = useState({});
  const [projection, setProjection] = useState(null);
  const [flights, setFlights] = useState([]);
  const [reveal, setReveal] = useState(null);
  const [roll, setRoll] = useState(null);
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
  const hostPaused = !!turn?.pausedByHost;
  const playing = !readOnly && room.status === 'playing' && v.status === 'playing';
  const myTurn = playing && !hostPaused && v.turn === me;
  const responder = playing && !hostPaused && v.step === 'refute' && v.query?.responder === me;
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

  // Keyboard: D roll the die, T the tube, Escape closes a composer.
  const keys = useRef({});
  keys.current = { rollDie, takeTube, myTurn, step: v.step };
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = keys.current;
      const key = e.key.toLowerCase();
      if (key === 'd') k.rollDie();
      if (key === 't') k.takeTube();
      if (key === 'escape') { setOpened(null); setSelected(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- reacting to the table: sounds, bubbles, projections, flights --------------------
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms, fn) => { timers.current.push(setTimeout(fn, ms)); };
  const say = (id, text, tone, ms = 2600) => {
    const key = uid();
    setBubbles((b) => ({ ...b, [id]: { text, tone, key } }));
    later(ms, () => setBubbles((b) => (b[id]?.key === key ? { ...b, [id]: undefined } : b)));
  };
  const lastEvent = useRef(v.log.at(-1)?.id ?? 0);
  useEffect(() => {
    const news = v.log.filter((e) => e.id > lastEvent.current);
    lastEvent.current = v.log.at(-1)?.id ?? lastEvent.current;
    if (!news.length) return;
    let t = 0;
    let shown = null;
    for (const e of news) {
      const mine = e.playerId === me;
      const who = byId[e.playerId];
      if (e.type === 'roll') {
        setRoll({ key: e.id, value: e.die, who: nameOf(e.playerId), suspect: who?.suspect });
        sound('shuffle');
        t = 650;
      } else if (e.type === 'move') {
        const steps = e.path.length + (typeof e.to === 'string' ? 1 : 0);
        for (let i = 0; i < steps; i++) later(t + i * 150, () => sound(i === steps - 1 && typeof e.to === 'string' ? 'place' : 'tick'));
        t += steps * 150;
      } else if (e.type === 'tube') {
        sound('whiff');
        say(e.playerId, `Tube → ${ROOM_INFO[e.to].short}`, 'info');
      } else if (e.type === 'stuck') {
        say(e.playerId, 'Bloqué', 'muted');
      } else if (e.type === 'suggest') {
        const at = t;
        shown = e.id;
        later(at, () => {
          sound('join');
          setProjection({ key: e.id, ...e, unrefuted: false, alertDelay: 0 });
          say(e.playerId, 'Hypothèse', 'info', 2200);
        });
        t += 900;
      } else if (e.type === 'noCard') {
        later(t, () => { sound('tick'); say(e.playerId, 'Rien', 'muted', 2000); });
        t += 500;
      } else if (e.type === 'show') {
        const at = t;
        const toMe = e.to === me;
        later(at, () => {
          say(e.playerId, mine ? `Vous montrez ${cardShort(e.card)}` : 'Montre une carte', 'show', 2400);
          sound('flip');
          if (toMe) {
            haptic('success');
            later(500, () => sound('success'));
            setShown({ key: e.id, card: e.card, by: e.playerId, suspect: who?.suspect });
          } else if (!mine) {
            setFlights((f) => [...f, { id: uid(), from: e.playerId, to: e.to, card: e.card }]);
          }
        });
        t += 1200;
      } else if (e.type === 'unrefuted') {
        later(t, () => {
          sound('whistle');
          setProjection((p) => (p ? { ...p, unrefuted: true, alertDelay: 0 } : p));
          say(e.playerId, 'Personne ne réfute', 'alert', 2600);
        });
        t += 1400;
      } else if (e.type === 'accuse') {
        later(t, () => {
          sound('join');
          setProjection(null);
          setReveal({ key: e.id, a: e, who: nameOf(e.playerId) });
          later(2000, () => { sound(e.correct ? 'bingo' : 'boom'); haptic(e.correct ? 'success' : 'error'); });
          if (!e.correct) later(2200, () => say(e.playerId, 'Éliminé', 'alert', 3000));
        });
        t += 3800;
      } else if (e.type === 'end') {
        later(t + 300, () => setEnding(true));
      }
    }
    if (shown) later(t + 1500, () => setProjection((p) => (p?.key === shown ? null : p)));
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
  else if (v.step === 'refute') status = responder ? 'Montrez une carte.' : `${nameOf(v.query.responder)} ${v.query.responder === me ? '' : 'choisit la carte à montrer…'}`;
  else if (myTurn) {
    status = {
      start: myPos === CORE ? 'Au noyau : lancez le dé, ou accusez.' : v.options?.suggest ? `Vous avez été amené ${ROOM_INFO[myPos].in} : hypothèse sur place, ou lancez le dé.` : 'À vous : lancez le dé.',
      move: selected != null ? 'Touchez encore pour y aller.' : `${plural(v.die, 'case')} au plus : touchez une case ou un module allumé.`,
      suggest: `Vous êtes ${ROOM_INFO[myPos]?.in ?? ''} : formulez une hypothèse.`,
      accuse: 'Vous êtes au noyau : accusez, ou repartez.',
    }[v.step];
  } else if (meP?.eliminated) status = `Éliminé · ${nameOf(v.turn)} joue…`;
  else status = `${nameOf(v.turn)} ${v.step === 'move' ? 'se déplace…' : v.step === 'suggest' ? 'réfléchit à une hypothèse…' : 'joue…'}`;

  const clock = turn?.endsAt && turn.durationMs >= 2000 ? turn : null;
  const activeId = v.step === 'refute' ? v.query?.responder : v.turn;
  const highlight = v.query ? [v.query.suspect, v.query.weapon, v.query.room] : null;

  const notebook = (
    <div className="cr-notebook">
      <div className="cr-notebook__hand">
        <span className="eyebrow">Mes cartes</span>
        <MyCards hand={v.hand} size={wide ? 58 : 54} />
        {v.publicCards.length > 0 && <span className="cr-notebook__pub">Visibles de tous : {v.publicCards.map(cardShort).join(', ')}</span>}
      </div>
      <div className="cr-notebook__hand">
        <span className="eyebrow">On m’a montré</span>
        <Evidence v={v} nameOf={nameOf} size={wide ? 58 : 54} />
      </div>
      <div className="cr-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'sheet'} className={tab === 'sheet' ? 'is-on' : ''} onClick={() => setTab('sheet')}>Fiche</button>
        <button type="button" role="tab" aria-selected={tab === 'log'} className={tab === 'log' ? 'is-on' : ''} onClick={() => setTab('log')}>Journal <small>{v.suggestions.length}</small></button>
      </div>
      {tab === 'sheet'
        ? <Sheet v={v} players={order} me={me} notes={notes} onWrite={writeNote} highlight={highlight} />
        : <Journal v={v} nameOf={nameOf} me={me} />}
    </div>
  );

  return (
    <div className={`cr-table ${wide ? 'is-wide' : ''}`}>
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
        {order.map((p) => <Seat key={p.id} p={p} me={me} active={playing && p.id === activeId} turn={clock} playing={!hostPaused} />)}
      </div>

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
          focus={projection?.room ?? (mode === 'suggest' ? myPos : null)}
        />
        <DiceTray roll={roll} keep={v.step === 'move' && v.die === roll?.value} />
      </main>

      {wide && <aside className="cr-side">{notebook}</aside>}

      <footer className="cr-dock">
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
              busy={busy}
            />
          ) : responder ? (
            <Refute key="refute" query={v.query} nameOf={nameOf} onShow={showCard} busy={busy} />
          ) : (
            <motion.div key={`d-${v.turn}-${v.step}`} className="cr-dock__row" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <p className="cr-status" role="status" aria-live="polite">{status}</p>
              <div className="cr-actions">
                {myTurn && v.step === 'start' && (
                  <>
                    <button type="button" className="cr-btn is-primary cr-roll" onClick={rollDie} disabled={busy}>
                      <DieFace value={5} size={22} /> Lancer le dé
                    </button>
                    {v.options?.tube && <button type="button" className="cr-btn" onClick={takeTube} disabled={busy}><Glyph name="tube" size={18} /> Tube → {ROOM_INFO[v.options.tube].short}</button>}
                    {v.options?.suggest && <button type="button" className="cr-btn" onClick={() => setOpened('suggest')} disabled={busy}><Glyph name={myPos} size={18} /> Hypothèse ici</button>}
                    {v.options?.accuse && <button type="button" className="cr-btn is-accuse" onClick={() => setOpened('accuse')} disabled={busy}><Glyph name="core" size={18} /> Accuser</button>}
                  </>
                )}
                {myTurn && v.step === 'move' && (
                  <>
                    {selected != null && <button type="button" className="cr-btn is-primary" onClick={() => goTo(selected, 'mouse')} disabled={busy}>Y aller</button>}
                    <button type="button" className="cr-btn" onClick={pass} disabled={busy}>Rester ici</button>
                  </>
                )}
                {!wide && (
                  <button type="button" className="cr-btn cr-btn--notes" onClick={() => setSheet('notes')}>
                    <Icon name="edit" size={16} strokeWidth={2.2} /> Fiche
                  </button>
                )}
              </div>
              {!wide && !myTurn && <div className="cr-dock__hand"><MyCards hand={v.hand} size={46} /></div>}
            </motion.div>
          )}
        </AnimatePresence>
      </footer>

      <AnimatePresence>
        {order.map((p) => bubbles[p.id] && <SeatBubble key={bubbles[p.id].key} id={p.id} bubble={bubbles[p.id]} />)}
      </AnimatePresence>
      <AnimatePresence>{projection && <Projection key={projection.key} fx={projection} />}</AnimatePresence>
      <AnimatePresence>
        {shown && <ShownToMe key={shown.key} ev={shown} from={nameOf(shown.by)} onClose={() => { sound('back'); setShown(null); }} />}
      </AnimatePresence>
      {flights.map((f) => <Flight key={f.id} f={f} onDone={() => setFlights((all) => all.filter((x) => x.id !== f.id))} />)}
      <AnimatePresence>
        {reveal && <FileReveal key={reveal.key} a={reveal.a} who={reveal.who} solution={v.solution ?? (reveal.a.correct ? reveal.a : null)} onDone={() => setReveal(null)} />}
      </AnimatePresence>
      <AnimatePresence>
        {finished && ending && !reveal && !readOnly && <Ending key="end" v={v} nameOf={nameOf} me={me} onNext={local?.onFinished ?? onExitBoard} />}
      </AnimatePresence>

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

      {!wide && (
        <BottomSheet open={sheet === 'notes'} onClose={() => setSheet(null)} title="Enquête" size="lg">
          {notebook}
        </BottomSheet>
      )}
      <SettingsSheet open={sheet === 'menu'} onClose={() => setSheet(null)}>
        <div className="settings__group">
          <span className="eyebrow">Partie · salon {room.id}</span>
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
