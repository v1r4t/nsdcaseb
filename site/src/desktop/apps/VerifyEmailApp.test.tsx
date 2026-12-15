import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import VerifyEmailApp from './VerifyEmailApp';

const { verifyEmail } = vi.hoisted(() => ({ verifyEmail: vi.fn() }));

vi.mock('../../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api')>();
  return { ...actual, verifyEmail };
});

vi.mock('../os/useWindowActions', () => ({
  useWindowActions: () => ({
    focusAndSync: vi.fn(),
    closeAndSync: vi.fn(),
    minimizeAndSync: vi.fn(),
  }),
}));

function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/verify-email?token=tok-1']}>
      <Routes>
        <Route path="/verify-email" element={<VerifyEmailApp windowId="w1" />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('VerifyEmailApp', () => {
  beforeEach(() => verifyEmail.mockReset());

  it('shows a bare confirmation with no way into the site after verifying', async () => {
    verifyEmail.mockResolvedValue({ ok: true });
    renderApp();

    expect(await screen.findByText(/profile verified/i)).toBeInTheDocument();
    expect(screen.getByText(/you may close this window/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sign in/i })).not.toBeInTheDocument();
  });
});
