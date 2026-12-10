// The 1925 gambling den display face (engraved Roman capitals), loaded once on demand.
const HREF = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&display=swap';
if (typeof document !== 'undefined' && !document.querySelector(`link[href="${HREF}"]`)) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = HREF;
  document.head.appendChild(link);
}
