// CriminelIO artwork: line glyphs for weapons and modules, crew insignia, the data cards and the
// die. Everything is inline SVG on a 24-unit grid, drawn with strokes in `currentColor`.
import { categoryOf } from '../engine/cards.js';
import { CATEGORY_LABELS, SUSPECT_INFO, cardName, cardShort } from './i18n.js';

const GLYPHS = {
  // weapons
  wrench: <path d="M14.6 3.4a4.6 4.6 0 0 0-4.3 6.2l-6.6 6.6a2 2 0 0 0 2.9 2.9l6.6-6.6a4.6 4.6 0 0 0 6.2-4.3l-2.7 2.7-2.6-.6-.6-2.6z" />,
  syringe: <><path d="m17.5 2.5 4 4" /><path d="m19.5 4.5-4 4" /><path d="M15.5 8.5 7 17l-3.5.5.5-3.5 8.5-8.5z" /><path d="m3.5 20.5 2-2" /><path d="m9 12 1.5 1.5" /><path d="m11.5 9.5 1.5 1.5" /></>,
  rivet: <><path d="M3 7.5h11.5l2 2v3.5H9.5l-1.2 6.5H5l1.2-6.5H3z" /><path d="M16.5 10.5h3" /><circle cx="21" cy="10.5" r="0.6" /><path d="M6 10h5" /></>,
  cable: <><path d="M4 21c0-5 3.5-6.5 7-6.5s5-2 5-5V7" /><rect x="13" y="3.5" width="6" height="3.5" rx="1" /><path d="M14.5 3.5V1.5" /><path d="M17.5 3.5V1.5" /><path d="m7 9 2-3 1 2.5 2-3" /></>,
  oxygen: <><path d="M8.5 8a3.5 3.5 0 0 1 7 0v11.5a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2z" /><path d="M12 4.5V2" /><path d="M9.5 2h5" /><path d="M8.5 11.5h7" /><path d="M10.5 15h3" /></>,
  scalpel: <><path d="M3.5 20.5 13 11l2.5 2.5-9 7z" /><path d="m13 11 5.5-6a1.6 1.6 0 0 1 2.3 2.2L15.5 13.5" /><path d="M18 6.5 21 3.5" opacity="0.6" /></>,
  // modules
  observatory: <><path d="m3.5 13.5 12-6 2 4.2-12 5.8z" /><path d="m15.5 7.5 3-1.4 2 4.2-3 1.4" /><path d="m10 15.5-3 5.5" /><path d="m10 15.5 3 5.5" /><path d="M4 4.5h.01M8 2.5h.01M20.5 17h.01" strokeWidth="2.6" /></>,
  bridge: <><circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="2" /><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" /></>,
  lab: <><path d="M9 3h6" /><path d="M10 3v6.2l-5.3 8.9A2 2 0 0 0 6.4 21h11.2a2 2 0 0 0 1.7-2.9L14 9.2V3" /><path d="M7.5 15h9" /><path d="M11 18h.01M14 17h.01" strokeWidth="2.4" /></>,
  greenhouse: <><path d="M5 19.5C5 11 11 5 20 4.5c0 9-6 15-14.5 15" /><path d="m5 19.5 9-9" /><path d="M10 15h4M13 12h3" /></>,
  infirmary: <><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M10 7h4v3.5h3.5v4H14V18h-4v-3.5H6.5v-4H10z" /></>,
  quarters: <><path d="M3 19V6" /><path d="M3 14.5h18V19" /><path d="M21 14.5v-2.5a3 3 0 0 0-3-3h-7v5.5" /><circle cx="6.8" cy="11.3" r="1.8" /></>,
  mess: <><path d="M7 3v7a2 2 0 0 0 2 2v9" /><path d="M5 3v5.5M11 3v5.5" /><path d="M9 3v5.5" /><path d="M17.5 21V3c-2.2 1.2-3.5 4.4-3.5 8.5h3.5" /></>,
  engine: <><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" /><circle cx="12" cy="12" r="6.5" /></>,
  dock: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /><path d="M12 3.5v5M12 15.5v5M3.5 12h5M15.5 12h5" /></>,
  core: <><circle cx="12" cy="12" r="2.2" /><ellipse cx="12" cy="12" rx="9.5" ry="3.8" /><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(60 12 12)" /><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(-60 12 12)" /></>,
  tube: <><circle cx="12" cy="12" r="8" /><path d="M7 9.5h10M7 14.5h10" /><path d="m14 6.5 3 3-3 3" opacity="0.7" /></>,
};

