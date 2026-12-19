// What a player holds, always in sight: credits (counting to their new value), worth, and the
// titles by district — owned ones as cards, missing ones as empty slots, a whole district
// shining, a mortgaged title turned over. The same card shows an opponent's holdings.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { GROUP_SPACES, SPACES, STATIONS, UTILITIES } from '../engine/board.js';
import { netWorth, ownsGroup } from '../engine/rules.js';
import { PawnBadge, SpaceArt } from './art.jsx';
import { GROUP_COLORS, shortName } from './theme.js';
import { money, signed } from './i18n.js';

/** Credits counting up or down to their value, flashing green or red, the change floating off. */
export function Odometer({ value, className = '' }) {
  const [shown, setShown] = useState(value);
  const [flash, setFlash] = useState(null);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current;
    if (a === value) return undefined;
    setFlash({ id: performance.now(), d: value - a });
    const start = performance.now();
    const ms = Math.min(1400, 450 + Math.abs(value - a) * 1.2);
    let raf;
    const tick = (t) => {
      const k = Math.min(1, (t - start) / ms);
      setShown(Math.round(a + (value - a) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    from.current = value;
    return () => cancelAnimationFrame(raf);
  }, [value]);
  useEffect(() => {
    if (!flash) return undefined;
    const t = setTimeout(() => setFlash(null), 1500);
    return () => clearTimeout(t);
  }, [flash]);
  return (
    <span className={`mt-odo ${className}${flash ? (flash.d > 0 ? ' is-up' : ' is-down') : ''}`}>
      <motion.span key={flash?.id ?? 'still'} className="mt-odo__num" initial={flash ? { scale: 1.28 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', bounce: 0.5, duration: 0.5 }}>
        {money(shown)}
      </motion.span>
      <AnimatePresence>
        {flash && (
          <motion.span key={flash.id} className={`mt-odo__delta ${flash.d > 0 ? 'is-up' : 'is-down'}`} initial={{ opacity: 0, y: 6, scale: 0.7 }} animate={{ opacity: 1, y: -18, scale: 1 }} exit={{ opacity: 0, y: -34 }} transition={{ duration: 0.45 }}>
            {signed(flash.d)}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/** The districts and companies, as rows of slots: `{ key, color, spaces, full }`. */
function rowsOf(v, id) {
  const owns = (i) => v.props[i]?.owner === id;
  const rows = GROUP_SPACES.map((spaces, g) => ({ key: `g${g}`, color: GROUP_COLORS[g], spaces, full: ownsGroup(v, id, g) }));
  rows.push({ key: 'st', color: '#8fa3b8', spaces: STATIONS, full: STATIONS.every(owns) });
  rows.push({ key: 'ut', color: '#8fa3b8', spaces: UTILITIES, full: UTILITIES.every(owns) });
  // Only what the player has a foot in, the best first.
  return rows.filter((r) => r.spaces.some(owns)).sort((a, b) => b.spaces.filter(owns).length / b.spaces.length - a.spaces.filter(owns).length / a.spaces.length);
}

function TitleCard({ v, index, mine, onLand }) {
  const prop = v.props[index];
  const space = SPACES[index];
  const color = space.kind === 'lot' ? GROUP_COLORS[space.group] : '#8fa3b8';
  if (!mine) {
    return (
      <span className="mt-title is-empty" style={{ '--band': color }} title={`${space.name} : ${prop.owner ? 'à un autre joueur' : 'libre'}`}>
        <span className="mt-title__band" />
        <SpaceArt index={index} size={14} />
      </span>
    );
  }
  return (
    <motion.button
      layoutId={`title-${index}`}
      type="button"
      className={`mt-title${prop.mortgaged ? ' is-mortgaged' : ''}`}
      style={{ '--band': color }}
      onClick={(e) => { e.stopPropagation(); onLand?.(index); }}
      title={space.name}
      initial={{ opacity: 0, y: -24, rotate: -8, scale: 0.6 }}
      animate={{ opacity: 1, y: 0, rotate: 0, scale: 1, rotateY: prop.mortgaged ? 180 : 0 }}
      exit={{ opacity: 0, y: -20, scale: 0.5, rotate: 10 }}
      transition={{ type: 'spring', bounce: 0.4, duration: 0.6 }}
    >
      <span className="mt-title__front">
        <span className="mt-title__band" />
        <SpaceArt index={index} size={14} />
        <span className="mt-title__name">{shortName(index)}</span>
        {prop.houses > 0 && <span className="mt-title__houses">{prop.houses === 5 ? '▲' : '●'.repeat(prop.houses)}</span>}
      </span>
      <span className="mt-title__back"><span className="mt-title__band" />⛓ <span className="mt-title__word">hypothéqué</span></span>
    </motion.button>
  );
}

/** The titles of `id`, by district. */
export function Titles({ v, id, onLand, empty = 'Aucun titre pour l’instant' }) {
  const rows = rowsOf(v, id);
  const p = v.players.find((x) => x.id === id);
  if (!rows.length && !p.jailCards.length) return <span className="mt-titles__empty">{empty}</span>;
  return (
    <div className="mt-titles">
      <AnimatePresence initial={false}>
        {rows.map((r) => (
          <motion.div layout key={r.key} className={`mt-district${r.full ? ' is-full' : ''}`} style={{ '--band': r.color }} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}>
            {r.spaces.map((i) => <TitleCard key={i} v={v} index={i} mine={v.props[i].owner === id} onLand={onLand} />)}
            {r.full && <span className="mt-district__shine" aria-hidden />}
          </motion.div>
        ))}
        {p.jailCards.map((c) => (
          <motion.span layout key={c} className="mt-title mt-title--card" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} title="Code de dégel : sortie gratuite de la Cryo-cellule">
            <span className="mt-title__front">❄ Dégel</span>
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** My dashboard, under the board. */
export function Wallet({ v, me, color, pawn, onLand, isTurn }) {
  const p = v.players.find((x) => x.id === me);
  if (!p) return null;
  const worth = netWorth(v, p);
  return (
    <div className={`mt-wallet${isTurn ? ' is-turn' : ''}`} style={{ '--c': color }}>
      <div className="mt-wallet__purse" data-wallet>
        <PawnBadge kind={pawn} color={color} size={34} />
        <div className="mt-wallet__money">
          <Odometer value={p.cash} className="mt-wallet__cash" />
          <span className="mt-wallet__worth">Patrimoine {money(worth)}</span>
        </div>
      </div>
      <Titles v={v} id={me} onLand={onLand} empty="Aucun titre : achetez des terrains !" />
    </div>
  );
}

/** An opponent's holdings, opened from their chip. */
export function PlayerCard({ v, player, name, color, pawn, onLand, onClose }) {
  const worth = netWorth(v, player);
  return (
    <motion.div
      className="mt-pcard"
      style={{ '--c': color }}
      initial={{ opacity: 0, y: -10, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.96, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', bounce: 0.3, duration: 0.4 }}
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-label={name}
    >
      <button type="button" className="mt-deed__close mt-pcard__close" onClick={onClose} aria-label="Fermer">×</button>
      <div className="mt-pcard__head">
        <PawnBadge kind={pawn} color={color} size={36} />
        <div>
          <strong>{name}</strong>
          <span><Odometer value={player.cash} /> · patrimoine {money(worth)}</span>
        </div>
      </div>
      <Titles v={v} id={player.id} onLand={onLand} empty="Aucun titre" />
    </motion.div>
  );
}
