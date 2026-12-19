import './cover.css';

/**
 * Home-page thumbnail (42 px high): a neon skyline under a dusk sky, the rocket pawn taking off
 * and a gold credit. Self-contained SVG, so the home page loads none of the board.
 */
export default function Cover() {
  return (
    <div className="mt-cover" aria-hidden>
      <svg width="86" height="42" viewBox="0 0 86 42">
        <defs>
          <linearGradient id="mt-cover-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1b1446" />
            <stop offset="0.6" stopColor="#5a2b7a" />
            <stop offset="1" stopColor="#ff7a6b" />
          </linearGradient>
        </defs>
        <rect width="86" height="42" fill="url(#mt-cover-sky)" />
        <circle cx="64" cy="11" r="5" fill="#ffd39a" />
        <ellipse cx="64" cy="11" rx="9" ry="2" fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="1" />
        <g stroke="#13202f" strokeWidth="1.2">
          <rect x="6" y="24" width="8" height="18" rx="2" fill="#3d63dd" />
          <rect x="16" y="17" width="7" height="25" rx="2" fill="#e0569f" />
          <rect x="25" y="21" width="9" height="21" rx="2" fill="#5fc4ee" />
          <rect x="36" y="12" width="6" height="30" rx="2" fill="#c9d3e0" />
          <rect x="44" y="23" width="8" height="19" rx="2" fill="#3fb36b" />
          <rect x="54" y="26" width="9" height="16" rx="2" fill="#ff8a2a" />
        </g>
        <path d="M39 12V6" stroke="#c9d3e0" strokeWidth="1.4" />
        <g fill="#fff" opacity="0.9">
          <rect x="18" y="21" width="3" height="1.6" /><rect x="18" y="26" width="3" height="1.6" />
          <rect x="27" y="25" width="5" height="1.6" /><rect x="27" y="30" width="5" height="1.6" />
          <rect x="46" y="27" width="4" height="1.6" />
        </g>
        <g transform="translate(70 17) rotate(25)" stroke="#13202f" strokeWidth="1.2" strokeLinejoin="round">
          <path d="M0 9c-3-1-4-4-3-7l3 1z" fill="#ffb648" />
          <path d="M3-9c4 3 5 9 3 15H0C-2 0-1-6 3-9z" fill="#f1f5f9" />
          <circle cx="3" cy="-2" r="1.8" fill="#2ee6d6" />
          <path d="M1 6l2 6 2-6z" fill="#ff6b8a" />
        </g>
      </svg>
      <span className="mt-cover__coin">Ȼ</span>
    </div>
  );
}
