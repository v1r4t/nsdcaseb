import { useEffect } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WindowManagerProvider, useWindows } from '../os/WindowManager';
import WindowLayer from '../os/WindowLayer';
import { useWindowActions } from '../os/useWindowActions';
import RecruitApp from './RecruitApp';

const { loadSiteState, submitApplication, lookupStatus } = vi.hoisted(() => ({
  loadSiteState: vi.fn(),
  submitApplication: vi.fn(),
  lookupStatus: vi.fn(),
}));

vi.mock('../../lib/site', () => ({ loadSiteState }));

vi.mock('../../lib/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/recruitment')>();
  return { ...actual, submitApplication, lookupStatus };
});

const DRAFT_KEY = 'nsdc.recruitDraft.v1';

const VALID_FORM = {
  name: 'Ada Lovelace',
  email: 'ada@bl.students.amrita.edu',
  reg_number: 'BL.EN.U4CSE21001',
  phone: '9876543210',
  year: '2',
  branch: 'CSE',
  why_join: 'I want to build useful tools with the chapter and learn from workshops.',
  contribute: 'I can help run frontend sessions and keep event pages up to date.',
  time_commitment: 'Two evenings a month',
  remarks: '',
};

function AboutWindow() {
  return <p>About window body</p>;
}

const testApps = {
  recruit: {
    title: 'Join NSDC',
    icon: 'mail',
    route: '/recruit',
    width: 500,
    height: 500,
    Component: RecruitApp,
  },
  about: {
    title: 'About',
    icon: 'notepad',
    route: '/about',
    width: 400,
    height: 300,
    Component: AboutWindow,
  },
};

const RECRUIT_KEYS = ['recruit'];
const TWO_WINDOW_KEYS = ['about', 'recruit'];

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}</p>;
}

function OpenWindows({ keys }: { keys: readonly string[] }) {
  const { openApp } = useWindows();
  useEffect(() => {
    keys.forEach((key) => openApp(key));
  }, [keys, openApp]);
  return <WindowLayer />;
}

function CloseProbe() {
  const { windows } = useWindows();
  const { closeAndSync } = useWindowActions();
  const recruit = windows.find((win) => win.appKey === 'recruit');
  return (
    <button type="button" onClick={() => recruit && closeAndSync(recruit.id)}>
      Guard probe close
    </button>
  );
}

function LaunchRecruitButton() {
  const { openApp } = useWindows();
  return (
    <button type="button" onClick={() => openApp('recruit')}>
      Launch recruit
    </button>
  );
}

function renderRecruitWindow(keys: readonly string[] = RECRUIT_KEYS) {
  return render(
    <MemoryRouter initialEntries={['/recruit']}>
      <WindowManagerProvider apps={testApps}>
        <OpenWindows keys={keys} />
        <LocationProbe />
      </WindowManagerProvider>
    </MemoryRouter>,
  );
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Full name'), VALID_FORM.name);
  await user.type(screen.getByLabelText('College email'), VALID_FORM.email);
  await user.type(screen.getByLabelText('Register number'), VALID_FORM.reg_number);
  await user.type(screen.getByLabelText('Phone'), VALID_FORM.phone);
  await user.type(screen.getByLabelText('Branch'), VALID_FORM.branch);
  await user.selectOptions(screen.getByLabelText('Year of study'), VALID_FORM.year);
  await user.type(screen.getByLabelText('Why do you want to join?'), VALID_FORM.why_join);
  await user.type(screen.getByLabelText('What can you contribute?'), VALID_FORM.contribute);
  await user.type(
    screen.getByLabelText('How much time can you commit?'),
    VALID_FORM.time_commitment,
  );
}

function fillValidFormSync() {
  const change = (label: string, value: string) => {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  };
  change('Full name', VALID_FORM.name);
  change('College email', VALID_FORM.email);
  change('Register number', VALID_FORM.reg_number);
  change('Phone', VALID_FORM.phone);
  change('Branch', VALID_FORM.branch);
  change('Year of study', VALID_FORM.year);
  change('Why do you want to join?', VALID_FORM.why_join);
  change('What can you contribute?', VALID_FORM.contribute);
  change('How much time can you commit?', VALID_FORM.time_commitment);
}

beforeEach(() => {
  window.localStorage.clear();
  loadSiteState.mockReset();
  loadSiteState.mockResolvedValue({ announcement: null, recruitment_open: true });
  submitApplication.mockReset();
  lookupStatus.mockReset();
});

