// The ceremonial face of the palace (titles, buttons, card indices), loaded once on demand.
import { useEffect, useState } from 'react';

const HREF = 'https://fonts.googleapis.com/css2?family=DM+Serif+Display&display=swap';
export const FONT = "'DM Serif Display', Georgia, serif";

if (typeof document !== 'undefined' && !document.querySelector(`link[href="${HREF}"]`)) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = HREF;
  document.head.appendChild(link);
}

let ready = false;
/** The cards are drawn once, so the face must be there first (or given up on after 2 s). */
export function useFontReady() {
  const [ok, setOk] = useState(ready);
  useEffect(() => {
    if (ready) return undefined;
    let live = true;
    const done = () => { ready = true; if (live) setOk(true); };
    const link = document.querySelector(`link[href="${HREF}"]`);
    const load = () => document.fonts.load("40px 'DM Serif Display'", '0123456789VDRAP').then(done, done);
    if (link?.sheet) load();
    else link?.addEventListener('load', load);
    const timer = setTimeout(done, 2000);
    return () => { live = false; clearTimeout(timer); link?.removeEventListener('load', load); };
  }, []);
  return ok;
}
