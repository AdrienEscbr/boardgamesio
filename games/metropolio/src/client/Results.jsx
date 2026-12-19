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
import { parseLimit } from '../engine/game.js';
import { PawnBadge } from './art.jsx';
import { colorOf, pawnOf } from './theme.js';
import { trophiesOf } from './trophies.js';
import { LEVEL_LABELS, money, plural } from './i18n.js';
import './fonts.js';
import './results.css';

const W = 300;
const H = 96;

/** End of a MetropolIO game: the ranking by worth, how each fortune went, and the trophies. */
export default function Results({ room, onViewBoard }) {
  const navigate = useNavigate();
  const me = useApp((s) => s.session?.playerId);
  const [starting, setStarting] = useState(false);
  const v = room.game;
  const results = v.results;
  const nickname = (id) => room.players.find((p) => p.id === id)?.nickname ?? v.players.find((p) => p.id === id)?.nickname ?? '—';
  const winner = results?.ranking[0]?.id;
  const iWon = winner === me;
  const isHost = room.hostId === me;
  const present = room.players.filter((p) => p.connected).length;

  useEffect(() => {
    if (iWon) { sound('metWin'); haptic('success'); } else sound('metPick');
  }, [iWon]);

  if (!results) return null;
  const rematch = async () => {
    setStarting(true);
    try { await call('room:start', { roomId: room.id }); } catch (e) {
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
      setStarting(false);
    }
  };

  const seatOf = Object.fromEntries(v.players.map((p, i) => [p.id, p.seat ?? i]));
  const lands = (id) => Object.values(v.props).filter((x) => x.owner === id).length;
  const limit = parseLimit(v.limit);
  const how = results.reason === 'limit'
    ? `${limit.rounds ? `Les ${limit.rounds} tours sont joués` : `Les ${limit.minutes} minutes sont écoulées`} : le plus gros patrimoine l’emporte`
    : `Le dernier à tenir debout l’emporte, après ${plural(v.round, 'tour')}`;
  const variants = [
    v.startCash !== 1500 && `départ à ${money(v.startCash)}`,
    v.dealt > 0 && `${v.dealt} terrains distribués`,
    v.potOption && 'cagnotte du Parc',
  ].filter(Boolean);
  const hasBot = v.players.some((p) => p.isBot);

  // Each fortune round after round.
  const hist = v.worthHistory ?? [];
  // The scale spans the fortunes, not zero to the top: close races stay readable.
  const values = hist.flatMap((row) => Object.values(row));
  const hi = Math.max(1, ...values);
  const lo = Math.min(hi * 0.85, ...values) * 0.9;
  const path = (id) => hist.map((row, k) => `${k ? 'L' : 'M'}${((k / Math.max(1, hist.length - 1)) * W).toFixed(1)},${(H - (((row[id] ?? 0) - lo) / (hi - lo)) * H).toFixed(1)}`).join(' ');
  const trophies = trophiesOf(v, nickname);

  return (
    <div className="results mt-res">
      {iWon && <Confetti />}
      <div className="results__head">
        <motion.div className="results__trophy" initial={{ scale: 0.6, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', bounce: 0.45, duration: 0.8 }}>
          <Icon name="crown" size={36} />
        </motion.div>
        <h1>{iWon ? 'La métropole est à vous !' : `${nickname(winner)} domine la métropole`}</h1>
        <p>
          {how}
          {variants.length ? ` · ${variants.join(', ')}` : ''}{hasBot ? ` · robots niveau ${LEVEL_LABELS[v.botLevel] ?? ''}` : ''}.
        </p>
      </div>

      <ol className="ranking">
        {results.ranking.map((r, i) => {
          const p = v.players.find((x) => x.id === r.id);
          const seat = seatOf[r.id] ?? i;
          return (
            <motion.li
              key={r.id}
              className={`rank card ${i === 0 ? 'is-first' : ''} ${r.id === me ? 'is-me' : ''} ${r.bankrupt ? 'is-out' : ''}`}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.6, delay: 0.15 + i * 0.08 }}
            >
              <span className="rank__pos tabular">{i + 1}</span>
              <span className="mt-res__pawn"><PawnBadge kind={pawnOf(seat)} color={colorOf(seat)} size={44} /></span>
              <div className="rank__who">
                <span className="rank__name">{nickname(r.id)}{r.id === me && <em> · vous</em>}{p?.isBot && <Icon name="bot" size={14} className="mt-res__bot" />}</span>
                <span className="rank__stats">{r.bankrupt ? 'Ruiné' : `${plural(lands(r.id), 'terrain')} · ${money(r.cash)} en caisse`}</span>
              </div>
              <span className="mt-res__worth tabular">{r.bankrupt ? '—' : money(r.worth)}</span>
            </motion.li>
          );
        })}
      </ol>

      {hist.length > 1 && (
        <figure className="mt-res__chart card">
          <figcaption><span>Patrimoine au fil des tours</span><span className="tabular">{money(lo)} – {money(hi)}</span></figcaption>
          <svg viewBox={`-4 -4 ${W + 8} ${H + 8}`} role="img" aria-label="Patrimoine de chaque joueur au fil des tours">
            {v.players.map((p, k) => (
              <motion.path
                key={p.id}
                d={path(p.id)}
                fill="none"
                stroke={colorOf(seatOf[p.id] ?? k)}
                strokeWidth={p.id === me ? 3.5 : 2.2}
                strokeLinejoin="round"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.4, delay: 0.5 + k * 0.1, ease: 'easeInOut' }}
              />
            ))}
          </svg>
        </figure>
      )}

      {trophies.length > 0 && (
        <div className="mt-res__trophies">
          {trophies.map((t, k) => (
            <motion.div
              key={t.key}
              className={`mt-res__trophy card ${t.who.id === me ? 'is-me' : ''}`}
              style={{ '--c': colorOf(seatOf[t.who.id] ?? 0) }}
              initial={{ opacity: 0, y: 16, rotateX: -60 }}
              animate={{ opacity: 1, y: 0, rotateX: 0 }}
              transition={{ delay: 0.9 + k * 0.1, type: 'spring', bounce: 0.4 }}
            >
              <span className="mt-res__icon" aria-hidden>{t.icon}</span>
              <span className="mt-res__text"><strong>{t.title}</strong><span>{t.name} · {t.line}</span></span>
            </motion.div>
          ))}
        </div>
      )}

      <footer className="results__cta">
        <div className="results__actions">
          {isHost ? (
            <Button variant="primary" size="lg" className="btn--block" icon="play" onClick={rematch} loading={starting} disabled={present < 1}>Revanche</Button>
          ) : (
            <div className="waiting-host"><span className="dots" aria-hidden><i /><i /><i /></span>L’hôte peut lancer une revanche</div>
          )}
          <div className="results__secondary">
            <Button variant="secondary" size="lg" className="btn--block" onClick={onViewBoard}>Voir le plateau</Button>
            <Button variant="secondary" size="lg" className="btn--block" onClick={() => navigate('/')}>Accueil</Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
