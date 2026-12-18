// Trades: composing an offer (lands are picked on the board itself), and answering one.
import { motion } from 'motion/react';
import { GROUPS, GROUP_SPACES, SPACES } from '../engine/board.js';
import { ownsGroup, tradeable } from '../engine/rules.js';
import { PawnBadge, SpaceArt } from './art.jsx';
import { GROUP_COLORS, shortName } from './theme.js';
import { money, plural } from './i18n.js';

export const emptySide = () => ({ cash: 0, lands: [], cards: [] });
export const isEmpty = (s) => !s.cash && !s.lands.length && !s.cards.length;

/** The lands a player may put in a trade. */
export const tradeLands = (v, id) => Object.keys(v.props).map(Number).filter((i) => v.props[i].owner === id && tradeable(v, i));

function CashField({ value, max, onChange, label }) {
  const set = (n) => onChange(Math.max(0, Math.min(max, n)));
  return (
    <div className="mt-cash" role="group" aria-label={label}>
      <button type="button" onClick={() => set(value - 50)} disabled={value <= 0} aria-label="Moins 50">−</button>
      <input inputMode="numeric" value={value || ''} placeholder="0" onChange={(e) => set(Number(e.target.value.replace(/\D/g, '')) || 0)} aria-label={label} />
      <span className="mt-cash__unit">Ȼ</span>
      <button type="button" onClick={() => set(value + 50)} disabled={value >= max} aria-label="Plus 50">+</button>
    </div>
  );
}

/**
 * `draft`: `{ to, give, get, counter }`. Lands are added by tapping them on the board; here they
 * can be removed, and credits and cards set.
 */
/** An offer can be sent: a partner, and something on the table. */
export const tradeReady = (draft) => !!draft?.to && !(isEmpty(draft.give) && isEmpty(draft.get));

/** The steps of composing an offer, in order. */
export const TRADE_STEPS = ['who', 'get', 'give', 'sum'];
export const STEP_NAMES = { who: 'Avec qui', get: 'Vous demandez', give: 'Vous donnez', sum: 'Récapitulatif' };

/**
 * Composing an offer, step by step (`draft.step`): the partner, what I ask for, what I give,
 * then the whole of it. Lands are picked on the board (only those of the side of the step light
 * up); here they show big, credits and cards are set. The buttons are in the panel.
 */
export function TradeComposer({ v, me, draft, setDraft, others, nameOf, onOpen }) {
  const mine = v.players.find((p) => p.id === me);
  const partner = v.players.find((p) => p.id === draft.to);
  const step = draft.step ?? 'who';
  const patch = (side, change) => setDraft((d) => ({ ...d, [side]: { ...d[side], ...change } }));
  const toggleCard = (side, c) => setDraft((d) => {
    const cards = d[side].cards.includes(c) ? d[side].cards.filter((x) => x !== c) : [...d[side].cards, c];
    return { ...d, [side]: { ...d[side], cards } };
  });
  const k = TRADE_STEPS.indexOf(step);
  return (
    <div className="mt-trade">
      <ol className="mt-steps" aria-label="Étapes">
        {TRADE_STEPS.filter((x) => !(draft.counter && x === 'who')).map((x) => {
          const n = TRADE_STEPS.indexOf(x);
          return (
            <li key={x} className={n === k ? 'is-now' : n < k ? 'is-done' : ''}>
              <button type="button" disabled={n > k && !(partner && n <= 3)} onClick={() => setDraft((d) => ({ ...d, step: x }))} title={STEP_NAMES[x]}><span>{STEP_NAMES[x]}</span></button>
            </li>
          );
        })}
      </ol>
      <motion.div key={step} className="mt-trade__step" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', bounce: 0.25, duration: 0.4 }}>
        {step === 'who' && (
          <div className="mt-trade__who" role="radiogroup" aria-label="Avec qui">
            {others.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={draft.to === p.id}
                className={`mt-who${draft.to === p.id ? ' is-on' : ''}`}
                style={{ '--c': p.color }}
                onClick={() => setDraft((d) => ({ ...d, to: p.id, get: d.to === p.id ? d.get : emptySide(), step: 'get' }))}
              >
                <PawnBadge kind={p.pawn} color={p.color} size={26} />
                <span><strong>{p.nickname}</strong><small>{money(p.cash)} · {plural(tradeLands(v, p.id).length, 'terrain')}</small></span>
              </button>
            ))}
            <p className="mt-hint">Ou touchez directement un de ses terrains sur le plateau.</p>
          </div>
        )}
        {(step === 'get' || step === 'give') && partner && (() => {
          const side = step;
          const owner = side === 'get' ? partner : mine;
          const tone = side;
          return (
            <div className="mt-trade__pick">
              <p className="mt-msg">{side === 'get' ? <>Touchez sur le plateau les terrains de <strong>{nameOf(partner.id)}</strong> que vous voulez.</> : <>Touchez sur le plateau <strong>vos</strong> terrains à céder.</>}</p>
              <div className="mt-stakes">
                {draft[side].lands.map((i, n) => <StakeCard key={i} v={v} index={i} tone={tone} k={n} onOpen={() => patch(side, { lands: draft[side].lands.filter((x) => x !== i) })} remove />)}
                {!draft[side].lands.length && <span className="mt-side__empty">Aucun terrain pour l’instant</span>}
              </div>
              <div className="mt-trade__extra">
                <CashField value={draft[side].cash} max={owner.cash} onChange={(cash) => patch(side, { cash })} label={side === 'get' ? 'Crédits demandés' : 'Crédits donnés'} />
                {owner.jailCards.map((c) => (
                  <label key={c} className="mt-check"><input type="checkbox" checked={draft[side].cards.includes(c)} onChange={() => toggleCard(side, c)} /> Code de dégel</label>
                ))}
              </div>
            </div>
          );
        })()}
        {step === 'sum' && partner && <TradeSides v={v} me={me} other={partner.id} receive={draft.get} give={draft.give} nameOf={nameOf} onOpen={onOpen} />}
      </motion.div>
    </div>
  );
}

