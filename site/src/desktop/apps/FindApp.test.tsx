import { useEffect, useRef } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchItem } from '../../lib/search';
import RouteBridge from '../os/RouteBridge';
import { WindowManagerProvider, useWindows } from '../os/WindowManager';
import type { WindowApp } from '../os/WindowManager';
import { apps as realApps } from '../os/apps';
import FindApp, { FIND_FOCUS_EVENT } from './FindApp';

const { buildStaticIndex, ensureRemoteIndex } = vi.hoisted(() => ({
  buildStaticIndex: vi.fn(),
  ensureRemoteIndex: vi.fn(),
}));

vi.mock('../../lib/search', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/search')>();
  return { ...actual, buildStaticIndex, ensureRemoteIndex };
});

const staticPages: SearchItem[] = [
  {
    id: 'page-projects',
    domain: 'pages',
    kind: 'PAGE',
    label: 'Projects',
    sublabel: 'PAGE · /PROJECTS',
    href: '/projects',
    keywords: ['portfolio', 'student work'],
  },
  {
    id: 'page-about',
    domain: 'pages',
    kind: 'PAGE',
    label: 'About NSDC',
    sublabel: 'PAGE · /',
    href: '/',
    keywords: ['home', 'club', 'mission'],
  },
];

const archivePage: SearchItem = {
  id: 'page-archive',
  domain: 'pages',
  kind: 'PAGE',
  label: 'Archive',
  sublabel: 'PAGE · /ARCHIVE',
  href: '/archive',
  keywords: ['photos', 'gallery'],
};

const remoteItems: SearchItem[] = [
  {
    id: 'event-club',
    domain: 'events',
    kind: 'EVENT',
    label: 'Club Fair',
    sublabel: '17 October 2026 · OPEN',
    href: '/registrations/evt-1',
    keywords: ['club'],
  },
  {
    id: 'project-club',
    domain: 'projects',
    kind: 'PROJECT',
    label: 'Club Portal',
    sublabel: 'ACTIVE BUILD · REACT',
    href: '/projects/proj-1',
    keywords: ['club', 'react'],
  },
  {
    id: 'person-club',
    domain: 'people',
    kind: 'PERSON',
    label: 'Club Lead',
    sublabel: 'President · Class of 2027',
    href: '/#people',
    keywords: ['club'],
  },
  {
    id: 'media-club',
    domain: 'media',
    kind: 'ALBUM',
    label: 'Club Photos',
    sublabel: '3 ITEMS',
    href: '/archive',
    keywords: ['club'],
  },
];

const testApps: Record<string, WindowApp> = {
  find: {
    title: 'Find: All Files',
    icon: 'search',
    route: null,
    Component: FindApp as WindowApp['Component'],
  },
  other: {
    title: 'Other',
    icon: 'folder',
    route: null,
    Component: () => null,
  },
};

function LocationProbe() {
  const location = useLocation();
  return (
    <>
      <span data-testid="location">{location.pathname}</span>
      <span data-testid="location-key">{location.key}</span>
    </>
  );
}

function FindHarness() {
  const { openApp, windows } = useWindows();
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    openApp('find');
  }, [openApp]);

  return (
    <>
      {windows.map((win) => {
        const app = testApps[win.appKey];
        if (!app) return null;
        const Component = app.Component;
        return <Component key={win.id} windowId={win.id} />;
      })}
      <button type="button">Outside focus</button>
      <LocationProbe />
    </>
  );
}

function renderFind(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <WindowManagerProvider apps={testApps}>
        <FindHarness />
      </WindowManagerProvider>
    </MemoryRouter>,
  );
}

/** Mirrors Window's own focus effect, which targets the window section. */
function WindowFocusStealer({
  activeId,
  findId,
}: {
  activeId: string | null;
  findId: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (findId && activeId === findId) ref.current?.focus();
  }, [activeId, findId]);
  return <div ref={ref} tabIndex={-1} data-testid="window-section" />;
}

function MultiWindowHarness() {
  const { openApp, windows, activeId } = useWindows();
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    openApp('find');
  }, [openApp]);

  const findWin = windows.find((win) => win.appKey === 'find');
  return (
    <>
      {findWin ? <FindApp key={findWin.id} windowId={findWin.id} /> : null}
      <WindowFocusStealer activeId={activeId} findId={findWin?.id ?? null} />
      <button type="button" onClick={() => openApp('other')}>
        Show other
      </button>
      <button type="button" onClick={() => openApp('find')}>
        Restore find
      </button>
      <LocationProbe />
    </>
  );
}

