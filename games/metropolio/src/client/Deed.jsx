// The deed of a space: what it costs, what it earns, who holds it; and, for its owner, what
// can be done with it, each action telling its effect before it is made.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { deedSize } from './Board.jsx';
import { GROUPS, SPACES, STATION_RENTS, TOWER, mortgageValue, unmortgageCost } from '../engine/board.js';
import { cannotBuild, cannotMortgage, cannotSell, cannotUnmortgage, houseCost, ownsGroup, rentOf, saleOf } from '../engine/rules.js';
import { errorMessage } from '@bgio/ui/lib/i18n.js';
import { SpaceArt } from './art.jsx';
import { GROUP_COLORS } from './theme.js';
import { money } from './i18n.js';

const ROWS = ['Terrain nu', '1 maison', '2 maisons', '3 maisons', '4 maisons', 'Tour'];

/** The rent table, the current line marked. */
export function RentTable({ v, index }) {
  const space = SPACES[index];
  const prop = v.props[index];
  if (space.kind === 'station') {
    const n = prop.owner ? Object.keys(v.props).filter((i) => SPACES[i].kind === 'station' && v.props[i].owner === prop.owner).length : 0;
    return (
      <table className="mt-rents"><tbody>
        {STATION_RENTS.map((r, k) => <tr key={k} className={n === k + 1 ? 'is-now' : ''}><td>{k + 1} station{k ? 's' : ''}</td><td>{money(r)}</td></tr>)}
      </tbody></table>
    );
  }
  if (space.kind === 'utility') {
    return (
      <table className="mt-rents"><tbody>
        <tr><td>Une compagnie</td><td>4 × les dés</td></tr>
        <tr><td>Les deux</td><td>10 × les dés</td></tr>
      </tbody></table>
    );
  }
  const whole = prop.owner && ownsGroup(v, prop.owner, space.group);
  return (
    <table className="mt-rents"><tbody>
      {ROWS.map((label, h) => (
        <tr key={label} className={prop.owner && !prop.mortgaged && prop.houses === h && (h > 0 || !whole) ? 'is-now' : ''}>
          <td>{label}</td><td>{money(space.rents[h])}</td>
        </tr>
      ))}
      <tr className={whole && !prop.houses && !prop.mortgaged ? 'is-now' : ''}><td>Quartier complet, nu</td><td>{money(space.rents[0] * 2)}</td></tr>
    </tbody></table>
  );
}

/** The head of a deed: the band of the district, the motif, the name. */
export function DeedHead({ index }) {
  const space = SPACES[index];
  const sub = space.kind === 'lot' ? GROUPS[space.group].name : space.kind === 'station' ? 'Monorail' : space.kind === 'utility' ? 'Compagnie' : '';
  return (
    <div className="mt-deed__head" style={{ '--band': space.kind === 'lot' ? GROUP_COLORS[space.group] : '#8fa3b8' }}>
      <SpaceArt index={index} size={26} />
      <div><strong>{space.name}</strong>{sub && <small>{sub}</small>}</div>
    </div>
  );
}

/** What the owner may do with `index` now: `{ type, label, effect, why }` for each action. */
export function actionsFor(v, me, index, { allowBuild, allowMortgage }) {
  const prop = v.props[index];
  const space = SPACES[index];
  const cash = v.players.find((p) => p.id === me)?.cash ?? 0;
  if (!prop || prop.owner !== me) return [];
  const out = [];
  if (space.kind === 'lot' && allowBuild) {
    const why = cannotBuild(v, me, index, cash);
    const next = prop.houses + 1;
    if (prop.houses < TOWER && why !== 'GROUP_INCOMPLETE') {
      out.push({
        type: 'build',
        label: next === TOWER ? `Construire la tour · ${money(houseCost(index))}` : `Construire une maison · ${money(houseCost(index))}`,
        effect: `Loyer ${money(space.rents[Math.min(next, TOWER)])}, il vous restera ${money(cash - houseCost(index))}`,
        why: why && errorMessage(why),
      });
    }
  }
  if (space.kind === 'lot' && prop.houses > 0) {
    const why = cannotSell(v, me, index);
    const sale = why ? null : saleOf(v, index);
    out.push({
      type: 'sell',
      label: prop.houses === TOWER ? 'Revendre la tour' : 'Revendre une maison',
      effect: sale && `+${money(sale.refund)}, loyer ${money(space.rents[sale.houses])}`,
      why: why && errorMessage(why),
    });
  }
  if (!prop.mortgaged && allowMortgage) {
    const why = cannotMortgage(v, me, index);
    out.push({ type: 'mortgage', label: `Hypothéquer · +${money(mortgageValue(index))}`, effect: 'Plus de loyer tant qu’il est hypothéqué', why: why && errorMessage(why) });
  }
  if (prop.mortgaged && allowBuild) {
    const why = cannotUnmortgage(v, me, index, cash);
    out.push({ type: 'unmortgage', label: `Lever l’hypothèque · ${money(unmortgageCost(index))}`, effect: `Il vous restera ${money(cash - unmortgageCost(index))}`, why: why && errorMessage(why) });
  }
  return out;
}

