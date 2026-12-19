import { Sheet } from '@bgio/ui/components/ui.jsx';
import '@bgio/ui/components/shared.css';
import { parseLimit } from '../engine/game.js';

/** `settings` (optional): the table's options, to tell which ones are on. */
export default function RulesSheet({ open, onClose, settings }) {
  const on = (x) => (settings ? (x ? ' (activé à cette table)' : ' (pas à cette table)') : '');
  const limit = parseLimit(settings?.limit);
  return (
    <Sheet open={open} onClose={onClose} title="Les règles de MetropolIO" size="lg">
      <div className="rules">
        <section>
          <h3>Le but</h3>
          <p>Acheter les terrains de la métropole, réunir des <strong>quartiers complets</strong>, y construire, et ruiner les autres avec les loyers. Le dernier joueur qui n’est pas ruiné gagne.</p>
        </section>
        <section>
          <h3>Un tour</h3>
          <ul>
            <li>Lancez les deux dés et avancez d’autant de cases. Passer par le <strong>Spatioport</strong> rapporte 200 Ȼ.</li>
            <li>Un <strong>double</strong> fait rejouer. Trois doubles de suite : direction la Cryo-cellule.</li>
            <li>Avant et après les dés, vous pouvez construire, hypothéquer et proposer des échanges.</li>
          </ul>
        </section>
        <section>
          <h3>Les terrains</h3>
          <ul>
            <li>Un terrain libre : achetez-le au prix affiché, ou refusez et il part <strong>aux enchères</strong>. On enchérit à tour de rôle ; qui se retire ne revient pas.</li>
            <li>Chez un autre joueur, payez-lui le <strong>loyer</strong>. Il est doublé sur un quartier complet sans construction.</li>
            <li>Stations de monorail : 25, 50, 100 ou 200 Ȼ selon le nombre possédé. Compagnies : 4 fois les dés, 10 fois avec les deux.</li>
          </ul>
        </section>
        <section>
          <h3>Construire</h3>
          <ul>
            <li>Sur un quartier complet et sans hypothèque, jusqu’à 4 maisons par terrain, puis une <strong>tour</strong>.</li>
            <li>On construit et on revend <strong>de façon égale</strong> : pas plus d’une maison d’écart dans le quartier.</li>
            <li>La banque n’a que 32 maisons et 12 tours. Revendre rapporte la moitié du prix.</li>
          </ul>
        </section>
        <section>
          <h3>Hypothèques et dettes</h3>
          <ul>
            <li>Hypothéquer rapporte la moitié du prix ; le terrain ne rapporte plus de loyer. Lever l’hypothèque coûte 10 % de plus.</li>
            <li>Qui doit plus qu’il n’a revend, hypothèque ou échange. S’il ne peut toujours pas payer, il fait <strong>faillite</strong> : son créancier prend tout (la banque remet ses terrains en vente).</li>
          </ul>
        </section>
        <section>
          <h3>La Cryo-cellule</h3>
          <p>Pour en sortir : un double, 50 Ȼ ou un code de dégel. Au 3e essai manqué, on paie 50 Ȼ et on avance. On y touche toujours ses loyers.</p>
        </section>
        <section>
          <h3>Les échanges</h3>
          <p>Pendant votre tour, proposez terrains, crédits et codes de dégel à un joueur. Il accepte, refuse ou fait une contre-proposition. Les terrains d’un quartier construit ne s’échangent pas.</p>
        </section>
        <section>
          <h3>Les options</h3>
          <ul>
            <li><strong>Limite de durée</strong>{settings ? (limit.rounds ? ` (${limit.rounds} tours à cette table)` : limit.minutes ? ` (${limit.minutes} minutes à cette table)` : ' (pas à cette table)') : ''} : à la fin du tour de table, le plus gros patrimoine gagne (crédits, terrains, constructions).</li>
            <li><strong>Terrains distribués</strong>{settings ? (settings.dealt ? ` (${settings.dealt} par joueur à cette table)` : ' (pas à cette table)') : ''} : chacun en reçoit quelques-uns au départ.</li>
            <li><strong>Cagnotte du parc</strong>{on(settings?.potOption)} : taxes, amendes et paiements des cartes s’accumulent au Parc des Comètes ; qui s’y arrête les ramasse.</li>
          </ul>
        </section>
      </div>
    </Sheet>
  );
}
