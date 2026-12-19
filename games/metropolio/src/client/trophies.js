import { money, plural } from './i18n.js';

/** The trophies of a finished game (from `game.stats`): who did best at what. */
export function trophiesOf(v, nameOf) {
  const s = v.stats ?? {};
  const best = (key) => {
    let top = null;
    for (const p of v.players) if ((s[p.id]?.[key] ?? 0) > (top ? s[top.id][key] : 0)) top = p;
    return top && { id: top.id, value: s[top.id][key] };
  };
  const list = [
    { key: 'rentIn', icon: '💰', title: 'Roi du loyer', text: (x) => `${money(x)} de loyers encaissés` },
    { key: 'bestRent', icon: '⚡', title: 'Coup de massue', text: (x) => `un loyer de ${money(x)}` },
    { key: 'built', icon: '🏗', title: 'Bâtisseur', text: (x) => `${plural(x, 'construction')}` },
    { key: 'bought', icon: '🔑', title: 'Collectionneur', text: (x) => `${plural(x, 'terrain')} acquis` },
    { key: 'laps', icon: '🚀', title: 'Globe-trotter', text: (x) => `${plural(x, 'tour')} du plateau` },
    { key: 'trades', icon: '🤝', title: 'Négociateur', text: (x) => `${plural(x, 'échange')}` },
    { key: 'doubles', icon: '🎲', title: 'Main chanceuse', text: (x) => `${plural(x, 'double')}` },
    { key: 'frozen', icon: '❄', title: 'Habitué du froid', text: (x) => `${plural(x, 'séjour')} en Cryo-cellule` },
  ];
  return list.map((t) => ({ ...t, who: best(t.key) })).filter((t) => t.who).map((t) => ({ ...t, name: nameOf(t.who.id), line: t.text(t.who.value) }));
}