function renderMultiWindow() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <WindowManagerProvider apps={testApps}>
        <MultiWindowHarness />
      </WindowManagerProvider>
    </MemoryRouter>,
  );
}

function RouteBridgeHarness() {
  const { openApp, windows } = useWindows();
  const opened = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    openApp('find');
  }, [openApp]);

  return (
    <>
      <RouteBridge />
      {windows.map((win) => {
        if (win.appKey === 'find') {
          return <FindApp key={win.id} windowId={win.id} />;
        }
        return <div key={win.id} data-testid={`app-window-${win.appKey}`} />;
      })}
      <button type="button" onClick={() => navigate(-1)}>
        History back
      </button>
      <LocationProbe />
    </>
  );
}

function renderWithRouteBridge() {
  return render(
    <MemoryRouter initialEntries={['/projects/proj-1']}>
      <WindowManagerProvider apps={realApps}>
        <RouteBridgeHarness />
      </WindowManagerProvider>
    </MemoryRouter>,
  );
}

async function findSearch() {
  const input = await screen.findByRole('combobox', { name: 'Search all files' });
  await waitFor(() => expect(input).toHaveFocus());
  return input;
}

beforeEach(() => {
  buildStaticIndex.mockReset();
  ensureRemoteIndex.mockReset();
  buildStaticIndex.mockReturnValue(staticPages);
  ensureRemoteIndex.mockResolvedValue(remoteItems);
});

