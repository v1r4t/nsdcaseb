import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminApp from './AdminApp';

const session = vi.hoisted(() => ({
  loading: false,
  user: null as { id: string; name: string; email: string; role: 'member' | 'ob' } | null,
}));

const windowMocks = vi.hoisted(() => ({
  openApp: vi.fn(),
  closeAndSync: vi.fn(),
}));

const loadedPanels = vi.hoisted(() => [] as string[]);

const projectsGate = vi.hoisted(() => {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release: () => release() };
});

vi.mock('../../lib/auth', () => ({
  useAuth: () => ({
    user: session.user,
    loading: session.loading,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock('../os/WindowManager', () => ({
  useWindows: () => ({ openApp: windowMocks.openApp }),
}));

vi.mock('../os/useWindowActions', () => ({
  useWindowActions: () => ({ closeAndSync: windowMocks.closeAndSync }),
}));

function mockPanel(name: string) {
  return function MockPanel({
    busy,
    setBusy,
    notify,
  }: {
    busy: boolean;
    setBusy: (b: boolean) => void;
    notify: (m: string) => void;
  }) {
    const slug = name.toLowerCase();
    return (
      <section aria-label={name}>
        <h2>{name}</h2>
        <p data-testid={`${slug}-mock`}>{name} panel</p>
        <p data-testid={`${slug}-busy`}>{busy ? 'busy' : 'idle'}</p>
        <button type="button" onClick={() => notify(`${name} saved.`)}>
          Notify {name}
        </button>
        <button type="button" onClick={() => setBusy(!busy)}>
          Toggle {name} busy
        </button>
      </section>
    );
  };
}

vi.mock('../../components/admin/AdminOverview', () => {
  loadedPanels.push('Overview');
  return { default: mockPanel('Overview') };
});
vi.mock('../../components/admin/AdminEvents', () => {
  loadedPanels.push('Events');
  return { default: mockPanel('Events') };
});
vi.mock('../../components/admin/AdminRegistrations', () => {
  loadedPanels.push('Registrations');
  return { default: mockPanel('Registrations') };
});
vi.mock('../../components/admin/AdminRecruitment', () => {
  loadedPanels.push('Recruitment');
  return { default: mockPanel('Recruitment') };
});
vi.mock('../../components/admin/AdminEmail', () => {
  loadedPanels.push('Email');
  return { default: mockPanel('Email') };
});
vi.mock('../../components/admin/AdminProjects', async () => {
  await projectsGate.promise;
  loadedPanels.push('Projects');
  return { default: mockPanel('Projects') };
});
vi.mock('../../components/admin/AdminMedia', () => {
  loadedPanels.push('Gallery');
  return { default: mockPanel('Gallery') };
});
vi.mock('../../components/admin/AdminContent', () => {
  loadedPanels.push('Content');
  return { default: mockPanel('Content') };
});
vi.mock('../../components/admin/AdminAccounts', () => {
  loadedPanels.push('Accounts');
  return { default: mockPanel('Accounts') };
});

const TAB_LABELS = [
  'Overview',
  'Events',
  'Registrations',
  'Recruitment',
  'Email',
  'Projects',
  'Gallery',
  'Content',
  'Accounts',
];

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}</p>;
}

function renderAdmin() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <AdminApp windowId="win-admin" />
      <LocationProbe />
    </MemoryRouter>,
  );
}

function adminShadow(container: HTMLElement): HTMLElement {
  const host = container.querySelector<HTMLElement>('[data-testid="admin-console-host"]');
  if (!host) throw new Error('Admin panel host missing');
  if (!host.shadowRoot) throw new Error('Admin panel host has no shadow root');
  return host.shadowRoot as unknown as HTMLElement;
}

function shadowWithin(container: HTMLElement) {
  return within(adminShadow(container));
}

async function unlockAndWaitForOverview(container: HTMLElement) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Open admin console' }));
  const shadow = shadowWithin(container);
  expect(await shadow.findByTestId('overview-mock')).toHaveTextContent('Overview panel');
  return { user, shadow };
}

beforeEach(() => {
  session.loading = false;
  session.user = null;
  windowMocks.openApp.mockReset();
  windowMocks.closeAndSync.mockReset();
});

