import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatEventDate, formatEventTimeRange, listEvents } from '../../lib/events';
import type { EventSummary } from '../../lib/events';
import { useAsync } from '../lib/useAsync';
import Explorer from '../os/Explorer';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useMediaQuery } from '../os/useMediaQuery';
import { useWindows } from '../os/WindowManager';

function statusOf(event: EventSummary): string {
  if (event.mine?.status === 'registered') return 'Registered';
  if (event.mine?.status === 'waitlisted') return 'Waitlisted';
  if (event.registration_open) return 'Open';
  return 'Closed';
}

export default function EventsApp({ windowId }: { windowId: string }) {
  const { data, error, loading, reload } = useAsync(listEvents, []);
  const events = data?.events ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const event = events.find((item) => item.id === selected) ?? events[0];
  const { openApp } = useWindows();
  const navigate = useNavigate();
  // Matches the breakpoint where the Explorer hides its preview pane.
  const compact = useMediaQuery('(max-width: 720px)');

  const openEvent = (id: string) => {
    openApp('eventDetail', { params: { id } });
    navigate(`/registrations/${encodeURIComponent(id)}`);
  };

  return (
    <Explorer
      heading="Events"
      activeKey="events"
      windowId={windowId}
      statusLeft={loading ? 'Loading…' : `${events.length} object(s)`}
      statusMiddle="My Computer"
      preview={
        event ? (
          <div className="preview-card">
            <Icon name="folder" size={32} />
            <h2>{event.title}</h2>
            <p className="preview-card__meta">
              {formatEventDate(event.starts_at)}
              {formatEventTimeRange(event.starts_at, event.ends_at)
                ? ` · ${formatEventTimeRange(event.starts_at, event.ends_at)}`
                : ''}
              {event.venue ? ` · ${event.venue}` : ''}
            </p>
            <p>{event.description}</p>
            <p className="preview-card__meta">
              {statusOf(event)}
              {event.spots_left !== null ? ` · ${event.spots_left} spot(s) left` : ''}
            </p>
            <p>
              <Button className="btn98--default" onClick={() => openEvent(event.id)}>
                Open event
              </Button>
            </p>
          </div>
        ) : (
          <p>No events published yet.</p>
        )
      }
    >
      {loading ? (
        <p className="placeholder__hint">Loading events…</p>
      ) : error ? (
        <div>
          <p className="placeholder__hint">The server did not answer. Try again.</p>
          <Button onClick={reload}>Retry</Button>
        </div>
      ) : events.length === 0 ? (
        <p className="placeholder__hint">No events published yet.</p>
      ) : (
        <table className="details">
          <caption className="sr-only">Events</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Date</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {events.map((item) => (
              <tr
                key={item.id}
                tabIndex={0}
                aria-selected={event?.id === item.id}
                onClick={() => {
                  setSelected(item.id);
                  // No preview pane on compact screens: a tap opens the detail.
                  if (compact) openEvent(item.id);
                }}
                onDoubleClick={() => openEvent(item.id)}
                onKeyDown={(keyEvent) => {
                  if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
                    keyEvent.preventDefault();
                    setSelected(item.id);
                  }
                }}
              >
                <td>
                  <Icon name="text" size={16} /> {item.title}
                </td>
                <td>{formatEventDate(item.starts_at)}</td>
                <td>{statusOf(item)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Explorer>
  );
}
