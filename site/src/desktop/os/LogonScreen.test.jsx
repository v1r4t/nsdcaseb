import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import LogonScreen from './LogonScreen';

const { login, register } = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
}));

vi.mock('../../lib/auth', () => ({
  useAuth: () => ({ login, register }),
}));

describe('LogonScreen', () => {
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
});
