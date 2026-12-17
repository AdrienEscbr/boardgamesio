import { TITLES, WAX } from './titles.js';

/** The wax seal of a title; it is stamped after `delay` ms. */
export default function Seal({ role, size = 20, delay = 0 }) {
  const t = TITLES[role];
  if (!t) return null;
  return (
    <svg key={role} className="pi-seal" style={{ animationDelay: `${delay}ms` }} width={size} height={size} viewBox="-14 -14 28 28" aria-hidden>
      <path d={WAX} fill={t.wax} />
      <circle r="9.6" fill="none" stroke="rgba(0,0,0,.3)" strokeWidth="1.4" />
      <path d={t.path} fill={t.glyph} fillRule="evenodd" transform="scale(.82)" />
    </svg>
  );
}
