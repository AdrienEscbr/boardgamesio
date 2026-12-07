# Illustrations du plateau de CriminelIO

Déposez ici les images. Le plateau les prend toutes seules, sans toucher au code. Une image absente garde le dessin vectoriel actuel, donc on peut les ajouter une par une.

## Plateau complet (utilisé)

`plateau-vaisseau-complet.svg` dessine tout le vaisseau sur la disposition du plan (19 × 23 cases, viewBox 526 × 634). S'il est présent, il remplace le fond, les modules et le noyau vectoriels, ainsi que les images par module ci-dessous. Le plan n'y ajoute que les cases (discrètes, allumées quand on peut y aller), les portes, les noms des modules, les tubes, les armes et les pions. Si la disposition du plan change (`engine/board.js`), il faut redessiner l'image.

## Fichiers attendus

Nom = identifiant du module, extension `.webp` (conseillé), `.png` ou `.jpg`. Visez moins de 400 Ko par image.

| Fichier | Lieu | Format | Taille conseillée |
| --- | --- | --- | --- |
| `observatory.webp` | Observatoire | carré 1:1 | 1024 × 1024 |
| `bridge.webp` | Passerelle | carré 1:1 | 1024 × 1024 |
| `lab.webp` | Laboratoire | carré 1:1 | 1024 × 1024 |
| `core.webp` | Noyau central | carré 1:1 | 1024 × 1024 |
| `greenhouse.webp` | Serre hydroponique | paysage 5:4 | 1280 × 1024 |
| `infirmary.webp` | Infirmerie | paysage 5:4 | 1280 × 1024 |
| `quarters.webp` | Quartiers | paysage 5:4 | 1280 × 1024 |
| `mess.webp` | Réfectoire | paysage 5:4 | 1280 × 1024 |
| `engine.webp` | Salle des machines | paysage 8:5 | 1280 × 800 |
| `dock.webp` | Sas d'arrimage | paysage 8:5 | 1280 × 800 |
| `floor.webp` | Sol des couloirs | carré, **raccordable** (seamless) | 512 × 512 |

L'image est recadrée au centre si son format ne tombe pas juste. Une bande sombre portant le nom du module recouvre le haut de chaque pièce (le bas pour le noyau).

## Contraintes pour que ça reste jouable

- **Vue de dessus stricte** (plan, caméra à 90°), sans perspective : les pions sont posés dessus.
- **Le centre de la pièce reste dégagé** : les pions s'y placent (jusqu'à 6), et les armes sur une ligne en bas. Le mobilier va le long des murs.
- **Ni texte, ni personnage, ni interface** dans l'image.
- **Même lumière et même palette partout** : générez toutes les images dans la même session, ou avec une graine (seed) et une image de référence de style communes.
- Pas trop contrasté ni trop saturé : les pions colorés et les surbrillances cyan doivent ressortir.

## Prompts conseillés (en anglais, les modèles les suivent mieux)

Préambule commun, à mettre devant chaque prompt :

> Top-down orthographic floor plan view, camera directly above at 90 degrees, of a room interior aboard a sci-fi space station. Semi-realistic digital painting, clean and readable, dark navy and brushed steel tones with soft cyan accent lighting, gentle ambient occlusion. Furniture placed along the walls, the centre of the floor left clear and uncluttered. No text, no letters, no people, no characters, no user interface, no perspective.

| Fichier | Fin du prompt |
| --- | --- |
| `observatory` | An observatory: a large round viewport window in one corner showing stars and a distant planet, a big telescope on a pivot mount, star-chart consoles along the walls. |
| `bridge` | The command bridge: curved control consoles with glowing screens along the front wall, a captain's chair, a round holographic navigation table near one side. |
| `lab` | A science laboratory: workbenches along the walls with microscopes, racks of glowing sample vials, a fume hood, sealed specimen containers. |
| `core` | The station's central reactor hub seen from above: a circular glowing blue energy core in the middle, concentric metal rings and power conduits radiating outward to four doors. Symmetrical. |
| `greenhouse` | A hydroponic greenhouse: rows of planters with lush green plants along the walls, violet grow lights, irrigation pipes. |
| `infirmary` | A medical bay: two medical beds against the walls, a body scanner arch, white and teal medical cabinets, a small surgical light. |
| `quarters` | Crew quarters: bunk beds along the walls, metal lockers, a small table, personal items, warm dim reading lights. |
| `mess` | The mess hall: food dispensers and a galley counter along one wall, bolted benches and tables along the others, trays. |
| `engine` | The engine room: two large turbines or reactors against the walls, thick pipes, catwalk grating, yellow-black warning stripes, warm orange glow. |
| `dock` | A docking airlock bay: a large circular airlock hatch on the outer wall, stacked cargo crates, a robotic loading arm, painted floor markings. |
| `floor` | Seamless tileable texture of sci-fi metal deck plating seen from above: dark steel floor panels with fine seams, rivets and small cyan guide lights. Must tile perfectly on all four edges, no vignette, even lighting. |
