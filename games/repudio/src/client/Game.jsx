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
import { FACES, bidError, countFace, minCount } from '../engine/game.js';
import Scene from './Scene.jsx';
import RulesSheet from './RulesSheet.jsx';
import { ROLL, revealPlan } from './reveal.js';
import { FACE_NAMES, bidWords, plural } from './i18n.js';
import './fonts.js';
import './repudio.css';

// The joker face: an eight-branch Art Deco star (as on the 3D dice).
const STAR = Array.from({ length: 16 }, (_, k) => {
  const r = k % 2 ? 2.6 : k % 4 ? 6 : 8;
  const a = (k / 16) * Math.PI * 2 - Math.PI / 2;
  return `${k ? 'L' : 'M'}${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
}).join(' ') + 'Z';
const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

/** A flat die, for the panel and the labels. */
export function Pips({ face, className = '' }) {
  if (face === 1) {
    return (
      <span className={`rp-pips is-star ${className}`} aria-hidden>
        <svg viewBox="-10 -10 20 20"><path d={STAR} /><circle r="1.6" /></svg>
      </span>
    );
  }
  return (
    <span className={`rp-pips ${face === 1 ? 'is-ace' : ''} ${className}`} aria-hidden>
      {Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[face]?.includes(i) ? 'on' : ''} />)}
    </span>
  );
}

/** Time left, as a draining bar (CSS animation, no re-render). */
function TurnBar({ turn }) {
  const [elapsed] = useState(() => (turn?.endsAt ? Math.max(0, turn.durationMs - Math.max(0, turn.endsAt - serverNow())) : 0));
  if (!turn?.endsAt || !turn.durationMs) return null;
  return (
    <span className="rp-timer" aria-hidden>
      <span style={{ animationDuration: `${turn.durationMs}ms`, animationDelay: `-${elapsed}ms` }} />
    </span>
  );
}

/**
 * The den. `local` (design review page) replaces the server:
 * `{ me, act(action), togglePause?, onFinished? }`.
 */
export default function Game({ room, readOnly = false, onExitBoard, local }) {
  const navigate = useNavigate();
  const sessionId = useApp((s) => s.session?.playerId);
  const me = local?.me ?? sessionId;
  const v = room.game;
  const turn = room.turn;
  const isHost = room.hostId === me;
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  useToastPlacement('top');

  const players = v.players.map((p) => {
    const rp = room.players.find((x) => x.id === p.id);
    return { ...p, nickname: rp?.nickname ?? p.nickname ?? '—', connected: rp?.connected ?? true };
  });
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const meP = byId[me];
  const isYou = (id) => id === me;
  const nameOf = (id) => (isYou(id) ? 'Vous' : byId[id]?.nickname ?? '—');
  const hostPaused = !!turn?.pausedByHost;
  const rolling = v.phase === 'bid' && v.rolling;
  const playing = !readOnly && room.status === 'playing' && v.status === 'playing';
  const myTurn = playing && !hostPaused && !rolling && v.phase === 'bid' && v.turn === me;
  const mySeat = v.mySeat;
  const order = useMemo(() => (mySeat >= 0
    ? players.map((_, k) => players[(mySeat + k) % players.length].id)
    : players.map((p) => p.id)), [mySeat, players.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const wild = !v.palifico;
  const result = v.phase === 'bid' ? null : v.roundResult;

  // ---- timelines: the roll at a round's start, the count at the reveal ---------------
  const [rollStart, setRollStart] = useState(() => (rolling ? performance.now() : -1e9));
  const [revealStart, setRevealStart] = useState(-1e9);
  const [counted, setCounted] = useState(0);
  const [verdict, setVerdict] = useState(() => !!result);
  const plan = useMemo(() => revealPlan(result, order), [result, order]);

  const rollKey = rolling ? v.round : null;
  useEffect(() => {
    if (rollKey == null) return undefined;
    setRollStart(performance.now());
    const ids = [
      setTimeout(() => sound('denRattle'), ROLL.lift),
      setTimeout(() => sound('denRattle'), ROLL.lift + 420),
      setTimeout(() => { sound('denSet'); haptic('light'); }, ROLL.slam),
    ];
    return () => ids.forEach(clearTimeout);
  }, [rollKey]);

  // My cup: down after every roll; I lift it (click, tap, or the button) to look at my dice.
  const [peek, setPeek] = useState(false);
  const [peeked, setPeeked] = useState(false);
  useEffect(() => { if (rollKey != null) setPeek(false); }, [rollKey]);
  const canPeek = !!meP && !meP.out && mySeat >= 0 && v.phase === 'bid' && !rolling && !readOnly;
  const togglePeek = () => {
    setPeek((p) => {
      sound('denPeek');
      return !p;
    });
    setPeeked(true);
    haptic('light');
  };

  const revealKey = result ? `${result.round}-${result.kind}` : null;
  const firstReveal = useRef(revealKey);
  useEffect(() => {
    if (!revealKey) { setCounted(0); setVerdict(false); return undefined; }
    if (firstReveal.current === revealKey) {
      // Opened on a reveal (reload): everything at once.
      firstReveal.current = null;
      setCounted(plan.lit.length);
      setVerdict(true);
      return undefined;
    }
    firstReveal.current = null;
    setRevealStart(performance.now());
    setCounted(0);
    setVerdict(false);
    sound('denLift');
    const ids = plan.lit.map((l, i) => setTimeout(() => { setCounted(i + 1); sound('denCount'); }, l.at));
    ids.push(setTimeout(() => {
      setVerdict(true);
      const r = result;
      const mine = r.loserId === me || r.winnerId === me;
      if (r.winnerId) sound('denGain');
      else if (r.eliminatedId) sound('denOut');
      else sound(r.loserId === me ? 'denLose' : 'denOther');
      if (mine) haptic(r.winnerId ? 'success' : 'error');
    }, plan.verdictAt));
    return () => ids.forEach(clearTimeout);
  }, [revealKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- bids as they come ----------------------------------------------------------------
  const lastBidKey = v.bid ? `${v.round}-${v.bids.length}` : null;
  useEffect(() => {
    if (!lastBidKey) return;
    sound('denChip');
  }, [lastBidKey]);
  const wasMine = useRef(false);
  useEffect(() => {
    if (myTurn && !wasMine.current) { sound('denTurn'); haptic('turn'); }
    wasMine.current = myTurn;
  }, [myTurn]);

  // ---- the bid being prepared (feedforward) ----------------------------------------------
  const total = v.totalDice;
  const rules = { total, palifico: v.palifico };
  const myDice = mySeat >= 0 ? v.dice : null;
  const bestFace = () => {
    let best = 2;
    for (const f of [2, 3, 4, 5, 6]) if (countFace([v.dice], f, { wild }) >= countFace([v.dice], best, { wild })) best = f;
    return best;
  };
  const [face, setFace] = useState(() => v.bid?.face ?? bestFace());
  const [count, setCount] = useState(() => (v.bid ? minCount(v.bid, v.bid.face, rules) ?? 1 : Math.max(1, Math.round(total / 6))));
  const floorFor = (f) => minCount(v.bid, f, rules);
  // A new bid on the table (or a new round): keep the face if it still may be bid, lift the count.
  const bidKey = `${v.round}-${v.bids.length}`;
  useEffect(() => {
    let f = face;
    if (floorFor(f) == null || (!v.bid && f === 1 && !v.palifico)) f = v.bid?.face && floorFor(v.bid.face) != null ? v.bid.face : bestFace();
    if (v.palifico && v.bid) f = v.bid.face;
    const floor = floorFor(f) ?? 1;
    setFace(f);
    setCount((c) => (v.bid ? Math.max(floor, Math.min(c, total)) : Math.max(1, Math.min(total, Math.round(total / 6)))));
  }, [bidKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickFace = (f) => {
    const floor = floorFor(f);
    if (floor == null) return;
    sound('denPick');
    // To or from the stars the scale changes: jump to the lowest legal count.
    const across = (f === 1) !== (face === 1);
    setFace(f);
    setCount((c) => (across ? floor : Math.max(floor, c)));
  };
  const step = (d) => {
    const next = Math.min(total, Math.max(floorFor(face) ?? 1, count + d));
    if (next !== count) { sound('denTick'); setCount(next); }
  };
  const err = bidError(v.bid, { count, face }, rules);

  // ---- talking to the server ------------------------------------------------------------
  const send = async (action) => {
    if (busy) return false;
    setBusy(true);
    try {
      await (local ? local.act(action) : sendAction(room.id, action));
      return true;
    } catch (e) {
      sound('denError');
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const doBid = () => { if (!err) { haptic('light'); send({ type: 'bid', count, face }); } };
  const doDudo = () => { haptic('medium'); send({ type: 'dudo' }); };
  const doCalza = () => { haptic('medium'); send({ type: 'calza' }); };
  const doReady = () => { sound('denPick'); send({ type: 'ready' }); };

  const togglePause = async () => {
    if (local) { local.togglePause?.(); return; }
    try {
      await call(hostPaused ? 'room:resume' : 'room:pause', { roomId: room.id });
      haptic('light');
    } catch (e) {
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
    }
  };

  // ---- labels over the other cups --------------------------------------------------------
  const clock = turn?.endsAt && turn.durationMs >= 2000 ? turn : null;
  const lastBidOf = (id) => [...v.bids].reverse().find((b) => b.playerId === id);
  const labels = {};
  for (const p of players) {
    if (p.id === me && mySeat >= 0) continue;
    const isTurn = playing && !rolling && v.phase === 'bid' && v.turn === p.id;
    const b = v.phase === 'bid' ? lastBidOf(p.id) : null;
    const top = v.bid && b === v.bids[v.bids.length - 1];
    const shout = result && verdict !== null && result.callerId === p.id ? (result.kind === 'dudo' ? 'Je doute !' : 'Pile juste !') : null;
    const mark = result && verdict ? (result.loserId === p.id ? '−1 dé' : result.winnerId === p.id && result.dice[p.id]?.length < 5 ? '+1 dé' : null) : null;
    labels[p.id] = (
      <div className={`rp-seat${isTurn ? ' is-turn' : ''}${p.out ? ' is-out' : ''}${!p.connected ? ' is-away' : ''}`}>
        <div className="rp-seat__card">
          <div className="rp-seat__name">{p.isBot && <Icon name="bot" size={12} />}{p.nickname}</div>
          <div className="rp-seat__meta">{p.out ? 'éliminé' : isTurn ? 'réfléchit…' : plural(p.diceCount, 'dé')}{v.phase === 'reveal' && p.ready && !p.isBot && !p.out ? ' · prêt' : ''}</div>
          {isTurn && <TurnBar key={clock?.key ?? 'x'} turn={clock} />}
        </div>
        {b && <div className={`rp-bubble${top ? ' is-top' : ''}`}>{b.count} × <Pips face={b.face} /></div>}
        {shout && <div className="rp-bubble rp-bubble--shout">{shout}</div>}
        {mark && <div className={`rp-mark ${mark.startsWith('+') ? 'is-gain' : ''}`} role="img" aria-label={mark}>{mark.split(' ')[0]}</div>}
      </div>
    );
  }

  // Mine is not projected over the table (it hid my dice): it sits on the edge, just above the panel.
  const meHint = meP && mySeat >= 0 && v.phase === 'bid' && !rolling && !readOnly && !peek && !peeked
    ? 'Touchez votre gobelet pour voir vos dés' : null;
  const meTurn = meP && mySeat >= 0 && v.phase === 'bid' && !rolling && !readOnly && myTurn;

  // ---- what the panel says ----------------------------------------------------------------
  const verb = (id, you, other) => (isYou(id) ? you : other);
  const top = v.bid;

  return (
    <div className="rp-room">
      <header className="rp-bar">
        <IconButton icon="settings" label="Réglages" onClick={() => setSheet('menu')} className="rp-icon" />
        <div className="rp-bar__title">
          <span className="rp-bar__name">REPUDIO</span>
          <span className="rp-bar__chip">Manche {v.round} · {plural(total, 'dé')} en jeu</span>
        </div>
        <div className="rp-bar__side">
          {isHost && !readOnly && room.status === 'playing' && (
            <IconButton icon={hostPaused ? 'play' : 'pause'} label={hostPaused ? 'Reprendre la partie' : 'Mettre en pause'} onClick={togglePause} className="rp-icon" />
          )}
          <IconButton icon="book" label="Règles" onClick={() => setSheet('rules')} className="rp-icon" />
        </div>
      </header>

      <div className="rp-main">
        <div className="rp-stage">
          <Scene
            order={order}
            players={byId}
            myDice={myDice}
            mode={v.phase === 'bid' ? (rolling ? 'rolling' : 'bid') : 'reveal'}
            rollStart={rollStart}
            revealStart={revealStart}
            result={result}
            focus={v.phase === 'bid' && !rolling ? { face, wild } : null}
            round={v.round}
            peek={peek}
            onPeek={canPeek ? togglePeek : null}
            invite={!peeked}
          />
          <div className="rp-labels">
            {Object.entries(labels).map(([id, node]) => <div key={id} className="rp-anchor" data-seat={id}>{node}</div>)}
          </div>
          {v.bids.length > 0 && v.phase === 'bid' && (
            <ol className="rp-history" aria-label="Mises de la manche">
              {v.bids.slice(-5).map((b, i, a) => <li key={v.bids.length - a.length + i}>{nameOf(b.playerId)} <strong>{b.count}×</strong><Pips face={b.face} /></li>)}
            </ol>
          )}
          {(meTurn || meHint) && (
            <div className="rp-me">
              {/* Both lines keep their room, so « À vous » never moves when the hint goes. */}
              <span className={`rp-me__turn${meTurn ? '' : ' is-off'}`} aria-hidden={!meTurn}>{v.bid ? 'À vous' : 'À vous d’ouvrir'}</span>
              <span className={`rp-me__hint${meHint ? '' : ' is-off'}`} aria-hidden={!meHint}>Touchez votre gobelet pour voir vos dés</span>
            </div>
          )}
          {canPeek && (
            <button type="button" className="rp-peek" onClick={togglePeek} aria-pressed={peek} aria-label={peek ? 'Cacher mes dés' : 'Voir mes dés'}>
              <Icon name="eye" size={18} /> <span className="rp-peek__text">{peek ? 'Cacher mes dés' : 'Voir mes dés'}</span>
            </button>
          )}
          {v.palifico && v.phase === 'bid' && (
            <div className="rp-banner" role="status"><strong>Palifico</strong> · les étoiles ne sont pas jokers, la face ne change plus</div>
          )}
          <AnimatePresence>
            {result && (
              <motion.div key={revealKey} className="rp-count" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <span className="rp-count__n" aria-live="polite">{counted}</span>
                <span className="rp-count__face"><Pips face={result.bid.face} /></span>
                <span className="rp-count__of">misé {result.bid.count}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <section className={`rp-panel${myTurn ? ' is-mine' : ''}`} aria-label="Vos commandes">
          {myTurn && clock && <TurnBar key={clock.key} turn={clock} />}
          {result ? (
            <Verdict
              result={result}
              shown={verdict}
              nameOf={nameOf}
              verb={verb}
              finished={v.status === 'finished'}
              winnerId={v.winnerId}
              ready={!!meP?.ready || meP?.out}
              waiting={players.filter((p) => !p.ready).map((p) => p.nickname)}
              canReady={playing && v.phase === 'reveal' && !!meP && !meP.ready}
              onReady={doReady}
              onNext={local?.onFinished ?? onExitBoard}
              busy={busy}
            />
          ) : meP && !meP.out ? (
            <div className="rp-ctl">
              <div className="rp-ctl__beat" aria-live="polite">
                {top ? (
                  <>
                    <span className="rp-ctl__label">À battre</span>
                    <strong>{top.count} × <Pips face={top.face} /></strong>
                    <span className="rp-ctl__who">{nameOf(top.playerId)}</span>
                  </>
                ) : (
                  <>
                    <span className="rp-ctl__label">Ouverture</span>
                    <span className="rp-ctl__who">{v.palifico ? 'Palifico : toute face' : 'Pas sur les étoiles'}</span>
                  </>
                )}
              </div>
              <div className="rp-stepper rp-ctl__count">
                <button type="button" className="rp-step" aria-label="Un dé de moins" onClick={() => step(-1)} disabled={rolling || count <= (floorFor(face) ?? 1)}>−</button>
                <output className="rp-stepper__n" aria-live="polite">{count}</output>
                <button type="button" className="rp-step" aria-label="Un dé de plus" onClick={() => step(1)} disabled={rolling || count >= total}>+</button>
              </div>
              <div className="rp-faces rp-ctl__faces" role="radiogroup" aria-label="Face">
                {FACES.map((f) => {
                  const floor = floorFor(f);
                  const off = floor == null || (v.palifico && v.bid && f !== v.bid.face);
                  return (
                    <button
                      key={f}
                      type="button"
                      role="radio"
                      aria-checked={f === face}
                      aria-label={`${FACE_NAMES[f]}${off ? ', impossible' : `, au moins ${floor}`}`}
                      className={`rp-face${f === face ? ' is-on' : ''}`}
                      disabled={off || rolling}
                      onClick={() => pickFace(f)}
                    >
                      <Pips face={f} />
                      <small>{off ? '—' : `${floor}+`}</small>
                    </button>
                  );
                })}
              </div>
              <button type="button" className="rp-btn rp-btn--bid rp-ctl__bid" disabled={!myTurn || !!err || busy} onClick={doBid}>
                Miser {count} × <Pips face={face} />
              </button>
              <div className="rp-ctl__calls">
                <button type="button" className="rp-btn rp-btn--doubt" disabled={!myTurn || !v.bid || busy} onClick={doDudo}>Je doute</button>
                {v.calza && <button type="button" className="rp-btn rp-btn--exact" disabled={!myTurn || !v.bid || busy} onClick={doCalza}>Pile juste</button>}
              </div>
            </div>
          ) : (
            <p className="rp-panel__spectator">{meP?.out ? 'Vous n’avez plus de dés : vous regardez la fin de la partie.' : 'Vous regardez la partie.'}</p>
          )}
        </section>
      </div>

      <AnimatePresence>
        {hostPaused && room.status === 'playing' && (
          <motion.div key="pause" className="rp-paused" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="status">
            <div className="rp-paused__card">
              <strong>Partie en pause</strong>
              <span>{isHost ? 'Les chronos et les robots sont arrêtés.' : `${nameOf(room.hostId)} a mis la partie en pause.`}</span>
              {isHost && <button type="button" className="rp-btn rp-btn--bid" onClick={togglePause} autoFocus>Reprendre</button>}
              <button type="button" className="paused-leave" onClick={() => setSheet('leave')}><Icon name="logout" size={16} strokeWidth={2.2} /> Quitter la partie</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <SettingsSheet open={sheet === 'menu'} onClose={() => setSheet(null)}>
        <div className="settings__group">
          <span className="eyebrow">Partie · salon {room.id}</span>
          <Button variant="secondary" icon="book" onClick={() => setSheet('rules')}>Règles de RepudIO</Button>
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
      <RulesSheet open={sheet === 'rules'} onClose={() => setSheet(null)} settings={v} />
      <LeaveSheet open={sheet === 'leave'} onClose={() => setSheet(null)} room={room} onLeave={() => navigate('/')}>
        Votre place est gardée : vous pourrez revenir depuis l’accueil. En votre absence, un robot joue vos tours.
      </LeaveSheet>
    </div>
  );
}

/** The end of a round, told in the panel once the dice are counted. */
function Verdict({ result, shown, nameOf, verb, finished, winnerId, ready, waiting, canReady, onReady, onNext, busy }) {
  const { bid, actual, kind, callerId, loserId, winnerId: gainer, eliminatedId, nextPalifico } = result;
  const caller = nameOf(callerId);
  // Inside a sentence, "vous" takes no capital.
  const bidder = nameOf(bid.playerId) === 'Vous' ? 'vous' : nameOf(bid.playerId);
  const what = `${bidWords(bid)}${result.wild && bid.face !== 1 ? ' (étoiles comprises)' : ''}`;
  const head = kind === 'dudo'
    ? `${caller} ${verb(callerId, 'doutez', 'doute')} ${bidder === 'vous' ? `de vos ${what}` : `des ${what} de ${bidder}`}.`
    : `${caller} ${verb(callerId, 'annoncez', 'annonce')} « pile juste » sur ${what}.`;
  let line = '';
  if (shown) {
    const there = `Il y en a ${actual}`;
    if (kind === 'dudo') line = `${there} : ${actual < bid.count ? 'la mise ne tient pas' : 'la mise tient'}. ${nameOf(loserId)} ${verb(loserId, 'perdez', 'perd')} un dé.`;
    else if (gainer) line = `${there}, exactement ! ${result.dice[gainer].length < 5 ? `${nameOf(gainer)} ${verb(gainer, 'regagnez', 'regagne')} un dé.` : 'Déjà cinq dés : rien à regagner.'}`;
    else line = `${there}, pas ${bid.count}. ${nameOf(loserId)} ${verb(loserId, 'perdez', 'perd')} un dé.`;
    if (eliminatedId) line += ` ${nameOf(eliminatedId)} ${verb(eliminatedId, 'quittez', 'quitte')} la table.`;
  }
  const note = shown && nextPalifico && !finished
    ? <p className="rp-verdict__note"><strong>Palifico</strong> à la prochaine manche : {nameOf(loserId)} n’{verb(loserId, 'avez', 'a')} plus qu’un dé.</p>
    : null;
  return (
    <div className="rp-verdict">
      <div className="rp-verdict__text">
        <p className="rp-verdict__head">{head}</p>
        <AnimatePresence mode="wait">
          {shown ? (
            <motion.div key="v" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rp-verdict__body">
              <p className="rp-verdict__line">{line}</p>
              {finished && <p className="rp-verdict__win">{winnerId ? `${nameOf(winnerId)} ${verb(winnerId, 'remportez', 'remporte')} la partie !` : 'Partie terminée.'}</p>}
              {note}
            </motion.div>
          ) : (
            <motion.p key="c" className="rp-verdict__counting" exit={{ opacity: 0 }}>Les gobelets se lèvent, on compte…</motion.p>
          )}
        </AnimatePresence>
      </div>
      {shown && (
        <motion.div className="rp-verdict__act" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}>
          {finished ? (
            onNext && <button type="button" className="rp-btn rp-btn--bid" onClick={onNext}>Voir les résultats</button>
          ) : canReady ? (
            <button type="button" className="rp-btn rp-btn--bid" onClick={onReady} disabled={busy}>Manche suivante</button>
          ) : (
            <p className="rp-verdict__wait">{ready && waiting.length ? `En attente de ${waiting.join(', ')}…` : 'La manche suivante arrive…'}</p>
          )}
        </motion.div>
      )}
    </div>
  );
}
