---
objective: "Ajouter PresidIO, le jeu de cartes du Président, de 3 à 8 joueurs, robots possibles, en plusieurs manches."
status: in progress (étape 1 faite ; choix de détail et univers à valider)
---

# Plan: PresidIO (Président)

Auteur affiché : Adrien. Jeu `games/presidio`, paquet `@bgio/presidio`, préfixe de commit `PresidIO :`.

## Règles validées (Adrien, 2026-12-17)

| Sujet | Choix |
| ----- | ----- |
| Nom | PresidIO |
| Base | 52 cartes, le 2 est la plus forte, simples, paires, brelans, carrés ; le pli se ferme quand tout le monde passe ; échanges de cartes entre les manches |
| Variantes (options du salon) | Même valeur : le joueur suivant saute son tour. Le 2 ferme le pli. Pas de fin sur un 2 (on finit dernier) |
| Pas retenu | La révolution |
| Fin de partie | Nombre de manches réglé au salon ; points selon le rang ; le meilleur total gagne |

## Choix de détail (à corriger si besoin)

| Sujet | Choix proposé |
| ----- | ------------- |
| Joueurs | 3 à 8 |
| Manches | 3, 5 (défaut) ou 10 |
| Variantes | Les trois activées par défaut |
| Surenchère | Autant de cartes, de valeur égale ou supérieure (égale permise même sans la variante) |
| Passer | On est hors du pli jusqu'au suivant. Celui qui entame ne peut pas passer |
| Même valeur | Le joueur sauté perd un tour, pas le pli. S'il était le seul à pouvoir répondre, le pli se ferme |
| Qui commence | 1re manche : la dame de cœur (elle entame ce qu'elle veut). Ensuite : le Trou |
| Le gagnant du pli a fini | Les autres peuvent encore répondre, puis son voisin de gauche entame |
| Titres | Président, Vice-président, Neutre(s), Vice-trou, Trou. À 3 : Président, Neutre, Trou |
| Échanges | Les 2 meilleures cartes du Trou vont au Président, la meilleure du Vice-trou au Vice-président, automatiquement. Ils rendent autant de cartes de leur choix, en même temps. À 3 : seulement Président et Trou, 2 cartes |
| Cartes en trop | Quand 52 ne se divise pas, elles vont aux mieux classés de la manche précédente |
| Fin sur un 2 | Derrière le dernier joueur qui a encore des cartes ; le premier fautif est le tout dernier |
| Points | Un par joueur battu (à 5 : 4, 3, 2, 1, 0). Égalité finale : le plus de présidences, puis la dernière manche |
| Chrono | 15, 20 (défaut), 30 s ou illimité ; écoulé ou absent : un robot « normal » joue à sa place |
| Robots | Facile : coups souvent au hasard. Normal : garde ses groupes et ses fortes. Difficile : 120 distributions possibles des cartes inconnues, jouées jusqu'au bout pour chaque coup |

Arène (`node games/presidio/scripts/arena.js 300`) : à trois, facile 2 %, normal 28 %, difficile 70 % des parties ; 42 coups par manche ; 40 ms au pire par décision.

## Univers

À choisir avec Adrien avant l'étape 2.

## Phases

| # | Phase | Commit |
| - | ----- | ------ |
| 1 | Moteur + plugin + robots + tests + arène | `PresidIO : moteur, robots et plugin` |
| 2 | Maquette jouable `/#/dev/presidio` | `PresidIO : maquette visuelle` |
| 3 | Salon, résultats, couverture, règles, enregistrement dans `apps/server` et `apps/web`, test réseau, docs | `PresidIO : salon, résultats et mise en ligne` |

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
