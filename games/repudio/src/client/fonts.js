// The 1925 gambling den faces (Art Deco display, geometric sans), loaded once on demand.
const HREF = 'https://fonts.googleapis.com/css2?family=Limelight&family=Josefin+Sans:wght@400;600;700&display=swap';
if (typeof document !== 'undefined' && !document.querySelector(`link[href="${HREF}"]`)) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = HREF;
  document.head.appendChild(link);
}
