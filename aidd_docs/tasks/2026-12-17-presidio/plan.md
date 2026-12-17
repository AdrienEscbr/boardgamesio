---
objective: "Ajouter PresidIO, le jeu de cartes du Président, de 3 à 8 joueurs, robots possibles, en plusieurs manches."
status: in progress (étapes 1 et 2 faites ; étape 3 en revue)
---

# Plan: PresidIO (Président)

Auteur affiché : Adrien. Jeu `games/presidio`, paquet `@bgio/presidio`, préfixe de commit `PresidIO :`.

## Règles validées (Adrien, 2026-12-17)

| Sujet | Choix |
| ----- | ----- |
| Nom | PresidIO |
| Base | 52 cartes, le 2 est la plus forte, simples, paires, brelans, carrés ; le pli se ferme quand tout le monde passe ; échanges de cartes entre les manches |
| Variantes (options du salon) | Même valeur : le joueur suivant saute son tour. Le 2 ferme le pli. Pas de fin sur un 2 (on finit dernier). Carré fermé : les quatre cartes d'une valeur réunies dans un même pli joué à une ou deux cartes le terminent, et celui qui l'a complété rejoue |
| Pas retenu | La révolution |
| Fin de partie | Nombre de manches réglé au salon ; points selon le rang ; le meilleur total gagne |

## Choix de détail (à corriger si besoin)

| Sujet | Choix proposé |
| ----- | ------------- |
| Joueurs | 3 à 8 |
| Manches | 3, 5 (défaut) ou 10 |
| Variantes | Les quatre activées par défaut |
| Surenchère | Autant de cartes, de valeur égale ou supérieure (égale permise même sans la variante) |
| Passer | On est hors du pli jusqu'au suivant. Celui qui entame ne peut pas passer |
| Même valeur | Le joueur sauté perd un tour, pas le pli. S'il était le seul à pouvoir répondre, le pli se ferme |
| Qui commence | 1re manche : la dame de cœur (elle entame ce qu'elle veut). Ensuite : le Trou |
| Le gagnant du pli a fini | Les autres peuvent encore répondre, puis son voisin de gauche entame |
| Carré fermé | Un carré posé d'un coup ne compte pas : on peut y répondre. Si celui qui ferme n'a plus de cartes, son voisin de gauche entame |
| Titres | Président, Vice-président, Neutre(s), Vice-trou, Trou. À 3 : Président, Neutre, Trou |
| Échanges | Les 2 meilleures cartes du Trou vont au Président, la meilleure du Vice-trou au Vice-président, automatiquement. Ils rendent autant de cartes de leur choix, en même temps. À 3 : seulement Président et Trou, 2 cartes |
| Cartes en trop | Quand 52 ne se divise pas, elles vont aux mieux classés de la manche précédente |
| Fin sur un 2 | Derrière le dernier joueur qui a encore des cartes ; le premier fautif est le tout dernier |
| Points | Un par joueur battu (à 5 : 4, 3, 2, 1, 0). Égalité finale : le plus de présidences, puis la dernière manche |
| Chrono | 15, 20 (défaut), 30 s ou illimité ; écoulé ou absent : un robot « normal » joue à sa place |
| Robots | Facile : coups souvent au hasard. Normal : garde ses groupes et ses fortes. Difficile : 120 distributions possibles des cartes inconnues, jouées jusqu'au bout pour chaque coup |

Arène (`node games/presidio/scripts/arena.js 300`) : à trois, facile 1 %, normal 30 %, difficile 69 % des parties ; 32 ms au pire par décision.

## Univers

Le palais présidentiel, **table en 3D** et **commandes en 2D** comme RepudIO (choisi par Adrien le 2026-12-17). Détails proposés, en revue :

| Sujet | Choix |
| ----- | ----- |
| Décor | Rotonde à boiseries dorées, hautes fenêtres au crépuscule, parquet, table de velours bleu nuit |
| Titres | Un siège par titre : trône doré, fauteuil argent et grenat, chaise à médaillon, chaise de cuisine, tabouret bancal. À la fin de la manche, les sièges tombent du dernier au premier. Un sceau de cire par titre |
| Cartes | Dessin maison (`art.js`), le même sur la table et dans la main. Les autres tiennent leurs cartes en éventail, couchées quand ils ont passé |
| Ma main | En bas, une colonne par valeur (les couleurs ne comptent pas). Un toucher choisit le bon nombre ; celui qui entame règle ×1 à ×4. Valeurs trop faibles assombries |
| Anticipation | Aperçu des cartes à l'endroit où elles tomberont, et conséquence du coup en une phrase (saut, pli fermé, risque de finir sur un 2) |
| Retours | Vol des cartes, pli balayé vers la défausse, « Passe », « Sauté ! », « Remporte le pli » sous l'étiquette du joueur ; sons feutrés `pal…` |
| Caméra | Plongeante sans être à la verticale (demande d'Adrien), cartes du pli un peu agrandies |
| Carré fermé | Les quatre cartes s'alignent au-dessus de la table, puis partent à la défausse ; « Carré fermé ! » |
| Annonce du titre | Un décret se déroule devant le joueur, le sceau s'y abat (pluie dorée pour le Président, argentée pour le Vice-président, feuille déchirée qui se décroche pour le Trou), puis il est posé sur la table. Ensuite les sièges et les résultats arrivent du dernier au premier. Chacun ne voit que son décret |
| Résultats de manche | Un escalier d'honneur sur grand écran, une liste teintée par titre sur téléphone ; gain de la manche et total « pts » distincts |
| Typographie | DM Serif Display pour les titres, les cartes et les boutons ; police de la plateforme pour le texte |

## Phases

| # | Phase | Commit |
| - | ----- | ------ |
| 1 | Moteur + plugin + robots + tests + arène | `PresidIO : moteur, robots et plugin` |
| 2 | Maquette jouable `/#/dev/presidio` | `PresidIO : maquette visuelle` |
| 3 | Salon (manches, niveau, quatre variantes), résultats, couverture, enregistrement dans `apps/server` et `apps/web`, test réseau, docs | `PresidIO : salon, résultats et mise en ligne` |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| architecture | aucune évolution du socle : pauses `autoMs` pour la donne et le pli ramassé, `waitFor` pour la fin de manche | 1 |
| regression | ajout pur ; enregistrement dans les deux registres | 3 |
| documentation | `aidd_docs/memory/project-brief.md` (tableau des jeux), `codebase-map.md`, `testing.md`, `README.md` | 3 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| `view` ne révèle jamais d'information cachée | mains des autres ; cartes échangées connues des deux joueurs concernés seulement |
| `rng` injecté dans toute fonction aléatoire | donne, robots |
| Interface en français, code en anglais | tout le jeu |
| `npm test` avant commit, `npm run build` avant push | coding-assertions |
