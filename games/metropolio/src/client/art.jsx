// Every drawing of MetropolIO, in SVG: space motifs, pawns, buildings, the city in the middle.
// Motifs use currentColor on a 24-unit grid; pawns and buildings take their colours as props.
import { SPACES } from '../engine/board.js';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' };

/** The motif of each district, cheapest first. */
const DISTRICT = [
  // Faubourg des Rouages: two gears
  <g key="0" {...S}><circle cx="9" cy="10" r="3" /><path d="M9 4.5v2M9 13.5v2M3.5 10h2M12.5 10h2M5.1 6.1l1.4 1.4M11.5 12.5l1.4 1.4M5.1 13.9l1.4-1.4M11.5 7.5l1.4-1.4" /><circle cx="16.5" cy="16.5" r="2.2" /><path d="M16.5 12.6v1.4M16.5 19v1.4M12.6 16.5H14M19 16.5h1.4" /></g>,
  // Quai des Dirigeables: an airship
  <g key="1" {...S}><ellipse cx="11" cy="9.5" rx="8" ry="4" /><path d="M3.5 9.5h15M19 9.5l2.5-2.5v5z" /><path d="M8.5 13.2 9.5 16h4l1-2.8" /><path d="M5 18.5c3 1 11 1 14 0" strokeDasharray="1.5 2" /></g>,
  // Cité des Automates: a robot head
  <g key="2" {...S}><rect x="5.5" y="7.5" width="13" height="11" rx="3" /><circle cx="9.5" cy="12.5" r="1.5" /><circle cx="14.5" cy="12.5" r="1.5" /><path d="M10 16.2h4M12 7.5V4.5" /><circle cx="12" cy="3.6" r="1" /><path d="M5.5 12H3.5M18.5 12h2" /></g>,
  // Allée des Néons: a neon arrow sign
  <g key="3" {...S}><path d="M4 7h11l4 4.5-4 4.5H4z" /><path d="M7 10.2h6M7 12.8h4" /><path d="M8 16v4.5M14 16v4.5" /></g>,
  // Boulevard Atomique: an atom
  <g key="4" {...S}><ellipse cx="12" cy="12" rx="9" ry="3.5" /><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)" /><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(-60 12 12)" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /></g>,
  // Plateau des Fusées: a finned rocket
  <g key="5" {...S}><path d="M12 2.5c3 2.6 4 6.2 4 9.5v4.5H8V12c0-3.3 1-6.9 4-9.5z" /><circle cx="12" cy="9.5" r="1.6" /><path d="M8 13l-3 4v2l3-1.5M16 13l3 4v2l-3-1.5" /><path d="M10.5 19l1.5 3 1.5-3" /></g>,
  // Jardins Suspendus: a glass dome with leaves
  <g key="6" {...S}><path d="M3.5 18.5a8.5 8.5 0 0 1 17 0z" /><path d="M12 18.5V12M12 14c-2-.3-3.2-1.6-3.2-3.4 1.8 0 3.2 1.3 3.2 3.4zM12 13c1.8-.2 3-1.4 3-3.2-1.7 0-3 1.2-3 3.2z" /><path d="M2.5 21h19" /></g>,
  // Sommet Chromé: a needle tower with a ring
  <g key="7" {...S}><path d="M12 2v6M10 21l1-13h2l1 13" /><ellipse cx="12" cy="9.5" rx="6" ry="1.8" /><path d="M8 21h8" /><path d="M6 9.5 4 12M18 9.5l2 2.5" /></g>,
];

