import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventDetail } from '../../lib/events';
import type { Project } from '../../lib/projects';
import { CLUB } from '../data/club';
import { WindowManagerProvider } from '../os/WindowManager';
import EventDetailApp from './EventDetailApp';

const { getEvent, myRegistration, registerForEvent, cancelRegistration, listProjects, session } =
  vi.hoisted(() => ({
    getEvent: vi.fn(),
    myRegistration: vi.fn(),
    registerForEvent: vi.fn(),
    cancelRegistration: vi.fn(),
    listProjects: vi.fn(),
    session: { current: null as { name: string; reg_number: string; mobile: string } | null },
  }));

vi.mock('../../lib/events', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/events')>();
  return { ...actual, getEvent, myRegistration, registerForEvent, cancelRegistration };
});

vi.mock('../../lib/projects', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/projects')>();
  return { ...actual, listProjects };
});

vi.mock('../../lib/auth', () => ({
  useAuth: () => ({
    user: session.current,
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  }),
}));

function eventDetail(overrides: Partial<EventDetail> = {}): EventDetail {
  return {
    id: 'evt-1',
    title: 'Hack night',
    description: 'Build something in an evening.',
    starts_at: '2027-03-20T09:00:00Z',
    ends_at: '2027-03-20T17:00:00Z',
    reg_opens_at: '2027-02-01T00:00:00Z',
    reg_closes_at: '2027-03-19T00:00:00Z',
    capacity: 10,
    spots_left: 5,
    registration_open: true,
    venue: 'Bengaluru',
    poster_url: null,
    poster_variants: null,
    mine: null,
    questions: [],
    ...overrides,
  };
}

function projectRow(overrides: Partial<Project> = {}): Project {
  return {
    id: 'proj-1',
    title: 'Signal bot',
    summary: 'A study in event chatter.',
    description: '',
    stack: ['TypeScript'],
    url: null,
    cover_url: null,
    status: 'active',
    event_id: 'evt-1',
    author: 'Ada',
    featured: false,
    sort_order: 0,
    ...overrides,
  };
}

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}</p>;
}

function appTree(id: string) {
  return (
    <MemoryRouter initialEntries={[`/registrations/${id}`]}>
      <WindowManagerProvider
        apps={{
          projectDetail: {
            title: 'Project',
            icon: 'folder',
            route: '/projects',
            width: 520,
            height: 420,
            Component: () => null,
          },
        }}
      >
        <EventDetailApp params={{ id }} />
        <LocationProbe />
      </WindowManagerProvider>
    </MemoryRouter>
  );
}

function renderApp(id = 'evt-1') {
  return render(appTree(id));
}

beforeEach(() => {
  getEvent.mockReset();
  myRegistration.mockReset();
  registerForEvent.mockReset();
  cancelRegistration.mockReset();
  listProjects.mockReset();
  session.current = { name: 'Ada Lovelace', reg_number: 'BL.EN.U4CSE21001', mobile: '9876543210' };
  myRegistration.mockResolvedValue({ registration: null });
  listProjects.mockResolvedValue({ projects: [] });
});

