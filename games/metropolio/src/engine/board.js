// The MetropolIO board: 40 spaces around a retro-futuristic city, home-made names, prices,
// rents and cards. Pure data, plus a few lookups.

export const BOARD_SIZE = 40;
export const GO = 0;
export const JAIL = 10;
export const PARK = 20;
export const GO_TO_JAIL = 30;
export const SALARY = 200;
export const JAIL_FINE = 50;
export const MAX_JAIL_TRIES = 3;
export const HOUSE_STOCK = 32;
export const TOWER_STOCK = 12;
export const TOWER = 5; // houses on a space: 0-4, then 5 = a tower
export const STATION_RENTS = [25, 50, 100, 200];
export const UTILITY_TIMES = [4, 10];

/** The eight districts, cheapest first: the houses there cost `house`. */
export const GROUPS = [
  { id: 0, name: 'Faubourg des Rouages', house: 50 },
  { id: 1, name: 'Quai des Dirigeables', house: 60 },
  { id: 2, name: 'Cité des Automates', house: 100 },
  { id: 3, name: 'Allée des Néons', house: 110 },
  { id: 4, name: 'Boulevard Atomique', house: 150 },
  { id: 5, name: 'Plateau des Fusées', house: 160 },
  { id: 6, name: 'Jardins Suspendus', house: 200 },
  { id: 7, name: 'Sommet Chromé', house: 220 },
];

// `rents`: bare, then 1 to 4 houses, then a tower.
const lot = (name, group, price, rents) => ({ kind: 'lot', name, group, price, rents });
const station = (name) => ({ kind: 'station', name, price: 200 });
const utility = (name) => ({ kind: 'utility', name, price: 150 });

export const SPACES = [
  { kind: 'go', name: 'Spatioport' },
  lot('Impasse des Engrenages', 0, 60, [2, 10, 30, 85, 125, 180]),
  { kind: 'card', deck: 'civic', name: 'Fonds civique' },
  lot('Rue des Ressorts', 0, 80, [4, 20, 60, 170, 245, 350]),
  { kind: 'tax', name: 'Redevance orbitale', amount: 150 },
  station('Station Aurore'),
  lot('Quai des Zeppelins', 1, 100, [6, 30, 90, 255, 360, 510]),
  lot('Ponton des Aérostats', 1, 110, [6, 30, 90, 260, 370, 520]),
  { kind: 'card', deck: 'signal', name: 'Transmission' },
  lot('Hangar des Nacelles', 1, 130, [8, 40, 120, 335, 470, 655]),
  { kind: 'jail', name: 'Cryo-cellule' },
  lot('Rue des Androïdes', 2, 150, [10, 45, 135, 370, 510, 705]),
  lot('Avenue des Servomoteurs', 2, 150, [10, 45, 135, 370, 510, 705]),
  utility('Centrale à fusion'),
  lot('Place des Circuits', 2, 170, [12, 55, 165, 445, 610, 835]),
  station('Station Zénith'),
  lot('Passage Fluorescent', 3, 190, [14, 65, 195, 520, 705, 955]),
  { kind: 'card', deck: 'civic', name: 'Fonds civique' },
  lot('Allée des Enseignes', 3, 190, [14, 65, 195, 520, 705, 955]),
  lot('Galerie Cathodique', 3, 210, [16, 75, 225, 595, 795, 1065]),
  { kind: 'park', name: 'Parc des Comètes' },
  lot("Boulevard de l'Atome", 4, 230, [18, 80, 240, 625, 830, 1100]),
  { kind: 'card', deck: 'signal', name: 'Transmission' },
  lot('Rue des Isotopes', 4, 230, [18, 80, 240, 625, 830, 1100]),
  lot('Avenue du Réacteur', 4, 250, [22, 100, 300, 770, 1010, 1325]),
  station('Station Nadir'),
  lot('Rampe de Lancement', 5, 270, [24, 105, 315, 795, 1030, 1335]),
  utility('Réseau hydraulique'),
  lot('Rue des Propulseurs', 5, 270, [24, 105, 315, 795, 1030, 1335]),
  lot('Esplanade Orbitale', 5, 290, [28, 120, 360, 900, 1155, 1480]),
  { kind: 'goToJail', name: 'Contrôle robotique' },
  lot('Terrasse des Serres', 6, 310, [32, 135, 405, 995, 1260, 1595]),
  { kind: 'card', deck: 'civic', name: 'Fonds civique' },
  lot('Allée des Lianes Solaires', 6, 310, [32, 135, 405, 995, 1260, 1595]),
  lot('Belvédère des Nuages', 6, 330, [34, 145, 435, 1055, 1320, 1650]),
  station('Station Éclipse'),
  { kind: 'card', deck: 'signal', name: 'Transmission' },
  lot("Flèche d'Argent", 7, 360, [40, 165, 495, 1175, 1445, 1775]),
  { kind: 'tax', name: 'Taxe sur le luxe chromé', amount: 100 },
  lot('Couronne Chromée', 7, 400, [48, 190, 570, 1310, 1570, 1885]),
].map((space, index) => ({ index, ...space }));

export const isOwnable = (index) => ['lot', 'station', 'utility'].includes(SPACES[index]?.kind);
export const OWNABLE = SPACES.filter((s) => isOwnable(s.index)).map((s) => s.index);
export const STATIONS = SPACES.filter((s) => s.kind === 'station').map((s) => s.index);
export const UTILITIES = SPACES.filter((s) => s.kind === 'utility').map((s) => s.index);
/** The spaces of each district, by group id. */
export const GROUP_SPACES = GROUPS.map((g) => SPACES.filter((s) => s.kind === 'lot' && s.group === g.id).map((s) => s.index));
export const mortgageValue = (index) => SPACES[index].price / 2;
/** Lifting a mortgage costs what it brought, plus 10 %. */
export const unmortgageCost = (index) => Math.ceil(mortgageValue(index) * 1.1);

