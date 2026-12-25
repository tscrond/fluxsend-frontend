// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  deleteAccount: vi.fn(),
  logout: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return {
    ...actual,
    deleteAccount: mocks.deleteAccount,
  };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      email: 'ada@example.com',
      name: 'Ada Lovelace',
      given_name: 'Ada',
      plan_name: 'Free',
      provider: 'google',
    },
    logout: mocks.logout,
    identities: [],
    hasPasswordIdentity: false,
  }),
}));

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

import SettingsPage from '@/pages/SettingsPage';

async function hold(button: HTMLElement) {
  fireEvent.pointerDown(button, { button: 0, pointerId: 1, pointerType: 'mouse' });
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 1250));
  });
  fireEvent.pointerUp(button, { button: 0, pointerId: 1, pointerType: 'mouse' });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('account deletion hold confirmation', () => {
  it('requires DELETE and a completed hold before deleting the account', async () => {
    const user = userEvent.setup();
    mocks.deleteAccount.mockResolvedValue(undefined);
    mocks.logout.mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = screen.getByRole('button', { name: 'Hold to delete account' }) as HTMLButtonElement;

    expect(confirm.disabled).toBe(true);
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    expect(confirm.disabled).toBe(false);

    fireEvent.click(confirm);
    expect(mocks.deleteAccount).not.toHaveBeenCalled();

    expect(confirm.className).toContain('hold-confirm-button');
    expect(dialog.textContent).toContain('press and hold');
    await hold(confirm);

    await waitFor(() => expect(mocks.deleteAccount).toHaveBeenCalledWith(true));
    await waitFor(() => expect(mocks.logout).toHaveBeenCalledOnce());
  });
});
