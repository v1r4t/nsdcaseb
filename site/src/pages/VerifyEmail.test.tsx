import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import VerifyEmail from './VerifyEmail';

const { verifyEmail } = vi.hoisted(() => ({ verifyEmail: vi.fn() }));

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return { ...actual, verifyEmail };
});

function renderPage(token = 'tok-1') {
  return render(
    <MemoryRouter initialEntries={[`/verify-email?token=${token}`]}>
      <Routes>
        <Route path="/verify-email" element={<VerifyEmail />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('VerifyEmail', () => {
  beforeEach(() => verifyEmail.mockReset());

  it('shows a bare confirmation with no way into the site after verifying', async () => {
    verifyEmail.mockResolvedValue({ ok: true });
    renderPage();

    expect(await screen.findByText(/profile verified/i)).toBeInTheDocument();
    expect(screen.getByText(/you may close this window/i)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
