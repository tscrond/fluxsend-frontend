// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceShare } from '@/api';
import WorkspaceSharesPanel from '@/components/WorkspaceSharesPanel';
import { ToastProvider } from '@/hooks/ToastProvider';

const apiMocks = vi.hoisted(() => ({
  listWorkspaceShares: vi.fn(),
  revokeWorkspaceShare: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return { ...actual, ...apiMocks };
});

function share(overrides: Partial<WorkspaceShare> = {}): WorkspaceShare {
  return {
    id: 'share-1',
    workspace_id: 'workspace-1',
    file_id: 'file-1',
    file_name: 'report.pdf',
    path: '/reports/report.pdf',
    created_by: 'user-1',
    created_by_email: 'owner@example.com',
    sharing_token: 'token',
    sharing_link: 'https://files.example/workspace-share/token',
    embed_link: 'https://files.example/embed/token',
    target: 'current',
    expires_at: '2026-12-26T10:00:00Z',
    password_protected: false,
    received: false,
    created_at: '2026-12-25T10:00:00Z',
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WorkspaceSharesPanel', () => {
  it('lists public and targeted versions and refreshes after revocation', async () => {
    const user = userEvent.setup();
    apiMocks.listWorkspaceShares
      .mockResolvedValueOnce([
        share(),
        share({
          id: 'share-2',
          file_name: 'plan.pdf',
          path: '/reports/plan.pdf',
          recipient_email: 'member@example.com',
          target: 'pinned',
          pinned_version_number: 2,
          password_protected: true,
        }),
      ])
      .mockResolvedValue([share({
        id: 'share-2',
        file_name: 'plan.pdf',
        path: '/reports/plan.pdf',
        recipient_email: 'member@example.com',
        target: 'pinned',
        pinned_version_number: 2,
        password_protected: true,
      })]);
    apiMocks.revokeWorkspaceShare.mockResolvedValue(share({
      id: 'share-1',
      revoked_at: '2026-12-25T11:00:00Z',
    }));

    render(
      <ToastProvider>
        <WorkspaceSharesPanel workspaceId="workspace-1" />
      </ToastProvider>,
    );

    expect(await screen.findByText('Public link')).toBeTruthy();
    expect(screen.getByText('Member: member@example.com')).toBeTruthy();
    expect(screen.getByText('Follows current')).toBeTruthy();
    expect(screen.getByText('Pinned · v2')).toBeTruthy();
    expect(screen.getByText('Password protected')).toBeTruthy();

    const revoke = screen.getByRole('button', { name: 'Revoke share for report.pdf' });
    fireEvent.pointerDown(revoke, { button: 0, pointerId: 1, pointerType: 'touch' });
    await new Promise((resolve) => setTimeout(resolve, 1250));
    fireEvent.pointerUp(revoke, { button: 0, pointerId: 1, pointerType: 'touch' });

    expect(apiMocks.revokeWorkspaceShare).toHaveBeenCalledWith('workspace-1', 'share-1');
    expect(await screen.findByText(/Share for “report.pdf” revoked/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('/reports/report.pdf')).toBeNull());
    expect(screen.getByText('/reports/plan.pdf')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Refresh workspace shares' }));
    await waitFor(() => expect(apiMocks.listWorkspaceShares).toHaveBeenCalledTimes(2));
  });

  it('copies embed links for public shares only', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    apiMocks.listWorkspaceShares.mockResolvedValue([
      share(),
      share({
        id: 'share-2',
        file_name: 'plan.pdf',
        recipient_email: 'member@example.com',
        sharing_token: 'member-token',
      }),
    ]);

    render(
      <ToastProvider>
        <WorkspaceSharesPanel workspaceId="workspace-1" />
      </ToastProvider>,
    );

    const embedButton = await screen.findByRole('button', { name: 'Copy embed link for report.pdf' });
    expect(screen.queryByRole('button', { name: 'Copy embed link for plan.pdf' })).toBeNull();
    await user.click(embedButton);
    expect(writeText).toHaveBeenCalledWith('https://files.example/embed/token');
  });
});
