import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useApp } from '@bgio/ui/lib/store.js';
import { call } from '@bgio/ui/lib/socket.js';
import { errorMessage } from '@bgio/ui/lib/i18n.js';
import { haptic, sound } from '@bgio/ui/lib/feedback.js';
import { Button } from '@bgio/ui/components/ui.jsx';
import Icon from '@bgio/ui/components/Icon.jsx';
import { toast } from '@bgio/ui/components/Toaster.jsx';
import Confetti from '@bgio/ui/components/Confetti.jsx';
import { DataCard, Insignia } from './art.jsx';
import { LEVEL_LABELS, SUSPECT_INFO, plural, theory } from './i18n.js';
import './criminel.css';
import './results.css';

/** End of a CriminelIO game: the file, opened; who solved it; how each investigator fared. */
export default function Results({ room, onViewBoard, me: meProp }) {
  const navigate = useNavigate();
  const session = useApp((s) => s.session?.playerId);
  const me = meProp ?? session;
  const [starting, setStarting] = useState(false);
  const v = room.game;
  const results = v.results;
  const nickname = (id) => room.players.find((p) => p.id === id)?.nickname ?? v.players.find((p) => p.id === id)?.nickname ?? '—';
  const iWon = results?.winnerId === me;
  const isHost = room.hostId === me;
  const present = room.players.filter((p) => p.connected).length;

  useEffect(() => {
    if (iWon) { sound('bingo'); haptic('success'); } else sound('success');
  }, [iWon]);

  if (!results) return null;
  const rematch = async () => {
    setStarting(true);
    try { await call('room:start', { roomId: room.id }); } catch (e) {
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
      setStarting(false);
    }
  };

  const s = results.solution;
  const title = !results.winnerId ? 'Affaire classée sans suite' : iWon ? 'Affaire résolue !' : `${nickname(results.winnerId)} a résolu l’affaire`;
  const winnerAccused = v.accusations.some((a) => a.by === results.winnerId && a.correct);
  const why = !results.winnerId
    ? 'Personne n’a trouvé avant la fin.'
    : winnerAccused ? 'Accusation juste au noyau.' : 'Dernier enquêteur en lice : tous les autres se sont trompés.';
  const hasBot = v.players.some((p) => p.isBot);
  // the winner first, then those still in the game, then the eliminated
  const rows = [...v.players].sort((a, b) => (b.id === results.winnerId) - (a.id === results.winnerId) || a.eliminated - b.eliminated);
  const asked = (id) => v.suggestions.filter((x) => x.by === id).length;

  return (
    <div className="results cr-res">
      {iWon && <Confetti />}
      <div className="results__head">
        <motion.div className="results__trophy" initial={{ scale: 0.6, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', bounce: 0.45, duration: 0.8 }}>
          <Icon name="trophy" size={36} />
        </motion.div>
        <h1>{title}</h1>
        <p>{why} {plural(results.turns, 'tour')}{hasBot ? ` · robots ${LEVEL_LABELS[v.botLevel] ?? ''}` : ''}.</p>
      </div>

      {s && (
        <section className="cr-res__file" aria-label="Le dossier">
          <span className="cr-res__label">Le dossier</span>
          <div className="cr-res__cards">
            {[s.suspect, s.weapon, s.room].map((c, i) => (
              <motion.span key={c} initial={{ rotateY: 180, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.25, duration: 0.5 }}>
                <DataCard card={c} size={84} />
              </motion.span>
            ))}
          </div>
          <p className="cr-res__theory">{theory(s)}.</p>
        </section>
      )}

      <ol className="ranking">
        {rows.map((p, i) => {
          const first = p.id === results.winnerId;
          const wrong = v.accusations.find((a) => a.by === p.id && !a.correct);
          return (
            <motion.li
              key={p.id}
              className={`rank card ${first ? 'is-first' : ''} ${p.id === me ? 'is-me' : ''}`}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.6, delay: 0.5 + i * 0.08 }}
            >
              <span className="rank__pos tabular">{first ? 1 : p.eliminated ? '✗' : '–'}</span>
              <span className="cr-res__badge"><Insignia suspect={p.suspect} size={40} dim={p.eliminated} /></span>
              <div className="rank__who">
                <span className="rank__name">
                  {nickname(p.id)}{p.id === me && <em> · vous</em>}
                  {p.isBot && <Icon name="bot" size={14} strokeWidth={2.4} />}
                </span>
                <span className="rank__stats">
                  {SUSPECT_INFO[p.suspect].title} {SUSPECT_INFO[p.suspect].name} · {plural(asked(p.id), 'hypothèse')}
                  {wrong ? ' · s’est trompé' : first && winnerAccused ? ' · a trouvé' : ''}
                </span>
              </div>
            </motion.li>
          );
        })}
      </ol>

      <footer className="results__cta">
        <div className="results__actions">
          {isHost ? (
            <Button variant="primary" size="lg" className="btn--block" icon="play" onClick={rematch} loading={starting} disabled={present < 1}>Nouvelle enquête</Button>
          ) : (
            <div className="waiting-host"><span className="dots" aria-hidden><i /><i /><i /></span>L’hôte peut lancer une nouvelle enquête</div>
          )}
          <div className="results__secondary">
            <Button variant="secondary" size="lg" className="btn--block" onClick={onViewBoard}>Voir le plan</Button>
            <Button variant="secondary" size="lg" className="btn--block" onClick={() => navigate('/')}>Accueil</Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
