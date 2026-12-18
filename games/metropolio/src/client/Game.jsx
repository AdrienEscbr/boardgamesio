import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { useApp, serverNow } from '@bgio/ui/lib/store.js';
import { act as sendAction, call } from '@bgio/ui/lib/socket.js';
import { errorMessage } from '@bgio/ui/lib/i18n.js';
import { haptic, sound } from '@bgio/ui/lib/feedback.js';
import { useMediaQuery } from '@bgio/ui/lib/useMediaQuery.js';
import { Button, IconButton } from '@bgio/ui/components/ui.jsx';
import Icon from '@bgio/ui/components/Icon.jsx';
import { toast, useToastPlacement } from '@bgio/ui/components/Toaster.jsx';
import SettingsSheet from '@bgio/ui/components/SettingsSheet.jsx';
import LeaveSheet from '@bgio/ui/components/LeaveSheet.jsx';
import { BOARD_SIZE, GO, GO_TO_JAIL, GROUPS, GROUP_SPACES, JAIL_FINE, MAX_JAIL_TRIES, SPACES, cardById } from '../engine/board.js';
import { ownsGroup, raisable, rentOf } from '../engine/rules.js';
import { parseLimit } from '../engine/game.js';
import Board, { DICE_S, HandDice, STEP_S } from './Board.jsx';
import Deed, { DeedHead, actionsFor } from './Deed.jsx';
import { STEP_NAMES, TRADE_STEPS, TradeComposer, TradeOffer, emptySide, offerGain, tradeLands, tradeReady } from './Trade.jsx';
import { Odometer, PlayerCard, Wallet } from './Wallet.jsx';
import RulesSheet from './RulesSheet.jsx';
import { DeckArt, PawnBadge, SpaceArt } from './art.jsx';
import { DECK_NAMES, GROUP_COLORS, colorOf, pawnOf } from './theme.js';
import { money, plural, signed } from './i18n.js';
import { useFontReady } from './fonts.js';
import './metropolio.css';

/** Who must decide now, read from a view. */
export function actorOfView(v) {
  if (v.status !== 'playing') return null;
  if (['roll', 'buy', 'end'].includes(v.phase)) return v.turn;
  if (v.phase === 'auction') return v.auction.at;
  if (v.phase === 'trade') return v.trade.to;
  if (v.phase === 'debt') return v.debts[0]?.debtor ?? null;
  return null;
}

/** Time left, as a draining bar (CSS animation, no re-render). */
function TurnBar({ turn }) {
  const [elapsed] = useState(() => (turn?.endsAt ? Math.max(0, turn.durationMs - Math.max(0, turn.endsAt - serverNow())) : 0));
  if (!turn?.endsAt || !turn.durationMs) return null;
  return (
    <span className="mt-timer" aria-hidden>
      <span style={{ animationDuration: `${turn.durationMs}ms`, animationDelay: `-${elapsed}ms` }} />
    </span>
  );
}

/** How an event moves credits: `{ playerId: delta }`. */
function cashDeltas(e, v) {
  switch (e.type) {
    case 'pay': {
      const out = { [e.playerId]: -e.amount };
      if (e.to === 'each') {
        const others = v.players.filter((o) => o.id !== e.playerId && !o.bankrupt);
        for (const o of others) out[o.id] = e.amount / Math.max(1, others.length);
      } else if (e.to) out[e.to] = e.amount;
      return out;
    }
    case 'buy': case 'sold': return { [e.playerId]: -e.price };
    case 'pot': return { [e.playerId]: e.amount };
    default: return {};
  }
}
// Events shown at once, even while a pawn walks.
const AT_ONCE = new Set(['turn', 'roll', 'move', 'propose', 'refused', 'traded', 'undo', 'bid', 'drop', 'build', 'sell', 'mortgage', 'unmortgage']);

/** The odds of throwing `d` with two dice. */
const oddsOf = (d) => (6 - Math.abs(d - 7)) / 36;
/** The districts each player holds whole: 'id:group'. */
const wholeDistricts = (v) => new Set(v.players.flatMap((p) => GROUPS.map((g) => (ownsGroup(v, p.id, g.id) ? `${p.id}:${g.id}` : null)).filter(Boolean)));

/**
 * The city. `local` (design review page) replaces the server:
 * `{ me, act(action), togglePause?, onFinished? }`.
 */
export default function Game(props) {
  return useFontReady() ? <Metropolis {...props} /> : <div className="mt-room" />;
}

