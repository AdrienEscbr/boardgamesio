---
objective: "Ajouter CriminelIO, un jeu de déduction sur plateau (qui, avec quoi, où) dans une station spatiale, de 3 à 6 joueurs, robots possibles."
status: en cours (étapes 1 et 2 faites, maquette à relire avec Adrien)
---

# Plan: CriminelIO (déduction sur plateau, station spatiale)

Auteur affiché : Adrien. Jeu `games/criminel`, paquet `@bgio/criminel`, préfixe de commit `CriminelIO :`, branche `feat/criminelio`.
Mécaniques du genre « déduction en huis clos » ; nom, personnages, armes, lieux et plateau entièrement originaux (pas le nom, les personnages ni le plateau d'un jeu du commerce).

## Choix validés (2026-12-07)

| Sujet | Choix |
| ----- | ----- |
| Auteur | Adrien |
| Nom | CriminelIO |
| Déplacement | Plateau quadrillé + dé : couloirs, modules (pièces) à portes, tubes de maintenance (passages secrets) |
| Univers | Station spatiale |
| Accusation | Seulement depuis le noyau central |
| Règles de détail ci-dessous | Validées par Adrien |

## Contenu (proposition)

| Catégorie | Cartes |
| --------- | ------ |
| Suspects (6, une couleur chacun = un pion) | Commandante Vega (rouge), Docteur Okafor (vert), Ingénieure Tanaka (jaune), Pilote Ravel (bleu), Biologiste Lindqvist (violet), Androïde K-7 (blanc) |
| Armes (6) | Clé dynamométrique, Seringue de sédatif, Pistolet à rivets, Câble haute tension, Bouteille d'oxygène, Scalpel laser |
| Modules (9) | Passerelle, Laboratoire, Serre hydroponique, Infirmerie, Salle des machines, Réfectoire, Quartiers, Observatoire, Sas d'arrimage |

Plateau : grille d'environ 17 × 17 cases, pensée pour le téléphone. Les 9 modules sont autour d'un noyau central (le sas de l'accusation). Deux tubes de maintenance relient les modules des coins opposés.

## Règles

| Sujet | Choix proposé |
| ----- | ------------- |
| Joueurs | 3 à 6, robots possibles. Chacun incarne un suspect ; les suspects non joués restent des pions neutres |
| Mise en place | Une carte de chaque catégorie, tirée au hasard, va dans le dossier secret. Les 18 autres sont distribuées ; s'il en reste qui ne se partagent pas également, elles sont montrées à tous |
| Tour | Lancer le dé (1 dé à 6 faces), avancer d'au plus ce nombre de cases en couloir (orthogonal, pas sur un autre pion). Entrer dans un module par une porte arrête le mouvement. Depuis un module d'angle, on peut prendre le tube au lieu de lancer le dé |
| Départ | Tout l'équipage part du noyau central ; les armes sont réparties au hasard dans six modules ; le premier joueur est tiré au sort |
| Hypothèse | Facultative, seulement dans le module où l'on vient d'entrer : suspect + arme + ce module. Le pion du suspect nommé (et l'arme) sont amenés dans le module. Un joueur ainsi déplacé peut faire une hypothèse sur place à son tour suivant sans bouger |
| Pas deux fois de suite | On ne peut pas refaire une hypothèse dans le même module au tour suivant sans en être sorti (sauf si on y a été amené) |
| Réfutation | Dans le sens du jeu, le premier joueur qui détient au moins une des trois cartes en montre une au seul auteur ; s'il n'en a qu'une, elle est montrée d'office, sinon il choisit. Tout le monde voit qui a passé et qui a montré, pas quoi |
| Accusation | Seulement depuis le noyau central : au début de son tour si l'on y est, ou en y entrant. Juste → victoire, dossier révélé. Fausse → le joueur est éliminé : il ne joue plus mais continue de réfuter. Si tous les autres sont éliminés, le dernier gagne |
| Fiche d'enquête | Fiche automatique et privée : mes cartes et les cartes qu'on m'a montrées sont cochées ; je peux ajouter mes propres marques (✗, ?, initiales). Historique des hypothèses et réfutations visible par tous |
| Chrono écoulé / absent | Un robot « normal » joue à sa place (choix de la carte à montrer compris) |
| Robots | Facile, normal et difficile. Le facile n'utilise que ses propres cartes et celles qu'on lui montre. Le normal ajoute les déductions simples. Le difficile déduit aussi des réfutations des autres (« X a montré une carte parmi A, B et C »). Tous visent le module qui les intéresse, et montrent de préférence une carte déjà vue par celui qui demande |

## Phases

| # | Phase | Commit |
| - | ----- | ------ |
| 1 ✅ | Moteur (plateau, déplacements, hypothèses, réfutations, accusations) + plugin + robots + tests + arène | `CriminelIO : moteur, robots et plugin` |
| 2 ✅ | Maquette visuelle `/#/dev/criminel` : plan de station, pions, dé, cartes, fiche d'enquête | `CriminelIO : maquette visuelle` |
| 3 | Écran de jeu complet, enregistrement dans `apps/server` et `apps/web`, docs | `CriminelIO : écran de jeu…` |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| architecture | aucune évolution du socle attendue : la réfutation est une décision d'un autre joueur, que `pending` exprime par `{ key, playerId }` avec une clé propre | 1 |
| regression | ajout pur ; enregistrement dans les deux registres | 3 |
| documentation | `aidd_docs/memory/project-brief.md` (tableau des jeux), `codebase-map.md`, `testing.md`, `README.md` | 3 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| `view` ne révèle jamais d'information cachée | dossier secret, mains, carte montrée (visible du seul demandeur) |
| `rng` injecté dans toute fonction aléatoire | donne, dé, robots |
| Interface en français, code en anglais | tout le jeu |
| `npm test` avant commit, `npm run build` avant push | coding-assertions |

## Étape 1 : résultats

Plateau 19 × 23 (`src/engine/board.js`, carte ASCII) : 9 modules, noyau central à 4 portes, tubes Observatoire ↔ Sas d'arrimage et Laboratoire ↔ Salle des machines. Du noyau, un module est à 5 à 10 cases.

Arène (`node games/criminel/scripts/arena.js`), 300 parties :
- facile / normal / difficile : 0 % / 42 % / 58 %, 12,5 tours chacun ;
- 4 robots normaux : 9,6 tours chacun ;
- 3 robots difficiles : 10,7 tours chacun ;
- 3 robots faciles : environ 38 tours chacun (ils ne déduisent presque rien) ;
- aucune fausse accusation, décision la plus lente < 20 ms.

## Étape 2 : maquette

Page `/#/dev/criminel` (`?auto` : je suis joué par un robot ; `&fast` : robots rapides ; `&n=3..6`). `Game.jsx` est l'écran de jeu complet, partagé avec l'étape 3 par la prop `local`.

- Plan holographique en SVG, tiré de la carte ASCII du moteur : coque, dalles de couloir, modules en verre teinté avec leur glyphe en filigrane, portes lumineuses, noyau en réacteur animé, trappes de tubes, armes dans les modules.
- Feedforward :
  - après le dé, les cases accessibles s'allument en vague, à partir du pion ;
  - au survol (premier toucher sur mobile, le second valide), le chemin s'affiche en pointillés, avec un pion fantôme au bout ;
  - les trappes de tube clignotent quand on peut les prendre ;
  - dans le compositeur d'hypothèse, les cartes déjà connues sont barrées et étiquetées (« à moi », « public », le nom de qui l'a).
- Feedback :
  - le dé roule ;
  - le pion marche case par case avec un tic par case ;
  - le tube dématérialise le pion ;
  - un suspect appelé est aspiré dans le module ;
  - l'hypothèse est projetée en trois cartes au-dessus du module ;
  - les réponses s'affichent en bulles sous les sièges, dans l'ordre (« Rien », « Montre une carte ») ;
  - la carte montrée vole d'un siège à l'autre, retournée pour les autres. Quand elle m'est destinée, elle passe au centre face visible, puis se range dans la fiche, dont la ligne s'allume ;
  - à l'accusation, le dossier s'ouvre au noyau et ses trois cartes se retournent (vert si juste, rouge si faux).
- Compositeur d'hypothèse et d'accusation, et panneau de réfutation : ils montent du dock, sans fenêtre modale. L'accusation demande une confirmation.
- Fiche d'enquête (grille cartes × joueurs, remplie toute seule pour le certain, marques ✗ ? ✓ gardées sur l'appareil) et journal des hypothèses. Sur téléphone, elle s'ouvre dans une feuille du bas ; sur grand écran (≥ 960 px), elle est dans un panneau latéral.

### Retours d'Adrien sur la maquette (2026-12-07)

- **Images** : Adrien fournit les illustrations des modules, du noyau et du sol des couloirs. Elles se déposent dans `games/criminel/src/client/assets/`, et le plateau les prend sans toucher au code. Liste, formats et prompts : `assets/README.md`. Sans image, le dessin vectoriel reste.
- **Lisibilité** : noms des modules sur un bandeau sombre, pions, armes et dalles plus grands et plus contrastés.
- **Cartes montrées** : la carte qu'on me montre arrive en grand depuis le siège de celui qui la montre, et reste affichée jusqu'à « Noté ». La fiche garde la rangée « On m'a montré », avec qui l'a montrée.
- **Fiche sans assistance** : seules mes cartes et les cartes publiques sont pré-remplies. Chaque autre case est un champ libre de 4 caractères au plus. Le compositeur ne marque plus que mes cartes et les cartes publiques.

### Retours d'Adrien, 2e tour (2026-12-07)

- **Rythme** : le serveur laisse le temps de voir. Les robots réfléchissent selon l'étape (`PACE.bot`, 1,1 à 1,7 s). Après une hypothèse ou une accusation, le serveur marque une pause (`game.beat`, `pending.autoMs`) dont la durée suit le récit : 1,7 s pour l'hypothèse, 0,9 s par joueur qui passe, 2,2 s pour la réponse, 4,3 s pour une accusation. Le socle accepte désormais `pending.botMs`, le délai d'un robot choisi par le jeu.
- **Séquencé** : un bandeau narrateur sous les sièges dit ce qui se passe, une chose après l'autre :
  - le dé qui roule ;
  - l'entrée dans un module ;
  - l'hypothèse avec ses trois cartes en grand, puis chaque réponse qui s'ajoute (✗, « montre une carte », « personne ! ») ;
  - l'accusation.

  Le récit reste dans l'ordre même quand les réponses arrivent en plusieurs fois. Sur grand écran, le narrateur se tient à gauche du plan, avec de grandes cartes.
- **Panneau de droite supprimé.** Le dock montre mes cartes en grand, la rangée « On m'a montré », et un bouton « Calepin » (touche N).
- **Calepin** : il s'ouvre par-dessus le jeu, en plein écran sur téléphone et en grand bloc à droite sur grand écran. C'est un bloc-notes à spirale, papier ligné crème, marge rouge, notes à l'encre bleue manuscrite (police Caveat). La grille tient à l'écran, une ligne par carte. La ligne de l'hypothèse en cours est surlignée. Le journal est écrit à la main sur les lignes.
- **Temps de notes entre deux joueurs** (demande d'Adrien) :
  - À la fin de chaque tour, la partie attend que chaque joueur humain touche « Continuer » (ou Entrée). C'est `game.waiting` et l'action `continue`.
  - Une option « Passer automatiquement » (action `autoNext`) évite d'attendre. Elle se règle dans le panneau et dans les réglages, et elle est gardée sur l'appareil.
  - Les robots ne font jamais attendre la table. Un crayon s'agite sur le siège des joueurs qui notent encore.
  - Côté socle, `pending.waitFor` : la pause n'attend pas les joueurs absents, et elle dure au plus 90 s (`WAIT_NOTES_MS`).
- **Calepin pendant une hypothèse** (2026-12-08) : un bouton « Calepin » dans le compositeur (et la touche N). Pendant qu'on compose ou qu'on réfute, le calepin s'ouvre sans voile, au-dessus du dock, qui reste utilisable. Les lignes du suspect, de l'arme et du module choisis sont surlignées.
- **Plus de minuterie cachée sur « Continuer »** : la table attend sans limite le clic des joueurs présents. Il reste seulement un filet de sécurité de 15 min (`WAIT_NOTES_MS`) pour un joueur resté connecté mais parti. Les absents ne sont toujours pas attendus.
- **Rester dans son module** (choix d'Adrien, 2026-12-08) : constat de départ, les modules voisins sont à 4-7 cases, donc avec un dé on n'atteint un autre module qu'environ 1 tour sur 3.
  - Après le dé, « Rester » dans un module mène à l'hypothèse sur place. Au noyau, il mène à l'accusation. Dans un couloir, il finit le tour. Un joueur bloqué dans un module a droit aussi à l'hypothèse.
  - Les robots restent quand le module peut encore être celui du dossier et qu'aucun autre n'est à portée. Ils ne restent pas là où ils viennent de demander : sinon, les robots faciles répétaient la même hypothèse sans fin.

## Étape 3 : jeu complet et branchement (2026-12-08)

- Descripteur client `index.js` : auteur Adrien, 3 à 6 joueurs, robots, « Temps par décision ».
- Écrans :
  - couverture (trois cartes du dossier) ;
  - réglages du salon (niveau des robots) ;
  - résultats (dossier ouvert, puis chaque enquêteur avec son rôle, ses hypothèses et son accusation).
- Branché dans `apps/server/index.js`, `apps/web/src/games.js` et les deux `package.json`.
- Une dernière pause `solved` (6 s) laisse le dossier s'ouvrir avant l'écran de résultats (`isFinished` reste faux pendant ce temps).
- Test réseau (`server.test.js`) : un humain et deux robots jouent une partie entière par le serveur. L'humain ne voit jamais les mains des robots ni le dossier.
- Docs mises à jour : project-brief, README, testing, codebase-map, architecture et CLAUDE.md (`waitFor`, `botMs`).
- La page de revue `/#/dev/criminel` affiche maintenant l'écran de résultats en fin de partie.
