import { Glyph, Insignia } from './art.jsx';
import './cover.css';

/** Home-page thumbnail (42 px high): the secret file, three data cards on a station window. */
export default function Cover() {
  return (
    <div className="cr-cover" aria-hidden>
      <span className="cr-cover__card is-suspect"><Insignia suspect="vega" size={20} /></span>
      <span className="cr-cover__card is-weapon"><Glyph name="scalpel" size={18} strokeWidth={1.8} /></span>
      <span className="cr-cover__card is-room"><Glyph name="lab" size={18} strokeWidth={1.8} /></span>
    </div>
  );
}
