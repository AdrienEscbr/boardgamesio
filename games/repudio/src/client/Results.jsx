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
import { LEVEL_LABELS, plural } from './i18n.js';
import { Pips } from './pips.jsx';
import './fonts.js';
import './results.css';

/** What a player did over the game, read from the rounds' history. */
function statsOf(history, id) {
  const doubts = history.filter((h) => h.kind === 'dudo' && h.callerId === id);
  const calzas = history.filter((h) => h.kind === 'calza' && h.callerId === id);
  return {
    doubts: doubts.length,
    goodDoubts: doubts.filter((h) => h.loserId !== id).length,
    calzas: calzas.length,
    goodCalzas: calzas.filter((h) => h.winnerId === id).length,
    outRound: history.find((h) => h.eliminatedId === id)?.round ?? null,
  };
}

/** End of a RepudIO game: the last one with dice, then the others from the last out to the first. */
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
    if (iWon) { sound('denGain'); haptic('success'); } else sound('denTurn');
  }, [iWon]);

  if (!results) return null;
  const rematch = async () => {
    setStarting(true);
    try { await call('room:start', { roomId: room.id }); } catch (e) {
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
      setStarting(false);
    }
  };

  const winnerDice = results.ranking[0]?.dice ?? 0;
  const variants = [v.calza && 'pile juste', v.palificoRule && 'palifico'].filter(Boolean);
  const hasBot = v.players.some((p) => p.isBot);
  const line = (s, r) => {
    const parts = [r.rank === 1 ? `${plural(r.dice, 'dé')} sous le gobelet` : s.outRound ? `sorti à la manche ${s.outRound}` : 'sorti'];
    if (s.doubts) parts.push(`doutes justes : ${s.goodDoubts}/${s.doubts}`);
    if (s.calzas) parts.push(`pile juste : ${s.goodCalzas}/${s.calzas}`);
    return parts.join(' · ');
  };

  return (
    <div className="results rp-results">
      {iWon && <Confetti />}
      <div className="results__head">
        <motion.div className="results__trophy" initial={{ scale: 0.6, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', bounce: 0.45, duration: 0.8 }}>
          <Icon name="trophy" size={36} />
        </motion.div>
        <h1>{iWon ? 'Le dernier gobelet est à vous !' : `${nickname(results.winnerId)} rafle la table`}</h1>
        <p>
          {plural(results.rounds, 'manche')} · {winnerDice === 1 ? 'gagné sur son dernier dé' : `${plural(winnerDice, 'dé')} encore en jeu`}
          {variants.length ? ` · ${variants.join(', ')}` : ''}{hasBot ? ` · robots niveau ${LEVEL_LABELS[v.botLevel] ?? ''}` : ''}.
        </p>
      </div>

      <ol className="ranking">
        {results.ranking.map((r, i) => {
          const p = v.players.find((x) => x.id === r.playerId);
          const s = statsOf(v.history, r.playerId);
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
                <span className="rank__stats">{line(s, r)}</span>
              </div>
              <div className="rp-results__dice" title={plural(r.dice, 'dé')} aria-label={plural(r.dice, 'dé')}>
                {r.dice ? Array.from({ length: r.dice }, (_, k) => <Pips key={k} face={1} />) : <span className="rp-results__none">—</span>}
              </div>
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
