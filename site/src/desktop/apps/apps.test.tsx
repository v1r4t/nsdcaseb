import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WindowManagerProvider } from '../os/WindowManager';
import { routeForPath } from '../os/apps';
import EventsApp from './EventsApp';
import RecruitApp from './RecruitApp';

const { listEvents, loadSiteState, submitApplication, lookupStatus } = vi.hoisted(() => ({
  listEvents: vi.fn(),
  loadSiteState: vi.fn(),
  submitApplication: vi.fn(),
  lookupStatus: vi.fn(),
}));

vi.mock('../../lib/events', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/events')>();
  return { ...actual, listEvents };
});

vi.mock('../../lib/site', () => ({ loadSiteState }));

vi.mock('../../lib/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/recruitment')>();
  return { ...actual, submitApplication, lookupStatus };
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
