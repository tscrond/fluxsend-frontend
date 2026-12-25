// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api';
import SharePage from '@/pages/SharePage';

const mocks = vi.hoisted(() => ({
  auth: { isAuthenticated: true, isLoading: false },
  getShareInfo: vi.fn(),
  getSharedDownloadUrl: vi.fn(),
  resolvePublicShare: vi.fn(),
  getPublicWorkspaceShareInfo: vi.fn(),
  getTargetedWorkspaceShareInfo: vi.fn(),
  resolvePublicWorkspaceShare: vi.fn(),
  resolveTargetedWorkspaceShare: vi.fn(),
  getPublicWorkspaceShareDownloadUrl: vi.fn(),
  getTargetedWorkspaceShareDownloadUrl: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return { ...actual, ...mocks };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('@/hooks/useThemeMode', () => ({
  useThemeMode: () => ({ mode: 'light' }),
}));

function renderSharePage(variant: 'personal' | 'workspace' = 'personal') {
  const path = variant === 'workspace' ? '/workspace-share/:token' : '/share/:token';
  const url = variant === 'workspace' ? '/workspace-share/token-1' : '/share/token-1';
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path={path}
          element={<SharePage workspaceShare={variant === 'workspace'} />}
        />
        <Route path="/login" element={<div>Login destination</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mocks.auth.isAuthenticated = true;
  mocks.auth.isLoading = false;
  mocks.getPublicWorkspaceShareDownloadUrl.mockReturnValue('/workspace-d/token-1?mode=download');
  mocks.getTargetedWorkspaceShareDownloadUrl.mockReturnValue('/workspace-d/private/token-1?mode=download');
  vi.spyOn(window, 'open').mockImplementation(() => null);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('SharePage compatibility', () => {
  it('keeps password-protected personal sharing on the existing resolve flow', async () => {
    const user = userEvent.setup();
    mocks.getShareInfo.mockResolvedValue({
      file_name: 'personal.pdf',
      expires_at: '2026-12-26T10:00:00Z',
      password_protected: true,
    });
    mocks.resolvePublicShare.mockResolvedValue({
      url: 'https://download.example/personal.pdf',
      file_name: 'personal.pdf',
    });
    renderSharePage();

    await user.type(await screen.findByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'View in browser' }));

    expect(mocks.resolvePublicShare).toHaveBeenCalledWith('token-1', 'inline', 'secret');
    expect(window.open).toHaveBeenCalledWith(
      'https://download.example/personal.pdf',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('resolves an authenticated targeted workspace share and explains a pinned version', async () => {
    const user = userEvent.setup();
    mocks.getPublicWorkspaceShareInfo.mockRejectedValue(new ApiError(404, '{}', 'not found'));
    mocks.getTargetedWorkspaceShareInfo.mockResolvedValue({
      file_name: 'plan.pdf',
      expires_at: '2026-12-26T10:00:00Z',
      password_protected: false,
      target: 'pinned',
      pinned_version_number: 2,
    });
    mocks.resolveTargetedWorkspaceShare.mockResolvedValue({
      url: 'https://download.example/plan.pdf',
      file_name: 'plan.pdf',
    });
    renderSharePage('workspace');

    expect(await screen.findByText(/Pinned to version 2.*future uploads will not change/i)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'View in browser' }));

    expect(mocks.resolveTargetedWorkspaceShare).toHaveBeenCalledWith('token-1', 'inline', '');
    expect(mocks.resolvePublicWorkspaceShare).not.toHaveBeenCalled();
  });

  it('asks a signed-out recipient to sign in before probing a targeted share', async () => {
    mocks.auth.isAuthenticated = false;
    mocks.getPublicWorkspaceShareInfo.mockRejectedValue(new ApiError(404, '{}', 'not found'));
    renderSharePage('workspace');

    expect(await screen.findByText('Sign in required')).toBeTruthy();
    await waitFor(() => expect(mocks.getTargetedWorkspaceShareInfo).not.toHaveBeenCalled());
    expect(screen.getByRole('link', { name: 'Sign in to continue' }).getAttribute('href')).toBe('/login');
  });
});