const SPECIAL = {
  go: <g {...S}><path d="M4 18h16" /><path d="M12 3c2.4 2 3.2 5 3.2 7.6V14H8.8v-3.4C8.8 8 9.6 5 12 3z" /><path d="M9.5 14l-1 2.5M14.5 14l1 2.5M12 14v3" /><path d="M3 21h10l-2-2M13 21l-2 2" /></g>,
  jail: <g {...S}><rect x="7" y="3" width="10" height="18" rx="5" /><path d="M12 8v8M8.8 10l6.4 4M15.2 10l-6.4 4" /></g>,
  park: <g {...S}><circle cx="16" cy="8" r="3" /><path d="M13.6 9.8 4 19M14.8 10.9 7.5 20.5M12.6 8.4 3.5 15.5" /><path d="M6 5.5h.01M19.5 15.5h.01M10 3h.01" strokeWidth="2.4" /></g>,
  goToJail: <g {...S}><rect x="6" y="8" width="12" height="11" rx="3" /><path d="M9 4.5h6l1.5 3.5h-9z" /><path d="M9.5 12.5h5" /><circle cx="12" cy="12.5" r="1.4" fill="currentColor" /><path d="M10 16.5h4" /></g>,
  station: <g {...S}><path d="M2.5 6h19" /><path d="M6 9h12a3 3 0 0 1 3 3v3H3v-3a3 3 0 0 1 3-3z" /><path d="M7 12h3M14 12h3M6 15l-1 3M18 15l1 3" /><path d="M12 6v3" /></g>,
  fusion: <g {...S}><circle cx="12" cy="12" r="9" /><path d="M13 5.5 8.5 13h4l-1.5 5.5L15.5 11h-4z" /></g>,
  water: <g {...S}><path d="M12 3.5c3 4 5.5 6.9 5.5 10a5.5 5.5 0 0 1-11 0c0-3.1 2.5-6 5.5-10z" /><path d="M9 14.5c.8 1.4 2 2 3.4 2" /></g>,
  tax: <g {...S}><circle cx="12" cy="12" r="5.5" /><path d="M13.6 9.8A2.6 2.6 0 1 0 13.6 14.2M9.5 11h3M9.5 13h3" /><ellipse cx="12" cy="12" rx="10" ry="3.2" transform="rotate(-18 12 12)" /></g>,
  luxury: <g {...S}><path d="M6.5 4h11l3.5 5-9 11L3 9z" /><path d="M3 9h18M9 4l3 16 3-16" /></g>,
  signal: <g {...S}><path d="M5.5 14.5a7 7 0 0 1 9-9z" /><path d="M10 10l4.5 4.5M10 19l2-5" /><path d="M16.5 4a5 5 0 0 1 3.5 3.5M17 1.5a8 8 0 0 1 5.5 5.5" /></g>,
  civic: <g {...S}><path d="M3 20h18M5 20v-8M9 20v-8M15 20v-8M19 20v-8" /><path d="M3.5 12h17" /><path d="M5 12a7 7 0 0 1 14 0" /><path d="M12 5V2.5" /></g>,
};

/** The motif of a space, for the board, the deeds and the lists. */
export function SpaceArt({ index, size = 24, className }) {
  const space = SPACES[index];
  let art;
  if (space.kind === 'lot') art = DISTRICT[space.group];
  else if (space.kind === 'utility') art = index === 13 ? SPECIAL.fusion : SPECIAL.water;
  else if (space.kind === 'tax') art = index === 38 ? SPECIAL.luxury : SPECIAL.tax;
  else if (space.kind === 'card') art = SPECIAL[space.deck];
  else art = SPECIAL[space.kind];
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden>{art}</svg>;
}

