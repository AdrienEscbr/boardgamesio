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
import { TWO, countRanks, rankOf } from '../engine/cards.js';
import { closing, nextSeat, playableRanks } from '../engine/rules.js';
import Scene, { FOUR, SWEEP } from './Scene.jsx';
import Hand from './Hand.jsx';
import Seal from './Seal.jsx';
import RulesSheet from './RulesSheet.jsx';
import { DECREE, SEATS_STEP, TITLES } from './titles.js';
import { listName, ordinal, plural, setName } from './i18n.js';
import { useFontReady } from './fonts.js';
import './presidio.css';

const stillness = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Time left, as a draining bar (CSS animation, no re-render). */
function TurnBar({ turn }) {
  const [elapsed] = useState(() => (turn?.endsAt ? Math.max(0, turn.durationMs - Math.max(0, turn.endsAt - serverNow())) : 0));
  if (!turn?.endsAt || !turn.durationMs) return null;
  return (
    <span className="pi-timer" aria-hidden>
      <span style={{ animationDuration: `${turn.durationMs}ms`, animationDelay: `-${elapsed}ms` }} />
    </span>
  );
}

/** The events of the trick on the table (the one being swept included). */
function trickEvents(v) {
  const log = v.log.filter((e) => e.round === v.round);
  const closes = log.flatMap((e, i) => (e.type === 'close' ? [i] : []));
  const from = v.phase === 'sweep' ? closes.at(-2) : closes.at(-1);
  return log.slice((from ?? -1) + 1);
}

/**
 * The council room. `local` (design review page) replaces the server:
 * `{ me, act(action), togglePause?, onFinished? }`.
 */
export default function Game(props) {
  // The cards are drawn with the display face: wait for it.
  return useFontReady() ? <Palace {...props} /> : <div className="pi-room" />;
}

