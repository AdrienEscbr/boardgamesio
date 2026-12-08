import { Sheet } from '@bgio/ui/components/ui.jsx';
import '@bgio/ui/components/shared.css';

export default function RulesSheet({ open, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} title="Les règles de CriminelIO" size="lg">
      <div className="rules">
        <section>
          <h3>L’affaire</h3>
          <p>Un membre d’équipage a été tué à bord de la station. Le <strong>dossier secret</strong> contient trois cartes : <strong>le coupable</strong>, <strong>l’arme</strong> et <strong>le module</strong> du crime. Soyez le premier à les trouver.</p>
        </section>
        <section>
          <h3>Les cartes</h3>
          <ul>
            <li><strong>6 suspects</strong> : Commandante Vega, Docteur Okafor, Ingénieure Tanaka, Pilote Ravel, Biologiste Lindqvist, Androïde K-7. Chaque joueur en incarne un.</li>
            <li><strong>6 armes</strong> : clé dynamométrique, seringue de sédatif, pistolet à rivets, câble haute tension, bouteille d’oxygène, scalpel laser.</li>
            <li><strong>9 modules</strong> : observatoire, passerelle, laboratoire, serre hydroponique, infirmerie, quartiers, réfectoire, salle des machines, sas d’arrimage.</li>
            <li>Les cartes hors du dossier sont distribuées. Celles qui ne se partagent pas également sont <strong>visibles de tous</strong>.</li>
          </ul>
        </section>
        <section>
          <h3>À votre tour</h3>
          <ul>
            <li>Tout l’équipage part du <strong>noyau central</strong>. <strong>Lancez le dé</strong> et avancez d’au plus autant de cases dans les couloirs (pas en diagonale, pas à travers un autre joueur). Les cases et modules accessibles s’allument.</li>
            <li>Entrer dans un module par une porte arrête le déplacement. On ne ressort pas d’un module pour y rentrer dans le même tour.</li>
            <li>Après le dé, vous pouvez aussi <strong>rester dans votre module</strong> pour y refaire une hypothèse (ou rester au noyau pour accuser).</li>
            <li>Depuis un module d’angle, un <strong>tube de maintenance</strong> mène directement au module d’angle opposé, à la place du dé.</li>
          </ul>
        </section>
        <section>
          <h3>Les hypothèses</h3>
          <ul>
            <li>En entrant dans un module, vous pouvez formuler une <strong>hypothèse</strong> : un suspect, une arme, et ce module. Le suspect et l’arme y sont aussitôt amenés.</li>
            <li>Un joueur amené ainsi dans un module peut, à son tour suivant, y faire une hypothèse sans bouger.</li>
            <li>Les autres répondent dans l’ordre du jeu : le premier qui détient une des trois cartes vous en <strong>montre une, à vous seul</strong>. Tout le monde voit qui a passé et qui a montré, pas quelle carte.</li>
            <li>Le <strong>calepin</strong> (touche <strong>N</strong>) porte déjà vos cartes et les cartes visibles de tous ; le reste, c’est à vous de le noter (4 caractères par case). Le journal garde chaque hypothèse et ses réponses.</li>
            <li>Entre deux joueurs, la partie attend que chacun ait pris ses notes et touché <strong>Continuer</strong> (ou <strong>Entrée</strong>). Cochez « Passer automatiquement » pour ne jamais faire attendre la table. Un joueur absent n’est pas attendu.</li>
          </ul>
        </section>
        <section>
          <h3>L’accusation</h3>
          <ul>
            <li>On n’accuse <strong>que depuis le noyau central</strong> : en y entrant, ou au début de son tour si l’on y est.</li>
            <li>Juste : vous gagnez. Fausse : vous êtes <strong>éliminé</strong> ; vous voyez le dossier, vous ne jouez plus, mais vous continuez de montrer vos cartes.</li>
            <li>Si tous les autres se sont trompés, le dernier enquêteur gagne.</li>
            <li>Si le temps s’écoule, ou si vous êtes absent, un robot joue votre tour. Au clavier : <strong>D</strong> lancer le dé, <strong>T</strong> prendre le tube, <strong>N</strong> le calepin.</li>
          </ul>
        </section>
      </div>
    </Sheet>
  );
}
