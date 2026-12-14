import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api';
import LogonScreen from './LogonScreen';

const { login, register, resendVerification } = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  resendVerification: vi.fn(),
}));

vi.mock('../../lib/auth', () => ({
  useAuth: () => ({ login, register }),
}));

vi.mock('../../lib/api', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, resendVerification };
});

describe('LogonScreen', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('continues as guest without an account', async () => {
    const onGuest = vi.fn();
    const user = userEvent.setup();
    render(<LogonScreen onDone={() => {}} onGuest={onGuest} />);

    await user.click(screen.getByRole('button', { name: 'Continue as guest' }));
    expect(onGuest).toHaveBeenCalled();
  });

  it('requires credentials before signing in', async () => {
    const user = userEvent.setup();
    render(<LogonScreen onDone={() => {}} onGuest={() => {}} />);

    await user.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByText('Enter your email.')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('opens the create-account form', async () => {
    const user = userEvent.setup();
    render(<LogonScreen onDone={() => {}} onGuest={() => {}} />);

    await user.click(screen.getByRole('button', { name: 'Create an account' }));
    expect(screen.getByLabelText('Full name')).toBeInTheDocument();
    expect(screen.getByLabelText('Mobile')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument();
  });

  it('offers to resend the verification email after an unverified login', async () => {
    login.mockRejectedValueOnce(new ApiError(403, 'email_unverified'));
    resendVerification.mockResolvedValueOnce({ ok: true });
    const user = userEvent.setup();
    render(<LogonScreen onDone={() => {}} onGuest={() => {}} />);

    await user.type(screen.getByLabelText('College email'), 'member@bl.students.amrita.edu');
    await user.type(screen.getByLabelText('Password'), 'correcthorse1');
    await user.click(screen.getByRole('button', { name: 'OK' }));

    expect(await screen.findByText(/Verify your email first/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Resend verification email' }));

    expect(resendVerification).toHaveBeenCalledWith('member@bl.students.amrita.edu');
    expect(await screen.findByText(/sent a new link/)).toBeInTheDocument();
  });
});