describe('RecruitApp draft autosave', () => {
  it('persists typed values and the active tab to localStorage', async () => {
    const user = userEvent.setup();
    render(<RecruitApp />);

    await user.type(screen.getByLabelText('Full name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('College email'), 'ada@bl.students.amrita.edu');
    await user.click(screen.getByRole('tab', { name: 'Check status' }));

    await waitFor(() => {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      expect(raw).not.toBeNull();
      const draft = JSON.parse(raw as string);
      expect(draft.form.name).toBe('Ada Lovelace');
      expect(draft.form.email).toBe('ada@bl.students.amrita.edu');
      expect(draft.tab).toBe('status');
    });
  });

  it('flushes the pending draft on pagehide before the debounce timer', () => {
    render(<RecruitApp />);

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Ada Lovelace' } });
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    const raw = window.localStorage.getItem(DRAFT_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string).form.name).toBe('Ada Lovelace');
  });

  it('restores a saved draft on remount with a notice and Discard action', async () => {
    window.localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ form: { ...VALID_FORM, name: 'Grace Hopper' }, tab: 'status' }),
    );
    const user = userEvent.setup();
    render(<RecruitApp />);

    expect(screen.getByText('Continue your draft?')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Check status' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await user.click(screen.getByRole('tab', { name: 'Apply' }));
    expect(screen.getByLabelText('Full name')).toHaveValue('Grace Hopper');

    await user.click(screen.getByRole('button', { name: 'Discard' }));

    expect(screen.queryByText('Continue your draft?')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveValue('');
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('hides the restored draft notice after the first edit', () => {
    window.localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ form: { ...VALID_FORM, name: 'Grace Hopper' }, tab: 'apply' }),
    );
    render(<RecruitApp />);

    expect(screen.getByText('Continue your draft?')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Grace B.' } });

    expect(screen.queryByText('Continue your draft?')).not.toBeInTheDocument();
  });

  it('clears the draft after a successful submit', async () => {
    submitApplication.mockResolvedValue({ id: 'app-1', status: 'pending' });
    const user = userEvent.setup();
    render(<RecruitApp />);

    await fillValidForm(user);
    await waitFor(() => {
      expect(window.localStorage.getItem(DRAFT_KEY)).not.toBeNull();
    });

    await user.click(screen.getByRole('button', { name: 'Send application' }));

    expect(await screen.findByText('Under review')).toBeInTheDocument();
    await waitFor(() => {
      expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
    });
  });

  it('keeps the draft null when submitting before the debounce persists it', async () => {
    let resolveSubmit: (value: { id: string; status: 'pending' }) => void = () => {};
    submitApplication.mockReturnValue(
      new Promise((resolve) => {
        resolveSubmit = resolve;
      }),
    );
    render(<RecruitApp />);

    fillValidFormSync();
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send application' }));
    expect(submitApplication).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSubmit({ id: 'app-1', status: 'pending' });
    });
    expect(await screen.findByText('Under review')).toBeInTheDocument();
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();

    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 300));
    });
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
  });
});

