// The display face of the city (titles, prices, buttons), loaded once on demand.
import { useEffect, useState } from 'react';

const HREF = 'https://fonts.googleapis.com/css2?family=Righteous&display=swap';
export const FONT = "'Righteous', 'Trebuchet MS', sans-serif";

if (typeof document !== 'undefined' && !document.querySelector(`link[href="${HREF}"]`)) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = HREF;
  document.head.appendChild(link);
}

let ready = false;
/** The board is laid out with the display face: wait for it (or give up after 2 s). */
export function useFontReady() {
  const [ok, setOk] = useState(ready);
  useEffect(() => {
    if (ready) return undefined;
    let live = true;
    const done = () => { ready = true; if (live) setOk(true); };
    const link = document.querySelector(`link[href="${HREF}"]`);
    const load = () => document.fonts.load("40px 'Righteous'", 'MetropolIO 0123456789Ȼ').then(done, done);
    if (link?.sheet) load();
    else link?.addEventListener('load', load);
    const timer = setTimeout(done, 2000);
    return () => { live = false; clearTimeout(timer); link?.removeEventListener('load', load); };
  }, []);
  return ok;
}
