import { fetchContent, FALLBACK_CONTENT } from '../../lib/content';
import { useAsync } from '../lib/useAsync';
import { paragraphs } from '../lib/text';
import Notepad from '../os/Notepad';

export default function AboutApp() {
  const { data } = useAsync(fetchContent, []);
  const content = data ?? FALLBACK_CONTENT;
  const about = content.sections.find((section) => section.key === 'about');
  const origin = content.sections.find((section) => section.key === 'origin');

  return (
    <Notepad heading="About">
      <p className="doc__mark">NSDC — National Student Data Corps</p>
      <p>Amrita Vishwa Vidyapeetham, Bengaluru</p>
      <p>&nbsp;</p>

      <p className="doc__tagline">{about?.title ?? 'About the club'}</p>
      {paragraphs(about?.body).map((block) => (
        <p key={block.slice(0, 48)}>{block}</p>
      ))}

      <p>&nbsp;</p>
      <p className="doc__tagline">{origin?.title ?? 'How we started'}</p>
      {paragraphs(origin?.body).map((block) => (
        <p key={block.slice(0, 48)}>{block}</p>
      ))}
    </Notepad>
  );
}