export const DistrictArt = ({ group, size = 24 }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>{DISTRICT[group]}</svg>;
export const DeckArt = ({ deck, size = 24 }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>{SPECIAL[deck]}</svg>;

// ---------------------------------------------------------------------------
// Pawns: standing figures (40 × 56), coloured by seat, with a chrome rim.
// ---------------------------------------------------------------------------

const PAWN_SHAPES = {
  rocket: (c) => (
    <>
      <path d="M20 3c8 6 10 15 10 23v12H10V26c0-8 2-17 10-23z" fill={c} />
      <circle cx="20" cy="21" r="4.5" fill="#dff6ff" stroke="#1b2333" strokeWidth="2" />
      <path d="M10 30 3 40v6l7-4zM30 30l7 10v6l-7-4z" fill={c} />
      <path d="M15 38h10l-2 7h-6z" fill="#ffb347" />
    </>
  ),
  robot: (c) => (
    <>
      <path d="M20 3v6" stroke="#1b2333" strokeWidth="2.4" /><circle cx="20" cy="3.5" r="2.5" fill="#ff5d5d" />
      <rect x="8" y="9" width="24" height="17" rx="5" fill={c} />
      <circle cx="15" cy="17" r="3" fill="#dff6ff" /><circle cx="25" cy="17" r="3" fill="#dff6ff" />
      <rect x="11" y="28" width="18" height="15" rx="3" fill={c} />
      <path d="M14 43v6M26 43v6" stroke="#1b2333" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  saucer: (c) => (
    <>
      <path d="M11 24a9 9 0 0 1 18 0z" fill="#bfefff" />
      <ellipse cx="20" cy="27" rx="18" ry="6" fill={c} />
      <circle cx="10" cy="27.5" r="1.6" fill="#fff7c2" /><circle cx="20" cy="29" r="1.6" fill="#fff7c2" /><circle cx="30" cy="27.5" r="1.6" fill="#fff7c2" />
      <path d="M14 33 10 47h20l-4-14z" fill="#fff7c2" opacity="0.45" stroke="none" />
    </>
  ),
  airship: (c) => (
    <>
      <ellipse cx="18" cy="17" rx="15" ry="8.5" fill={c} />
      <path d="M32 17l6-6v12z" fill={c} />
      <path d="M8 17h22" stroke="#1b2333" strokeWidth="1.6" opacity="0.5" />
      <rect x="13" y="27" width="12" height="7" rx="2.5" fill="#dff6ff" />
      <path d="M16 25v2M22 25v2" stroke="#1b2333" strokeWidth="2" />
      <path d="M19 34v14" stroke="#1b2333" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  monowheel: (c) => (
    <>
      <circle cx="20" cy="38" r="12" fill="none" stroke={c} strokeWidth="6" />
      <circle cx="20" cy="38" r="3" fill="#1b2333" />
      <path d="M20 35V17" stroke="#1b2333" strokeWidth="2.4" />
      <circle cx="20" cy="11" r="7" fill={c} /><path d="M15 11h10" stroke="#dff6ff" strokeWidth="3" strokeLinecap="round" />
      <path d="M8 30 2 30M7 34H3" stroke="#ffb347" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  robodog: (c) => (
    <>
      <rect x="6" y="20" width="24" height="13" rx="5" fill={c} />
      <rect x="24" y="10" width="13" height="12" rx="3.5" fill={c} />
      <circle cx="32" cy="15" r="2.2" fill="#dff6ff" />
      <path d="M26 10l-1-6 4 5" fill={c} />
      <path d="M6 23 1 18" stroke="#1b2333" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M10 33v13M26 33v13" stroke="#1b2333" strokeWidth="3.4" strokeLinecap="round" />
    </>
  ),
};

export function Pawn({ kind, color, size = 40, frozen = false }) {
  return (
    <svg className="mt-pawn__svg" width={size} height={size * 1.4} viewBox="0 0 40 56" aria-hidden>
      <ellipse cx="20" cy="53" rx="13" ry="3" fill="rgba(0,0,0,.35)" />
      <g stroke="#1b2333" strokeWidth="2" strokeLinejoin="round">{PAWN_SHAPES[kind](color)}</g>
      {frozen && <path d="M4 50 9 40l4 7 6-12 5 9 5-6 7 12z" fill="#bfefff" opacity="0.75" />}
    </svg>
  );
}

/** A small round token of a player, for chips and owner badges. */
export function PawnBadge({ kind, color, size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="-4 -2 48 60" aria-hidden className="mt-badge">
      <circle cx="20" cy="28" r="26" fill="#0f1a2b" stroke={color} strokeWidth="4" />
      <g transform="translate(6 10) scale(0.7)" stroke="#1b2333" strokeWidth="2" strokeLinejoin="round">{PAWN_SHAPES[kind](color)}</g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Buildings: a bubble house (20 × 24) and a tower with its antenna (24 × 64).
// ---------------------------------------------------------------------------

export function House({ color = '#7ee3c7' }) {
  return (
    <svg className="mt-house__svg" viewBox="0 0 20 24" aria-hidden>
      <path d="M3 13a7 7 0 0 1 14 0v9H3z" fill={color} stroke="#13202f" strokeWidth="1.6" />
      <path d="M5 11a5.3 5.3 0 0 1 4-4" stroke="#fff" strokeWidth="1.4" fill="none" opacity="0.7" strokeLinecap="round" />
      <circle cx="10" cy="15" r="2.2" fill="#fff6c9" stroke="#13202f" strokeWidth="1.1" />
      <path d="M1.5 22h17" stroke="#13202f" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function Tower({ color = '#ff6b8a' }) {
  return (
    <svg className="mt-tower__svg" viewBox="0 0 24 64" aria-hidden>
      <path d="M12 1v11" stroke="#13202f" strokeWidth="1.8" /><circle cx="12" cy="2.5" r="2" fill="#ff4d4d" />
      <ellipse cx="12" cy="17" rx="10" ry="3" fill="#dfe8f1" stroke="#13202f" strokeWidth="1.4" />
      <path d="M8 12h8l2 50H6z" fill={color} stroke="#13202f" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M10 22v36M14 22v36" stroke="#fff6c9" strokeWidth="1.4" strokeDasharray="2.5 2.5" />
      <path d="M3 62h18" stroke="#13202f" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// The city in the middle of the board, seen from above at dusk: a flat decal.
// ---------------------------------------------------------------------------

export function City() {
  const stars = [[60, 40], [140, 90], [230, 30], [330, 70], [420, 35], [520, 85], [590, 40], [680, 70], [700, 150], [40, 160], [110, 210], [640, 220]];
  return (
    <svg className="mt-city" viewBox="0 0 740 740" aria-hidden>
      <defs>
        <radialGradient id="mt-dusk" cx="50%" cy="62%" r="70%">
          <stop offset="0" stopColor="#ffb86b" />
          <stop offset="0.28" stopColor="#ff6f91" />
          <stop offset="0.55" stopColor="#5b3a8f" />
          <stop offset="1" stopColor="#13213d" />
        </radialGradient>
        <linearGradient id="mt-chrome" x1="0" x2="1">
          <stop offset="0" stopColor="#8fa3b8" /><stop offset="0.45" stopColor="#f4f8fc" /><stop offset="1" stopColor="#6b7f95" />
        </linearGradient>
        <linearGradient id="mt-glass" y1="0" y2="1">
          <stop offset="0" stopColor="#7ef0ff" /><stop offset="1" stopColor="#2a6f9e" />
        </linearGradient>
      </defs>
      <rect width="740" height="740" rx="18" fill="url(#mt-dusk)" />
      {stars.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="#fff" opacity="0.8" />)}
      {/* ringed planet */}
      <circle cx="590" cy="150" r="42" fill="#ffd29a" opacity="0.9" />
      <ellipse cx="590" cy="150" rx="78" ry="16" fill="none" stroke="#fff1d6" strokeWidth="5" opacity="0.8" transform="rotate(-16 590 150)" />
      {/* the monorail, in a long curve */}
      <path d="M-10 470C160 360 360 520 760 380" fill="none" stroke="#e8f1fa" strokeWidth="10" opacity="0.85" />
      <path d="M-10 470C160 360 360 520 760 380" fill="none" stroke="#2b3a52" strokeWidth="3" strokeDasharray="14 10" />
      <rect x="430" y="418" width="90" height="26" rx="13" fill="url(#mt-chrome)" stroke="#13202f" strokeWidth="3" transform="rotate(-10 475 431)" />
      {/* towers */}
      <g stroke="#13202f" strokeWidth="4" strokeLinejoin="round">
        <path d="M120 740V520c0-30 50-30 50 0v220z" fill="#3d63dd" />
        <path d="M195 740V420h44v320z" fill="#e0569f" />
        <ellipse cx="217" cy="420" rx="48" ry="12" fill="url(#mt-chrome)" />
        <path d="M217 408V330" /><circle cx="217" cy="326" r="7" fill="#ff4d4d" />
        <path d="M280 740V480l35-40 35 40v260z" fill="#5fc4ee" />
        <path d="M380 740V360c0-26 60-26 60 0v380z" fill="url(#mt-chrome)" />
        <ellipse cx="410" cy="430" rx="70" ry="16" fill="#f2c230" />
        <ellipse cx="410" cy="430" rx="40" ry="8" fill="url(#mt-glass)" />
        <path d="M410 360V250" /><path d="M396 300h28M400 275h20" />
        <path d="M470 740V540h70v200z" fill="#3fb36b" />
        <path d="M560 740V500c0-40 70-40 70 0v240z" fill="#ff8a2a" />
        <circle cx="595" cy="520" r="18" fill="url(#mt-glass)" />
      </g>
      {/* windows */}
      <g fill="#fff6c9" opacity="0.9">
        {[0, 1, 2, 3, 4, 5].map((k) => <rect key={`w${k}`} x="207" y={450 + k * 40} width="20" height="12" rx="3" />)}
        {[0, 1, 2, 3].map((k) => <rect key={`v${k}`} x="490" y={565 + k * 40} width="30" height="12" rx="3" />)}
        {[0, 1, 2, 3, 4].map((k) => <rect key={`u${k}`} x="300" y={500 + k * 44} width="30" height="12" rx="3" />)}
      </g>
      {/* a rocket rising, and a saucer */}
      <g transform="translate(90 120) rotate(18)" stroke="#13202f" strokeWidth="4" strokeLinejoin="round">
        <path d="M30 0c22 18 26 46 26 70v34H4V70C4 46 8 18 30 0z" fill="url(#mt-chrome)" />
        <circle cx="30" cy="52" r="11" fill="url(#mt-glass)" />
        <path d="M4 80-14 110v14l18-10zM56 80l18 30v14l-18-10z" fill="#e5484d" />
        <path d="M14 104h32l-8 34H22z" fill="#ffb347" stroke="none" />
      </g>
      <g transform="translate(470 230)" stroke="#13202f" strokeWidth="4">
        <path d="M30 18a28 28 0 0 1 56 0z" fill="url(#mt-glass)" />
        <ellipse cx="58" cy="22" rx="60" ry="15" fill="url(#mt-chrome)" />
        <path d="M38 37 22 90h72L78 37z" fill="#fff6c9" opacity="0.25" stroke="none" />
      </g>
    </svg>
  );
}
