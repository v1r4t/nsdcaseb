import '../styles/events-calendar.css';
import type { EventSummary } from '../../lib/events';
import {
  buildMonthGrid,
  formatDayLabel,
  istDateKey,
  type CalendarDay,
} from '../../lib/event-filters';
import { Button } from '../os/ui';

interface EventCalendarProps {
  year: number;
  /** 1-12 */
  month: number;
  events: readonly EventSummary[];
  selectedDay: string | null;
  todayKey: string | null;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
  onSelectDay: (dayKey: string) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_DOTS = 3;

function dayLabel(day: CalendarDay, count: number): string {
  const label = formatDayLabel(day);
  if (count === 0) return label;
  return `${label}, ${count} event${count === 1 ? '' : 's'}`;
}

export default function EventCalendar({
  year,
  month,
  events,
  selectedDay,
  todayKey,
  onPrevMonth,
  onNextMonth,
  onToday,
  onSelectDay,
}: EventCalendarProps) {
  const grid = buildMonthGrid(year, month);
  const counts = new Map<string, number>();
  for (const event of events) {
    const key = istDateKey(event.starts_at);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return (
    <section className="events-calendar" aria-label="Events calendar">
      <div className="events-calendar__header">
        <Button className="events-calendar__nav" aria-label="Previous month" onClick={onPrevMonth}>
          ‹
        </Button>
        <h2 className="events-calendar__title" aria-live="polite">
          {grid.title}
        </h2>
        <Button className="events-calendar__nav" aria-label="Next month" onClick={onNextMonth}>
          ›
        </Button>
        <Button className="events-calendar__today" onClick={onToday}>
          Today
        </Button>
      </div>
      <div className="events-calendar__weekdays" aria-hidden="true">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>
      <div
        className="events-calendar__grid"
        role="group"
        aria-label={`${grid.title} calendar days`}
      >
        {grid.days.map((day) => {
          const count = counts.get(day.key) ?? 0;
          const selected = selectedDay === day.key;
          const today = todayKey === day.key;
          const classes = ['events-calendar__day'];
          if (!day.inMonth) classes.push('events-calendar__day--outside');
          if (selected) classes.push('events-calendar__day--selected');
          if (today) classes.push('events-calendar__day--today');
          return (
            <button
              key={day.key}
              type="button"
              className={classes.join(' ')}
              aria-label={dayLabel(day, count)}
              aria-pressed={selected}
              aria-current={today ? 'date' : undefined}
              onClick={() => onSelectDay(day.key)}
            >
              <span className="events-calendar__day-number">{day.day}</span>
              {count > 0 ? (
                <span className="events-calendar__dots" aria-hidden="true">
                  {Array.from({ length: Math.min(count, MAX_DOTS) }, (_, index) => (
                    <span key={index} className="events-calendar__dot" />
                  ))}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}