describe('EventDetailApp', () => {
  it('falls back to event.mine when my-registration fails', async () => {
    getEvent.mockResolvedValue({ event: eventDetail({ mine: { status: 'registered' } }) });
    myRegistration.mockRejectedValue(new Error('offline'));

    renderApp();

    expect(await screen.findByRole('button', { name: 'Cancel registration' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Register' })).not.toBeInTheDocument();
    expect(screen.getByText('Registered')).toBeInTheDocument();
  });

  it('resets the registration state when another event is opened', async () => {
    getEvent.mockImplementation((eventId: string) =>
      Promise.resolve({
        event: eventDetail({
          id: eventId,
          title: eventId === 'evt-1' ? 'Hack night' : 'Second event',
          mine: eventId === 'evt-1' ? { status: 'registered' } : null,
        }),
      }),
    );

    const { rerender } = renderApp();
    expect(await screen.findByRole('button', { name: 'Cancel registration' })).toBeInTheDocument();

    rerender(appTree('evt-2'));

    expect(await screen.findByRole('heading', { name: 'Second event' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Register' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel registration' })).not.toBeInTheDocument();
  });

  it('lists only projects tied to this event and opens the project sheet', async () => {
    getEvent.mockResolvedValue({ event: eventDetail() });
    listProjects.mockResolvedValue({
      projects: [
        projectRow({ id: 'proj-1', title: 'Signal bot', event_id: 'evt-1' }),
        projectRow({ id: 'proj-2', title: 'Elsewhere', event_id: 'evt-2' }),
      ],
    });
    const user = userEvent.setup();

    renderApp();

    expect(await screen.findByRole('heading', { name: 'Related projects' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Elsewhere/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Signal bot/ }));

    expect(screen.getByTestId('location')).toHaveTextContent('/projects/proj-1');
  });

  it('refetches the event after registering so seats and status stay true', async () => {
    getEvent
      .mockResolvedValueOnce({ event: eventDetail() })
      .mockResolvedValueOnce({
        event: eventDetail({ spots_left: 4, mine: { status: 'registered' } }),
      });
    registerForEvent.mockResolvedValue({ status: 'registered' });
    const user = userEvent.setup();

    renderApp();

    expect(await screen.findByText('5 left')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Register' }));

    expect(await screen.findByText('4 left')).toBeInTheDocument();
    expect(getEvent).toHaveBeenCalledTimes(2);
    expect(registerForEvent).toHaveBeenCalledWith('evt-1', {
      name: 'Ada Lovelace',
      reg_number: 'BL.EN.U4CSE21001',
      phone: '9876543210',
      answers: {},
    });
    expect(screen.getByRole('button', { name: 'Cancel registration' })).toBeInTheDocument();
  });

  it('clears a guest receipt when a member session arrives', async () => {
    session.current = null;
    getEvent.mockResolvedValue({ event: eventDetail() });
    registerForEvent.mockResolvedValue({ status: 'registered' });
    const user = userEvent.setup();

    const { rerender } = renderApp();

    await user.type(await screen.findByLabelText('Full name'), 'Guest Person');
    await user.type(screen.getByLabelText('Register number'), 'BL.EN.U4CSE21003');
    await user.type(screen.getByLabelText('Phone number'), '9876543210');
    await user.type(screen.getByLabelText('Email'), 'guest@example.com');
    await user.click(screen.getByRole('button', { name: 'Register' }));
    expect(await screen.findByText(/Guest registration cannot be cancelled from here/)).toBeInTheDocument();

    session.current = { name: 'Ada Lovelace', reg_number: 'BL.EN.U4CSE21001', mobile: '9876543210' };
    rerender(appTree('evt-1'));

    expect(await screen.findByRole('button', { name: 'Register' })).toBeInTheDocument();
    expect(screen.queryByText(/Guest registration cannot be cancelled from here/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveValue('Ada Lovelace');
  });

  it('keeps the guest cancellation hint on the club email', async () => {
    session.current = null;
    getEvent.mockResolvedValue({ event: eventDetail() });
    registerForEvent.mockResolvedValue({ status: 'registered' });
    const user = userEvent.setup();

    renderApp();

    await user.type(await screen.findByLabelText('Full name'), 'Guest Person');
    await user.type(screen.getByLabelText('Register number'), 'BL.EN.U4CSE21002');
    await user.type(screen.getByLabelText('Phone number'), '9876543210');
    await user.type(screen.getByLabelText('Email'), 'guest@example.com');
    await user.click(screen.getByRole('button', { name: 'Register' }));

    const link = await screen.findByRole('link', { name: CLUB.email });
    expect(link).toHaveAttribute('href', `mailto:${CLUB.email}`);
  });
});