// ---------------------------------------------------------------------------
// Cards. Effects:
//   { goto, salary? }          move forward to a space (the salary when passing the Spatioport)
//   { back }                   move back a few spaces
//   { forward }                move forward a few spaces
//   { nearest: 'station' }     to the next station; its owner gets twice the rent
//   { nearest: 'utility' }     to the next utility; its owner gets 10 × the dice
//   { jail: true }             straight to the Cryo-cellule
//   { jailCard: true }         kept until used or traded
//   { collect } / { pay }      from / to the bank
//   { collectEach } / { payEach }  from / to each other player
//   { repairs: [house, tower] }    to the bank, for each building
// ---------------------------------------------------------------------------

export const DECKS = {
  signal: [
    { id: 's1', text: 'Navette express : avancez jusqu’au Spatioport.', effect: { goto: 0 } },
    { id: 's2', text: 'Rendez-vous à la Couronne Chromée.', effect: { goto: 39 } },
    { id: 's3', text: 'Inauguration sur l’Avenue du Réacteur : allez-y.', effect: { goto: 24 } },
    { id: 's4', text: 'Livraison urgente Rue des Androïdes : allez-y.', effect: { goto: 11 } },
    { id: 's5', text: 'Prenez le monorail jusqu’à la Station Aurore.', effect: { goto: 5 } },
    { id: 's6', text: 'Monorail : allez à la prochaine station. Son propriétaire touche le double du loyer.', effect: { nearest: 'station' } },
    { id: 's7', text: 'Correspondance : allez à la prochaine station. Son propriétaire touche le double du loyer.', effect: { nearest: 'station' } },
    { id: 's8', text: 'Panne de courant : allez à la prochaine compagnie. Son propriétaire touche 10 fois les dés.', effect: { nearest: 'utility' } },
    { id: 's9', text: 'Turbulences : reculez de 3 cases.', effect: { back: 3 } },
    { id: 's10', text: 'Propulseur dorsal : avancez de 4 cases.', effect: { forward: 4 } },
    { id: 's11', text: 'Un robot de patrouille vous arrête : direction la Cryo-cellule.', effect: { jail: true } },
    { id: 's12', text: 'Code de dégel : vous sortirez de la Cryo-cellule. Gardez cette carte.', effect: { jailCard: true } },
    { id: 's13', text: 'Révision des façades : 25 Ȼ par maison, 100 Ȼ par tour.', effect: { repairs: [25, 100] } },
    { id: 's14', text: 'Excès de vitesse en aéroglisseur : payez 20 Ȼ.', effect: { pay: 20 } },
    { id: 's15', text: 'Élu au conseil de la métropole : versez 40 Ȼ à chaque joueur.', effect: { payEach: 40 } },
    { id: 's16', text: 'Vos actions de la Compagnie lunaire rapportent : recevez 60 Ȼ.', effect: { collect: 60 } },
  ],
  civic: [
    { id: 'c1', text: 'Navette offerte : avancez jusqu’au Spatioport.', effect: { goto: 0 } },
    { id: 'c2', text: 'Erreur de l’ordinateur central en votre faveur : recevez 180 Ȼ.', effect: { collect: 180 } },
    { id: 'c3', text: 'Révision de votre robot domestique : payez 40 Ȼ.', effect: { pay: 40 } },
    { id: 'c4', text: 'Vente d’actions de téléportation : recevez 45 Ȼ.', effect: { collect: 45 } },
    { id: 'c5', text: 'Code de dégel : vous sortirez de la Cryo-cellule. Gardez cette carte.', effect: { jailCard: true } },
    { id: 'c6', text: 'Brouillage illégal des ondes : direction la Cryo-cellule.', effect: { jail: true } },
    { id: 'c7', text: 'Inauguration de votre serre : chaque joueur vous offre 15 Ȼ.', effect: { collectEach: 15 } },
    { id: 'c8', text: 'Trop-perçu de la redevance : recevez 25 Ȼ.', effect: { collect: 25 } },
    { id: 'c9', text: 'Votre assurance anti-météorites arrive à terme : recevez 90 Ȼ.', effect: { collect: 90 } },
    { id: 'c10', text: 'Séjour en clinique orbitale : payez 90 Ȼ.', effect: { pay: 90 } },
    { id: 'c11', text: 'Inscription à l’Académie spatiale : payez 60 Ȼ.', effect: { pay: 60 } },
    { id: 'c12', text: 'Conseil en propulsion : recevez 30 Ȼ.', effect: { collect: 30 } },
    { id: 'c13', text: 'Réfection des voies du monorail : 35 Ȼ par maison, 110 Ȼ par tour.', effect: { repairs: [35, 110] } },
    { id: 'c14', text: 'Concours du plus beau robot : 2e prix, recevez 15 Ȼ.', effect: { collect: 15 } },
    { id: 'c15', text: 'Héritage d’un oncle martien : recevez 110 Ȼ.', effect: { collect: 110 } },
    { id: 'c16', text: 'Prime de la Fête des Comètes : recevez 100 Ȼ.', effect: { collect: 100 } },
  ],
};

export const cardById = (id) => DECKS.signal.find((c) => c.id === id) ?? DECKS.civic.find((c) => c.id === id);
export const JAIL_CARD_IDS = [...DECKS.signal, ...DECKS.civic].filter((c) => c.effect.jailCard).map((c) => c.id);
