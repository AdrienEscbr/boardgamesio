import { lazy } from 'react';
import './i18n.js';
import LobbySettings from './LobbySettings.jsx';
import RulesSheet from './RulesSheet.jsx';
import Cover from './Cover.jsx';

/** What the platform needs to present MetropolIO. Heavy screens (the 3D board) are lazy-loaded. */
const metropolioClient = {
  id: 'metropolio',
  author: 'Adrien',
  name: 'MetropolIO',
  tagline: 'Achetez les quartiers d’une ville rétro-futuriste, bâtissez des tours et ruinez vos rivaux à coups de loyers.',
  players: { min: 2, max: 6 },
  turnOptions: [20, 30, 60, 0], // 0 = no time limit (see TURN_SECONDS_OPTIONS of the plugin)
  turnLabel: 'Temps par décision',
  supportsBots: true,
  Cover,
  LobbySettings,
  RulesSheet,
  Game: lazy(() => import('./Game.jsx')),
  Results: lazy(() => import('./Results.jsx')),
};

export default metropolioClient;