function Palace({ room, readOnly = false, onExitBoard, local }) {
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
  const n = players.length;
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const meP = byId[me];
  const nameOf = (id) => (id === me ? 'Vous' : byId[id]?.nickname ?? '—');
  const { mySeat } = v;
  const order = useMemo(() => (mySeat >= 0
    ? players.map((_, k) => players[(mySeat + k) % n].id)
    : players.map((p) => p.id)), [mySeat, n]); // eslint-disable-line react-hooks/exhaustive-deps
  const hostPaused = !!turn?.pausedByHost;
  const playing = !readOnly && room.status === 'playing' && v.status === 'playing';
  const active = playing && !hostPaused;
  const myTurn = active && v.phase === 'play' && v.turn === me;
  const myGift = v.phase === 'exchange' ? v.exchange.find((x) => x.from === me) : null;
  const giving = active && !!myGift && !myGift.done;
  const result = v.phase === 'reveal' || v.phase === 'over' ? v.roundResult : null;
  const clock = turn?.endsAt && turn.durationMs >= 2500 ? turn : null;

  // ---- timelines: the deal, a trick being swept --------------------------------------------
  const deal = useRef({ round: 0, start: -1e9 });
  if (v.phase === 'deal' && deal.current.round !== v.round) deal.current = { round: v.round, start: performance.now() };
  const sweep = useRef({ key: null, at: null });
  const sweepKey = v.phase === 'sweep' ? `${v.round}-${v.trickNumber}` : null;
  if (sweep.current.key !== sweepKey) sweep.current = { key: sweepKey, at: sweepKey ? performance.now() + (v.closedBy === 'four' ? FOUR.wait : SWEEP.wait) : null };
  const four = v.closedBy === 'four' ? v.trick.filter((t) => t.rank === v.toBeat.rank).flatMap((t) => t.cards) : null;

  // The end of a round: my decree first, then the seats drop in, from the last to the first.
  // A screen opened on it (reload) shows everything at once.
  const opened = useRef(result ? v.round : 0);
  const ending = useRef({ round: 0, at: 0 });
  if (result && ending.current.round !== v.round) ending.current = { round: v.round, at: performance.now() };
  const ceremony = !!result && opened.current !== v.round && !stillness();
  const myRole = result?.roles[me] ?? null;
  const decree = useMemo(() => (ceremony && myRole ? { role: myRole, at: ending.current.at } : null), [ceremony, myRole, v.round]);
  const titleDelay = (place) => (ceremony ? (decree ? DECREE.leave + 150 : 300) + (n - 1 - place) * SEATS_STEP : -60_000);

  // ---- what just happened: sounds, and the cards exchanged ---------------------------------
  const [gifts, setGifts] = useState([]);
  const lastEvent = useRef(v.phase === 'deal' ? (v.log.at(-1)?.id ?? 0) - 1 : v.log.at(-1)?.id ?? 0);
  const newest = v.log.at(-1)?.id ?? 0;
  useEffect(() => {
    const events = v.log.filter((e) => e.id > lastEvent.current);
    lastEvent.current = newest;
    const moved = [];
    for (const e of events) {
      if (e.type === 'deal') sound('palDeal');
      if (e.type === 'play') sound('palCard', 0.3);
      if (e.type === 'pass') sound('palPass');
      if (e.type === 'skip') { sound('palSkip', 0.35); if (e.playerId === me && !e.declined) haptic('error'); }
      if (e.type === 'close') {
        if (e.why === 'four') sound('palFour', FOUR.gather / 1000 + 0.75);
        sound('palSweep', (e.why === 'four' ? FOUR.wait : SWEEP.wait) / 1000); if (e.playerId === me) haptic('success');
      }
      if (e.type === 'out') sound(e.fault ? 'palFall' : 'palOut', 0.35);
      if (e.type === 'tribute' || e.type === 'gift') {
        sound('palCard');
        moved.push({ id: e.id, from: e.playerId, to: e.target, count: e.count, start: performance.now() });
      }
      if (e.type === 'roundEnd') {
        if (!ceremony) continue;
        if (decree) {
          const at = DECREE.stamp / 1000;
          sound('palUnroll', DECREE.open / 1000);
          sound('palStamp', at);
          sound({ president: 'palRise', trou: 'palFall' }[myRole] ?? 'palOut', at + 0.12);
          setTimeout(() => haptic(myRole === 'trou' ? 'error' : 'success'), DECREE.stamp);
        }
        for (let place = 0; place < n; place++) if (v.roundResult.order[place] !== me) sound('palSeat', titleDelay(place) / 1000 + 0.37);
      }
    }
    if (!moved.length) return;
    setGifts((g) => [...g, ...moved]);
    setTimeout(() => setGifts((g) => g.filter((x) => !moved.includes(x))), 1300);
  }, [newest]); // eslint-disable-line react-hooks/exhaustive-deps

  const wasMine = useRef(false);
  useEffect(() => {
    if ((myTurn || giving) && !wasMine.current) { sound('palTurn'); haptic('turn'); }
    wasMine.current = myTurn || giving;
  }, [myTurn, giving]);

  // ---- choosing cards ------------------------------------------------------------------------
  // In play: a rank and how many of it (the trick decides how many, the leader chooses).
  // It may be prepared before my turn. For an exchange: card by card.
  const [choice, setChoice] = useState(null); // { rank, size }
  const [gift, setGift] = useState([]);
  useEffect(() => { setGift([]); setChoice(null); }, [v.round]);
  const counts = useMemo(() => countRanks(v.hand), [v.hand]);
  const ranks = useMemo(() => new Set(playableRanks(counts, v.toBeat)), [counts, v.toBeat?.rank, v.toBeat?.size, v.toBeat?.exact]); // eslint-disable-line react-hooks/exhaustive-deps
  const leading = !v.toBeat;
  const legal = v.phase === 'play' && choice && ranks.has(choice.rank)
    ? { rank: choice.rank, size: v.toBeat?.size ?? Math.min(choice.size, counts[choice.rank]) }
    : null;
  const chosen = useMemo(() => {
    if (giving) return gift;
    if (!legal) return [];
    return v.hand.filter((c) => rankOf(c) === legal.rank).slice(-legal.size);
  }, [giving, gift, legal?.rank, legal?.size, v.hand]); // eslint-disable-line react-hooks/exhaustive-deps
  const canPick = !readOnly && (giving || (v.phase === 'play' && meP?.count > 0 && !meP.passed));

  const pick = (rank) => {
    if (!canPick) return;
    sound('palPick');
    haptic('light');
    if (giving) {
      // One more card of this rank each time, then none; the oldest choice makes room.
      const mine = v.hand.filter((c) => rankOf(c) === rank);
      const free = mine.find((c) => !gift.includes(c));
      const taken = mine.filter((c) => gift.includes(c)).length;
      if (!free || taken === myGift.count) setGift(gift.filter((c) => !mine.includes(c)));
      else setGift([...gift, free].slice(-myGift.count));
      return;
    }
    if (myTurn && !ranks.has(rank)) { sound('palError'); return; }
    setChoice(legal?.rank === rank ? null : { rank, size: counts[rank] });
  };

  // ---- talking to the server -----------------------------------------------------------------
  const send = async (action) => {
    if (busy) return;
    setBusy(true);
    try {
      await (local ? local.act(action) : sendAction(room.id, action));
      setChoice(null);
      setGift([]);
    } catch (e) {
      sound('palError');
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const doPlay = () => { haptic('medium'); send({ type: giving ? 'give' : 'play', cards: chosen }); };
  const doPass = () => { haptic('light'); send({ type: 'pass' }); };
  const togglePause = async () => {
    if (local) { local.togglePause?.(); return; }
    try {
      await call(hostPaused ? 'room:resume' : 'room:pause', { roomId: room.id });
      haptic('light');
    } catch (e) {
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
    }
  };

  // ---- what my cards would do (feedforward) ----------------------------------------------------
  const consequence = () => {
    if (!legal) return null;
    const rest = v.hand.length - legal.size;
    if (v.noTwoFinish && rest === 0 && legal.rank === TWO) return { tone: 'bad', text: 'Finir sur un 2 vous place dernier.' };
    if (v.noTwoFinish && rest > 0 && legal.rank !== TWO && rest === counts[TWO]) return { tone: 'bad', text: 'Il ne vous restera que des 2 : vous finiriez dernier.' };
    if (rest === 0) return { tone: 'good', text: legal.size > 1 ? 'Vos dernières cartes !' : 'Votre dernière carte !' };
    const why = closing(legal.rank, legal.size, v.toBeat, v);
    if (why) return { tone: 'good', text: why === 'four' ? 'Carré complet : vous fermez le pli et rejouez.' : 'Le 2 ferme le pli : vous rejouez.' };
    if (v.skipEqual && v.toBeat?.rank === legal.rank) {
      const skipped = nextSeat(v.players.map((p) => p.count > 0 && !p.passed), mySeat, mySeat);
      if (skipped >= 0) return { tone: 'good', text: `Même valeur : ${players[skipped].nickname} doit suivre ou sauter son tour.` };
    }
    return null;
  };
  const effect = myTurn ? consequence() : null;

  // ---- labels on the rail, before each seat ------------------------------------------------------
  const events = trickEvents(v);
  const marks = {};
  for (const e of events) {
    if (e.type === 'play') delete marks[e.playerId];
    if (e.type === 'pass') marks[e.playerId] = { text: 'Passe' };
    if (e.type === 'skip') marks[e.playerId] = { text: 'Sauté !', tone: 'bad' };
    if (e.type === 'close') marks[e.playerId] = { text: { two: 'Le 2 ferme !', four: 'Ferme le carré !' }[e.why] ?? 'Remporte le pli', tone: 'good' };
  }
  const placeOf = (id) => (v.finished.includes(id) ? ordinal(v.finished.indexOf(id) + 1) : v.faults.includes(id) ? 'Fini sur un 2' : null);
  const position = (id) => result?.order.indexOf(id) ?? -1;
  const roleDelay = (id) => (position(id) >= 0 ? titleDelay(position(id)) : 0);
  const holder = v.trick.at(-1)?.playerId;

  // ---- what the panel says -------------------------------------------------------------------------
  const message = () => {
    if (hostPaused) return 'Partie en pause';
    if (v.phase === 'deal') return `Manche ${v.round} : on distribue…`;
    if (v.phase === 'exchange') {
      const x = v.exchange.find((e) => e.from === me || e.to === me);
      if (giving) return <><strong>{byId[myGift.to].nickname}</strong> vous a remis {listName(myGift.received.map(rankOf))}. Choisissez {plural(myGift.count, 'carte')} à rendre.</>;
      if (x?.to === me) return <>Vous remettez {listName(x.received.map(rankOf))} à <strong>{nameOf(x.from)}</strong>, qui choisit quoi vous rendre.</>;
      return 'Échanges entre les grands et les petits…';
    }
    if (!meP) return 'Vous regardez la partie.';
    if (meP.count === 0) return placeOf(me) === 'Fini sur un 2' ? 'Vous avez fini sur un 2 : dernière place.' : `Vous finissez ${placeOf(me)} ! La manche continue.`;
    if (v.phase === 'sweep') return holder === me ? 'Le pli est à vous.' : `Le pli est à ${nameOf(holder)}.`;
    if (myTurn) {
      if (effect) return <span className={`pi-msg--${effect.tone}`}>{effect.text}</span>;
      if (leading) return 'Entamez : une carte, une paire, un brelan ou un carré.';
      if (!v.canPlay) return <>Rien dans votre main contre {setName(v.toBeat.rank, v.toBeat.size)}.</>;
      if (v.toBeat.exact) return <>Même valeur : suivez avec <strong>{setName(v.toBeat.rank, v.toBeat.size)}</strong> ou sautez votre tour.</>;
      return <>À battre : <strong>{setName(v.toBeat.rank, v.toBeat.size)}</strong></>;
    }
    if (meP.passed) return 'Vous avez passé, jusqu’au prochain pli.';
    return <><strong>{nameOf(v.turn)}</strong> réfléchit…{v.toBeat && <> À battre : {setName(v.toBeat.rank, v.toBeat.size)}</>}</>;
  };

  // My new cards stay marked until the first trick is over.
  const fresh = useMemo(() => {
    const x = v.trickNumber <= 1 ? v.exchange.find((e) => e.from === me || e.to === me) : null;
    return new Set((x?.from === me ? x?.received : x?.given) ?? []);
  }, [v.exchange, v.trickNumber, me]);

  const callout = myTurn ? (leading ? 'À vous d’entamer' : 'À vous')
    : giving ? 'À vous de rendre'
      : marks[me]?.tone === 'bad' ? 'Vous êtes sauté'
        : v.phase === 'sweep' && holder === me ? (four ? 'Carré fermé !' : 'Pli remporté') : null;
  const sizes = myTurn && leading && legal && counts[legal.rank] > 1 ? Array.from({ length: counts[legal.rank] }, (_, i) => i + 1) : null;

  return (
    <div className="pi-room">
      <header className="pi-bar">
        <IconButton icon="settings" label="Réglages" onClick={() => setSheet('menu')} className="pi-icon" />
        <div className="pi-bar__title">
          <span className="pi-bar__name">PresidIO</span>
          <span className="pi-bar__chip">Manche {v.round} sur {v.rounds}</span>
        </div>
        <div className="pi-bar__side">
          {isHost && !readOnly && room.status === 'playing' && (
            <IconButton icon={hostPaused ? 'play' : 'pause'} label={hostPaused ? 'Reprendre la partie' : 'Mettre en pause'} onClick={togglePause} className="pi-icon" />
          )}
          <IconButton icon="book" label="Règles" onClick={() => setSheet('rules')} className="pi-icon" />
        </div>
      </header>

      <div className="pi-stage">
        <Scene
          order={order}
          players={byId}
          trick={v.trick}
          trickNumber={v.trickNumber}
          round={v.round}
          dealing={v.phase === 'deal'}
          dealStart={deal.current.start}
          sweepAt={sweep.current.at}
          discarded={v.played.length - v.trick.reduce((s, t) => s + t.cards.length, 0)}
          ghost={myTurn && chosen.length ? chosen : null}
          gifts={gifts}
          turn={active && v.phase === 'play' ? v.turn : null}
          meSeated={mySeat >= 0}
          roleDelay={roleDelay}
          four={four}
          decree={decree}
        />
        <div className={`pi-labels${n > 5 ? ' is-tight' : ''}${decree ? ' is-hushed' : ''}`} style={{ '--hush': `${DECREE.leave + 300}ms` }}>
          {players.filter((p) => !(p.id === me && mySeat >= 0)).map((p) => {
            const isTurn = active && v.phase === 'play' && v.turn === p.id;
            const choosing = v.phase === 'exchange' && v.exchange.some((x) => x.from === p.id && !x.done);
            const place = placeOf(p.id);
            const mark = result ? null : marks[p.id];
            return (
              <div key={p.id} className="pi-anchor" data-seat={p.id}>
                <div className={`pi-seat${isTurn || choosing ? ' is-turn' : ''}${p.passed && !result ? ' is-passed' : ''}${!p.connected ? ' is-away' : ''}`}>
                  {mark && <div className={`pi-mark${mark.tone ? ` is-${mark.tone}` : ''}`} key={mark.text}>{mark.text}</div>}
                  <div className="pi-seat__card">
                    <span className="pi-seat__name"><Seal role={p.role} size={18} delay={roleDelay(p.id)} /><span>{p.nickname}</span></span>
                    <span className="pi-seat__meta">
                      {result ? `${p.total} pt${p.total > 1 ? 's' : ''}${p.ready && !p.isBot ? ' · prêt' : ''}`
                        : place ?? (choosing ? 'choisit…' : plural(p.count, 'carte'))}
                    </span>
                    {isTurn && clock && <TurnBar key={clock.key} turn={clock} />}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <AnimatePresence>
          {callout && !result && (
            <motion.div key={callout} className="pi-callout" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
              <span>{callout}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <section className={`pi-panel${myTurn || giving ? ' is-mine' : ''}`} aria-label="Votre main et vos commandes">
        {(myTurn || (giving && turn?.playerId === me)) && clock && <TurnBar key={clock.key} turn={clock} />}
        {result ? (
          <Ceremony
            result={result}
            players={byId}
            me={me}
            nameOf={nameOf}
            finished={v.status === 'finished'}
            last={v.round >= v.rounds}
            winnerId={v.winnerId}
            waiting={players.filter((p) => !p.ready).map((p) => p.nickname)}
            canReady={playing && v.phase === 'reveal' && !!meP && !meP.ready}
            onReady={() => { sound('palPick'); send({ type: 'ready' }); }}
            onNext={local?.onFinished ?? onExitBoard}
            busy={busy}
            delay={titleDelay}
          />
        ) : (
          <>
            <div className="pi-info">
              {meP?.role && <span className="pi-info__role"><Seal role={meP.role} size={24} /> {TITLES[meP.role].name}</span>}
              <p className="pi-info__msg" aria-live="polite">{message()}</p>
            </div>
            {meP && (
              <Hand
                cards={v.hand}
                selected={new Set(chosen)}
                playable={myTurn ? ranks : null}
                fresh={fresh}
                dealKey={`${v.round}`}
                disabled={!canPick}
                onPick={pick}
              />
            )}
            {meP && (
              <div className={`pi-actions${giving ? ' is-single' : ''}`}>
                {giving ? (
                  <button type="button" className="pi-btn pi-btn--play" disabled={chosen.length !== myGift.count || busy} onClick={doPlay}>
                    {chosen.length === myGift.count ? `Rendre ${listName(chosen.map(rankOf))}` : `Rendre ${chosen.length} sur ${myGift.count}`}
                  </button>
                ) : (
                  <>
                    {sizes ? (
                      <div className="pi-sizes" role="radiogroup" aria-label="Nombre de cartes">
                        {sizes.map((s) => (
                          <button key={s} type="button" role="radio" aria-checked={s === legal.size} className={`pi-size${s === legal.size ? ' is-on' : ''}`} onClick={() => { sound('palPick'); setChoice({ rank: legal.rank, size: s }); }}>×{s}</button>
                        ))}
                      </div>
                    ) : (
                      <button type="button" className={`pi-btn pi-btn--pass${myTurn && !leading && !v.canPlay ? ' is-only' : ''}`} disabled={!v.canPass || !active || busy} onClick={doPass}>{myTurn && v.toBeat?.exact ? 'Sauter' : 'Passer'}</button>
                    )}
                    <button type="button" className="pi-btn pi-btn--play" disabled={!myTurn || !legal || busy} onClick={doPlay}>
                      {legal ? `Poser ${setName(legal.rank, legal.size)}` : 'Poser'}
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </section>

      <AnimatePresence>
        {hostPaused && room.status === 'playing' && (
          <motion.div key="pause" className="pi-paused" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="status">
            <div className="pi-paused__card">
              <strong>Séance suspendue</strong>
              <span>{isHost ? 'Les chronos et les robots sont arrêtés.' : `${nameOf(room.hostId)} a mis la partie en pause.`}</span>
              {isHost && <button type="button" className="pi-btn pi-btn--play" onClick={togglePause} autoFocus>Reprendre</button>}
              <button type="button" className="paused-leave" onClick={() => setSheet('leave')}><Icon name="logout" size={16} strokeWidth={2.2} /> Quitter la partie</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <SettingsSheet open={sheet === 'menu'} onClose={() => setSheet(null)}>
        <div className="settings__group">
          <span className="eyebrow">Partie · salon {room.id}</span>
          <Button variant="secondary" icon="book" onClick={() => setSheet('rules')}>Règles de PresidIO</Button>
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

/**
 * The end of a round, as a flight of steps from the Président down to the Trou (rows on a
 * phone). Each step rises as its player's new seat drops in; `delay(position)` in ms.
 */
function Ceremony({ result, players, me, nameOf, finished, last, winnerId, waiting, canReady, onReady, onNext, busy, delay }) {
  const n = result.order.length;
  const best = Math.max(...result.order.map((id) => players[id].total));
  const leaders = result.order.filter((id) => players[id].total === best);
  return (
    <div className="pi-ceremony">
      <ol className={`pi-steps ${result.order.length > 6 ? 'is-long' : ''}`} style={{ '--n': n }}>
        {result.order.map((id, i) => (
          <li
            key={id}
            className={`pi-step pi-step--${result.roles[id]}${id === me ? ' is-me' : ''}`}
            style={{ '--up': (n - 1 - i) / (n - 1), '--wax': TITLES[result.roles[id]].wax, animationDelay: `${delay(i)}ms` }}
          >
            <Seal role={result.roles[id]} size={30} delay={delay(i) + 160} />
            <span className="pi-step__who">
              <strong>{nameOf(id)}</strong>
              <small>{result.faults.includes(id) ? 'Fini sur un 2' : TITLES[result.roles[id]].name}</small>
            </span>
            <span className="pi-step__base">
              <span className="pi-step__gain">+{result.points[id]}</span>
              <span className={`pi-step__total${best > 0 && players[id].total === best ? ' is-best' : ''}`}>{plural(players[id].total, 'pt')}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="pi-ceremony__act">
        <p className={finished ? 'pi-ceremony__win' : 'pi-ceremony__lead'} style={{ animationDelay: `${delay(0) + 250}ms` }}>
          {finished
            ? (winnerId === me ? 'Vous remportez la partie !' : `${nameOf(winnerId)} remporte la partie !`)
            : <>En tête : <strong>{leaders.map(nameOf).join(', ')}</strong></>}
        </p>
        {finished
          ? onNext && <button type="button" className="pi-btn pi-btn--play" onClick={onNext}>Voir les résultats</button>
          : canReady
            ? <button type="button" className="pi-btn pi-btn--play" onClick={onReady} disabled={busy}>{last ? 'Classement final' : 'Manche suivante'}</button>
            : <p className="pi-ceremony__wait">{waiting.length ? `En attente de ${waiting.join(', ')}…` : 'La suite arrive…'}</p>}
      </div>
    </div>
  );
}
