import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useApp } from '@bgio/ui/lib/store.js';
import { call } from '@bgio/ui/lib/socket.js';
import { errorMessage } from '@bgio/ui/lib/i18n.js';
import { haptic, sound } from '@bgio/ui/lib/feedback.js';
import { Avatar, Button } from '@bgio/ui/components/ui.jsx';
import Icon from '@bgio/ui/components/Icon.jsx';
import { toast } from '@bgio/ui/components/Toaster.jsx';
import Confetti from '@bgio/ui/components/Confetti.jsx';
import Seal from './Seal.jsx';
import { TITLES } from './titles.js';
import { LEVEL_LABELS, plural } from './i18n.js';
import './fonts.js';
import './results.css';

/** End of a PresidIO game: the ranking by points, each player's titles round after round. */
export default function Results({ room, onViewBoard }) {
  const navigate = useNavigate();
  const me = useApp((s) => s.session?.playerId);
  const [starting, setStarting] = useState(false);
  const v = room.game;
  const results = v.results;
  const nickname = (id) => room.players.find((p) => p.id === id)?.nickname ?? v.players.find((p) => p.id === id)?.nickname ?? '—';
  const iWon = results?.winnerId === me;
  const isHost = room.hostId === me;
  const present = room.players.filter((p) => p.connected).length;

  useEffect(() => {
    if (iWon) { sound('palStamp'); haptic('success'); } else sound('palSeat');
  }, [iWon]);

  if (!results) return null;
  const rematch = async () => {
    setStarting(true);
    try { await call('room:start', { roomId: room.id }); } catch (e) {
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
      setStarting(false);
    }
  };

  const variants = [v.skipEqual && 'même valeur', v.twoCloses && 'le 2 ferme', v.fourCloses && 'carré fermé', v.noTwoFinish && 'pas de fin sur un 2'].filter(Boolean);
  const hasBot = v.players.some((p) => p.isBot);
  const trous = (id) => v.history.filter((h) => h.roles[id] === 'trou').length;
  const line = (r) => {
    const parts = [];
    if (r.presidencies) parts.push(plural(r.presidencies, 'présidence'));
    const t = trous(r.playerId);
    if (t) parts.push(`Trou ${t === 1 ? 'une fois' : `${t} fois`}`);
    return parts.join(' · ') || 'Jamais Président, jamais Trou';
  };

  return (
    <div className="results pi-results">
      {iWon && <Confetti />}
      <div className="results__head">
        <motion.div className="results__trophy" initial={{ scale: 0.6, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', bounce: 0.45, duration: 0.8 }}>
          <Icon name="crown" size={36} />
        </motion.div>
        <h1>{iWon ? 'Le palais est à vous !' : `${nickname(results.winnerId)} prend le palais`}</h1>
        <p>
          {plural(results.rounds, 'manche')}
          {variants.length ? ` · ${variants.join(', ')}` : ''}{hasBot ? ` · robots niveau ${LEVEL_LABELS[v.botLevel] ?? ''}` : ''}.
        </p>
      </div>

      <ol className="ranking">
        {results.ranking.map((r, i) => {
          const p = v.players.find((x) => x.id === r.playerId);
          return (
            <motion.li
              key={r.playerId}
              className={`rank card ${r.rank === 1 ? 'is-first' : ''} ${r.playerId === me ? 'is-me' : ''}`}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.6, delay: 0.15 + i * 0.08 }}
            >
              <span className="rank__pos tabular">{r.rank}</span>
              {p?.isBot
                ? <span className="bot-avatar" aria-hidden><Icon name="bot" size={24} /></span>
                : <Avatar name={nickname(r.playerId)} index={p?.seat ?? i} size={44} />}
              <div className="rank__who">
                <span className="rank__name">{nickname(r.playerId)}{r.playerId === me && <em> · vous</em>}</span>
                <span className="rank__stats">{line(r)}</span>
                <span className="pi-results__titles" aria-label={`Titres : ${v.history.map((h) => TITLES[h.roles[r.playerId]]?.name).join(', ')}`}>
                  {v.history.map((h) => <Seal key={h.round} role={h.roles[r.playerId]} size={17} />)}
                </span>
              </div>
              <span className="pi-results__total tabular">{r.total}<small>{r.total > 1 ? 'pts' : 'pt'}</small></span>
            </motion.li>
          );
        })}
      </ol>

      <footer className="results__cta">
        <div className="results__actions">
          {isHost ? (
            <Button variant="primary" size="lg" className="btn--block" icon="play" onClick={rematch} loading={starting} disabled={present < 1}>Revanche</Button>
          ) : (
            <div className="waiting-host"><span className="dots" aria-hidden><i /><i /><i /></span>L’hôte peut lancer une revanche</div>
          )}
          <div className="results__secondary">
            <Button variant="secondary" size="lg" className="btn--block" onClick={onViewBoard}>Voir la table</Button>
            <Button variant="secondary" size="lg" className="btn--block" onClick={() => navigate('/')}>Accueil</Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