function Metropolis({ room, readOnly = false, onExitBoard, local }) {
  const navigate = useNavigate();
  const sessionId = useApp((s) => s.session?.playerId);
  const me = local?.me ?? sessionId;
  const v = room.game;
  const turn = room.turn;
  const newest = v.log.at(-1)?.id ?? 0;
  // What happens on arrival waits for the pawn: the salary when it passes the Spatioport, a rent
  // when it lands. Until then the credits shown stay as they were (`held`).
  const plan = useRef(new Map()); // event key -> { at, deltas }
  const planned = useRef(newest);
  const walkEnd = useRef(0);
  const [, bump] = useState(0);
  if (newest > planned.current) {
    const now = performance.now();
    for (const e of v.log) {
      if (e.id <= planned.current) continue;
      if (e.type === 'move') {
        const start = e.dice ? DICE_S * 1000 : 0;
        walkEnd.current = now + start + e.steps * STEP_S * 1000 + 120;
        if (e.salary) {
          const toGo = ((BOARD_SIZE - e.from) % BOARD_SIZE) || BOARD_SIZE;
          plan.current.set(`${e.id}s`, { at: now + start + toGo * STEP_S * 1000, deltas: { [e.playerId]: 200 } });
        }
        continue;
      }
      if (AT_ONCE.has(e.type) || walkEnd.current <= now) continue;
      plan.current.set(e.id, { at: walkEnd.current, deltas: cashDeltas(e, v) });
    }
    planned.current = newest;
  }
  const heldOf = (id) => { let sum = 0; for (const x of plan.current.values()) sum += x.deltas[id] ?? 0; return sum; };
  // The view as shown: the credits not yet earned on the board held back.
  const vShown = plan.current.size ? { ...v, players: v.players.map((p) => ({ ...p, cash: p.cash - heldOf(p.id) })) } : v;
  const isHost = room.hostId === me;
  // A computer: the camera only moves when the player asks (a space opened).
  const desk = useMediaQuery('(hover: hover) and (pointer: fine) and (min-width: 900px)');
  // A big screen: the players in a column on the left (see the CSS).
  const column = useMediaQuery('(min-width: 1100px)');
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState(null); // 'manage' | 'trade'
  const [deed, setDeed] = useState(null); // { index }: the deed opened beside its space
  const [journal, setJournal] = useState(false);
  const [draft, setDraft] = useState(null);
  const [peek, setPeek] = useState(null); // an opponent whose holdings are shown
  useToastPlacement('top');

  const players = v.players.map((p) => {
    const rp = room.players.find((x) => x.id === p.id);
    return {
      ...p,
      cash: p.cash - heldOf(p.id),
      nickname: rp?.nickname ?? p.nickname ?? '—',
      connected: rp?.connected ?? true,
      color: colorOf(p.seat),
      pawn: pawnOf(p.seat),
      isTurn: v.status === 'playing' && v.turn === p.id,
    };
  });
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const meP = byId[me];
  const nameOf = (id) => (id === me ? 'Vous' : byId[id]?.nickname ?? 'la banque');
  const hostPaused = !!turn?.pausedByHost;
  const playing = !readOnly && room.status === 'playing' && v.status === 'playing';
  const active = playing && !hostPaused;
  const actor = actorOfView(v);
  const mine = active && actor === me;
  // (No bar while an offer waits for an answer: it is not hurried.)
  // A trade being answered or put together has no visible clock (only a long limit).
  const clock = turn?.endsAt && turn.durationMs >= 2500 && v.phase !== 'trade' && !v.drafting ? turn : null;
  const others = players.filter((p) => p.id !== me && !p.bankrupt);

  const send = async (action) => {
    if (busy) return false;
    setBusy(true);
    try {
      await (local ? local.act(action) : sendAction(room.id, action));
      return true;
    } catch (e) {
      sound('metError');
      haptic('error');
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const togglePause = async () => {
    if (local) { local.togglePause?.(); return; }
    try {
      await call(hostPaused ? 'room:resume' : 'room:pause', { roomId: room.id });
    } catch (e) {
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
    }
  };

  // Leaving my decision closes what belonged to it.
  const canManage = mine && ['roll', 'buy', 'end', 'debt'].includes(v.phase);
  const canTrade = mine && ['roll', 'end', 'debt'].includes(v.phase);
  useEffect(() => {
    if (!canManage && mode === 'manage') setMode(null);
    if (!canTrade && mode === 'trade' && !draft?.counter) { setMode(null); setDraft(null); }
    if (v.phase === 'debt' && mine && mode !== 'trade') setMode('manage');
  }, [canManage, canTrade, v.phase, mine]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- what just happened: sounds, coins flying, labels on the board, announcements --------
  const lastEvent = useRef(v.log.at(-1)?.id ?? 0);
  const whole = useRef(wholeDistricts(v));
  const [flights, setFlights] = useState([]);
  const [queue, setQueue] = useState([]); // announcements, one at a time
  const [pins, setPins] = useState([]); // short-lived labels on spaces
  const [glow, setGlow] = useState(null); // spaces that celebrate
  const [banner, setBanner] = useState(null); // « À vous ! »
  const [party, setParty] = useState(null); // a district completed by me
  const announce = (text, tone = 'info', id = performance.now()) => setQueue((q) => [...q.slice(-3), { id, text, tone }]);
  const pin = (index, node, ms = 1900) => {
    const id = `${index}-${performance.now()}-${Math.random()}`;
    setPins((x) => [...x, { id, index, node }]);
    setTimeout(() => setPins((x) => x.filter((p) => p.id !== id)), ms);
  };
  const popLabel = (text, tone, big = false) => (
    <motion.span className={`mt-pop is-${tone}${big ? ' is-big' : ''}`} initial={{ opacity: 0, y: 10, scale: 0.5 }} animate={{ opacity: 1, y: -26, scale: 1 }} exit={{ opacity: 0, y: -52, scale: 0.9, transition: { duration: 0.4 } }} transition={{ type: 'spring', bounce: 0.5, duration: 0.55 }}>
      {text}
    </motion.span>
  );
  useEffect(() => {
    const events = v.log.filter((e) => e.id > lastEvent.current);
    lastEvent.current = newest;
    if (!events.length) return;
    const groups = new Map(); // delay (ms) -> events
    const add = (ms, e) => { const k = Math.max(0, Math.round(ms)); groups.set(k, [...(groups.get(k) ?? []), e]); };
    for (const e of events) {
      const salary = e.type === 'move' && e.salary && plan.current.get(`${e.id}s`);
      if (salary) add(salary.at - performance.now(), { ...e, type: 'salary', key: `${e.id}s` });
      const p = plan.current.get(e.id);
      add(p ? p.at - performance.now() : 0, { ...e, key: e.id });
    }
    const last = Math.max(...groups.keys());
    for (const [ms, list] of groups) {
      const run = () => {
        play(list, ms === last);
        let changed = false;
        for (const e of list) changed = plan.current.delete(e.key) || changed;
        if (changed) bump((x) => x + 1);
      };
      if (ms) setTimeout(run, ms); else run();
    }
    // (Not cleared when a newer state comes: what waits for the pawn still plays.)
  }, [newest]); // eslint-disable-line react-hooks/exhaustive-deps

  function play(events, closing) {
    const flying = [];
    for (const e of events) {
      const mineE = e.playerId === me;
      const who = nameOf(e.playerId);
      switch (e.type) {
        case 'turn':
          if (mineE && playing) { setBanner({ id: e.id }); sound('metWhoosh'); sound('metTurn'); haptic('turn'); }
          break;
        case 'salary':
          pin(GO, popLabel('+200 Ȼ', 'good', mineE), 2200);
          flying.push({ from: null, to: e.playerId, amount: 200 });
          if (mineE) sound('metCoin');
          break;
        case 'rent':
          if (e.to === me) { pin(e.index, popLabel(signed(e.amount), 'good', true), 2400); sound('metRegister'); haptic('success'); announce(`${who} vous paie ${money(e.amount)} de loyer`, 'good', e.id); }
          else if (mineE) { pin(e.index, popLabel(signed(-e.amount), 'bad', true), 2400); haptic('error'); announce(`Loyer : ${money(e.amount)} à ${nameOf(e.to)}`, 'bad', e.id); }
          else pin(e.index, popLabel(`Loyer ${money(e.amount)}`, 'info'));
          break;
        case 'tax':
          pin(e.index, popLabel(signed(-e.amount), 'bad', mineE));
          if (mineE) sound('metPay');
          break;
        case 'buy':
        case 'sold':
          sound(e.type === 'buy' ? 'metBuy' : 'metSold');
          pin(e.index, popLabel(mineE ? 'À vous !' : `À ${who}`, 'own'), 2000);
          flying.push({ from: e.playerId, to: null, amount: e.price });
          if (mineE) haptic('success');
          if (e.type === 'sold') announce(`Adjugé à ${who} : ${money(e.price)} !`, 'good', e.id);
          else if (!mineE) announce(`${who} achète ${SPACES[e.index].name}`, 'info', e.id);
          break;
        case 'unsold': announce('Pas d’acheteur : le terrain reste à la banque', 'dim', e.id); break;
        case 'auction': announce(`Enchères : ${SPACES[e.index].name}`, 'gold', e.id); break;
        case 'bid': sound('metBid'); break;
        case 'drop': if (e.auto && mineE && playing) { sound('metWhoosh'); announce('Enchère trop haute pour vous : vous vous retirez', 'dim', e.id); } break;
        case 'undo': sound('metWhoosh'); if (e.index != null) pin(e.index, popLabel('Annulé', 'info', mineE), 1600); break;
        case 'build': {
          sound('metBuild');
          const space = SPACES[e.index];
          pin(e.index, popLabel(`Loyer ${money(space.rents[e.houses])}`, 'gold', mineE), 2200);
          if (!mineE) announce(`${who} construit sur ${space.name}`, 'bad', e.id);
          break;
        }
        case 'sell': sound('metSell'); break;
        case 'mortgage': case 'unmortgage': sound('metCoin'); break;
        case 'card': sound('metCard'); break;
        case 'jail': sound('metJail'); if (mineE) haptic('error'); announce(`${who} ${mineE ? 'êtes congelé' : 'est congelé'} !`, 'ice', e.id); break;
        case 'speeding': announce('Trois doubles : excès de vitesse !', 'bad', e.id); break;
        case 'free': sound('metFree'); if (e.how === 'double') announce(`${who} ${mineE ? 'sortez' : 'sort'} de la Cryo-cellule !`, 'good', e.id); break;
        case 'pay':
          if (e.to === me) sound('metCoin'); else if (mineE) sound('metPay');
          if (e.to === 'each') for (const o of players) { if (o.id !== e.playerId && !o.bankrupt) flying.push({ from: e.playerId, to: o.id, amount: e.amount / Math.max(1, others.length) }); }
          else flying.push({ from: e.playerId, to: e.to, amount: e.amount });
          break;
        case 'pot': sound('metRegister'); announce(`${who} ramasse la cagnotte : ${money(e.amount)} !`, 'good', e.id); break;
        case 'traded': sound('metBuy'); announce(`Marché conclu entre ${who} et ${nameOf(e.to)}`, 'good', e.id); break;
        case 'refused': if (e.to === me) announce(`${who} refuse votre offre`, 'dim', e.id); break;
        case 'propose': if (e.to === me) { sound('metCard'); haptic('medium'); } break;
        case 'bankrupt': sound('metBankrupt'); sound('metShatter'); announce(`${who} ${mineE ? 'êtes ruiné' : 'est ruiné'}`, 'bad', e.id); break;
        case 'over': sound(e.winnerId === me ? 'metWin' : 'metBankrupt'); break;
        default:
      }
    }
    // A district just completed: the whole of it shines.
    const now = closing ? wholeDistricts(v) : whole.current;
    for (const k of now) {
      if (whole.current.has(k)) continue;
      const [id, g] = k.split(':');
      setGlow({ id: k, spaces: new Set(GROUP_SPACES[g]), color: GROUP_COLORS[g] });
      if (id === me) { setParty({ id: k, group: Number(g) }); sound('metDistrict'); haptic('celebrate'); }
      else announce(`${nameOf(id)} tient tout le ${GROUPS[g].name} : prudence !`, 'bad', `${k}-${newest}`);
    }
    whole.current = now;
    if (!flying.length) return;
    const t0 = performance.now();
    const add = flying.flatMap((f, k) => {
      const n = Math.max(2, Math.min(9, Math.round(f.amount / 45)));
      return Array.from({ length: n }, (_, c) => ({ ...f, id: `${t0}-${k}-${c}`, start: t0 + k * 120 + c * 55, spread: (c - (n - 1) / 2) * 7 }));
    });
    setFlights((x) => [...x, ...add]);
    setTimeout(() => setFlights((x) => x.filter((f) => !add.includes(f))), 1600 + add.length * 60);
  }
  useEffect(() => {
    if (!queue.length) return undefined;
    const t = setTimeout(() => setQueue((q) => q.slice(1)), queue.length > 2 ? 1300 : 2100);
    return () => clearTimeout(t);
  }, [queue]);
  useEffect(() => { if (!glow) return undefined; const t = setTimeout(() => setGlow(null), 3200); return () => clearTimeout(t); }, [glow]);
  useEffect(() => { if (!party) return undefined; const t = setTimeout(() => setParty(null), 2800); return () => clearTimeout(t); }, [party]);
  useEffect(() => { if (!banner) return undefined; const t = setTimeout(() => setBanner(null), 1500); return () => clearTimeout(t); }, [banner]);

  // ---- the board: where the camera looks, what lights up -------------------------------------------
  const walkEvent = [...v.log].reverse().find((e) => e.type === 'move');
  const walk = walkEvent && { ...walkEvent, id: walkEvent.id };
  const lastRoll = [...v.log].reverse().find((e) => e.type === 'roll');
  // On a phone the camera follows the action (the walk once the dice rest); on a computer it
  // stays where the player put it. Everywhere, opening a space brings the camera to it.
  const autoIndex = desk ? null
    : v.phase === 'moving' ? v.move?.to
      : v.phase === 'buy' ? v.offer
        : v.phase === 'auction' ? v.auction.index
          : v.phase === 'card' ? byId[v.turn]?.pos
            : null;
  const shotIndex = deed ? deed.index : autoIndex;
  const shot = useMemo(() => ({
    index: shotIndex ?? null,
    deed: !!deed,
    delay: !deed && v.phase === 'moving' && v.move?.dice ? DICE_S * 1000 : 0,
    key: deed ? `deed-${deed.index}` : autoIndex == null ? `wide-${v.turn}-${v.phase === 'roll' ? 'roll' : 'after'}-${v.round}` : `${v.phase}-${autoIndex}-${walk?.id ?? 0}`,
  }), [shotIndex, v.turn, v.phase, v.round, walk?.id, deed?.index, desk]); // eslint-disable-line react-hooks/exhaustive-deps

  const manage = mode === 'manage' ? { allowBuild: v.phase !== 'debt', allowMortgage: true } : null;
  const hot = useMemo(() => {
    if (mode === 'manage') {
      return new Set(Object.keys(v.props).map(Number).filter((i) => actionsFor(v, me, i, manage).some((a) => !a.why)));
    }
    // Composing an offer: only the lands of the side of the step light up.
    if (mode === 'trade' && draft) {
      if (draft.step === 'get' && draft.to) return new Set(tradeLands(v, draft.to));
      if (draft.step === 'give') return new Set(tradeLands(v, me));
      if (draft.step === 'who') return new Set(others.flatMap((o) => tradeLands(v, o.id)));
      return new Set();
    }
    return null;
  }, [mode, draft, v.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  // The lands of a trade being composed, or of the offer I am answering, lit on the board.
  const offerLands = v.phase === 'trade' && v.trade?.give ? [...v.trade.give.lands, ...v.trade.get.lands] : null;
  const picked = mode === 'trade' && draft ? new Set([...draft.give.lands, ...draft.get.lands]) : null;
  // What I would receive (green) and give (red): the offer I answer, or the one I compose.
  const stakes = useMemo(() => {
    const out = new Map();
    if (mode === 'trade' && draft) {
      for (const i of draft.give.lands) out.set(i, 'give');
      for (const i of draft.get.lands) out.set(i, 'get');
    } else if (offerLands && v.trade.to === me) {
      for (const i of v.trade.give.lands) out.set(i, 'get');
      for (const i of v.trade.get.lands) out.set(i, 'give');
    } else if (offerLands) {
      for (const i of offerLands) out.set(i, 'give');
    }
    return out.size ? out : null;
  }, [mode, draft, v.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  const stakePins = stakes && !(mode === 'trade') && v.trade?.to === me ? [...stakes.entries()].map(([i, tone], k) => ({
    id: `stake-${i}-${tone}`,
    index: i,
    node: <motion.span className={`mt-stakepin is-${tone}`} initial={{ opacity: 0, y: 10, scale: 0.5 }} animate={{ opacity: 1, y: -18, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ type: 'spring', bounce: 0.5, delay: 0.2 + k * 0.08 }}>{tone === 'get' ? 'Vous recevez' : 'Vous donnez'}</motion.span>,
  })) : [];
  const ghost = deed && manage && actionsFor(v, me, deed.index, manage).some((a) => a.type === 'build' && !a.why) ? deed.index : null;

  // Before I throw: where the dice may take me, and what it would cost.
  const reach = useMemo(() => {
    if (!(mine && v.phase === 'roll' && !meP?.jailed && !mode)) return null;
    const out = new Map();
    for (let d = 2; d <= 12; d++) {
      const i = (meP.pos + d) % BOARD_SIZE;
      const space = SPACES[i];
      const prop = v.props[i];
      let rent = 0;
      if (prop?.owner && prop.owner !== me && !prop.mortgaged) rent = rentOf(v, i, { dice: d });
      if (space.kind === 'tax') rent = space.amount;
      out.set(i, { odds: oddsOf(d), rent, jail: i === GO_TO_JAIL });
    }
    return out;
  }, [mine, v.phase, v.seq, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const dangerPins = reach ? [...reach.entries()].filter(([, r]) => r.rent || r.jail).map(([i, r], k) => ({
    id: `danger-${i}`,
    index: i,
    node: (
      <motion.span className={`mt-danger${r.rent >= 300 ? ' is-high' : ''}`} style={{ '--odds': r.odds }} initial={{ opacity: 0, y: 12, scale: 0.4 }} animate={{ opacity: 1, y: 0, scale: 0.8 + r.odds * 2.4 }} exit={{ opacity: 0, scale: 0.4, transition: { duration: 0.2 } }} transition={{ type: 'spring', bounce: 0.45, duration: 0.5, delay: 0.25 + k * 0.05 }}>
        {r.jail ? '❄' : `−${money(r.rent)}`}<small>{Math.round(r.odds * 100)} %</small>
      </motion.span>
    ),
  })) : [];

  const onCell = (index) => {
    setPeek(null);
    if (mode === 'trade' && draft) {
      const owner = v.props[index]?.owner;
      const side = draft.step === 'give' && owner === me ? 'give' : draft.step === 'get' && owner && owner === draft.to ? 'get' : null;
      if (side && hot?.has(index)) {
        sound('metPick');
        haptic('light');
        setDraft((d) => {
          const lands = d[side].lands.includes(index) ? d[side].lands.filter((x) => x !== index) : [...d[side].lands, index];
          return { ...d, [side]: { ...d[side], lands } };
        });
        return;
      }
      // Tapping someone else's land picks them as the partner, with that land asked for.
      if (draft.step === 'who' && owner && owner !== me && tradeLands(v, owner).includes(index)) {
        sound('metPick');
        setDraft((d) => ({ ...d, to: owner, get: { ...emptySide(), lands: [index] }, step: 'get' }));
        return;
      }
    }
    sound('metPick');
    setJournal(false);
    setDeed((d) => (d?.index === index ? null : { index }));
  };
  const openDeed = (i) => { sound('metPick'); setPeek(null); setJournal(false); setDeed({ index: i }); };
  const doAct = async (action) => {
    haptic('light');
    await send(action);
  };
  const roll = () => { haptic('medium'); send({ type: 'roll' }); };

  const startTrade = (counter) => {
    setDeed(null);
    if (counter) {
      const t = v.trade;
      setDraft({ to: t.from, give: { ...t.get }, get: { ...t.give }, counter: true, step: 'get' });
    } else {
      const only = others.length === 1 ? others[0].id : null;
      setDraft({ to: only, give: emptySide(), get: emptySide(), counter: false, step: only ? 'get' : 'who' });
    }
    setMode('trade');
  };
  const sendTrade = async () => {
    const action = draft.counter
      ? { type: 'counter', give: draft.give, get: draft.get }
      : { type: 'propose', to: draft.to, give: draft.give, get: draft.get };
    if (await send(action)) { setMode(null); setDraft(null); }
  };

  /** The magnifier on a space (a mouse over the board). */
  const loupe = (i) => {
    const space = SPACES[i];
    const prop = v.props[i];
    const near = reach?.get(i);
    return (
      <>
        <DeedHead index={i} />
        <div className="mt-loupe__body">
          {prop ? (
            prop.owner
              ? <span>{prop.owner === me ? 'À vous' : `À ${nameOf(prop.owner)}`}{prop.mortgaged ? ' · hypothéqué' : ` · loyer ${space.kind === 'utility' ? `${rentOf(v, i, { dice: 1 })} × les dés` : money(rentOf(v, i))}`}</span>
              : <span>Libre · {money(space.price)}</span>
          ) : <span>{space.kind === 'tax' ? `Taxe de ${money(space.amount)}` : space.kind === 'card' ? `Carte ${DECK_NAMES[space.deck]}` : ''}</span>}
          {near && <span className={near.rent ? 'is-bad' : ''}>{Math.round(near.odds * 100)} % de chances d’y tomber{near.rent ? ` : −${money(near.rent)}` : ''}</span>}
        </div>
      </>
    );
  };

  // ---- the panel --------------------------------------------------------------------------------
  // The last build, sale or mortgage of mine can be taken back, until anything else happens.
  const undoable = mine && v.undo?.playerId === me ? v.undo : null;
  const undoText = undoable && (UNDO_WHAT[undoable.type] ?? 'Annuler');
  const undoButton = undoable && (
    <motion.button key={`undo-${v.seq}`} type="button" className="mt-undo" title={undoable && `${undoText} : ${SPACES[undoable.index].name}`} disabled={busy} onClick={(e) => { e.stopPropagation(); doAct({ type: 'undo' }); }} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', bounce: 0.5 }}>
      <span aria-hidden>↶</span> {undoText}
    </motion.button>
  );
  const manageTool = canManage && v.phase !== 'debt' && (
    <button type="button" className={`mt-tool${mode === 'manage' ? ' is-on' : ''}`} onClick={() => { setDeed(null); setMode((m) => (m === 'manage' ? null : 'manage')); }} title="Construire, hypothéquer">
      <span aria-hidden>🏗</span><span className="mt-tool__label">Construire, hypothéquer</span>
    </button>
  );
  const tradeTool = canTrade && others.length > 0 && (
    <button type="button" className="mt-tool" onClick={() => startTrade(false)} title="Échanger"><Icon name="swap" size={16} /><span className="mt-tool__label">Échanger</span></button>
  );
  /** The secondary actions, on one line. `compact`: icons only on a phone. */
  const toolsOf = (compact = false) => (undoButton || manageTool || tradeTool) && (
    <div className={`mt-tools${compact ? ' is-compact' : ''}`}>{undoButton}{manageTool}{tradeTool}</div>
  );
  const tools = toolsOf();

  // What does not fit the panel opens in a drawer over the foot of the board.
  const composing = mode === 'trade' && draft;
  // The table is told when I put an offer together, so my clock stops; and when I drop it.
  // Quietly: it is a signal, not a move (a refusal, e.g. the turn moved on, needs no message).
  const drafting = Boolean(composing && !draft.counter && canTrade);
  useEffect(() => {
    if (!mine || drafting === (v.drafting === me)) return;
    Promise.resolve(local ? local.act({ type: 'draft', on: drafting }) : sendAction(room.id, { type: 'draft', on: drafting })).catch(() => {});
  }, [drafting, v.drafting, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  const offered = v.status === 'playing' && v.phase === 'trade' && v.trade?.to === me && active && !composing;
  const finished = v.status !== 'playing';
  const dockKind = finished ? 'results' : composing ? 'compose' : offered ? `offer-${v.trade.version}` : null;
  const [dockOpen, setDockOpen] = useState(true);
  useEffect(() => { setDockOpen(true); }, [dockKind]);
  // Below the column layout the trade sheet covers the foot of the screen: it folds away (its buttons stay)
  // while a deed is open on the board, and comes back when the deed closes.
  const folded = useRef(false);
  const onSheet = !column && dockKind && !finished;
  useEffect(() => {
    if (!onSheet) { folded.current = false; return; }
    if (deed && dockOpen) { folded.current = true; setDockOpen(false); }
    if (!deed && folded.current) { folded.current = false; setDockOpen(true); }
  }, [deed, onSheet]); // eslint-disable-line react-hooks/exhaustive-deps
  let composeFoot = null;
  if (composing) {
    const partner = byId[draft.to];
    const steps = TRADE_STEPS.filter((x) => !(draft.counter && x === 'who'));
    const k = steps.indexOf(draft.step);
    const go = (d) => { sound('metPick'); setDeed(null); setDraft((x) => ({ ...x, step: steps[k + d] })); };
    composeFoot = (
      <div className="mt-row mt-row--tight">
        <button type="button" className="mt-btn mt-btn--ghost mt-btn--small" onClick={() => { setMode(null); setDraft(null); }}>Annuler</button>
        {k > 0 && <button type="button" className="mt-btn mt-btn--small" onClick={() => go(-1)}>‹ Retour</button>}
        {draft.step !== 'sum'
          ? draft.step !== 'who' && <button type="button" className="mt-btn mt-btn--go mt-btn--small" onClick={() => go(1)}>{STEP_NAMES[steps[k + 1]]} ›</button>
          : <button type="button" className="mt-btn mt-btn--go mt-btn--small mt-btn--pulse" disabled={!tradeReady(draft) || busy} onClick={sendTrade}>{draft.counter ? 'Contre-proposer' : `Proposer à ${partner.nickname}`}</button>}
      </div>
    );
  }
  const offerFoot = offered && (
    <div className="mt-row mt-row--tight">
      <button type="button" className="mt-btn mt-btn--ghost mt-btn--small" disabled={busy} onClick={() => doAct({ type: 'refuse' })}>Refuser</button>
      {v.trade.version < 6 && <button type="button" className="mt-btn mt-btn--small" disabled={busy} onClick={() => startTrade(true)}>Contre-proposer</button>}
      <button type="button" className="mt-btn mt-btn--go mt-btn--small" disabled={busy} onClick={() => doAct({ type: 'accept' })}>Accepter</button>
    </div>
  );
  const gain = offered && offerGain(v.trade);
  const dock = finished ? { title: 'Classement et trophées', big: true, body: <Results v={v} players={players} me={me} nameOf={nameOf} /> }
    : composing ? { title: draft.counter ? 'Votre contre-proposition' : 'Votre offre', body: <TradeComposer v={v} me={me} draft={draft} setDraft={setDraft} others={others} nameOf={nameOf} onOpen={openDeed} />, foot: composeFoot }
      : offered ? {
        title: <>{v.trade.version > 1 ? 'Contre-proposition' : 'Offre'} de {nameOf(v.trade.from)} <span className={`mt-dock__gain ${gain >= 0 ? 'is-good' : 'is-bad'}`}>{gain >= 0 ? `+${money(gain)}` : `−${money(-gain)}`}</span></>,
        body: <TradeOffer v={v} me={me} nameOf={nameOf} onOpen={openDeed} />,
        foot: offerFoot,
      }
        : null;

  function panel() {
    if (finished) {
      const top = v.results?.ranking[0];
      return (
        <>
          <p className="mt-msg mt-msg--big">{top?.id === me ? 'Vous dominez la métropole !' : `${nameOf(top?.id)} domine la métropole`}</p>
          <div className="mt-row">
            <button type="button" className="mt-btn" onClick={() => setDockOpen((o) => !o)}>{dockOpen ? 'Masquer le classement' : 'Voir le classement'}</button>
            {local?.onFinished && <button type="button" className="mt-btn mt-btn--go" onClick={local.onFinished}>Nouvelle partie</button>}
          </div>
        </>
      );
    }
    if (composing || offered) {
      // The trade is in its window, buttons included.
      return (
        <>
          <p className="mt-msg">{composing ? <>Votre offre{byId[draft.to] ? <> à <strong>{byId[draft.to].nickname}</strong></> : ''} se prépare dans la fenêtre d’échange.</> : <><strong>{nameOf(v.trade.from)}</strong> attend votre réponse : prenez votre temps.</>}</p>
          {!dockOpen && <div className="mt-row"><button type="button" className="mt-btn" onClick={() => setDockOpen(true)}>{composing ? 'Rouvrir l’offre' : 'Voir l’offre'}</button></div>}
        </>
      );
    }
    const who = nameOf(actor ?? v.turn);
    const p = byId[v.turn];
    switch (v.phase) {
      case 'roll':
        if (!mine) return <Waiting who={who} what={v.drafting === v.turn ? 'prépare un échange…' : p?.jailed ? 'tente de sortir de la Cryo-cellule…' : 'va lancer les dés…'} player={p} />;
        if (meP.jailed) {
          return (
            <>
              <p className="mt-msg">❄ <strong>Cryo-cellule</strong> · essai {meP.jailTries + 1} sur {MAX_JAIL_TRIES}{meP.jailTries === MAX_JAIL_TRIES - 1 ? ' · sans double, 50 Ȼ' : ''}</p>
              <DiceThrower busy={busy} onRoll={roll} label="Tenter le double" />
              <div className="mt-row mt-row--tight">
                {meP.jailCards.length > 0 && <button type="button" className="mt-btn mt-btn--small" disabled={busy} onClick={() => doAct({ type: 'useJailCard' })}>Code de dégel</button>}
                <button type="button" className="mt-btn mt-btn--small" disabled={busy || meP.cash < JAIL_FINE} onClick={() => doAct({ type: 'payJail' })}>Payer {money(JAIL_FINE)}</button>
                {toolsOf(true)}
              </div>
            </>
          );
        }
        return (
          <>
            {v.again && <motion.p className="mt-msg mt-msg--good" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', bounce: 0.6 }}>Double ! Vous rejouez.</motion.p>}
            <DiceThrower busy={busy} onRoll={roll} label="Lancer les dés" />
            {tools}
          </>
        );
      case 'moving':
        return <Waiting who={nameOf(v.move.playerId)} what={`${v.move.back ? 'recule' : 'avance'} de ${plural(v.move.steps, 'case')}${v.move.salary ? ' et passe par le Spatioport : +200 Ȼ' : ''}…`} player={byId[v.move.playerId]} />;
      case 'card':
        return <Waiting who={nameOf(v.card.playerId)} what={`${v.card.playerId === me ? 'tirez' : 'tire'} une carte ${DECK_NAMES[v.card.deck]}…`} player={byId[v.card.playerId]} />;
      case 'buy': return <BuyPanel v={v} me={me} mine={mine} who={who} busy={busy} doAct={doAct} onOpen={openDeed} onRaise={canManage ? () => { setDeed(null); setMode('manage'); } : null} undo={undoButton} />;
      case 'auction': return <AuctionPanel v={v} me={me} mine={mine} byId={byId} nameOf={nameOf} busy={busy} doAct={doAct} onOpen={openDeed} />;
      case 'trade':
        return <p className="mt-msg">{v.trade.from === me ? <>En attente de la réponse de <strong>{nameOf(v.trade.to)}</strong>…</> : <><strong>{nameOf(v.trade.from)}</strong> négocie avec <strong>{nameOf(v.trade.to)}</strong>…</>}</p>;
      case 'debt': return <DebtPanel v={v} me={me} mine={mine} nameOf={nameOf} busy={busy} doAct={doAct} extra={<>{undoButton}{tradeTool}</>} />;
      case 'end':
        if (!mine) return <Waiting who={who} what={v.drafting === v.turn ? 'prépare un échange…' : 'gère ses affaires…'} player={p} />;
        return (
          <>
            <div className="mt-row"><button type="button" className="mt-btn mt-btn--go mt-btn--wide" disabled={busy} onClick={() => doAct({ type: 'endTurn' })}>Finir mon tour</button></div>
            {tools}
          </>
        );
      default: return null;
    }
  }

  const limit = parseLimit(v.limit);
  const chip = limit.rounds ? `Tour ${v.round} sur ${limit.rounds}` : limit.minutes ? `Tour ${v.round} · ${limit.minutes} min` : `Tour ${v.round}`;
  const peeked = peek && byId[peek];
  const head = queue[0];
  const allPins = [...dangerPins, ...stakePins, ...pins];
  // The journal: what happened since it was last opened.
  const seen = useRef(newest);
  if (journal) seen.current = newest;
  const unseen = journal ? 0 : v.log.filter((e) => e.id > seen.current && describe(e, nameOf)).length;

  return (
    <LayoutGroup>
      <div className={`mt-room${onSheet ? ` has-sheet${dockOpen ? ' is-sheet-open' : ''}` : ''}`} onClick={() => { if (deed) setDeed(null); if (peek) setPeek(null); if (journal) setJournal(false); }}>
        <header className="mt-bar">
          <IconButton icon="settings" label="Réglages" onClick={() => setSheet('menu')} className="mt-icon" />
          <div className="mt-bar__title">
            <span className="mt-bar__name">Metropol<span>IO</span></span>
            <motion.span key={v.round} className="mt-bar__chip" initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>{chip}{v.potOption && v.pot > 0 ? ` · cagnotte ${money(v.pot)}` : ''}</motion.span>
          </div>
          <div className="mt-bar__side">
            {isHost && !readOnly && room.status === 'playing' && (
              <IconButton icon={hostPaused ? 'play' : 'pause'} label={hostPaused ? 'Reprendre la partie' : 'Mettre en pause'} onClick={togglePause} className="mt-icon" />
            )}
            <span className="mt-icon-wrap">
              <IconButton icon="history" label="Journal de la partie" onClick={(e) => { e?.stopPropagation?.(); sound('metPick'); setJournal((x) => !x); }} className="mt-icon" />
              <AnimatePresence>
                {unseen > 0 && <motion.span key="b" className="mt-count" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', bounce: 0.6 }}>{unseen > 9 ? '9+' : unseen}</motion.span>}
              </AnimatePresence>
            </span>
            <IconButton icon="book" label="Règles" onClick={() => setSheet('rules')} className="mt-icon" />
          </div>
        </header>

        <div className="mt-stage">
          <Board
            v={v}
            players={players}
            walk={walk}
            shot={shot}
            focusCell={deed?.index}
            insetTop={column ? 0 : 54}
            insetLeft={column ? (dock && !dock.big && dockOpen ? 372 : 196) : 0}
            me={me}
            hot={hot}
            picked={picked}
            stakes={stakes}
            ghost={ghost}
            glow={glow?.spaces}
            reach={reach}
            pins={allPins}
            loupe={loupe}
            landing={v.phase === 'buy' ? v.offer : null}
            onCell={onCell}
            rollId={lastRoll?.id ?? 0}
            rollerId={lastRoll?.playerId}
            colorOf={colorOf}
            onDiceLanded={(d) => { if (d[0] === d[1]) { sound('metDouble'); haptic('success'); } }}
          />

          {/* On a computer, the players and the drawer stand in a column on the left. */}
          <div className="mt-hud">
          <ul className={`mt-players${players.length > 4 ? ' is-tight' : ''}`}>
            {players.map((p) => (
              <motion.li
                layout
                key={p.id}
                data-chip={p.id}
                className={`mt-player${p.isTurn ? ' is-turn' : ''}${actor === p.id && actor !== v.turn ? ' is-asked' : ''}${p.bankrupt ? ' is-out' : ''}${!p.connected ? ' is-away' : ''}${p.id === me ? ' is-me' : ''}${peek === p.id ? ' is-peek' : ''}`}
                style={{ '--c': p.color }}
                animate={{ scale: p.isTurn ? 1.06 : 1 }}
                transition={{ type: 'spring', bounce: 0.4, duration: 0.4 }}
                onClick={(e) => { e.stopPropagation(); if (p.id !== me) { sound('metPick'); setDeed(null); setPeek((x) => (x === p.id ? null : p.id)); } }}
              >
                <PawnBadge kind={p.pawn} color={p.color} size={column ? 34 : 26} />
                <span className="mt-player__text">
                  <span className="mt-player__name">{p.id === me ? 'Vous' : p.nickname}{p.jailed && <span title="En Cryo-cellule"> ❄</span>}</span>
                  <span className="mt-player__cash">{p.bankrupt ? 'Ruiné' : <Odometer value={p.cash} />}</span>
                </span>
                {actor === p.id && clock && active && <TurnBar key={clock.key} turn={clock} />}
              </motion.li>
            ))}
          </ul>

          <AnimatePresence>
            {dock && !dock.big && <Dock key={dockKind} title={dock.title} foot={dock.foot} open={dockOpen} onToggle={() => setDockOpen((o) => !o)}>{dock.body}</Dock>}
          </AnimatePresence>
          </div>
          <AnimatePresence>
            {dock?.big && <Dock key={dockKind} title={dock.title} big open={dockOpen} onToggle={() => setDockOpen((o) => !o)}>{dock.body}</Dock>}
          </AnimatePresence>

          <AnimatePresence>
            {peeked && (
              <PlayerCard key={peek} v={vShown} player={peeked} name={peeked.nickname} color={peeked.color} pawn={peeked.pawn} onLand={openDeed} onClose={() => setPeek(null)} />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {v.phase === 'card' && v.card && <CardShow key={v.card.id + v.seq} card={v.card} who={nameOf(v.card.playerId)} />}
          </AnimatePresence>

          <AnimatePresence mode="popLayout">
            {head && (
              <motion.div key={head.id} className={`mt-callout is-${head.tone}`} initial={{ opacity: 0, y: -14, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.95, transition: { duration: 0.18 } }} transition={{ type: 'spring', bounce: 0.4, duration: 0.45 }}>
                {head.text}
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {banner && (
              <motion.div key={banner.id} className="mt-banner" style={{ '--c': meP?.color }} initial={{ x: '-110%', skewX: -12 }} animate={{ x: '0%', skewX: 0 }} exit={{ x: '110%', skewX: 12, transition: { duration: 0.35, ease: 'easeIn' } }} transition={{ type: 'spring', bounce: 0.25, duration: 0.55 }}>
                <PawnBadge kind={meP?.pawn} color={meP?.color} size={44} />
                <div><strong>À vous !</strong><span>{chip} · {money(meP?.cash ?? 0)} en poche</span></div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {party && <DistrictParty key={party.id} group={party.group} />}
          </AnimatePresence>

          <AnimatePresence>
            {deed && (
              <Deed key="deed" v={v} me={me} index={deed.index} ownerName={nameOf} manage={mine ? manage : null} busy={busy} onAct={doAct} onClose={() => setDeed(null)}
                odds={reach?.get(deed.index)?.odds}
                undo={undoable?.index === deed.index ? undoButton : null}
                onNav={(d) => { sound('metPick'); haptic('light'); setDeed((x) => ({ index: (x.index + d + BOARD_SIZE) % BOARD_SIZE })); }} />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {mode === 'manage' && !deed && <motion.div key="m" className="mt-hintbar" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>Touchez un de vos terrains en surbrillance</motion.div>}
          </AnimatePresence>

        </div>

        <section className={`mt-panel${mine ? ' is-mine' : ''}`} onClick={(e) => e.stopPropagation()}>
          {meP && !meP.bankrupt && v.status === 'playing' && <Wallet v={vShown} me={me} color={meP.color} pawn={meP.pawn} onLand={openDeed} isTurn={meP.isTurn} />}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${v.phase}-${mine}-${mode}-${v.status}`}
              className="mt-panel__body"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.12 } }}
              transition={{ duration: 0.25, ease: [0.2, 0.8, 0.3, 1] }}
            >
              {panel()}
            </motion.div>
          </AnimatePresence>
        </section>

        <Flights flights={flights} />

        <AnimatePresence>
          {journal && <Journal key="journal" v={v} nameOf={nameOf} onLand={openDeed} onClose={() => setJournal(false)} />}
        </AnimatePresence>

        <AnimatePresence>
          {hostPaused && room.status === 'playing' && (
            <motion.div key="pause" className="mt-paused" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="status">
              <motion.div className="mt-paused__card" initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }}>
                <strong>Ville en pause</strong>
                <span>{isHost ? 'Les chronos et les robots sont arrêtés.' : `${nameOf(room.hostId)} a mis la partie en pause.`}</span>
                {isHost && <button type="button" className="mt-btn mt-btn--go" onClick={togglePause} autoFocus>Reprendre</button>}
                <button type="button" className="paused-leave" onClick={() => setSheet('leave')}><Icon name="logout" size={16} strokeWidth={2.2} /> Quitter la partie</button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <SettingsSheet open={sheet === 'menu'} onClose={() => setSheet(null)}>
          <div className="settings__group">
            <span className="eyebrow">Partie · salon {room.id}</span>
            <Button variant="secondary" icon="book" onClick={() => setSheet('rules')}>Règles de MetropolIO</Button>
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
          Votre place est gardée : vous pourrez revenir depuis l’accueil. En votre absence, vos tours sont joués au plus court.
        </LeaveSheet>
      </div>
    </LayoutGroup>
  );
}

// ---------------------------------------------------------------------------

/** Someone else is deciding: their pawn, breathing, and what they are about. */
function Waiting({ who, what, player }) {
  return (
    <div className="mt-waiting">
      {player && <motion.span animate={{ y: [0, -4, 0] }} transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}><PawnBadge kind={player.pawn} color={player.color} size={30} /></motion.span>}
      <p className="mt-msg"><strong>{who}</strong> {what}</p>
    </div>
  );
}

/** The dice in my hand: a tap throws them, a flick upwards too. */
function DiceThrower({ busy, onRoll, label }) {
  const [held, setHeld] = useState(false);
  const thrown = useRef(false);
  const go = () => { if (thrown.current || busy) return; thrown.current = true; onRoll(); };
  return (
    <div className="mt-thrower">
      <motion.button
        type="button"
        className="mt-btn mt-btn--go mt-btn--roll"
        disabled={busy}
        title="Touchez, ou lancez d’un geste vers le haut"
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.6, bottom: 0.05 }}
        dragSnapToOrigin
        onPointerDown={() => setHeld(true)}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        onDragEnd={(_, info) => { setHeld(false); if (info.offset.y < -40 || info.velocity.y < -450) go(); }}
        onTap={go}
        whileTap={{ scale: 0.96 }}
      >
        <HandDice shake={held} />
        <span>{label}</span>
      </motion.button>
    </div>
  );
}

/** A land in the panel, small: its band, its name, a key figure; a tap opens its whole deed. */
function MiniDeed({ index, line, onOpen, children }) {
  return (
    <motion.button layoutId={`title-${index}`} type="button" className="mt-minideed" onClick={(e) => { e.stopPropagation(); onOpen(index); }} title="Voir la fiche complète" initial={{ rotateY: -90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ type: 'spring', bounce: 0.35, duration: 0.6 }}>
      <DeedHead index={index} />
      {children}
      {line && <span className="mt-minideed__line">{line}</span>}
      <span className="mt-minideed__more">Fiche complète ›</span>
    </motion.button>
  );
}
const keyRent = (index) => {
  const space = SPACES[index];
  if (space.kind === 'station') return `Loyer ${money(25)} à ${money(200)}`;
  if (space.kind === 'utility') return 'Loyer 4 ou 10 × les dés';
  return `Loyer ${money(space.rents[0])} · tour ${money(space.rents[5])}`;
};

function BuyPanel({ v, me, mine, who, busy, doAct, onOpen, onRaise, undo }) {
  const index = v.offer;
  const space = SPACES[index];
  const cash = v.players.find((p) => p.id === me)?.cash ?? 0;
  const completes = space.kind === 'lot' && ownsGroup({ ...v, props: { ...v.props, [index]: { ...v.props[index], owner: me } } }, me, space.group);
  const short = space.price - cash;
  return (
    <div className="mt-split">
      <MiniDeed index={index} line={keyRent(index)} onOpen={onOpen} />
      <div className="mt-split__side">
        {mine ? (
          <>
            {completes
              ? <motion.p className="mt-msg mt-msg--good mt-msg--shine" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', bounce: 0.6, delay: 0.2 }}>★ Complète le {GROUPS[space.group].name} !</motion.p>
              : <p className="mt-msg">{short > 0 ? <>Il vous manque <strong>{money(short)}</strong>.</> : <>Il vous restera <strong>{money(cash - space.price)}</strong>.</>}</p>}
            <div className="mt-row mt-row--tight">
              {undo}
              <button type="button" className="mt-btn" disabled={busy} onClick={() => doAct({ type: 'decline' })}>Aux enchères</button>
              {short > 0
                ? onRaise && <button type="button" className="mt-btn" disabled={busy} onClick={onRaise}>🏗 Trouver {money(short)}</button>
                : <button type="button" className="mt-btn mt-btn--go mt-btn--pulse" disabled={busy} onClick={() => doAct({ type: 'buy' })}>Acheter · {money(space.price)}</button>}
            </div>
          </>
        ) : <p className="mt-msg"><strong>{who}</strong> hésite devant <strong>{space.name}</strong> ({money(space.price)})…</p>}
      </div>
    </div>
  );
}

function AuctionPanel({ v, me, mine, byId, nameOf, busy, doAct, onOpen }) {
  const a = v.auction;
  const cash = byId[me]?.cash ?? 0;
  const min = Math.max(10, a.bid + 1);
  const steps = [...new Set([Math.max(10, a.bid + 10), a.bid + 50, a.bid + 100])].filter((x) => x >= min && x <= cash);
  const inIt = a.bidders.includes(me);
  return (
    <div className="mt-split">
      <MiniDeed index={a.index} onOpen={onOpen}>
        <span className="mt-minideed__bid">
          <AnimatePresence mode="popLayout">
            <motion.strong key={a.bid} initial={{ y: 20, opacity: 0, scale: 1.4 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -20, opacity: 0 }} transition={{ type: 'spring', bounce: 0.45, duration: 0.45 }}>
              {money(a.bid || 10)}
            </motion.strong>
          </AnimatePresence>
          <small>{a.leader ? nameOf(a.leader) : 'mise de départ'} · valeur {money(SPACES[a.index].price)}</small>
        </span>
      </MiniDeed>
      <div className="mt-split__side">
        <div className="mt-auction__who">
          {v.players.filter((p) => !p.bankrupt).map((p) => (
            <motion.span layout key={p.id} className={`mt-bidder${a.bidders.includes(p.id) ? '' : ' is-out'}${a.at === p.id ? ' is-at' : ''}${a.leader === p.id ? ' is-lead' : ''}`} style={{ '--c': byId[p.id].color }} animate={{ scale: a.at === p.id ? 1.08 : 1 }}>
              {p.id === me ? 'Vous' : byId[p.id].nickname}
            </motion.span>
          ))}
        </div>
        {mine ? (
          <div className="mt-row mt-row--tight">
            <button type="button" className="mt-btn mt-btn--ghost mt-btn--small" disabled={busy} onClick={() => doAct({ type: 'drop' })}>Me retirer</button>
            {steps.map((x, k) => (
              <motion.button key={x} type="button" className="mt-btn mt-btn--go mt-btn--bid mt-btn--small" disabled={busy} title={`Il vous resterait ${money(cash - x)}`} onClick={() => doAct({ type: 'bid', amount: x })} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: k * 0.05 }} whileTap={{ scale: 0.9 }}>
                {money(x)}
              </motion.button>
            ))}
          </div>
        ) : <p className="mt-msg">{inIt ? 'Vous êtes dans la course. ' : ''}<strong>{nameOf(a.at)}</strong> réfléchit…</p>}
      </div>
    </div>
  );
}

function DebtPanel({ v, me, mine, nameOf, busy, doAct, extra }) {
  const d = v.debts[0];
  const debtor = v.players.find((p) => p.id === d.debtor);
  const to = d.creditor === 'each' ? 'aux autres' : d.creditor ? `à ${nameOf(d.creditor)}` : 'à la banque';
  if (!mine) return <p className="mt-msg"><strong>{nameOf(d.debtor)}</strong> doit {money(d.amount)} {to} et cherche des fonds…</p>;
  const missing = d.amount - debtor.cash;
  const reachable = debtor.cash + raisable(v, me);
  const progress = Math.min(1, debtor.cash / d.amount);
  return (
    <>
      <p className="mt-msg">Dette : <strong>{money(d.amount)}</strong> {to}{missing > 0 && <> · il manque <strong>{money(missing)}</strong></>}</p>
      <div className="mt-debtbar" title={`En vendant et hypothéquant tout : ${money(reachable)}`}>
        <motion.span animate={{ scaleX: progress }} transition={{ type: 'spring', bounce: 0.2 }} className={progress >= 1 ? 'is-ok' : ''} />
        <small>{money(debtor.cash)} sur {money(d.amount)} · tout vendre : {money(reachable)}</small>
      </div>
      <div className="mt-row mt-row--tight">
        {extra}
        {reachable < d.amount
          ? <button type="button" className="mt-btn mt-btn--bad mt-btn--small" disabled={busy} onClick={() => doAct({ type: 'bankrupt' })}>Déclarer faillite</button>
          : missing > 0 && <button type="button" className="mt-btn mt-btn--small" disabled={busy} onClick={() => doAct({ type: 'autoRaise' })}>Réunir automatiquement</button>}
        <button type="button" className="mt-btn mt-btn--go mt-btn--small" disabled={busy || missing > 0} onClick={() => doAct({ type: 'pay' })}>Payer {money(d.amount)}</button>
      </div>
    </>
  );
}

/** A drawer over the foot of the board, for what does not fit the panel; it folds away. */
function Dock({ title, big, open, onToggle, foot, children }) {
  return (
    <motion.div
      className={`mt-dock${big ? ' is-big' : ''}`}
      onClick={(e) => e.stopPropagation()}
      initial={{ y: 60, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 60, opacity: 0, transition: { duration: 0.2 } }}
      transition={{ type: 'spring', bounce: 0.25, duration: 0.45 }}
    >
      <button type="button" className="mt-dock__handle" onClick={onToggle} aria-expanded={open}>
        <span>{title}</span>
        <motion.span aria-hidden animate={{ rotate: open ? 0 : 180 }}>▾</motion.span>
      </button>
      <motion.div className="mt-dock__body" initial={false} animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }} transition={{ type: 'spring', bounce: 0.15, duration: 0.4 }}>
        <div className="mt-dock__inner">{children}</div>
      </motion.div>
      {foot && <div className="mt-dock__foot">{foot}</div>}
    </motion.div>
  );
}

/** A card drawn: it comes face down off its deck and turns over, long enough to be read. */
function CardShow({ card, who }) {
  const c = cardById(card.id);
  return (
    <motion.div className="mt-cardshow" initial={{ opacity: 0, y: 80, scale: 0.5, rotate: -14 }} animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }} exit={{ opacity: 0, y: -40, scale: 0.8, rotate: 6, transition: { duration: 0.3 } }} transition={{ type: 'spring', bounce: 0.35, duration: 0.6 }}>
      <motion.div className={`mt-cardshow__flip is-${card.deck}`} initial={{ rotateY: 180 }} animate={{ rotateY: 0 }} transition={{ delay: 0.45, type: 'spring', bounce: 0.3, duration: 0.7 }}>
        <div className="mt-cardshow__face">
          <div className="mt-cardshow__head"><DeckArt deck={card.deck} size={22} /> {DECK_NAMES[card.deck]}</div>
          <p>{c.text}</p>
          <small>{who}</small>
        </div>
        <div className="mt-cardshow__back"><DeckArt deck={card.deck} size={56} /><span>{DECK_NAMES[card.deck]}</span></div>
      </motion.div>
    </motion.div>
  );
}

/** A district of mine completed: its colour, its name, a burst of confetti. */
function DistrictParty({ group }) {
  const color = GROUP_COLORS[group];
  const bits = useMemo(() => Array.from({ length: 28 }, (_, k) => ({ k, x: (Math.random() - 0.5) * 520, y: -120 - Math.random() * 260, r: Math.random() * 720 - 360, d: Math.random() * 0.25, c: k % 3 ? color : k % 2 ? '#ffd34d' : '#fff' })), [color]);
  return (
    <motion.div className="mt-party" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }}>
      {bits.map((b) => (
        <motion.span key={b.k} className="mt-confetti" style={{ background: b.c }} initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }} animate={{ x: b.x, y: [0, b.y, b.y + 420], rotate: b.r, opacity: [1, 1, 0] }} transition={{ duration: 2.2, delay: b.d, ease: ['easeOut', 'easeIn'], times: [0, 0.35, 1] }} />
      ))}
      <motion.div className="mt-party__card" style={{ '--band': color }} initial={{ scale: 0.3, rotate: -10, y: 30 }} animate={{ scale: 1, rotate: 0, y: 0 }} exit={{ scale: 0.8, y: -20 }} transition={{ type: 'spring', bounce: 0.55, duration: 0.7 }}>
        <span className="mt-party__eyebrow">Quartier complet !</span>
        <strong>{GROUPS[group].name}</strong>
        <span>Loyers doublés · constructions débloquées</span>
      </motion.div>
    </motion.div>
  );
}

/** Credits flying between the players (my dashboard for me, the middle of the board for the bank). */
function Flights({ flights }) {
  if (!flights.length) return null;
  const at = (id) => {
    const wallet = document.querySelector('[data-wallet]');
    const chip = id ? document.querySelector(`[data-chip="${id}"]`) : null;
    const target = id && wallet && chip?.classList.contains('is-me') ? wallet : chip;
    const r = target?.getBoundingClientRect();
    if (r) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const stage = document.querySelector('.mt-stage')?.getBoundingClientRect();
    return stage ? { x: stage.left + stage.width / 2, y: stage.top + stage.height * 0.55 } : { x: innerWidth / 2, y: innerHeight / 2 };
  };
  return (
    <div className="mt-flights" aria-hidden>
      {flights.map((f) => {
        const a = at(f.from);
        const b = at(f.to);
        const delay = Math.max(0, (f.start - performance.now()) / 1000);
        const top = Math.min(a.y, b.y) - 70 - Math.abs(f.spread) * 2;
        return (
          <motion.span
            key={f.id}
            className="mt-coin"
            initial={{ x: a.x, y: a.y, scale: 0.5, opacity: 0 }}
            animate={{ x: [a.x, (a.x + b.x) / 2 + f.spread * 4, b.x], y: [a.y, top, b.y], scale: [0.5, 1.15, 0.7], opacity: [0, 1, 0.9, 0], rotateY: [0, 540] }}
            transition={{ duration: 0.95, delay, ease: 'easeInOut' }}
          >
            Ȼ
          </motion.span>
        );
      })}
    </div>
  );
}

const UNDO_WHAT = { build: 'Annuler la construction', sell: 'Annuler la vente', mortgage: 'Annuler l’hypothèque', unmortgage: 'Annuler la levée d’hypothèque' };

/** The trophies of the game, from the statistics kept by the engine. */
function trophiesOf(v, nameOf) {
  const s = v.stats ?? {};
  const best = (key) => {
    let top = null;
    for (const p of v.players) if ((s[p.id]?.[key] ?? 0) > (top ? s[top.id][key] : 0)) top = p;
    return top && { id: top.id, value: s[top.id][key] };
  };
  const list = [
    { key: 'rentIn', icon: '💰', title: 'Roi du loyer', text: (x) => `${money(x)} de loyers encaissés` },
    { key: 'bestRent', icon: '⚡', title: 'Coup de massue', text: (x) => `un loyer de ${money(x)}` },
    { key: 'built', icon: '🏗', title: 'Bâtisseur', text: (x) => `${plural(x, 'construction')}` },
    { key: 'bought', icon: '🔑', title: 'Collectionneur', text: (x) => `${plural(x, 'terrain')} acquis` },
    { key: 'laps', icon: '🚀', title: 'Globe-trotter', text: (x) => `${plural(x, 'tour')} du plateau` },
    { key: 'trades', icon: '🤝', title: 'Négociateur', text: (x) => `${plural(x, 'échange')}` },
    { key: 'doubles', icon: '🎲', title: 'Main chanceuse', text: (x) => `${plural(x, 'double')}` },
    { key: 'frozen', icon: '❄', title: 'Habitué du froid', text: (x) => `${plural(x, 'séjour')} en Cryo-cellule` },
  ];
  return list.map((t) => ({ ...t, who: best(t.key) })).filter((t) => t.who).map((t) => ({ ...t, name: nameOf(t.who.id), line: t.text(t.who.value) }));
}

/** The end of the game: the ranking by worth, how each fortune went, and the trophies. */
function Results({ v, players, me, nameOf }) {
  const r = v.results;
  if (!r) return null;
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const hist = v.worthHistory;
  const max = Math.max(1, ...hist.flatMap((row) => Object.values(row)));
  const W = 300;
  const H = 90;
  const line = (id) => hist.map((row, k) => `${k ? 'L' : 'M'}${(k / Math.max(1, hist.length - 1)) * W},${H - (row[id] / max) * H}`).join(' ');
  const trophies = trophiesOf(v, nameOf);
  return (
    <div className="mt-results">
      <ol className="mt-ranking">
        {r.ranking.map((x, k) => (
          <motion.li key={x.id} style={{ '--c': byId[x.id].color }} className={x.id === me ? 'is-me' : ''} initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + k * 0.12, type: 'spring', bounce: 0.3 }}>
            <span className="mt-ranking__place">{k === 0 ? '👑' : k + 1}</span>
            <PawnBadge kind={byId[x.id].pawn} color={byId[x.id].color} size={22} />
            <span className="mt-ranking__name">{nameOf(x.id)}</span>
            <span className="mt-ranking__worth">{x.bankrupt ? 'Ruiné' : money(x.worth)}</span>
          </motion.li>
        ))}
      </ol>
      {hist.length > 1 && (
        <svg className="mt-chart" viewBox={`-4 -4 ${W + 8} ${H + 8}`} role="img" aria-label="Patrimoine au fil des tours">
          {players.map((p, k) => <motion.path key={p.id} d={line(p.id)} fill="none" stroke={p.color} strokeWidth="2.5" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, delay: 0.5 + k * 0.1, ease: 'easeInOut' }} />)}
        </svg>
      )}
      {trophies.length > 0 && (
        <div className="mt-trophies">
          {trophies.map((t, k) => (
            <motion.div key={t.key} className={`mt-trophy${t.who.id === me ? ' is-me' : ''}`} style={{ '--c': byId[t.who.id].color }} initial={{ opacity: 0, y: 16, rotateX: -60 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ delay: 1 + k * 0.12, type: 'spring', bounce: 0.4 }}>
              <span className="mt-trophy__icon" aria-hidden>{t.icon}</span>
              <span className="mt-trophy__text"><strong>{t.title}</strong><span>{t.name} · {t.line}</span></span>
            </motion.div>
          ))}
        </div>
      )}
      {r.reason === 'limit' && <p className="mt-hint">Fin du temps : le plus gros patrimoine l’emporte (crédits, terrains, constructions).</p>}
    </div>
  );
}

/** What happened lately, in words (shown beside the board on big screens). */
function describe(e, nameOf) {
  const who = nameOf(e.playerId);
  const land = (i) => SPACES[i]?.name;
  switch (e.type) {
    case 'roll': return { text: `${who} : ${e.dice[0]} et ${e.dice[1]}${e.dice[0] === e.dice[1] ? ', double !' : ''}`, icon: '🎲' };
    case 'buy': return { text: `${who} achète ${land(e.index)} (${money(e.price)})`, icon: '🔑', index: e.index };
    case 'sold': return { text: `${land(e.index)} adjugé à ${who} pour ${money(e.price)}`, icon: '🔨', index: e.index };
    case 'unsold': return { text: `${land(e.index)} reste à la banque`, icon: '🔨', index: e.index };
    case 'rent': return { text: `${who} paie ${money(e.amount)} de loyer à ${nameOf(e.to)}`, icon: '💸', index: e.index };
    case 'tax': return { text: `${who} paie ${land(e.index)} (${money(e.amount)})`, icon: '💸', index: e.index };
    case 'card': return { text: `${who} tire une carte ${DECK_NAMES[e.deck]} : ${cardById(e.card).text}`, icon: '🃏' };
    case 'build': return { text: `${who} construit sur ${land(e.index)}`, icon: '🏗', index: e.index };
    case 'sell': return { text: `${who} revend un bâtiment de ${land(e.index)}`, icon: '🏚', index: e.index };
    case 'mortgage': return { text: `${who} hypothèque ${land(e.index)}`, icon: '⛓', index: e.index };
    case 'unmortgage': return { text: `${who} lève l’hypothèque de ${land(e.index)}`, icon: '🔓', index: e.index };
    case 'jail': return { text: `${who} part en Cryo-cellule`, icon: '❄' };
    case 'free': return { text: `${who} sort de la Cryo-cellule`, icon: '🔥' };
    case 'traded': return { text: `Échange conclu entre ${who} et ${nameOf(e.to)}`, icon: '🤝' };
    case 'refused': return { text: `${who} refuse l’échange de ${nameOf(e.to)}`, icon: '✋' };
    case 'pot': return { text: `${who} ramasse la cagnotte (${money(e.amount)})`, icon: '💰' };
    case 'bankrupt': return { text: `${who} fait faillite`, icon: '💥' };
    default: return null;
  }
}

/** The journal, dropped from the top bar: the last events, by round; a land opens its deed. */
function Journal({ v, nameOf, onLand, onClose }) {
  const lines = [];
  for (const e of v.log) {
    const d = describe(e, nameOf);
    if (d) lines.push({ id: e.id, ...d });
  }
  const shown = lines.slice(-60).reverse();
  const [fresh] = useState(() => new Set(shown.slice(0, 1).map((x) => x.id)));
  return (
    <motion.div
      className="mt-journal"
      role="dialog"
      aria-label="Journal de la partie"
      onClick={(e) => e.stopPropagation()}
      initial={{ opacity: 0, scale: 0.9, y: -10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: -8, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', bounce: 0.3, duration: 0.35 }}
    >
      <div className="mt-journal__head"><span>Journal</span><button type="button" onClick={onClose} aria-label="Fermer">×</button></div>
      {shown.length ? (
        <ol>
          {shown.map((x, k) => (
            <motion.li
              key={x.id}
              className={`${fresh.has(x.id) ? 'is-new' : ''}${x.index != null ? ' is-link' : ''}`}
              onClick={x.index != null ? () => onLand(x.index) : undefined}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: Math.min(k, 12) * 0.025, type: 'spring', bounce: 0.2, duration: 0.35 }}
            >
              <span aria-hidden>{x.icon}</span>{x.index != null && <SpaceArt index={x.index} size={14} />}<span>{x.text}</span>
            </motion.li>
          ))}
        </ol>
      ) : <p className="mt-hint" style={{ padding: 14 }}>Rien pour l’instant.</p>}
    </motion.div>
  );
}
