---
objective: "Ajouter RepudIO, un jeu de dés menteurs (famille du Perudo) de 2 à 6 joueurs, robots possibles, par élimination."
status: in progress (étapes 1 et 2 faites ; maquette en revue)
---

# Plan: RepudIO (dés menteurs)

Auteur affiché : Adrien. Jeu `games/repudio`, paquet `@bgio/repudio`, préfixe de commit `RepudIO :`.
Mécaniques de la famille du Perudo (dés menteurs), avec un nom et une identité visuelle propres (pas le nom, le logo ni le look d'un jeu du commerce).

## Règles validées (Adrien, 2026-12-10)

| Sujet | Choix |
| ----- | ----- |
| Joueurs | 2 à 6, 5 dés chacun, robots possibles |
| Palifico | Option du salon (activée par défaut) |
| Calza | Option du salon (activée par défaut) |

## Choix de détail (à corriger si besoin)

| Sujet | Choix proposé |
| ----- | ------------- |
| Manche | Chacun lance ses dés sous son gobelet ; on surenchérit à tour de rôle (sens horaire) ou on dit « Dudo ! » |
| Enchère | Plus de dés (n'importe quelle face), ou autant de dés avec une face plus haute. Au plus le nombre total de dés en jeu |
| Pacos (les 1, appelés « étoiles ») | Jokers : comptent pour toute face annoncée. Interdits en ouverture. Vers les pacos : au moins la moitié (arrondie au-dessus) ; depuis les pacos : le double plus un |
| Dudo | Les gobelets se lèvent ; si le compte est inférieur à l'enchère, l'enchérisseur perd un dé, sinon celui qui doute |
| Calza | Seulement à son tour, contre l'enchère en place. Juste : on regagne un dé (jamais plus de 5) ; fausse : on en perd un |
| Qui ouvre | Au hasard la première manche ; ensuite celui qui a perdu un dé (ou réussi sa calza) ; s'il est éliminé, son voisin de gauche |
| Palifico | La première fois qu'un joueur tombe à un dé (une seule fois par joueur), la manche suivante : pacos non jokers, ouverture sur n'importe quelle face (pacos compris), la face ne change plus, seul le nombre monte. Pas de palifico quand il ne reste que deux joueurs |
| Fin | Un joueur sans dé est éliminé ; le dernier qui a encore des dés gagne. Classement : ordre inverse des éliminations |
| Fin de manche | Tous les dés révélés, « prêt » de chacun pour la manche suivante (60 s au plus) |
| Chrono | 15, 30 (défaut), 60 s ou illimité ; écoulé ou absent : un robot « normal » joue à sa place |
| Robots | Facile, normal, difficile : probabilités binomiales sur les dés inconnus. Ouverture sur la face qu'ils ont le plus, aussi haut que les chances le permettent. Le facile lit les chances grossièrement et sous-estime les pacos d'en face ; le difficile lit aussi les enchères des autres. Pas de calza avec 5 dés |

Arène (`node games/repudio/scripts/arena.js 600`) : à trois, facile 17 %, normal 35 %, difficile 48 %, environ 3 mises par manche.

## Univers (choisi par Adrien le 2026-12-10)

Le tripot de 1925, **table en 3D** et **commandes en 2D** (maquettes comparées : https://claude.ai/artifact/Aq1ChgzYbwSDkpKoX2t3fv).

| Sujet | Choix |
| ----- | ----- |
| Caméra | Assis à sa place, un peu au-dessus : ses dés au premier plan, les autres autour d'une table ovale en feutre vert, lampe suspendue |
| Dés | Animations scriptées (pas de physique) : les gobelets se lèvent, s'agitent, claquent. Mes dés restent sous mon gobelet : je touche le gobelet (ou « Voir mes dés ») pour le coucher à ma droite et voir mes dés en ligne, puis le refermer. Le gobelet respire jusqu'au premier coup d'œil. La face 1 porte une étoile de laiton, pas un point |
| Révélation | Les gobelets se lèvent ; les dés qui comptent s'allument un par un avec un compteur ; puis le verdict ; le dé perdu s'envole |
| Commandes | Panneau en bois sombre et laiton, toujours en bas de l'écran, de hauteur fixe à chaque étape (252 px sur téléphone, 136 px sur grand écran) : mise à battre, nombre −/+, 6 faces avec le minimum permis sous chacune, Miser / Je doute / Pile juste. Peu de texte : « réfléchit… » sous l'étiquette du joueur dont c'est le tour, les 5 dernières mises en bas à gauche de la table |
| Vocabulaire | « Je doute » (Dudo), « Pile juste » (Calza), les étoiles (pacos) |
| Typographie | Cinzel (capitales romaines gravées) pour le titre, les nombres et les boutons ; la police de la plateforme pour le texte. Limelight et Josefin Sans écartées le 2026-12-10 : peu lisibles |
| Technique | react-three-fiber (déjà dans le site) ; étiquettes des joueurs en DOM, projetées sur les gobelets à chaque image |

## Phases

| # | Phase | Commit |
| - | ----- | ------ |
| 1 | Moteur + plugin + robots + tests + arène | `RepudIO : moteur, robots et plugin` |
| 2 | Maquette jouable `/#/dev/repudio` : tripot de 1925 en 3D, commandes en 2D | `RepudIO : maquette du tripot en 3D` |
| 3 | Salon (niveau, pile juste, palifico), résultats, couverture, enregistrement dans `apps/server` et `apps/web`, test réseau, docs | `RepudIO : salon, résultats et mise en ligne` |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| architecture | aucune évolution du socle : pause `autoMs` pour le lancer des dés, pause `waitFor` pour la révélation, `botMs` pour laisser suivre les enchères des robots | 1 |
| regression | ajout pur ; enregistrement dans les deux registres | 3 |
| documentation | `aidd_docs/memory/project-brief.md` (tableau des jeux), `codebase-map.md`, `testing.md`, `README.md` | 3 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| `view` ne révèle jamais d'information cachée | dés des autres gobelets jusqu'à la révélation |
| `rng` injecté dans toute fonction aléatoire | lancers, robots |
| Interface en français, code en anglais | tout le jeu |
| `npm test` avant commit, `npm run build` avant push | coding-assertions |
