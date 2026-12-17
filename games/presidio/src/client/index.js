import { lazy } from 'react';
import './i18n.js';
import LobbySettings from './LobbySettings.jsx';
import RulesSheet from './RulesSheet.jsx';
import Cover from './Cover.jsx';

/** What the platform needs to present PresidIO. Heavy screens (the 3D table) are lazy-loaded. */
const presidioClient = {
  id: 'presidio',
  author: 'Adrien',
  name: 'PresidIO',
  tagline: 'Videz votre main le premier pour monter sur le trône, ou finissez Trou et rendez vos plus belles cartes.',
  players: { min: 3, max: 8 },
  turnOptions: [15, 20, 30, 0], // 0 = no time limit
  turnLabel: 'Temps par coup',
  supportsBots: true,
  Cover,
  LobbySettings,
  RulesSheet,
  Game: lazy(() => import('./Game.jsx')),
  Results: lazy(() => import('./Results.jsx')),
};

export default presidioClient;
