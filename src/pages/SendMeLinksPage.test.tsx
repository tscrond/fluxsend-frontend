// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SendMeLink, Workspace } from '@/api';
import SendMeLinksPage from '@/pages/SendMeLinksPage';
import { ToastProvider } from '@/hooks/ToastProvider';

const apiMocks = vi.hoisted(() => ({
  listWorkspaces: vi.fn(),
  listPersonalSendMeLinks: vi.fn(),
  createPersonalSendMeLink: vi.fn(),
  revokePersonalSendMeLink: vi.fn(),
  listPersonalSendMeLinkUploads: vi.fn(),
  listSendMeLinks: vi.fn(),
  createSendMeLink: vi.fn(),
  revokeSendMeLink: vi.fn(),
  listSendMeLinkUploads: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return { ...actual, ...apiMocks };
});

function workspace(overrides: Partial<Workspace> = {}): Workspace {
  return {
    workspace_id: 'workspace-1',
    name: 'Acme Workspace',
    slug: 'acme',
    owner_id: 'user-1',
    created_at: '2026-12-01T10:00:00Z',
    role: 'owner',
    ...overrides,
  };
}

function workspaceLink(overrides: Partial<SendMeLink> = {}): SendMeLink {
  return {
    id: 'workspace-link-1',
    workspace_id: 'workspace-2',
    scope: 'workspace',
    created_by: 'user-1',
    created_by_email: 'owner@example.com',
    destination_folder: '/beta',
    sharing_token: 'token-beta',
    sharing_link: 'https://files.example/send/token-beta',
    status: 'active',
    expires_at: null,
    revoked_at: null,
    created_at: '2026-12-25T10:00:00Z',
    upload_count: 0,
    ...overrides,
  };
}

function renderPage() {
  return render(
    <ToastProvider>
      <SendMeLinksPage />
    </ToastProvider>,
  );
}

beforeEach(() => {
  apiMocks.listWorkspaces.mockResolvedValue([workspace()]);
  apiMocks.listPersonalSendMeLinks.mockResolvedValue([]);
  apiMocks.listPersonalSendMeLinkUploads.mockResolvedValue([]);
  apiMocks.listSendMeLinks.mockResolvedValue([]);
  apiMocks.listSendMeLinkUploads.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('SendMeLinksPage', () => {
  it('shows the private storage section first and renders workspace links for the selected workspace', async () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Send-me links' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Private storage' })).toBeTruthy();
    expect(screen.getByText(/Uploads appear in My Files under the destination folder/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create private link' })).toBeTruthy();
    expect(await screen.findByText('No private storage send-me links')).toBeTruthy();

    expect(await screen.findByRole('combobox', { name: 'Workspace' })).toBeTruthy();
    await waitFor(() => expect(apiMocks.listSendMeLinks).toHaveBeenCalledWith('workspace-1'));
    expect(await screen.findByText('No send-me links')).toBeTruthy();
  });

  it('loads the workspace panel again when a different workspace is selected', async () => {
    const user = userEvent.setup();
    apiMocks.listWorkspaces.mockResolvedValue([
      workspace(),
      workspace({ workspace_id: 'workspace-2', name: 'Beta Workspace', slug: 'beta', role: 'admin' }),
    ]);
    apiMocks.listSendMeLinks.mockImplementation(async (workspaceId: string) => (
      workspaceId === 'workspace-2' ? [workspaceLink()] : []
    ));
    renderPage();

    const select = await screen.findByRole('combobox', { name: 'Workspace' });
    await user.click(select);
    await user.click(await screen.findByRole('option', { name: 'Beta Workspace (admin)' }));

    await waitFor(() => expect(apiMocks.listSendMeLinks).toHaveBeenCalledWith('workspace-2'));
    expect(await screen.findByText('/beta')).toBeTruthy();
  });

  it('handles having no workspaces while keeping private storage links available', async () => {
    apiMocks.listWorkspaces.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText(/No workspaces available/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create private link' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Workspace' })).toBeNull();
  });

  it('handles workspace loading and workspace panel permission errors gracefully', async () => {
    apiMocks.listSendMeLinks.mockRejectedValue(new Error('Forbidden'));
    renderPage();

    expect(await screen.findByText('No private storage send-me links')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Forbidden')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Create private link' })).toBeTruthy();
  });

  it('handles a forbidden workspaces list without hiding the private storage panel', async () => {
    apiMocks.listWorkspaces.mockRejectedValue(new Error('Forbidden'));
    renderPage();

    expect(await screen.findByText(/Could not load workspaces: Forbidden/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create private link' })).toBeTruthy();
  });
});
