// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceShare } from '@/api';
import WorkspaceSharesPanel from '@/components/WorkspaceSharesPanel';
import { ToastProvider } from '@/hooks/ToastProvider';

vi.mock('@mui/material', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mui/material')>();
  return { ...actual, useMediaQuery: () => true };
});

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

beforeEach(() => {
  apiMocks.listWorkspaceShares.mockResolvedValue([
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
  ]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WorkspaceSharesPanel mobile layout', () => {
  it('renders stacked share cards without a horizontally scrollable table', async () => {
    render(
      <ToastProvider>
        <WorkspaceSharesPanel workspaceId="workspace-1" />
      </ToastProvider>,
    );

    expect(await screen.findByText('report.pdf')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('/reports/report.pdf')).toBeTruthy();
    expect(screen.getByText('Public link')).toBeTruthy();
    expect(screen.getByText('Member: member@example.com')).toBeTruthy();
    expect(screen.getByText('Follows current')).toBeTruthy();
    expect(screen.getByText('Pinned · v2')).toBeTruthy();
    expect(screen.getByText('Password protected')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Revoke share for report.pdf' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Revoke share for plan.pdf' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy embed link for report.pdf' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy embed link for plan.pdf' })).toBeNull();
  });
});
