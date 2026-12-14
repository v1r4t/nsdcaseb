import { useNavigate } from 'react-router-dom';
import { listEvents } from '../../lib/events';
import type { EventSummary } from '../../lib/events';
import { loadSiteState } from '../../lib/site';
import type { SiteState } from '../../lib/site';
import { formatEventDate } from '../../lib/events';
import { useAsync } from '../lib/useAsync';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindows } from '../os/WindowManager';

interface MailData {
  site: SiteState;
  next: EventSummary | null;
}

function nextEvent(events: EventSummary[]): EventSummary | null {
  const joinable = events.find((event) => event.registration_open);
  if (joinable) return joinable;
  const now = Date.now();
  return (
    events.find((event) => {
      const at = Date.parse(event.starts_at);
      return !Number.isNaN(at) && at >= now;
    }) ?? null
  );
}

async function loadMail(): Promise<MailData> {
  const [site, events] = await Promise.all([
    loadSiteState(),
    listEvents().catch(() => ({ events: [] as EventSummary[] })),
  ]);
  return { site, next: nextEvent(events.events) };
}

export default function MailApp({ windowId }: { windowId: string }) {
  const { data } = useAsync(loadMail, []);
  const { openApp, closeWindow } = useWindows();
  const navigate = useNavigate();
  const announcement = data?.site.announcement;
  const next = data?.next;

  const openEvents = () => {
    closeWindow(windowId);
    openApp('events');
    navigate('/registrations');
  };

  const openRecruit = () => {
    closeWindow(windowId);
    openApp('recruit');
    navigate('/recruit');
  };

  return (
    <div className="mail-pop">
      <div className="mail-pop__head">
        <Icon name="mail" size={32} />
        <div>
          <p className="mail-pop__title">You got mail</p>
          <p>{announcement ? announcement.text : 'News from the chapter.'}</p>
        </div>
      </div>

      {next ? (
        <p className="mail-pop__copy">
          Next up: <strong>{next.title}</strong> · {formatEventDate(next.starts_at)}
          {next.venue ? ` · ${next.venue}` : ''}
        </p>
      ) : (
        <p className="mail-pop__copy">No upcoming event is published right now.</p>
      )}

      {data?.site.recruitment_open !== null && data?.site.recruitment_open !== undefined && (
        <p className="mail-pop__copy">
          Recruitment is {data.site.recruitment_open ? 'open' : 'closed'}.
        </p>
      )}

      <div className="mail-pop__buttons">
        <Button className="btn98--default" onClick={openEvents}>
          View events
        </Button>
        {data?.site.recruitment_open && (
          <Button onClick={openRecruit}>Apply to NSDC</Button>
        )}
        {announcement?.href && (
          <a className="btn98" href={announcement.href} target={announcement.href.startsWith('/') ? undefined : '_blank'} rel="noreferrer">
            Read
          </a>
        )}
        <Button onClick={() => closeWindow(windowId)}>Close</Button>
      </div>
    </div>
  );
}
