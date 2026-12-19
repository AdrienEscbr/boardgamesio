---
objective: "Ajouter MetropolIO, un jeu d'achat de terrains dans une métropole rétro-futuriste, de 2 à 6 joueurs, robots possibles, plateau en semi-3D (CSS)."
status: in progress (étape 1 commitée, étape 2 faite, en revue)
---

# Plan: MetropolIO

Auteur affiché : Adrien. Jeu `games/metropolio`, paquet `@bgio/metropolio`, préfixe de commit `MetropolIO :`, branche `feat/metropolio`.

Jeu original de la famille « achat de terrains et loyers ». On ne reprend ni le nom, ni les noms de cases, ni les textes des cartes, ni les montants, ni l'apparence d'un jeu existant : seules les mécaniques du genre.

## Règles validées (Adrien, 2026-12-18)

| Sujet | Choix |
| ----- | ----- |
| Nom | MetropolIO |
| Thème | Métropole rétro-futuriste (chrome, néons, monorails, fusées) |
| Rendu | Plateau en semi-3D en CSS (perspective), sans three.js |
| Version | Tout dans une seule version : échanges, enchères, hypothèques, constructions |
| Partie normale (défaut) | 2 à 6 joueurs ; 40 cases ; achat ou enchères ; loyer doublé sur quartier complet ; 4 maisons puis 1 tour ; construction égale ; stock limité (32 maisons, 12 tours) ; hypothèques ; échanges libres ; prison avec sortie par double, paiement ou carte ; 3 doubles de suite = prison ; le parc ne rapporte rien ; le dernier joueur non ruiné gagne |
| Options de salon (désactivées par défaut) | Limite de durée (tours ou minutes, puis le plus gros patrimoine gagne) ; terrains distribués au départ ; argent de départ ; **cagnotte du parc** : l'argent versé à cause des cases et des cartes s'y accumule, le joueur qui s'y arrête la ramasse |

## Choix de détail (à corriger si besoin)

### Plateau et monnaie

| Sujet | Choix proposé |
| ----- | ------------- |
| Monnaie | Le crédit, noté `Ȼ` (« 1 500 Ȼ ») |
| Coins | Départ = **Spatioport** (+200 Ȼ en passant ou en s'arrêtant) ; prison = **Cryo-cellule** (simple visite quand on s'y arrête) ; parc = **Parc des Comètes** ; « allez en prison » = **Contrôle robotique** |
| Quartiers (8, du moins cher au plus cher) | Faubourg des Rouages · Quai des Dirigeables · Cité des Automates · Allée des Néons · Boulevard Atomique · Plateau des Fusées · Jardins Suspendus · Sommet Chromé. 2 terrains pour le premier et le dernier, 3 pour les autres (22 terrains) |
| Stations | 4 stations de monorail : loyer 25 / 50 / 100 / 200 Ȼ selon le nombre possédé |
| Compagnies | Centrale à fusion et Réseau hydraulique : 4 × les dés, 10 × si on a les deux |
| Taxes | Redevance orbitale (200 Ȼ) et Taxe sur le luxe chromé (100 Ȼ) |
| Cartes | Deux pioches de 16 cartes à nous : **Transmission** (déplacements surtout) et **Fonds civique** (argent surtout). Effets du genre : avancer jusqu'à une case, reculer de 3, aller en Cryo-cellule, carte de sortie gardée en main, réparations par maison et par tour, payer ou recevoir de chaque joueur, recevoir ou payer la banque. Les pioches sont mélangées avec `rng` et la carte de sortie est retirée de la pioche tant qu'un joueur la garde |
| Montants | Grille de prix et de loyers maison, qui monte autour du plateau (environ 60 Ȼ à 400 Ȼ). Calibrée avec l'arène : il faut qu'une partie normale de robots se termine, et pas trop vite |

### Déroulement d'un tour

