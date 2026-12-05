import { useState } from 'react';
import { Button, Sheet } from './ui.jsx';
import { toast } from './Toaster.jsx';
import { useApp } from '../lib/store.js';
import { call } from '../lib/socket.js';
import { errorMessage } from '../lib/i18n.js';
import { haptic } from '../lib/feedback.js';

/**
 * "Leave the game?" confirmation shared by every game. Leaving keeps the seat; when no
 * other human is still at the table, the player may also end the game for good.
 * `children` is the game-specific line about what happens while the player is away.
 */
export default function LeaveSheet({ open, onClose, room, onLeave, children }) {
  const me = useApp((s) => s.session?.playerId);
  const [busy, setBusy] = useState(false);
  const alone = room.status === 'playing' && !room.players.some((p) => p.id !== me && !p.isBot && p.connected);

  const end = async () => {
    setBusy(true);
    try {
      await call('room:end', { roomId: room.id });
      haptic('medium');
      toast({ title: 'Partie terminée', tone: 'success' });
      onLeave();
    } catch (e) {
      toast({ title: errorMessage(e.code, e.details), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Quitter la partie ?"
      footer={alone ? (
        <div className="leave-sheet__actions">
          <Button variant="danger" icon="logout" onClick={end} loading={busy}>Quitter et terminer la partie</Button>
          <Button variant="secondary" onClick={onLeave} disabled={busy}>Quitter en gardant ma place</Button>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Annuler</Button>
        </div>
      ) : (
        <>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="danger" onClick={onLeave}>Quitter</Button>
        </>
      )}
    >
      <p className="leave-sheet__text">{children}</p>
      {alone && (
        <p className="leave-sheet__text leave-sheet__alone">
          Plus aucun autre joueur n’est à la table. Vous pouvez aussi <strong>terminer la partie</strong> : elle sera supprimée et personne ne pourra la reprendre.
        </p>
      )}
    </Sheet>
  );
}
