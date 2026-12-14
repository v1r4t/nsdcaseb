import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatEventDate, formatEventTimeRange, listEvents } from '../../lib/events';
import type { EventSummary } from '../../lib/events';
import {
  filterEvents,
  formatDayKeyLabel,
  istDateKey,
  istTodayKey,
  monthOfDayKey,
  shiftMonth,
  sortEvents,
} from '../../lib/event-filters';
import type { EventRange, EventSort } from '../../lib/event-filters';
import { useAsync } from '../lib/useAsync';
import EventCalendar from './EventCalendar';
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

const RANGE_OPTIONS: Array<{ value: EventRange; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
];

export default function EventsApp({ windowId, now: nowProp }: { windowId: string; now?: Date }) {
  const { data, error, loading, reload } = useAsync(listEvents, []);
  const events = data?.events ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [range, setRange] = useState<EventRange>('all');
  const [sort, setSort] = useState<EventSort>('date-asc');
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const now = nowProp ?? new Date();
  const todayKey = istTodayKey(now);
  const [month, setMonth] = useState(() => monthOfDayKey(istTodayKey(now)) ?? { year: 1970, month: 1 });

  const baseEvents = filterEvents(events, { query, range, now });
  const visibleEvents = sortEvents(
    filterEvents(events, { query, range, day: selectedDay, now }),
    sort,
  );
  const event = visibleEvents.find((item) => item.id === selected) ?? visibleEvents[0];

  const monthPrefix = `${month.year}-${String(month.month).padStart(2, '0')}-`;
  const monthHasEvents = baseEvents.some((item) => {
    const key = istDateKey(item.starts_at);
    return key !== null && key.startsWith(monthPrefix);
  });

  const { openApp } = useWindows();
  const navigate = useNavigate();
  // Matches the breakpoint where the Explorer hides its preview pane.
  const compact = useMediaQuery('(max-width: 720px)');

  const openEvent = (id: string) => {
    openApp('eventDetail', { params: { id } });
    navigate(`/registrations/${encodeURIComponent(id)}`);
  };

  const clearDay = () => {
    setSelectedDay(null);
    searchRef.current?.focus();
  };

  const clearFilters = () => {
    setQuery('');
    setRange('all');
    setSelectedDay(null);
    searchRef.current?.focus();
  };

  const renderTable = () => (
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
        {visibleEvents.map((item) => (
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
  );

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
          <p className="placeholder__hint">No event selected.</p>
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
        <div className="events-app">
          <div className="events-app__controls">
            <input
              ref={searchRef}
              type="search"
              className="events-app__search"
              aria-label="Search events"
              placeholder="Search events"
              value={query}
              onChange={(changeEvent) => setQuery(changeEvent.target.value)}
            />
            <div className="events-app__group" role="group" aria-label="Event range">
              {RANGE_OPTIONS.map((option) => (
                <Button
                  key={option.value}
                  className="events-app__toggle"
                  aria-pressed={range === option.value}
                  onClick={() => setRange(option.value)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
            <label className="events-app__sort">
              <span>Sort</span>
              <select
                aria-label="Sort by date"
                value={sort}
                onChange={(changeEvent) => setSort(changeEvent.target.value as EventSort)}
              >
                <option value="date-asc">Date ascending</option>
                <option value="date-desc">Date descending</option>
              </select>
            </label>
            <div className="events-app__group" role="group" aria-label="View">
              <Button
                className="events-app__toggle"
                aria-pressed={view === 'list'}
                onClick={() => setView('list')}
              >
                List
              </Button>
              <Button
                className="events-app__toggle"
                aria-pressed={view === 'calendar'}
                onClick={() => setView('calendar')}
              >
                Calendar
              </Button>
            </div>
          </div>

          {selectedDay ? (
            <div className="events-app__day-filter">
              <span>Day: {formatDayKeyLabel(selectedDay) ?? selectedDay}</span>
              <Button className="events-app__toggle" onClick={clearDay}>
                Clear day
              </Button>
            </div>
          ) : null}

          {view === 'calendar' ? (
            <>
              <EventCalendar
                year={month.year}
                month={month.month}
                events={baseEvents}
                selectedDay={selectedDay}
                todayKey={todayKey}
                onPrevMonth={() => {
                  setMonth((current) => shiftMonth(current, -1));
                  setSelectedDay(null);
                }}
                onNextMonth={() => {
                  setMonth((current) => shiftMonth(current, 1));
                  setSelectedDay(null);
                }}
                onToday={() => {
                  const currentToday = monthOfDayKey(istTodayKey(now));
                  if (currentToday) setMonth(currentToday);
                  setSelectedDay(null);
                }}
                onSelectDay={(dayKey) => setSelectedDay(dayKey)}
              />
              {baseEvents.length === 0 ? (
                <div className="events-app__empty">
                  <p className="placeholder__hint">No events match</p>
                  <Button onClick={clearFilters}>Clear filters</Button>
                </div>
              ) : (
                <>
                  {!monthHasEvents ? (
                    <p className="placeholder__hint events-app__month-empty">
                      Nothing scheduled this month
                    </p>
                  ) : null}
                  {selectedDay && visibleEvents.length > 0 ? (
                    <section aria-label="Events on selected day">
                      <h2 className="events-app__section-title">
                        {formatDayKeyLabel(selectedDay) ?? selectedDay}
                      </h2>
                      {renderTable()}
                    </section>
                  ) : selectedDay && monthHasEvents ? (
                    <div className="events-app__empty">
                      <p className="placeholder__hint">No events match</p>
                      <Button onClick={clearFilters}>Clear filters</Button>
                    </div>
                  ) : null}
                </>
              )}
            </>
          ) : visibleEvents.length > 0 ? (
            renderTable()
          ) : (
            <div className="events-app__empty">
              <p className="placeholder__hint">No events match</p>
              <Button onClick={clearFilters}>Clear filters</Button>
            </div>
          )}
        </div>
      )}
    </Explorer>
  );
}
