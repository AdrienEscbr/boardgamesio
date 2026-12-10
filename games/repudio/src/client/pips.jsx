// Flat dice for the panel, the labels, the results and the home-page cover (no 3D here).
import './pips.css';

// The joker face: an eight-branch Art Deco star (as on the 3D dice).
const STAR = Array.from({ length: 16 }, (_, k) => {
  const r = k % 2 ? 2.6 : k % 4 ? 6 : 8;
  const a = (k / 16) * Math.PI * 2 - Math.PI / 2;
  return `${k ? 'L' : 'M'}${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
}).join(' ') + 'Z';
const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

/** A flat die; the joker face carries the star. */
export function Pips({ face, className = '' }) {
  if (face === 1) {
    return (
      <span className={`rp-pips is-star ${className}`} aria-hidden>
        <svg viewBox="-10 -10 20 20"><path d={STAR} /><circle r="1.6" /></svg>
      </span>
    );
  }
  return (
    <span className={`rp-pips ${className}`} aria-hidden>
      {Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[face]?.includes(i) ? 'on' : ''} />)}
    </span>
  );
}