describe('FindApp', () => {
  it('autofocuses the search input, follows combobox ARIA, and shows grouped results', async () => {
    const user = userEvent.setup();
    renderFind();
    const input = await findSearch();

    await user.type(input, 'club');
    await screen.findByRole('option', { name: /Club Portal/ });

    const listbox = screen.getByRole('listbox', { name: 'Search results' });
    expect(input).toHaveAttribute('role', 'combobox');
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls', listbox.id);
    expect(input).toHaveAttribute('aria-autocomplete', 'list');
    expect(input).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: /About NSDC/ }).id);

    for (const heading of ['PAGES', 'EVENTS', 'PROJECTS', 'PEOPLE', 'ARCHIVE']) {
      expect(within(listbox).getByText(heading)).toBeInTheDocument();
    }

    expect(
      within(listbox).getByRole('option', { name: /PAGE: About NSDC/ }),
    ).toBeInTheDocument();
    expect(
      within(listbox).getByRole('option', { name: /EVENT: Club Fair/ }),
    ).toBeInTheDocument();
    expect(
      within(listbox).getByRole('option', { name: /PROJECT: Club Portal/ }),
    ).toBeInTheDocument();
    expect(
      within(listbox).getByRole('option', { name: /PERSON: Club Lead/ }),
    ).toBeInTheDocument();
    const album = within(listbox).getByRole('option', { name: /ALBUM: Club Photos/ });
    expect(album).toBeInTheDocument();
    expect(within(album).getByText('ALBUM')).toBeInTheDocument();
  });

  it('moves selection with ArrowDown and opens the selected result with Enter, closing Find', async () => {
    const user = userEvent.setup();
    renderFind();
    const input = await findSearch();

    await user.type(input, 'club');
    await screen.findByRole('option', { name: /Club Fair/ });

    // First result is the matching page; ArrowDown moves to Events.
    expect(screen.getByRole('option', { name: /About NSDC/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('option', { name: /Club Fair/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await user.keyboard('{Enter}');

    expect(screen.getByTestId('location')).toHaveTextContent('/registrations/evt-1');
    expect(screen.queryByRole('combobox', { name: 'Search all files' })).not.toBeInTheDocument();
  });

  it('closes without pushing a duplicate history entry when the result matches the current location', async () => {
    const user = userEvent.setup();
    renderFind();
    const input = await findSearch();
    const initialKey = screen.getByTestId('location-key').textContent;

    await user.type(input, 'club');
    await screen.findByRole('option', { name: /About NSDC/ });
    expect(screen.getByRole('option', { name: /About NSDC/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await user.keyboard('{Enter}');

    expect(screen.getByTestId('location')).toHaveTextContent('/');
    expect(screen.getByTestId('location-key')).toHaveTextContent(initialKey ?? '');
    expect(screen.queryByRole('combobox', { name: 'Search all files' })).not.toBeInTheDocument();
  });

  it('shows an empty state and collapses combobox ARIA when nothing matches', async () => {
    const user = userEvent.setup();
    renderFind();
    const input = await findSearch();

    await user.type(input, 'zzzz-no-match');

    expect(screen.getByText('No results for "zzzz-no-match".')).toBeInTheDocument();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).not.toHaveAttribute('aria-controls');
    expect(input).not.toHaveAttribute('aria-activedescendant');
    expect(screen.getByRole('status')).toHaveTextContent(/No results for zzzz-no-match/);
  });

  it('keeps static results usable while remote loading is pending and after total failure rejects', async () => {
    let rejectRemote: (reason?: unknown) => void = () => {};
    ensureRemoteIndex.mockReturnValue(
      new Promise<SearchItem[]>((_resolve, reject) => {
        rejectRemote = reject;
      }),
    );

    const user = userEvent.setup();
    renderFind();
    const input = await findSearch();

    await user.type(input, 'projects');
    expect(screen.getByText(/Indexing events, projects, people and archive/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      /Loading events, projects, people and archive.*1 result found/,
    );
    expect(screen.getByRole('option', { name: /PAGE: Projects/ })).toBeInTheDocument();

    await act(async () => {
      rejectRemote(new Error('Search index unavailable'));
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be loaded/);
    expect(screen.getByRole('option', { name: /PAGE: Projects/ })).toBeInTheDocument();
    expect(
      screen.queryByText(/Indexing events, projects, people and archive/),
    ).not.toBeInTheDocument();
  });

  it('clears the query on Escape first, then closes the Find window on a second Escape', async () => {
    const user = userEvent.setup();
    renderFind();
    const input = await findSearch();

    await user.type(input, 'club');
    await screen.findByRole('option', { name: /Club Fair/ });
    expect(input).toHaveValue('club');

    // Escape is handled at document level while Find is active, even when
    // focus sits outside the app root.
    await user.click(screen.getByRole('button', { name: 'Outside focus' }));
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    expect(screen.getByRole('combobox', { name: 'Search all files' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Outside focus' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('combobox', { name: 'Search all files' })).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/');
  });

  it('focuses the input when Start reactivates an already-active Find window', async () => {
    const user = userEvent.setup();
    renderFind();
    const input = await findSearch();

    await user.click(screen.getByRole('button', { name: 'Outside focus' }));
    expect(screen.getByRole('button', { name: 'Outside focus' })).toHaveFocus();

    act(() => {
      window.dispatchEvent(new Event(FIND_FOCUS_EVENT));
    });

    expect(input).toHaveFocus();
  });

  it('refocuses the input when Find becomes active again after another window', async () => {
    const user = userEvent.setup();
    renderMultiWindow();
    const input = await findSearch();

    await user.click(screen.getByRole('button', { name: 'Show other' }));
    await waitFor(() => expect(input).not.toHaveFocus());

    await user.click(screen.getByRole('button', { name: 'Restore find' }));
    await waitFor(() => expect(input).toHaveFocus());
  });

  it('ignores document Escape while Find is inactive and clears/restores focus when active again', async () => {
    const user = userEvent.setup();
    renderMultiWindow();
    const input = await findSearch();

    await user.type(input, 'club');
    await screen.findByRole('option', { name: /Club Fair/ });
    await user.click(screen.getByRole('button', { name: 'Show other' }));

    await user.keyboard('{Escape}');
    expect(input).toHaveValue('club');
    expect(screen.getByRole('combobox', { name: 'Search all files' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restore find' }));
    await waitFor(() => expect(input).toHaveFocus());
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('');
  });

  it('closes Find before navigating so RouteBridge opens the result without a "/" detour', async () => {
    buildStaticIndex.mockReturnValue([...staticPages, archivePage]);
    const user = userEvent.setup();
    renderWithRouteBridge();
    const input = await findSearch();

    await user.type(input, 'archive');
    const option = await screen.findByRole('option', { name: /PAGE: Archive/ });
    expect(option).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Enter}');

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/archive'));
    expect(screen.getByTestId('app-window-archive')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Search all files' })).not.toBeInTheDocument();

    // If closing Find had pushed '/', History back would land on '/' instead
    // of returning directly to the previous route.
    await user.click(screen.getByRole('button', { name: 'History back' }));
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/projects/proj-1'),
    );
  });
});