/**
 * The deed, opened beside its space: the same size for every space, on the right of the space
 * (on its left near the right edge), following it as the camera moves. The arrows below go from
 * space to space. No scrim: a tap elsewhere closes it.
 */
export default function Deed({ v, me, index, ownerName, manage, busy, onAct, onClose, onNav, odds, undo }) {
  const box = useRef(null);
  const dir = useRef(0);
  const [size, setSize] = useState(() => deedSize(innerWidth));
  // The arrows point where the neighbouring spaces lie on screen; the left one leads to the
  // neighbour more to the left.
  const [nextLeft, setNextLeft] = useState(false);
  const leftBtn = useRef(null);
  const rightBtn = useRef(null);
  const ups = useRef({ next: 0, prev: 0 }); // screen y of the neighbours, for the up and down keys
  // Every frame, from the space on screen.
  useEffect(() => {
    let raf;
    const tick = () => {
      const el = box.current;
      const stage = el?.offsetParent;
      const cell = stage?.querySelector(`[data-cell="${index}"]`);
      if (el && stage && cell) {
        const b = stage.getBoundingClientRect();
        const r = cell.getBoundingClientRect();
        const want = deedSize(b.width);
        const h = Math.max(200, Math.min(want.h, b.height - 84));
        if (want.w !== size.w || h !== size.h) setSize({ w: want.w, h });
        const total = el.offsetHeight;
        const right = r.right - b.left + 14;
        const left = right + want.w <= b.width - 8 ? right : Math.max(8, r.left - b.left - 14 - want.w);
        const top = Math.min(Math.max(62, r.top - b.top + r.height / 2 - h / 2), b.height - total - 8);
        const mid = (i) => { const q = stage.querySelector(`[data-cell="${i}"]`)?.getBoundingClientRect(); return q ? { x: q.left + q.width / 2, y: q.top + q.height / 2 } : null; };
        const here = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        const nx = mid((index + 1) % 40);
        const pv = mid((index + 39) % 40);
        if (nx && pv) {
          const angle = (p) => `${Math.round((Math.atan2(p.y - here.y, p.x - here.x) * 180) / Math.PI)}deg`;
          const nl = Math.abs(nx.x - pv.x) > 12 ? nx.x < pv.x : nx.y > pv.y;
          if (nl !== nextLeftRef.current) { nextLeftRef.current = nl; setNextLeft(nl); }
          leftBtn.current?.style.setProperty('--a', angle(nl ? nx : pv));
          rightBtn.current?.style.setProperty('--a', angle(nl ? pv : nx));
          ups.current = { next: nx.y, prev: pv.y };
        }
        el.style.setProperty('--x', `${Math.round(left)}px`);
        el.style.setProperty('--y', `${Math.round(Math.max(8, top))}px`);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [index, size.w, size.h]);
  const nextLeftRef = useRef(false);
  /** `side`: the button pressed, -1 left, 1 right. */
  const go = (side) => { dir.current = side; onNav(side < 0 === nextLeft ? 1 : -1); };
  // The arrow keys go from space to space.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.key === 'ArrowLeft' && onNav) go(-1);
      else if (e.key === 'ArrowRight' && onNav) go(1);
      else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && onNav) {
        const nextUp = ups.current.next < ups.current.prev;
        const d = (e.key === 'ArrowUp') === nextUp ? 1 : -1;
        dir.current = (d === 1) === nextLeft ? -1 : 1;
        onNav(d);
      }
      else if (e.key === 'Escape') onClose();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const space = SPACES[index];
  const prop = v.props[index];
  const actions = manage ? actionsFor(v, me, index, manage) : [];
  return (
    <motion.div
      ref={box}
      className="mt-deedbox"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mt-deedbox__card" style={{ width: size.w, height: size.h }}>
        <AnimatePresence initial={false} mode="popLayout" custom={dir.current}>
          <motion.div
            key={index}
            className="mt-deed is-pop"
            custom={dir.current}
            variants={{
              in: (d) => (d ? { opacity: 0, x: d * 40, rotateY: d * -18 } : { opacity: 0, scale: 0.85, y: 14, rotateX: -25 }),
              shown: { opacity: 1, x: 0, y: 0, scale: 1, rotateX: 0, rotateY: 0 },
              out: (d) => ({ opacity: 0, x: d * -40, rotateY: d * 18, transition: { duration: 0.16 } }),
            }}
            initial="in"
            animate="shown"
            exit="out"
            transition={{ type: 'spring', bounce: 0.3, duration: 0.42 }}
            drag={onNav ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.45}
            dragSnapToOrigin
            onDragEnd={(_, info) => { if (Math.abs(info.offset.x) > 60) go(info.offset.x < 0 ? 1 : -1); }}
            role="dialog"
            aria-label={space.name}
          >
            <button type="button" className="mt-deed__close" onClick={onClose} aria-label="Fermer">×</button>
            <DeedHead index={index} />
            <div className="mt-deed__scroll">
              {odds != null && <p className={`mt-deed__odds${prop?.owner && prop.owner !== me && !prop.mortgaged ? ' is-bad' : ''}`}>{Math.round(odds * 100)} % de chances d’y tomber à ce lancer</p>}
              {prop ? (
                <>
                  <RentTable v={v} index={index} />
                  <dl className="mt-deed__facts">
                    <div><dt>Prix</dt><dd>{money(space.price)}</dd></div>
                    {space.kind === 'lot' && <div><dt>Maison</dt><dd>{money(GROUPS[space.group].house)}</dd></div>}
                    <div><dt>Hypothèque</dt><dd>{money(mortgageValue(index))}</dd></div>
                    <div><dt>Propriétaire</dt><dd>{prop.owner ? ownerName(prop.owner) : 'La banque'}{prop.mortgaged ? ' · hypothéqué' : ''}</dd></div>
                    {prop.owner && <div><dt>Loyer actuel</dt><dd>{prop.mortgaged ? '—' : space.kind === 'utility' ? `${rentOf(v, index, { dice: 1 })} × les dés` : money(rentOf(v, index))}</dd></div>}
                  </dl>
                </>
              ) : (
                <p className="mt-deed__note">{note(index)}</p>
              )}
            </div>
            {(actions.length > 0 || undo) && (
              <div className="mt-deed__actions">
                {undo}
                {actions.map((a) => (
                  <button key={a.type} type="button" className="mt-act" disabled={!!a.why || busy} onClick={() => onAct({ type: a.type, index })}>
                    <span>{a.label}</span>
                    <small>{a.why ?? a.effect}</small>
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      {onNav && (
        <div className="mt-deednav">
          <button ref={leftBtn} type="button" className="mt-deednav__btn" style={{ "--a": "180deg" }} onClick={() => go(-1)} aria-label={nextLeft ? 'Case suivante' : 'Case précédente'} title={`${SPACES[(index + (nextLeft ? 1 : 39)) % 40].name} (←)`}><Chevron /></button>
          <span className="mt-deednav__where">case {index}<small>sur 39</small></span>
          <button ref={rightBtn} type="button" className="mt-deednav__btn" onClick={() => go(1)} aria-label={nextLeft ? 'Case précédente' : 'Case suivante'} title={`${SPACES[(index + (nextLeft ? 39 : 1)) % 40].name} (→)`}><Chevron /></button>
        </div>
      )}
    </motion.div>
  );
}

const Chevron = () => <svg className="mt-deednav__arrow" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>;

function note(index) {
  const space = SPACES[index];
  switch (space.kind) {
    case 'go': return 'Chaque passage rapporte 200 Ȼ.';
    case 'jail': return 'Simple visite, sauf pour ceux qui y sont envoyés. On en sort avec un double, 50 Ȼ ou un code de dégel ; au 3e essai manqué, on paie 50 Ȼ.';
    case 'park': return 'On s’y repose. Avec l’option cagnotte, on y ramasse ce que les joueurs ont versé à la banque à cause des cases et des cartes.';
    case 'goToJail': return 'Direction la Cryo-cellule, sans passer par le Spatioport.';
    case 'tax': return `Payez ${money(space.amount)} à la banque.`;
    case 'card': return space.deck === 'signal' ? 'Une carte Transmission : surtout des déplacements.' : 'Une carte Fonds civique : surtout de l’argent.';
    default: return '';
  }
}
