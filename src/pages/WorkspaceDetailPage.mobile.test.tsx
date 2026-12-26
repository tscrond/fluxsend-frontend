// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Workspace, WorkspaceInvite, WorkspaceMember, WorkspaceQuota } from '@/api';
import WorkspaceDetailPage from '@/pages/WorkspaceDetailPage';
import { ToastProvider } from '@/hooks/ToastProvider';

vi.mock('@mui/material', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mui/material')>();
  return { ...actual, useMediaQuery: () => true };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      user_id: 'user-1',
      email: 'owner@example.com',
      name: 'Owner',
      given_name: 'Owner',
    },
    isAuthenticated: true,
    isLoading: false,
  }),
}));

const apiMocks = vi.hoisted(() => ({
  getWorkspaceMembers: vi.fn(),
  getWorkspaceInvites: vi.fn(),
  getWorkspaceQuota: vi.fn(),
  createWorkspaceInvite: vi.fn(),
  deleteWorkspaceInvite: vi.fn(),
  removeWorkspaceMember: vi.fn(),
  renameWorkspace: vi.fn(),
  changeMemberRole: vi.fn(),
  changeMemberSharePermission: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return { ...actual, ...apiMocks };
});

const workspace: Workspace = {
  workspace_id: 'ws-1',
  name: 'Acme Workspace',
  slug: 'acme',
  owner_id: 'user-1',
  created_at: '2026-12-01T10:00:00Z',
  role: 'owner',
};

const members: WorkspaceMember[] = [
  {
    user_id: 'user-1',
    email: 'owner@example.com',
    role: 'owner',
    joined_at: '2026-12-01T10:00:00Z',
    can_share: true,
    share_permission_override: null,
  },
  {
    user_id: 'user-2',
    email: 'member@example.com',
    role: 'editor',
    joined_at: '2026-12-02T10:00:00Z',
    can_share: true,
    share_permission_override: null,
  },
];

const invites: WorkspaceInvite[] = [
  {
    id: 'invite-1',
    workspace_id: 'ws-1',
    email: 'invitee@example.com',
    role: 'viewer',
    expires_at: '2026-12-31T10:00:00Z',
  },
];

const quota: WorkspaceQuota = {
  file_count: 1,
  total_bytes: 1024,
  folder_count: 0,
  member_count: 2,
  api_key_count: 0,
  max_files_workspace: 100,
  max_total_storage_bytes_workspace: 1024 * 1024,
  max_users_workspace: 10,
  max_workspace_folders: 10,
  max_workspace_api_keys: 10,
};

function renderPage() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[{ pathname: '/workspaces/ws-1', state: { workspace } }]}>
        <Routes>
          <Route path="/workspaces/:workspaceId" element={<WorkspaceDetailPage />} />
          <Route path="/workspaces" element={<div>Workspaces list</div>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

beforeEach(() => {
  apiMocks.getWorkspaceMembers.mockResolvedValue(members);
  apiMocks.getWorkspaceInvites.mockResolvedValue(invites);
  apiMocks.getWorkspaceQuota.mockResolvedValue(quota);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WorkspaceDetailPage mobile layout', () => {
  it('renders members as stacked rows without a table', async () => {
    renderPage();

    expect((await screen.findAllByText('member@example.com')).length).toBeGreaterThan(0);
    expect(screen.getByText(/Joined Dec 1, 2026/)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByText('editor').length).toBeGreaterThan(0);
  });

  it('renders manage members and pending invites without tables in administration', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findAllByText('member@example.com');
    await user.click(screen.getByRole('tab', { name: 'Administration' }));

    expect(await screen.findByText('Manage members', {}, { timeout: 2000 })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('table')).toBeNull());
    expect(await screen.findByRole('combobox', { name: 'Share files for member@example.com' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove member@example.com from workspace' })).toBeTruthy();
    expect(await screen.findByText('invitee@example.com')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete invite for invitee@example.com' })).toBeTruthy();
  });
});
