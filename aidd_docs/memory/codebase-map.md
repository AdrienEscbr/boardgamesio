---
name: codebase-structure
description: Project structure documentation
argument-hint: N/A
scope: all
---

# Codebase Structure

```mermaid
flowchart TD
    subgraph Apps
      SRV["apps/server/index.js<br/>registre serveur"]
      WEB["apps/web<br/>accueil, salon, registre games.js"]
    end
    subgraph Socle
      CORE["packages/core-server<br/>server, rooms, sessions, plugin, errors"]
      UI["packages/ui<br/>components, lib socket/store/i18n, styles"]
    end
    subgraph Jeux["games/scrabble · tarot · naval · p4 · poker · … · mind"]
      ENG["src/engine<br/>regles pures + bot.js"]
      GS["src/server<br/>GamePlugin"]
      GC["src/client<br/>descripteur + ecrans"]
      TST["test/ + scripts/arena.js"]
    end
    SRV --> CORE
    SRV --> GS
    WEB --> UI
    WEB --> GC
    GS --> ENG
    GC --> ENG
    GC --> UI
    TST --> ENG
```

- `apps/server/index.js` : `createPlatformServer({ games: [...] })`, `preload()`, écoute `PORT` ou 3001.
- `apps/web/src/games.js` : liste `GAMES` des descripteurs client ; `App.jsx` : routes ; `platform/home`, `platform/room` (`Lobby`, `RoomScreen`).
- `packages/core-server/src` : `server.js` (Express + Socket.IO), `rooms.js` (`RoomManager`), `sessions.js` (`SessionStore`), `plugin.js` (contrat), `errors.js` (`GameError`).
- `packages/ui/src` : `components/` (`ui.jsx`, `Toaster`, `NicknameSheet`, `SettingsSheet`…), `lib/` (`socket.js`, `store.js`, `i18n.js`, `prefs.js`, `feedback.js`), `styles/` (`tokens.css`, `base.css`).
- `games/<jeu>/package.json` : exports `./engine`, `./server`, `./client`, `./client/*`.
- `games/criminel/src/client/assets/plateau-vaisseau-complet.svg` : l'illustration du plateau, dessinée sur la grille de `src/engine/board.js` (19 × 23 cases). `Board.jsx` la pose en fond ; si la disposition du plan change, il faut la redessiner.
- `games/repudio/src/client` : la table est en 3D (`Scene.jsx`, react-three-fiber), les commandes en 2D (`Game.jsx`). Les étiquettes des joueurs sont du DOM projeté sur les gobelets à chaque image (`Projector`), pas des `Html` de drei (erreurs de démontage sous React 19). `pips.jsx` (dés à plat, sans 3D) sert aussi à la couverture et aux résultats. Ses sons `den…` sont dans `packages/ui/src/lib/feedback.js`.
- `games/presidio/src/client` : même découpage que RepudIO (3D `Scene.jsx`, commandes `Game.jsx`, étiquettes projetées). Cartes, velours, décret et sceaux sont peints sur canvas (`art.js`) ; `titles.js` décrit chaque titre (sceau, décret) et le minutage de l'annonce (`Decree.jsx`). Sons `pal…` dans `feedback.js`.
- `games/metropolio/src/client` : plateau en 3D CSS, sans three.js (`Board.jsx`). La caméra est un ressort calculé à chaque image qui écrit la transformation dans le DOM (pas de rendu React par image). Tout le dessin est en SVG (`art.jsx`). `Deed.jsx` pose la fiche d'une case à côté d'elle ; `Trade.jsx` compose les échanges en 4 étapes ; `trophies.js` sert à la fin de partie et à `Results.jsx`. Le panneau du bas a une hauteur fixe : ce qui n'y tient pas va dans un volet (`Dock`), tiroir sous 1100 px. Sons `met…` dans `feedback.js`.
- `games/scrabble/assets/dictionaries` : dictionnaires FR/EN chargés côté serveur (`src/server/dictionary.js`), qui en tire aussi le trie des robots (`src/engine/lexicon.js`, coups générés par `src/engine/bot.js`).
- Pages de revue design non liées : `/#/dev/cartes` (tarot), `/#/dev/naval`, `/#/dev/p4`, `/#/dev/mind`, `/#/dev/repudio` (partie entière contre 1 à 5 robots), `/#/dev/presidio` (partie entière contre 2 à 7 robots, options dans le menu « revue »), `/#/dev/metropolio` (partie entière contre 1 à 5 robots, options dans le menu « revue »).
- `.github/workflows/pages.yml` : tests + build + déploiement GitHub Pages.