| Sujet | Choix proposé |
| ----- | ------------- |
| Ordre | Tiré au sort au départ |
| Tour | Gérer (construire, hypothéquer, échanger) → lancer les dés → avancer → régler la case → gérer à nouveau → finir son tour. Un double fait rejouer |
| Terrain libre | Acheter au prix, ou refuser : les enchères s'ouvrent aussitôt |
| Enchères | Au tour de table, à partir du joueur suivant. Chacun surenchérit (+10, +50, +100 ou un montant libre) ou se retire. Celui qui s'est retiré ne revient pas. La dernière offre l'emporte. Mise de départ 10 Ȼ. Personne n'enchérit : le terrain reste à la banque. Le joueur qui a refusé d'acheter peut aussi enchérir |
| Loyer | Pas de loyer sur un terrain hypothéqué. Le propriétaire touche le loyer même s'il est en Cryo-cellule |
| Cryo-cellule | Jusqu'à 3 tentatives de double. Avant de lancer, on peut payer 50 Ȼ ou jouer sa carte de sortie. Après le 3e échec, on paie 50 Ȼ et on avance du lancer. Sortir avec un double ne fait pas rejouer |
| Constructions | Seulement pendant son tour (ou pour rembourser une dette). Quartier complet et sans hypothèque, écart d'une maison au plus entre les terrains. La tour remplace 4 maisons. Revente à moitié prix, en restant égal. Quand les maisons manquent, il faut attendre que quelqu'un en rende |
| Hypothèques | Hypothéquer rapporte la moitié du prix. Lever l'hypothèque coûte ce montant + 10 %. On ne peut pas hypothéquer un terrain si son quartier porte encore des constructions |
| Échanges | Pendant son tour, avec n'importe quel joueur : terrains (seulement ceux dont le quartier n'a aucune construction), crédits, cartes de sortie, dans les deux sens. Le destinataire accepte, refuse ou fait une contre-proposition (qui revient à l'auteur, et ainsi de suite). 3 propositions au plus par tour et par destinataire, pour éviter le harcèlement. Un terrain hypothéqué reçu par échange garde son hypothèque, sans frais à payer tout de suite |
| Dette | Quand on doit plus que ce qu'on a, on garde la main pour vendre des constructions, hypothéquer ou proposer des échanges. Ensuite on paie, ou on déclare faillite |
| Faillite | Envers un joueur : il reçoit tout (crédits, terrains, qui restent hypothéqués, cartes) et les constructions sont revendues à la banque au profit du créancier. Envers la banque : les terrains reviennent à la banque, libres, sans constructions. Le joueur ruiné devient spectateur |
| Fin de partie normale | Il ne reste qu'un joueur non ruiné |

### Options de salon

| Option | Valeurs | Défaut |
| ------ | ------- | ------ |
| Joueurs | 2 à 6 | 4 |
| Argent de départ | 1 000, 1 500 ou 2 000 Ȼ | 1 500 Ȼ |
| Limite de durée | Aucune · 10, 20 ou 30 tours de table · 30, 45, 60 ou 90 minutes | Aucune |
| Terrains distribués | Aucun, 2 ou 3 par joueur (tirés au sort et offerts) | Aucun |
| Cagnotte du parc | Oui / non | Non |
| Chrono par décision | 20, 30 (défaut), 60 s ou illimité. Temps écoulé ou joueur absent : le plus court chemin (voir plus bas) | 30 s |
| Robots | Facile, normal ou difficile | Normal |

- **La limite de durée :** quand elle est atteinte, on finit le tour de table en cours, pour que tout le monde ait joué autant de tours. Le patrimoine compte les crédits, la valeur des terrains (la moitié s'ils sont hypothéqués) et le prix d'achat des constructions. En cas d'égalité, celui qui a le plus de crédits gagne.
- **La cagnotte du parc :** elle reçoit les taxes, les amendes et paiements des cartes à la banque (réparations comprises) et les 50 Ȼ de la Cryo-cellule. Les achats, les constructions et les levées d'hypothèque n'y vont pas. Elle repart de zéro quand quelqu'un la ramasse.

### Robots

| Niveau | Comportement |
| ------ | ------------ |
| Facile | Achète quand il lui reste de quoi, construit au hasard, n'échange jamais, enchérit un peu au hasard |
| Normal | Garde une réserve, achète en priorité ce qui complète ses quartiers, construit jusqu'à 3 maisons, enchérit jusqu'à la valeur du terrain, accepte un échange qui lui rapporte nettement plus |
| Difficile | Estime chaque terrain par la probabilité qu'on s'y arrête (distribution calculée une fois pour toutes, Cryo-cellule comprise) et le loyer qu'il rapporte. Propose des échanges qui lui complètent un quartier. Joue sur la pénurie de maisons et ajuste sa réserve aux loyers adverses en vue |

Les robots estiment leur **position** sur tout le plateau : leurs terrains, leurs quartiers complets (et ceux où il ne leur manque qu'un terrain), moins une part des quartiers complets de leurs adversaires (chaque adversaire n'en paie qu'une part). Un achat, une enchère ou un échange vaut ce qu'il change à cette position, ce qui rend possibles les échanges gagnants pour les deux. Un robot qui propose un échange calcule le prix que l'autre devrait accepter. Après un refus, il attend 6 tours avant de redemander à la même personne. Le robot facile n'accepte qu'une très bonne affaire, jusqu'au 60e tour.

Les robots décident à partir de leur vue (`viewFor`). Ici rien n'est caché, sauf l'ordre des pioches. L'arène (`node games/metropolio/scripts/arena.js`) mesure les taux de victoire, la durée moyenne d'une partie en tours et le temps de décision.

### Information cachée

Presque tout est public. La vue ne révèle jamais l'ordre des pioches. Une proposition d'échange en cours n'est visible que de son auteur et de son destinataire, et les autres voient seulement « X négocie avec Y ».

### Ajouts de l'étape 1

| Sujet | Choix |
| ----- | ----- |
| Temps écoulé ou absent | Le plus court chemin : lancer les dés, finir le tour, refuser l'échange, réunir les fonds automatiquement. L'achat et l'enchère sont décidés comme le ferait un robot normal |
| Réunir les fonds | Une action « automatique » hypothèque d'abord les terrains isolés, puis vend les constructions (les moins chères d'abord), puis hypothèque le reste. Ensuite elle paie, ou déclare la faillite. L'écran pourra la proposer comme bouton |
| Tour sans 4 maisons en stock | Elle se revend entière : la case redescend à autant de maisons qu'il en reste |
| « Versez à chaque joueur » | Une seule dette : si le joueur fait faillite, ce qu'il lui reste est partagé entre les autres |

### Arène (`node games/metropolio/scripts/arena.js`, 2026-12-18)

| Table | Résultat |
| ----- | -------- |
| Normal contre difficile (100 parties) | difficile 55 %, normal 43 % ; 64 tours de table en médiane |
| Facile, normal, difficile (100) | 16 %, 27 %, 56 % ; 65 tours |
| 4 normaux (50) | 46 tours en médiane (de 29 à 77) |
| 6 joueurs, 2 de chaque niveau (30) | difficile 50 %, normal 47 %, facile 3 % ; 45 tours |
| Partie rapide en 20 tours, cagnotte, 2 terrains distribués (60) | facile 27 %, normal 38 %, difficile 35 % |

Entre 1 et 2 % des parties normales entre robots tournent encore après 400 tours : les terrains sont trop dispersés et personne ne complète de quartier. Décision la plus lente : 40 ms.

## Univers et écran (étape 2, à valider sur la maquette)

| Sujet | Choix proposé |
| ----- | ------------- |
| Plateau | Incliné en perspective CSS (`rotateX` vers 50°) au centre de l'écran. Au milieu, la silhouette de la métropole : tours chromées, monorail, fusée. Cases à bandeau de couleur de quartier, nom bien lisible au-dessus du dessin |
| Caméra | Suit doucement le pion actif. Sur téléphone, zoom sur le côté parcouru, et un geste pour voir tout le plateau |
| Pions | 6 pions rétro (fusée, robot, soucoupe, dirigeable, monocycle à réaction, chien-robot), debout face à la caméra. Ils sautent case par case |
| Dés | Deux cubes 3D en CSS qui roulent puis se posent |
| Constructions | Maisons = petits blocs chromés, tour = gratte-ciel à antenne. Ils poussent sur la case quand on construit et s'effondrent quand on les revend |
| Propriété | Liseré à la couleur du joueur sur la case ; case hypothéquée grisée, avec un cadenas |
| Commandes | Panneau 2D en bas : crédits, mes terrains par quartier, et les boutons de la décision en cours |
| Anticipation | Avant l'achat : la fiche du terrain avec ses loyers, et « complète le Boulevard Atomique » si c'est le cas. Avant de construire : maison fantôme sur la case et nouveau loyer. Avant d'hypothéquer : crédits après l'opération. Pendant un échange : ce que chacun donne et reçoit, côte à côte. Les cases où l'on peut agir sont mises en avant, les autres sont assombries |
| Retours | Les crédits volent d'un joueur à l'autre, avec « −120 Ȼ » et « +120 Ȼ » sous les étiquettes. La carte se retourne au-dessus de la pioche. « Adjugé ! » à la fin des enchères. Le pion est glacé à l'entrée de la Cryo-cellule. Sons synthétiques rétro et vibrations sur téléphone |
| Fiche de terrain | Un toucher sur une case ouvre sa fiche (prix, loyers, propriétaire) sur place, sans voile sombre |
| Résultats | Classement par patrimoine, avec la courbe de chaque joueur au fil des tours, et la ruine de chacun |
| Images | Tout est dessiné en SVG dans le code (choix d'Adrien, 2026-12-18) |

### Ce que la maquette fait (étape 2, `/#/dev/metropolio`, revue d'Adrien le 2026-12-18)

Retours d'Adrien sur la première maquette : on lisait mal les cases éloignées ; les dés n'avaient pas l'air en 3D ; on ne voyait ni son argent ni ses propriétés ; il fallait beaucoup plus de ludification et de retours, et ne pas lésiner sur les animations et les transitions.

- **Caméra** : la vue large de tout le plateau est la vue par défaut. On pince ou on glisse sur téléphone, on utilise la molette ou les boutons + et − sur ordinateur. Les boutons ↺ ↻ (ou les touches Q et E) tournent le plateau d'un quart de tour : le côté du fond passe devant, et chaque nom reste à l'endroit (le contenu des cases tourne en sens inverse). Le jeu approche la caméra de l'action (pion qui avance, achat, enchères, carte), puis revient à la vue large. Une fiche ouverte depuis le tableau de bord amène la caméra sur la case, affichée au-dessus de la fiche. Les mises à l'échelle sont des `scale3d`, sinon la perspective est faussée.
- **Loupe** : au survol à la souris, la case apparaît à plat et lisible, avec son propriétaire, son loyer et les chances d'y tomber. Une fiche ouverte se parcourt de case en case avec ‹ ›, en glissant le doigt, ou avec les flèches du clavier ; la case concernée a un halo doré.
- **Dés** : deux vrais cubes posés sur le plateau, arrondis, avec une ombre et des faces éclairées selon leur orientation finale. Ils partent du pion du lanceur, rebondissent trois fois (un son à chaque rebond) et se posent de travers. Le total s'affiche ensuite, avec un éclat doré pour un double. On lance d'un toucher ou d'un geste vers le haut, avec les dés en main qui tournent sur le bouton.
- **Tableau de bord** (toujours visible) : les crédits, qui défilent vers leur nouvelle valeur en vert ou en rouge avec l'écart affiché, le patrimoine, et les titres rangés par quartier. Les terrains qui manquent sont des emplacements vides, un quartier complet brille, et une carte hypothéquée est retournée. Toucher un titre ouvre sa fiche. Toucher un adversaire ouvre la même vue de ses crédits et de ses titres.
- **Anticipation** : avant de lancer les dés, les cases à portée sont teintées selon leurs chances. Les loyers adverses à portée portent un badge rouge « −450 Ȼ · 8 % », d'autant plus gros que la case est probable. Pendant une offre d'échange, les terrains concernés s'allument.
- **Retours** :
  - bannière « À vous ! » au début de mon tour ;
  - étiquettes sur les cases : loyer encaissé (son de caisse) ou payé, taxe, « +200 Ȼ » au Spatioport, « À vous ! » à l'achat, nouveau loyer après une construction ;
  - pièces qui volent entre les joueurs, plus nombreuses quand la somme est grosse ;
  - « Quartier complet ! » avec des confettis et toutes les cases du quartier qui brillent ;
  - annonces une par une pour ce que font les robots ;
  - carte tirée qui sort face cachée puis se retourne ;
  - pion qui s'écrase en atterrissant, gelé dans un bloc de glace en Cryo-cellule, qui vole en éclats à la faillite ;
  - maisons qui tombent du ciel avec un nuage de poussière.
- **Fin de partie** : le classement apparaît ligne par ligne et les courbes se tracent. Viennent ensuite les trophées (Roi du loyer, Coup de massue, Bâtisseur, Collectionneur, Globe-trotter, Négociateur, Main chanceuse, Habitué du froid), tirés de `game.stats`, que le moteur tient pour chaque joueur et que la vue publie.
- **Banc d'essai** : `window.__metropolio` expose la partie locale, et une barre de développement règle robots, niveau, limite, terrains distribués et cagnotte.

### Deuxième revue d'Adrien (2026-12-18)

- **Panneau** : il reste en bas, aussi sur ordinateur. Sur grand écran, le tableau de bord et les actions sont côte à côte.
  - Il a une **hauteur fixe** (`--panel-h` : 236 px sur téléphone, 232 px entre les deux, 156 px sur grand écran). Rien n'y défile.
  - Achat et enchères : le terrain est en petit à côté des boutons, et un toucher ouvre la fiche complète.
  - En Cryo-cellule, les outils sont réduits à des icônes sur téléphone.
  - Ce qui ne tient pas (l'offre d'échange, l'offre qu'on compose, le classement de fin) s'ouvre dans un volet repliable posé au pied du plateau. Depuis la quatrième revue, les boutons de l'échange sont dans ce volet ; le panneau ne garde qu'une phrase et, volet replié, un bouton pour le rouvrir.
- **Caméra** : des ressorts calculés image par image remplacent les transitions CSS. La molette répond vite et sans à-coups, le doigt déplace le plateau directement, et le quart de tour passe par la variable `--rot`.
  - Sur ordinateur, la caméra ne bouge plus toute seule. Sur téléphone, elle suit l'action ; le pion n'est suivi qu'une fois les dés posés.
  - À la fermeture d'une fiche, la caméra revient là où elle était.
- **Dés** : le pion attend que les dés soient posés (`move.dice`, pause serveur `diceMs` de 1,4 s). Le total s'affiche à plat par-dessus le plateau.
- **Enchères** : un joueur qui n'a plus de quoi surenchérir est retiré tout seul, et on le lui annonce.
- **Fiche d'une case** :
  - un clic sur une case amène la caméra sur elle, décalée à gauche du centre ;
  - la fiche a la même taille pour toutes les cases (280 × 392, 214 × 292 sur téléphone) et se place à droite de la case ;
  - de grosses flèches ‹ › sous la fiche permettent de passer de case en case.
- **Texte** : on ne peut plus le sélectionner dans la partie (sauf les champs de saisie).
- **Annuler** : la dernière construction, vente ou hypothèque peut être annulée tant que rien d'autre ne s'est passé (action `undo`). Le bouton apparaît dans les outils et sur la fiche.
- **Échanges** :
  - les terrains en jeu sont de grandes cartes, avec l'état de leur quartier ;
  - des notes signalent « Vous complétez le… » et « ⚠ X complète le… », et le bilan au prix d'achat s'affiche ;
  - sur le plateau, les terrains reçus sont en vert, les terrains donnés en rouge, avec une étiquette.
- **Troisième revue** :
  - **Joueurs** : sur grand écran, ils sont en colonne en haut à gauche. Le volet (échange, offre) se place dessous, dans la même colonne, et reste repliable ; la fiche et la caméra se centrent sur le reste de l'écran.
  - **Titres** : sur grand écran, ils passent sur plusieurs lignes et les cartes d'un même quartier se chevauchent. Les 28 titres tiennent en trois lignes dès 1100 px.
  - **Sommes** : elles attendent le pion. Le salaire s'affiche quand il passe le Spatioport, un loyer, une taxe ou un achat quand il arrive. Les crédits affichés sont retenus jusque-là.
  - **Échange en 4 étapes** : avec qui, ce que vous demandez, ce que vous donnez, récapitulatif. À chaque étape, seuls les terrains du côté concerné s'allument.
  - **Flèches de la fiche** : elles pointent vers la case voisine telle qu'elle est à l'écran. La flèche de gauche mène à la voisine la plus à gauche, et les flèches haut et bas du clavier marchent aussi.
  - **Mon pion** : il porte toujours une étiquette « Vous » à ma couleur. À mon tour, il grandit, l'étiquette sautille et un faisceau de lumière monte du pion.
- **Journal** : il sort du panneau et s'ouvre depuis une icône de la barre du haut, avec une pastille qui compte les nouveautés. Un événement qui porte sur une case ouvre sa fiche.
- **Quatrième revue** :
  - **Panneau** : les outils secondaires (annuler, construire, échanger) sont réduits à des icônes sur tous les écrans quand ils partagent la place avec une action, comme en Cryo-cellule. Sur grand écran, un titre hypothéqué ne montre plus que ⛓, sans mot tronqué.
  - **Échange sans chrono** : le chrono s'arrête pour répondre à une offre, et aussi pour en préparer une. Ouvrir la fenêtre d'échange envoie l'action `draft` (`game.drafting`) ; l'annuler envoie `{ type: 'draft', on: false }`. Envoyer l'offre, lancer les dés ou finir son tour remettent le chrono normal ; construire ou hypothéquer pour financer l'offre ne le remet pas. Les autres joueurs voient « prépare un échange… ». Il reste une limite large de 5 minutes (`tradeMs`, `durationMs` dans `pending`) pour qu'une partie ne reste pas bloquée par un joueur parti.
  - **Boutons de l'échange** : ils sont dans la fenêtre d'échange. Pour composer : Annuler, ‹ Retour, étape suivante ›, Proposer. Pour une offre reçue : Refuser, Contre-proposer, Accepter. Le gain de l'offre au prix d'achat s'affiche dans le titre de la fenêtre.
  - **Échange sur téléphone et tablette** (sous 1100 px) : la fenêtre d'échange est un tiroir posé en bas de l'écran, par-dessus le bandeau (qui ne fait alors que dire ce qui se passe), et non plus au-dessus du plateau.
    - Les cartes en jeu sont plus petites et les trois boutons tiennent sur une ligne.
    - Toucher un terrain replie le tiroir (ses boutons restent) pour laisser voir la fiche ; le tiroir revient quand la fiche se ferme.
  - **Gains et pertes** : sur grand écran, ils s'affichent à droite de la pastille de chaque joueur, et non plus dessous.

### Mise en ligne (étape 3, 2026-12-20)

- **Salon** (`LobbySettings.jsx`) : durée (sans limite, en tours 10 / 20 / 30, en minutes 30 / 45 / 60 / 90), crédits de départ (1 000 / 1 500 / 2 000 Ȼ), terrains distribués (aucun, 2, 3), cagnotte du Parc des Comètes, niveau des robots (Apprenti, Promoteur, Magnat). Le socle ajoute le temps par décision (20, 30, 60 s ou sans limite) et la taille de la table (2 à 6).
- **Résultats** (`Results.jsx`) : classement par patrimoine (terrains et crédits en caisse, « Ruiné » pour les faillis), courbe des patrimoines tour après tour (échelle resserrée sur les fortunes), trophées de `trophies.js`, revanche par l'hôte. « Voir le plateau » rouvre la table, où un bouton ramène aux résultats.
- **Couverture** (`Cover.jsx`) : une ligne de tours néon au crépuscule, la fusée qui décolle et une pièce d'or, en SVG autonome.
- **Enregistrement** : `apps/server/index.js` et son `package.json`, `apps/web/src/games.js`.
- **Test réseau** (`packages/core-server/test/server.test.js`) : un humain joue 10 tours contre deux robots « Magnat », avec terrains distribués et cagnotte. Le test vérifie que les pioches ne circulent qu'en nombre et que les termes d'un échange entre deux autres joueurs restent cachés.
- Essai complet dans le navigateur, sur le vrai serveur : salon, partie de 10 tours, écran de résultats.

## Phases

| # | Phase | Commit |
| - | ----- | ------ |
| 1 | Moteur (plateau, cartes, tour, enchères, échanges, dette, faillite, options) + plugin + robots + tests + arène | `MetropolIO : moteur, robots et plugin` |
| 2 | Maquette jouable `/#/dev/metropolio` (plateau 3D CSS, pions, dés, constructions, commandes) | `MetropolIO : maquette visuelle` |
| 3 | Salon (options), résultats, couverture, enregistrement dans `apps/server` et `apps/web`, test réseau, docs | `MetropolIO : salon, résultats et mise en ligne` |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| architecture | Aucune évolution du socle. Toute décision passe par `pending` avec un `playerId` : joueur actif, enchérisseur, destinataire d'un échange, débiteur. Pauses `autoMs` pour le déplacement du pion et les cartes. La limite en minutes est lue sur `ctx.now` | 1 |
| regression | Ajout pur ; enregistrement dans les deux registres | 3 |
| documentation | `aidd_docs/memory/project-brief.md` (tableau des jeux), `codebase-map.md`, `testing.md`, `README.md` | 3 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| `view` ne révèle jamais d'information cachée | ordre des pioches ; échanges en cours |
| `rng` injecté dans toute fonction aléatoire | dés, ordre de jeu, pioches, terrains distribués, robots |
| `key` change à chaque décision | chaque surenchère, chaque proposition d'échange réarme le chrono |
| Interface en français, code en anglais | tout le jeu |
| `npm test` avant commit, `npm run build` avant push | coding-assertions |
