import { Sheet } from '@bgio/ui/components/ui.jsx';
import '@bgio/ui/components/shared.css';

/** `settings` (optional): the table's options, to tell which variants are on. */
export default function RulesSheet({ open, onClose, settings }) {
  const on = (x) => (settings ? (x ? ' (activé à cette table)' : ' (pas à cette table)') : '');
  return (
    <Sheet open={open} onClose={onClose} title="Les règles de PresidIO" size="lg">
      <div className="rules">
        <section>
          <h3>Le but</h3>
          <p>Se débarrasser de toutes ses cartes. Le premier devient <strong>Président</strong>, le dernier devient le <strong>Trou</strong>. Au bout des manches prévues, le meilleur total de points gagne.</p>
        </section>
        <section>
          <h3>Les cartes</h3>
          <p>De la plus faible à la plus forte : 3, 4, 5, 6, 7, 8, 9, 10, valet, dame, roi, as, et le <strong>2, la plus forte</strong>. Les couleurs ne comptent pas.</p>
        </section>
        <section>
          <h3>Un pli</h3>
          <ul>
            <li>Celui qui entame pose une carte, une paire, un brelan ou un carré.</li>
            <li>Chacun à son tour, dans le sens des aiguilles d’une montre, pose <strong>autant de cartes</strong>, de valeur <strong>égale ou supérieure</strong>.</li>
            <li>Ou il <strong>passe</strong> : il est alors hors du pli jusqu’au suivant.</li>
            <li>Quand plus personne ne répond, le dernier qui a posé remporte le pli et entame le suivant. S’il n’a plus de cartes, c’est son voisin.</li>
          </ul>
        </section>
        <section>
          <h3>Qui commence</h3>
          <p>À la première manche, celui qui a la <strong>dame de cœur</strong>. Ensuite, le Trou.</p>
        </section>
        <section>
          <h3>Titres et échanges</h3>
          <ul>
            <li>Président, Vice-président, Neutres, Vice-trou, Trou. À trois : Président, Neutre, Trou.</li>
            <li>Avant chaque nouvelle manche, le Trou remet ses <strong>2 meilleures cartes</strong> au Président, et le Vice-trou sa meilleure au Vice-président.</li>
            <li>Le Président et le Vice-président rendent autant de cartes, <strong>de leur choix</strong>.</li>
          </ul>
        </section>
        <section>
          <h3>Même valeur{on(settings?.skipEqual)}</h3>
          <p>Poser la même valeur que les cartes du dessus fait <strong>sauter le tour</strong> du joueur suivant, sauf s’il pose lui aussi <strong>cette valeur, et seulement elle</strong> : c’est alors au suivant de suivre ou d’être sauté. Un joueur sauté reste dans le pli.</p>
        </section>
        <section>
          <h3>Le 2 ferme le pli{on(settings?.twoCloses)}</h3>
          <p>Dès qu’un 2 est posé, le pli est terminé : son joueur entame le suivant.</p>
        </section>
        <section>
          <h3>Carré fermé{on(settings?.fourCloses)}</h3>
          <p>Dans un pli joué à <strong>une ou deux cartes</strong>, dès que les quatre cartes d’une même valeur sont posées, le pli est terminé : celui qui a complété le carré entame le suivant. Personne ne saute son tour. Un carré posé d’un seul coup ne ferme pas le pli : un carré plus fort peut répondre.</p>
        </section>
        <section>
          <h3>Pas de fin sur un 2{on(settings?.noTwoFinish)}</h3>
          <p>Qui pose un 2 en dernier finit la manche à la <strong>dernière place</strong>.</p>
        </section>
        <section>
          <h3>Les points</h3>
          <p>Un point par joueur battu dans la manche : à cinq, 4, 3, 2, 1 et 0. À égalité finale, le plus de présidences l’emporte.</p>
        </section>
        <section>
          <h3>Le temps</h3>
          <p>Si le temps s’écoule, ou si vous êtes absent, un robot joue votre tour.</p>
        </section>
      </div>
    </Sheet>
  );
}
