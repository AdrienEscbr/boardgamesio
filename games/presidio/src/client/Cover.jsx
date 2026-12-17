import Seal from './Seal.jsx';
import './cover.css';

/** Home-page thumbnail (42 px high): a pair of twos fanned on night-blue velvet, and the President's seal. */
export default function Cover() {
  return (
    <div className="pi-cover" aria-hidden>
      <span className="pi-cover__card">2<i>♥</i></span>
      <span className="pi-cover__card is-black">2<i>♠</i></span>
      <Seal role="president" size={24} />
    </div>
  );
}
