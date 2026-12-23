import Notepad from '../os/Notepad';
import { CLUB } from '../data/club';

export default function WelcomeApp() {
  return (
    <Notepad heading="Welcome">
      <p className="doc__mark">NSDC — {CLUB.name}</p>
      <p>{CLUB.chapter}</p>
      <p>Northeast Big Data Innovation Hub</p>
      <p>&nbsp;</p>
      <p className="doc__tagline">{CLUB.heroQuestion}</p>
      <p>{CLUB.lede}</p>
      <p>&nbsp;</p>
      <p className="doc__motto">{CLUB.motto}</p>
      <p>&nbsp;</p>
      <p>Open a folder on the desktop to explore.</p>
      <p>Start &gt; Programs lists everything else.</p>
      <p>&nbsp;</p>
      <p>— NSDC</p>
      <p>&nbsp;</p>
      <p>Site built by Dhruva Vura</p>
    </Notepad>
  );
}