describe('RecruitApp close guard', () => {
  it('closes a clean window immediately without asking', async () => {
    const user = userEvent.setup();
    renderRecruitWindow();

    expect(await screen.findByLabelText('Full name')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close Join NSDC' }));

    expect(screen.queryByText('Discard your draft?')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/');
  });

  it('asks before closing a dirty form and keeps the route until Discard', async () => {
    const user = userEvent.setup();
    renderRecruitWindow();

    await user.type(await screen.findByLabelText('Full name'), 'Ada Lovelace');
    await waitFor(() => {
      expect(window.localStorage.getItem(DRAFT_KEY)).not.toBeNull();
    });

    await user.click(screen.getByRole('button', { name: 'Close Join NSDC' }));
    expect(screen.getByText('Discard your draft?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep editing' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Discard' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/recruit');

    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByText('Discard your draft?')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveValue('Ada Lovelace');
    expect(screen.getByTestId('location')).toHaveTextContent('/recruit');

    await user.click(screen.getByRole('button', { name: 'Close Join NSDC' }));
    expect(screen.getByText('Discard your draft?')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/recruit');
    await user.click(screen.getByRole('button', { name: 'Discard' }));

    await waitFor(() => {
      expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
    expect(screen.getByTestId('location')).toHaveTextContent('/');
  });

  it('defers closeAndSync navigation until Discard confirms', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/recruit']}>
        <WindowManagerProvider apps={testApps}>
          <OpenWindows keys={RECRUIT_KEYS} />
          <CloseProbe />
          <LocationProbe />
        </WindowManagerProvider>
      </MemoryRouter>,
    );

    await user.type(await screen.findByLabelText('Full name'), 'Ada Lovelace');

    await user.click(screen.getByRole('button', { name: 'Guard probe close' }));
    expect(screen.getByText('Discard your draft?')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/recruit');

    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByText('Discard your draft?')).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/recruit');

    await user.click(screen.getByRole('button', { name: 'Guard probe close' }));
    expect(screen.getByText('Discard your draft?')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/recruit');

    await user.click(screen.getByRole('button', { name: 'Discard' }));
    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/');
    });
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument();
  });

  it('selects the next open window route when a guarded window closes', async () => {
    const user = userEvent.setup();
    renderRecruitWindow(TWO_WINDOW_KEYS);

    await user.type(await screen.findByLabelText('Full name'), 'Ada Lovelace');
    await user.click(screen.getByRole('button', { name: 'Close Join NSDC' }));
    expect(screen.getByText('Discard your draft?')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/recruit');

    await user.click(screen.getByRole('button', { name: 'Discard' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/about');
    });
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close About' })).toBeInTheDocument();
  });

  it('cancels a guarded close with Escape', async () => {
    const user = userEvent.setup();
    renderRecruitWindow();

    await user.type(await screen.findByLabelText('Full name'), 'Ada Lovelace');
    await user.click(screen.getByRole('button', { name: 'Close Join NSDC' }));
    expect(screen.getByText('Discard your draft?')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByText('Discard your draft?')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveValue('Ada Lovelace');
    expect(screen.getByTestId('location')).toHaveTextContent('/recruit');
  });

  it('routes Alt+F4 through the same guarded close', async () => {
    const user = userEvent.setup();
    renderRecruitWindow();

    await user.type(await screen.findByLabelText('Full name'), 'Ada Lovelace');
    fireEvent.keyDown(document, { key: 'F4', altKey: true });

    expect(screen.getByText('Discard your draft?')).toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveValue('Ada Lovelace');
    expect(screen.getByTestId('location')).toHaveTextContent('/recruit');
  });

  it('closes immediately after a successful submit', async () => {
    submitApplication.mockResolvedValue({ id: 'app-1', status: 'pending' });
    const user = userEvent.setup();
    renderRecruitWindow();

    await screen.findByLabelText('Full name');
    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Send application' }));
    expect(await screen.findByText('Under review')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close Join NSDC' }));

    expect(screen.queryByText('Discard your draft?')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Close Join NSDC' }),
    ).not.toBeInTheDocument();
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
    expect(screen.getByTestId('location')).toHaveTextContent('/');
  });

  it('ignores a stale submit success after the window was discarded and reopened', async () => {
    let resolveSubmit: (value: { id: string; status: 'pending' }) => void = () => {};
    submitApplication.mockReturnValue(
      new Promise((resolve) => {
        resolveSubmit = resolve;
      }),
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/recruit']}>
        <WindowManagerProvider apps={testApps}>
          <WindowLayer />
          <LaunchRecruitButton />
          <LocationProbe />
        </WindowManagerProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Launch recruit' }));
    await screen.findByLabelText('Full name');
    fillValidFormSync();
    fireEvent.click(screen.getByRole('button', { name: 'Send application' }));
    expect(submitApplication).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Close Join NSDC' }));
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    await waitFor(() => {
      expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Launch recruit' }));
    await screen.findByLabelText('Full name');
    await user.type(screen.getByLabelText('Full name'), 'New Person');
    await waitFor(() => {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      expect(raw).not.toBeNull();
      expect(JSON.parse(raw as string).form.name).toBe('New Person');
    });

    await act(async () => {
      resolveSubmit({ id: 'app-1', status: 'pending' });
    });

    const raw = window.localStorage.getItem(DRAFT_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string).form.name).toBe('New Person');
    expect(screen.getByLabelText('Full name')).toHaveValue('New Person');
    expect(screen.queryByText('Under review')).not.toBeInTheDocument();
  });
});
