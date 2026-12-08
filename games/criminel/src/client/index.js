import { lazy } from 'react';
import './i18n.js';
import LobbySettings from './LobbySettings.jsx';
import RulesSheet from './RulesSheet.jsx';
import Cover from './Cover.jsx';

/** What the platform needs to present CriminelIO. Heavy screens are lazy-loaded. */
const criminelClient = {
  id: 'criminel',
  author: 'Adrien',
  name: 'CriminelIO',
  tagline: 'Meurtre à bord de la station : qui, avec quoi, dans quel module ? Enquêtez, interrogez, accusez au noyau.',
  players: { min: 3, max: 6 },
  turnOptions: [20, 30, 45, 60],
  turnLabel: 'Temps par décision',
  supportsBots: true,
  Cover,
  LobbySettings,
  RulesSheet,
  Game: lazy(() => import('./Game.jsx')),
  Results: lazy(() => import('./Results.jsx')),
};

export default criminelClient;
