import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../../lib/projects';
import RouteBridge from '../os/RouteBridge';
import { WindowManagerProvider, useWindows } from '../os/WindowManager';
import { apps, routeForPath } from '../os/apps';
import EventsApp from './EventsApp';
import ProjectsApp from './ProjectsApp';
import RecruitApp from './RecruitApp';

const { listEvents, listProjects, loadSiteState, submitApplication, lookupStatus } = vi.hoisted(() => ({
  listEvents: vi.fn(),
  listProjects: vi.fn(),
  loadSiteState: vi.fn(),
  submitApplication: vi.fn(),
  lookupStatus: vi.fn(),
}));

vi.mock('../../lib/events', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/events')>();
  return { ...actual, listEvents };
});

vi.mock('../../lib/projects', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/projects')>();
  return { ...actual, listProjects };
});

vi.mock('../../lib/site', () => ({ loadSiteState }));

vi.mock('../../lib/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/recruitment')>();
  return { ...actual, submitApplication, lookupStatus };
});

vi.mock('./EventDetailApp', () => ({
  default: ({ windowId, params }: { windowId: string; params?: { id?: string } }) => (
    <p data-testid="event-detail-mock">
      Event {params?.id} opened in {windowId}
    </p>
  ),
}));

vi.mock('./AboutApp', () => {
  throw new Error('About chunk failed to load');
});

function renderEvents() {
  return render(
    <MemoryRouter>
      <WindowManagerProvider apps={{}}>
        <EventsApp windowId="w1" />
      </WindowManagerProvider>
    </MemoryRouter>,
  );
}

const nativeMatchMedia = window.matchMedia;

/**
 * jsdom ships no `matchMedia`, so `useMediaQuery` always reports desktop.
 * Stub it to report the breakpoint the Explorer CSS uses to hide the preview
 * pane, and restore the original after each test.
 */
function stubCompactViewport() {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('max-width: 720px'),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
  if (nativeMatchMedia) {
    window.matchMedia = nativeMatchMedia;
  } else {
    delete (window as unknown as Record<string, unknown>).matchMedia;
  }
});

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}</p>;
}

function renderApp(ui: ReactNode, path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <WindowManagerProvider apps={{}}>
        {ui}
        <LocationProbe />
      </WindowManagerProvider>
    </MemoryRouter>,
  );
}

function expectPath(path: string) {
  expect(screen.getByTestId('location').textContent).toBe(path);
}

async function eventRow(name: RegExp): Promise<HTMLElement> {
  const cell = await screen.findByRole('cell', { name });
  const row = cell.closest('tr');
  if (!row) throw new Error(`No event row for ${name}`);
  return row;
}

function projectTile(name: RegExp): Promise<HTMLElement> {
  return screen.findByRole('button', { name });
}

function eventFixture(id: string, title: string) {
  return {
    id,
    title,
    description: `${title} description`,
    starts_at: '2026-10-17T09:00:00Z',
    ends_at: '2026-10-17T17:00:00Z',
    registration_open: true,
    spots_left: 10,
    capacity: 20,
    venue: 'Bengaluru',
    poster_url: null,
    poster_variants: null,
    mine: null,
  };
}

function projectFixture(id: string, title: string): Project {
  return {
    id,
    title,
    summary: `${title} summary`,
    description: `${title} description`,
    stack: ['React'],
    url: null,
    cover_url: null,
    status: 'active',
    event_id: null,
    author: 'NSDC',
    featured: false,
    sort_order: 0,
  };
}

describe('routeForPath', () => {
  it('maps exact and dynamic routes', () => {
    expect(routeForPath('/')).toBeNull();
    expect(routeForPath('/about')).toEqual({ appKey: 'about', params: undefined });
    expect(routeForPath('/registrations/evt-1')).toEqual({
      appKey: 'eventDetail',
      params: { id: 'evt-1' },
    });
    expect(routeForPath('/projects/proj-1')).toEqual({
      appKey: 'projectDetail',
      params: { id: 'proj-1' },
    });
    expect(routeForPath('/missing')).toEqual({ appKey: 'notFound', params: undefined });
  });
});

const registry = apps as Record<
  string,
  {
    Component: (props: {
      app?: unknown;
      windowId: string;
      params?: unknown;
    }) => ReactNode;
  }
>;

function RegistryWindows() {
  const { windows } = useWindows();
  return (
    <>
      {windows.map((win) => {
        const app = registry[win.appKey];
        if (!app) return null;
        const Component = app.Component;
        return (
          <Component
            key={win.id}
            app={app}
            windowId={win.id}
            params={win.params}
          />
        );
      })}
    </>
  );
}