/** The lands after a trade, for what-ifs. */
function afterTrade(v, t) {
  const props = { ...v.props };
  for (const i of t.give.lands) props[i] = { ...props[i], owner: t.to };
  for (const i of t.get.lands) props[i] = { ...props[i], owner: t.from };
  return { ...v, props };
}
const worthOf = (side) => side.lands.reduce((a, i) => a + SPACES[i].price, 0) + side.cash;
/** What an offer brings its receiver, at the purchase prices. */
export const offerGain = (t) => worthOf(t.give) - worthOf(t.get);

/** A land at stake, big: its band, its name, where its district stands. */
function StakeCard({ v, index, tone, onOpen, k, remove = false }) {
  const space = SPACES[index];
  const lot = space.kind === 'lot';
  const district = lot ? GROUP_SPACES[space.group] : null;
  return (
    <motion.button
      type="button"
      className={`mt-stake is-${tone}${v.props[index].mortgaged ? ' is-mortgaged' : ''}`}
      style={{ '--band': lot ? GROUP_COLORS[space.group] : '#8fa3b8' }}
      onClick={(e) => { e.stopPropagation(); onOpen?.(index); }}
      initial={{ opacity: 0, y: 18, rotate: tone === 'get' ? -6 : 6 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ type: 'spring', bounce: 0.45, delay: 0.1 + k * 0.08 }}
      whileHover={{ y: -3 }}
      title={remove ? `Retirer ${space.name}` : `${space.name} : voir sa fiche`}
    >
      {remove && <span className="mt-stake__x" aria-hidden>×</span>}
      <span className="mt-stake__band" />
      <SpaceArt index={index} size={22} />
      <span className="mt-stake__name">{shortName(index)}</span>
      <span className="mt-stake__price">{money(space.price)}{v.props[index].mortgaged ? ' · hypothéqué' : ''}</span>
      {district && (
        <span className="mt-stake__dots" aria-label="Le quartier">
          {district.map((i) => <span key={i} className={i === index ? 'is-this' : v.props[i].owner ? 'is-owned' : ''} />)}
        </span>
      )}
    </motion.button>
  );
}

/** Both sides of a trade for me: what I receive, what I give, and what it changes. */
export function TradeSides({ v, me, other, receive, give, nameOf, onOpen }) {
  const after = afterTrade(v, { from: other, to: me, give: receive, get: give });
  const notes = [];
  for (const g of GROUPS) {
    if (ownsGroup(after, me, g.id) && !ownsGroup(v, me, g.id)) notes.push({ tone: 'good', text: `★ Vous complétez le ${g.name}` });
    if (ownsGroup(after, other, g.id) && !ownsGroup(v, other, g.id)) notes.push({ tone: 'bad', text: `⚠ ${nameOf(other)} complète le ${g.name}` });
  }
  const gain = worthOf(receive) - worthOf(give);
  const side = (s, tone, title) => (
    <div className={`mt-trade__col is-${tone}`}>
      <span className="mt-eyebrow">{title}</span>
      <div className="mt-stakes">
        {s.lands.map((i, k) => <StakeCard key={i} v={v} index={i} tone={tone} onOpen={onOpen} k={k} />)}
        {s.cash > 0 && <motion.span className="mt-stake mt-stake--cash" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', bounce: 0.5, delay: 0.2 }}>{money(s.cash)}</motion.span>}
        {s.cards.map((c) => <span key={c} className="mt-stake mt-stake--card">❄ Code de dégel</span>)}
        {isEmpty(s) && <span className="mt-side__empty">Rien</span>}
      </div>
    </div>
  );
  return (
    <>
      <div className="mt-trade__cols">
        {side(receive, 'get', 'Vous recevez')}
        {side(give, 'give', 'Vous donnez')}
      </div>
      <div className="mt-trade__notes">
        {notes.map((n) => <motion.span key={n.text} className={`mt-note is-${n.tone}`} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', bounce: 0.5, delay: 0.35 }}>{n.text}</motion.span>)}
        <span className="mt-note is-dim">Valeur au prix d’achat : {gain >= 0 ? `+${money(gain)} pour vous` : `${money(-gain)} de plus pour ${nameOf(other)}`}</span>
      </div>
    </>
  );
}

/** An offer to answer: what I would receive and give (the buttons are in the panel). */
export function TradeOffer({ v, me, nameOf, onOpen }) {
  const t = v.trade;
  return <div className="mt-trade"><TradeSides v={v} me={me} other={t.from} receive={t.give} give={t.get} nameOf={nameOf} onOpen={onOpen} /></div>;
}