/** A line glyph; inside an <svg> when `bare`, otherwise wrapped in its own. */
export function Glyph({ name, size = 24, strokeWidth = 1.7, bare = false, ...props }) {
  const g = (
    <g fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {GLYPHS[name]}
    </g>
  );
  if (bare) return g;
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden {...props}>{g}</svg>;
}

/**
 * A crew member's insignia: a helmet in their colour. The android has a visor slit; the others
 * an open visor. `bare` draws into a parent <svg> (centred on 0,0, radius 12).
 */
export function Insignia({ suspect, size = 28, bare = false, dim = false }) {
  const color = SUSPECT_INFO[suspect]?.color ?? '#999';
  const g = (
    <g opacity={dim ? 0.45 : 1}>
      <circle r="11.5" fill="#0b1322" stroke={color} strokeWidth="2" />
      <circle r="9" fill={color} opacity="0.16" />
      {/* helmet */}
      <path d="M-6.8 5.5v-3.2a6.8 6.8 0 0 1 13.6 0v3.2" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
      {suspect === 'k7'
        ? <path d="M-4.6 0.6h9.2" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
        : <path d="M-4.3 2.2a4.3 3.4 0 0 1 8.6 0z" fill={color} opacity="0.85" />}
      <path d="M-8.5 8.4c1.8-1.6 4.8-2.6 8.5-2.6s6.7 1 8.5 2.6" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </g>
  );
  if (bare) return g;
  return <svg viewBox="-12 -12 24 24" width={size} height={size} aria-hidden className="cr-insignia">{g}</svg>;
}

/**
 * A data card: a dark glass plate with a band in the category's tint, the glyph (or insignia),
 * and the name. `state`: 'seen' (struck), 'mine', 'shown'…; `size` sets the width in px.
 */
export function DataCard({ card, size = 84, back = false, state, label, className = '', ...props }) {
  if (back || !card) {
    return (
      <span className={`cr-card is-back ${className}`} style={{ '--w': `${size}px` }} {...props}>
        <span className="cr-card__back"><Glyph name="core" size={size * 0.42} /></span>
      </span>
    );
  }
  const cat = categoryOf(card);
  const tint = cat === 'suspect' ? SUSPECT_INFO[card].color : undefined;
  const name = label ?? (size < 76 ? cardShort(card) : cardName(card));
  return (
    <span className={`cr-card is-${cat} ${state ? `is-${state}` : ''} ${name.length > 13 ? 'is-long' : ''} ${className}`} style={{ '--w': `${size}px`, ...(tint ? { '--tint': tint } : {}) }} {...props}>
      <span className="cr-card__band">{CATEGORY_LABELS[cat]}</span>
      <span className="cr-card__art">
        {cat === 'suspect' ? <Insignia suspect={card} size={size * 0.5} /> : <Glyph name={card} size={size * 0.44} strokeWidth={1.5} />}
      </span>
      <span className="cr-card__name">{name}</span>
    </span>
  );
}

const PIPS = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
/** One face of the die (a holographic cube face). */
export function DieFace({ value, size = 44, color = '#7cf3ff' }) {
  return (
    <svg viewBox="-12 -12 24 24" width={size} height={size} aria-hidden className="cr-dieface">
      <rect x="-11" y="-11" width="22" height="22" rx="5" fill="#0d1a2e" stroke={color} strokeWidth="1.4" />
      <rect x="-9" y="-9" width="18" height="18" rx="3.6" fill={color} opacity="0.08" />
      {(PIPS[value] ?? []).map(([x, y], i) => <circle key={i} cx={x * 5.4} cy={y * 5.4} r="2.1" fill={color} />)}
    </svg>
  );
}
