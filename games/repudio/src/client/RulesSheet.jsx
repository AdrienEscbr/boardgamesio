import { Sheet } from '@bgio/ui/components/ui.jsx';
import '@bgio/ui/components/shared.css';

/** `settings` (optional): the table's options, to tell which variants are on. */
export default function RulesSheet({ open, onClose, settings }) {
  const on = (x) => (settings ? (x ? ' (activé à cette table)' : ' (pas à cette table)') : '');
  return (
    <Sheet open={open} onClose={onClose} title="Les règles de RepudIO" size="lg">
      <div className="rules">
        <section>
          <h3>Le but</h3>
          <p>Chacun cache <strong>5 dés</strong> sous son gobelet. On mise sur ce que montre <strong>toute la table</strong>, en bluffant au besoin. Qui se trompe perd un dé ; sans dé, on quitte la table. Le <strong>dernier qui a encore des dés</strong> gagne.</p>
        </section>
        <section>
          <h3>Une manche</h3>
          <ul>
            <li>Tout le monde secoue son gobelet. Touchez le vôtre pour regarder vos dés : vous seul les voyez.</li>
            <li>Chacun à son tour, dans le sens des aiguilles d’une montre, <strong>surenchérit</strong> : « au moins 7 cinq sur la table ». Plus de dés (n’importe quelle face), ou autant de dés avec une face plus haute.</li>
            <li>Ou il <strong>doute</strong> de la mise précédente : les gobelets se lèvent et on compte. S’il y a moins de dés que la mise, celui qui a misé perd un dé ; sinon, celui qui a douté en perd un.</li>
            <li>Celui qui a perdu un dé ouvre la manche suivante (ou son voisin, s’il est éliminé).</li>
          </ul>
        </section>
        <section>
          <h3>Les étoiles</h3>
          <ul>
            <li>La face <strong>étoile</strong> (à la place du 1) est un <strong>joker</strong> : elle compte pour la face misée.</li>
            <li>On ne peut pas ouvrir une manche sur les étoiles.</li>
            <li>Miser sur les étoiles : il en faut au moins <strong>la moitié</strong> de la mise précédente (arrondie au-dessus). Revenir des étoiles : il faut <strong>le double plus un</strong>.</li>
          </ul>
        </section>
        <section>
          <h3>Pile juste{on(settings?.calza)}</h3>
          <p>À votre tour, au lieu de miser ou de douter, vous pouvez dire que la mise est <strong>exactement juste</strong>. Si c’est le cas, vous regagnez un dé (jamais plus de 5) ; sinon vous en perdez un.</p>
        </section>
        <section>
          <h3>Palifico{on(settings?.palificoRule)}</h3>
          <p>La première fois qu’un joueur tombe à <strong>un seul dé</strong>, la manche suivante est un palifico : les étoiles ne sont plus jokers, il ouvre sur la face qu’il veut (les étoiles comprises), puis la face ne change plus : seul le nombre monte. Une fois par joueur, et pas quand il ne reste que deux joueurs.</p>
        </section>
        <section>
          <h3>Le temps</h3>
          <p>Si le temps s’écoule, ou si vous êtes absent, un robot joue votre tour.</p>
        </section>
      </div>
    </Sheet>
  );
}
