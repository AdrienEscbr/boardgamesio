import { lazy } from 'react';
import './i18n.js';
import LobbySettings from './LobbySettings.jsx';
import RulesSheet from './RulesSheet.jsx';
import Cover from './Cover.jsx';

/** What the platform needs to present RepudIO. Heavy screens (the 3D table) are lazy-loaded. */
const repudioClient = {
  id: 'repudio',
  author: 'Adrien',
  name: 'RepudIO',
  tagline: 'Des dés sous le gobelet, des mises de plus en plus folles : doutez au bon moment, et gardez le dernier dé.',
  players: { min: 2, max: 6 },
  turnOptions: [15, 30, 60, 0], // 0 = no time limit
  turnLabel: 'Temps par mise',
  supportsBots: true,
  Cover,
  LobbySettings,
  RulesSheet,
  Game: lazy(() => import('./Game.jsx')),
  Results: lazy(() => import('./Results.jsx')),
};

export default repudioClient;