describe('AdminApp', () => {
  it('keeps the 404 door, guest logon prompt and sign-in sync', async () => {
    const user = userEvent.setup();
    const { container } = renderAdmin();

    expect(screen.getByRole('heading', { name: 'Cannot find file', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(container.querySelector('iframe')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Open admin console' }));

    expect(
      screen.getByText('Administrator logon required. Sign in with an office-bearer account.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Admin dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: 'Admin sections' })).not.toBeInTheDocument();
    expect(pageTitle()).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(windowMocks.closeAndSync).toHaveBeenCalledWith('win-admin');
    expect(windowMocks.openApp).toHaveBeenCalledWith('login');
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
  });

  it('shows the loading state while the session probe is in flight', () => {
    session.loading = true;
    renderAdmin();
    expect(screen.getByText('Loading administrator access…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open admin console' })).not.toBeInTheDocument();
  });

  it('blocks members with the restricted state and close sync unchanged', async () => {
    session.user = { id: 'u1', name: 'Member', email: 'member@example.test', role: 'member' };
    const user = userEvent.setup();
    const { container } = renderAdmin();

    await user.click(screen.getByRole('button', { name: 'Open admin console' }));

    expect(
      screen.getByText('Restricted — this area is for club office bearers only.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Admin dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: 'Admin sections' })).not.toBeInTheDocument();
    expect(container.querySelector('iframe')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(windowMocks.closeAndSync).toHaveBeenCalledWith('win-admin');
    expect(windowMocks.openApp).not.toHaveBeenCalled();
    expect(screen.getByTestId('location')).toHaveTextContent('/admin');
  });

  it('opens the native Control Panel tabs without an iframe and switches panels', async () => {
    session.user = { id: 'ob1', name: 'Office Bearer', email: 'ob@example.test', role: 'ob' };
    const { container } = renderAdmin();
    const { user, shadow } = await unlockAndWaitForOverview(container);

    expect(screen.getByRole('heading', { name: 'Admin dashboard', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'Admin sections' })).toBeInTheDocument();
    expect(container.querySelector('iframe')).toBeNull();
    expect(pageTitle()).toBeNull();

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(TAB_LABELS);

    const overviewTab = screen.getByRole('tab', { name: 'Overview' });
    const eventsTab = screen.getByRole('tab', { name: 'Events' });
    expect(overviewTab).toHaveAttribute('aria-selected', 'true');
    expect(eventsTab).toHaveAttribute('aria-selected', 'false');

    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', overviewTab.id);
    expect(overviewTab).toHaveAttribute('aria-controls', panel.id);
    expect(eventsTab).toHaveAttribute('aria-controls', panel.id);

    // The design-system styles and panel markup live inside the open shadow root.
    const host = container.querySelector<HTMLElement>('[data-testid="admin-console-host"]');
    expect(host?.shadowRoot?.querySelector('style[data-admin-console-styles]')).not.toBeNull();
    expect(document.querySelector('[data-testid="overview-mock"]')).toBeNull();
    expect(shadow.getByTestId('overview-mock')).toHaveTextContent('Overview panel');
    expect(shadow.queryByTestId('events-mock')).not.toBeInTheDocument();
    expect(loadedPanels).toContain('Overview');
    expect(loadedPanels).not.toContain('Events');

    await user.click(eventsTab);
    expect(overviewTab).toHaveAttribute('aria-selected', 'false');
    expect(eventsTab).toHaveAttribute('aria-selected', 'true');
    expect(panel).toHaveAttribute('aria-labelledby', eventsTab.id);
    expect(await shadow.findByTestId('events-mock')).toHaveTextContent('Events panel');
    expect(shadow.queryByTestId('overview-mock')).not.toBeInTheDocument();
    expect(loadedPanels).toContain('Events');

    await user.click(screen.getByRole('tab', { name: 'Gallery' }));
    expect(screen.getByRole('tab', { name: 'Gallery' })).toHaveAttribute('aria-selected', 'true');
    expect(await shadow.findByTestId('gallery-mock')).toHaveTextContent('Gallery panel');
  });

  it('moves across tabs with Left/Right/Home/End and updates the shared status bar', async () => {
    session.user = { id: 'ob1', name: 'Office Bearer', email: 'ob@example.test', role: 'ob' };
    const { container } = renderAdmin();
    const { user, shadow } = await unlockAndWaitForOverview(container);

    const overviewTab = screen.getByRole('tab', { name: 'Overview' });
    overviewTab.focus();
    await user.keyboard('{ArrowRight}');
    const eventsTab = screen.getByRole('tab', { name: 'Events' });
    expect(eventsTab).toHaveAttribute('aria-selected', 'true');
    expect(eventsTab).toHaveFocus();
    await shadow.findByTestId('events-mock');

    await user.keyboard('{End}');
    const accountsTab = screen.getByRole('tab', { name: 'Accounts' });
    expect(accountsTab).toHaveAttribute('aria-selected', 'true');
    expect(accountsTab).toHaveFocus();
    await shadow.findByTestId('accounts-mock');

    await user.keyboard('{Home}');
    expect(overviewTab).toHaveAttribute('aria-selected', 'true');
    expect(overviewTab).toHaveFocus();

    await user.keyboard('{ArrowLeft}');
    expect(accountsTab).toHaveAttribute('aria-selected', 'true');
    expect(accountsTab).toHaveFocus();

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');

    await user.click(screen.getByRole('tab', { name: 'Events' }));
    await shadow.findByTestId('events-mock');
    await user.click(shadow.getByRole('button', { name: 'Notify Events' }));
    expect(status).toHaveTextContent('Events saved.');

    await user.click(shadow.getByRole('button', { name: 'Toggle Events busy' }));
    expect(status).toHaveTextContent('Working…');
    expect(shadow.getByTestId('events-busy')).toHaveTextContent('busy');

    await user.click(shadow.getByRole('button', { name: 'Toggle Events busy' }));
    expect(status).toHaveTextContent('Events saved.');
    expect(shadow.getByTestId('events-busy')).toHaveTextContent('idle');
  });

  it('shows the 98 Loading… state while a lazy panel chunk is pending', async () => {
    session.user = { id: 'ob1', name: 'Office Bearer', email: 'ob@example.test', role: 'ob' };
    const { container } = renderAdmin();
    const { user } = await unlockAndWaitForOverview(container);
    const shadow = shadowWithin(container);

    await user.click(screen.getByRole('tab', { name: 'Projects' }));
    expect(await shadow.findByText('Loading…')).toBeInTheDocument();
    expect(shadow.queryByTestId('projects-mock')).not.toBeInTheDocument();

    await act(async () => {
      projectsGate.release();
    });
    expect(await shadow.findByTestId('projects-mock')).toHaveTextContent('Projects panel');
  });
});

function pageTitle() {
  return screen.queryByTitle('NSDC Control Panel');
}
