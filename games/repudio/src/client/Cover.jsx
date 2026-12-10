import { Pips } from './pips.jsx';
import './cover.css';

/** Home-page thumbnail (42 px high): a leather cup tipped on the felt, a star and a five beside it. */
export default function Cover() {
  return (
    <div className="rp-cover" aria-hidden>
      <span className="rp-cover__cup"><i /></span>
      <Pips face={1} className="rp-cover__die" />
      <Pips face={5} className="rp-cover__die is-tilted" />
    </div>
  );
}