describe('lazy app registry', () => {
  it('opens a deep-linked lazy app through the window fallback with params', async () => {
    render(
      <MemoryRouter initialEntries={['/registrations/evt-1']}>
        <WindowManagerProvider apps={apps}>
          <RouteBridge />
          <RegistryWindows />
        </WindowManagerProvider>
      </MemoryRouter>,
    );

    const loading = screen.getByRole('status');
    expect(loading).toHaveClass('app-loading');
    expect(loading).toHaveTextContent('Starting …');

    const content = await screen.findByTestId('event-detail-mock');
    expect(content).toHaveTextContent(/Event evt-1 opened in win-/);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps the desktop mounted and offers retry when a lazy app fails to load', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(
        <MemoryRouter initialEntries={['/about']}>
          <WindowManagerProvider apps={apps}>
            <RouteBridge />
            <RegistryWindows />
            <p>Desktop remains mounted</p>
          </WindowManagerProvider>
        </MemoryRouter>,
      );

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('This program could not start.');
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
      expect(screen.getByText('Desktop remains mounted')).toBeInTheDocument();
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe('EventsApp', () => {
  beforeEach(() => {
    listEvents.mockReset();
  });

  it('renders the real event list', async () => {
    listEvents.mockResolvedValue({
      events: [
        {
          id: 'evt-1',
          title: 'Test event',
          description: 'A real event',
          starts_at: '2026-10-17T09:00:00Z',
          ends_at: '2026-10-17T17:00:00Z',
          registration_open: true,
          spots_left: 10,
          capacity: 20,
          venue: 'Bengaluru',
          poster_url: null,
          poster_variants: null,
          mine: null,
        },
      ],
    });

    renderEvents();
    expect(await screen.findByRole('cell', { name: /Test event/ })).toBeInTheDocument();
    expect(screen.getByText(/10 spot/)).toBeInTheDocument();
  });

  it('shows an honest empty state', async () => {
    listEvents.mockResolvedValue({ events: [] });
    renderEvents();
    expect(await screen.findByText('No events published yet.')).toBeInTheDocument();
  });

  it('offers a retry when the API fails', async () => {
    listEvents.mockRejectedValue(new Error('offline'));
    renderEvents();
    expect(await screen.findByText('The server did not answer. Try again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});

describe('EventsApp detail opening', () => {
  beforeEach(() => {
    listEvents.mockReset();
    listEvents.mockResolvedValue({
      events: [eventFixture('evt-1', 'First event'), eventFixture('evt-2', 'Second event')],
    });
  });

  it('selects on click and opens on double-click on desktop', async () => {
    const user = userEvent.setup();
    renderApp(<EventsApp windowId="w1" />, '/events');

    const row = await eventRow(/Second event/);
    await user.click(row);
    expect(row).toHaveAttribute('aria-selected', 'true');
    expectPath('/events');

    await user.dblClick(row);
    expectPath('/registrations/evt-2');
  });

  it('opens the detail on a single tap on a compact viewport', async () => {
    stubCompactViewport();
    const user = userEvent.setup();
    renderApp(<EventsApp windowId="w1" />, '/events');

    await user.click(await eventRow(/Second event/));
    expectPath('/registrations/evt-2');
  });

  it('keeps Enter selecting on a compact viewport', async () => {
    stubCompactViewport();
    const user = userEvent.setup();
    renderApp(<EventsApp windowId="w1" />, '/events');

    const row = await eventRow(/Second event/);
    row.focus();
    await user.keyboard('{Enter}');

    expect(row).toHaveAttribute('aria-selected', 'true');
    expectPath('/events');
  });
});

describe('ProjectsApp detail opening', () => {
  beforeEach(() => {
    listProjects.mockReset();
    listProjects.mockResolvedValue({
      projects: [
        projectFixture('proj-1', 'First project'),
        projectFixture('proj-2', 'Second project'),
      ],
    });
  });

  it('selects on click and opens on double-click on desktop', async () => {
    const user = userEvent.setup();
    renderApp(<ProjectsApp windowId="w1" />, '/projects');

    const tile = await projectTile(/Second project/);
    await user.click(tile);
    expect(tile).toHaveAttribute('aria-selected', 'true');
    expectPath('/projects');

    await user.dblClick(tile);
    expectPath('/projects/proj-2');
  });

  it('opens the case sheet on a single tap on a compact viewport', async () => {
    stubCompactViewport();
    const user = userEvent.setup();
    renderApp(<ProjectsApp windowId="w1" />, '/projects');

    await user.click(await projectTile(/Second project/));
    expectPath('/projects/proj-2');
  });

  it('keeps Enter selecting on a compact viewport', async () => {
    stubCompactViewport();
    const user = userEvent.setup();
    renderApp(<ProjectsApp windowId="w1" />, '/projects');

    const tile = await projectTile(/Second project/);
    tile.focus();
    await user.keyboard('{Enter}');

    expect(tile).toHaveAttribute('aria-selected', 'true');
    expectPath('/projects');
  });
});

describe('RecruitApp', () => {
  beforeEach(() => {
    loadSiteState.mockResolvedValue({ announcement: null, recruitment_open: true });
    submitApplication.mockReset();
    lookupStatus.mockReset();
  });

  it('validates the application before submitting', async () => {
    const user = userEvent.setup();
    render(<RecruitApp />);

    expect(
      await screen.findByText('Recruitment is open. Applications are reviewed by the office bearers.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send application' }));

    expect(screen.getByText('Enter your full name.')).toBeInTheDocument();
    expect(screen.getByText('Enter your college email.')).toBeInTheDocument();
    expect(submitApplication).not.toHaveBeenCalled();
  });

  it('renders a looked-up application status', async () => {
    lookupStatus.mockResolvedValue({
      application: {
        status: 'pending',
        created_at: '2026-01-01T00:00:00Z',
        decided_at: null,
      },
    });
    const user = userEvent.setup();
    render(<RecruitApp />);

    await user.click(await screen.findByRole('tab', { name: 'Check status' }));
    await user.type(screen.getByLabelText('College email'), 'student@bl.students.amrita.edu');
    await user.type(screen.getByLabelText('Register number'), 'BL.EN.U4CSE21001');
    await user.click(screen.getByRole('button', { name: 'Check status' }));

    expect(await screen.findByText('Under review')).toBeInTheDocument();
    expect(
      screen.getByText('Your application is under review. We will email you once a decision is made.'),
    ).toBeInTheDocument();
  });
});
