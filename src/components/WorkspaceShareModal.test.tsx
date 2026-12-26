// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FileVersion, WorkspaceFileEntry, WorkspaceShare } from '@/api';
import WorkspaceShareModal from '@/components/WorkspaceShareModal';
import { ToastProvider } from '@/hooks/ToastProvider';

const apiMocks = vi.hoisted(() => ({
  createWorkspaceShare: vi.fn(),
  getWorkspaceFileVersions: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return {
    ...actual,
    createWorkspaceShare: apiMocks.createWorkspaceShare,
    getWorkspaceFileVersions: apiMocks.getWorkspaceFileVersions,
  };
});

const file: WorkspaceFileEntry = {
  id: 'file-1',
  name: '/reports/quarterly.pdf',
  file_type: 'application/pdf',
  size: 2048,
  md5_checksum: 'checksum',
  uploaded_by: 'user-1',
  uploaded_by_email: 'owner@example.com',
  created_at: '2026-12-01T10:00:00Z',
};

const versions: FileVersion[] = [
  {
    id: 'version-2',
    file_id: 'file-1',
    version_number: 2,
    size: 2048,
    mime_type: 'application/pdf',
    checksum: 'new',
    created_at: '2026-12-02T10:00:00Z',
    is_current: true,
  },
  {
    id: 'version-1',
    file_id: 'file-1',
    version_number: 1,
    size: 1024,
    mime_type: 'application/pdf',
    checksum: 'old',
    created_at: '2026-12-01T10:00:00Z',
    is_current: false,
  },
];

function share(overrides: Partial<WorkspaceShare> = {}): WorkspaceShare {
  return {
    id: 'share-1',
    workspace_id: 'workspace-1',
    file_id: 'file-1',
    file_name: 'quarterly.pdf',
    path: '/reports/quarterly.pdf',
    created_by: 'user-1',
    created_by_email: 'owner@example.com',
    sharing_token: 'token-1',
    sharing_link: 'https://files.example/workspace-share/token-1',
    embed_link: 'https://files.example/embed/token-1',
    target: 'current',
    expires_at: '2026-12-26T10:00:00Z',
    password_protected: false,
    received: false,
    created_at: '2026-12-25T10:00:00Z',
    ...overrides,
  };
}

function renderModal() {
  return render(
    <ToastProvider>
      <WorkspaceShareModal workspaceId="workspace-1" file={file} onClose={vi.fn()} />
    </ToastProvider>,
  );
}

async function createButton() {
  const button = screen.getByRole('button', { name: 'Create share' }) as HTMLButtonElement;
  await waitFor(() => expect(button.disabled).toBe(false));
  return button;
}

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
  apiMocks.getWorkspaceFileVersions.mockResolvedValue({ versions, next_cursor: undefined });
  apiMocks.createWorkspaceShare.mockResolvedValue(share());
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WorkspaceShareModal', () => {
  it('creates a public link that follows the current version and shows the result state', async () => {
    const user = userEvent.setup();
    renderModal();

    await user.click(await createButton());

    expect(apiMocks.createWorkspaceShare).toHaveBeenCalledWith(
      'workspace-1',
      'file-1',
      { duration: '24h' },
    );
    const completed = await screen.findByRole('button', { name: 'Completed' });
    expect(completed.classList.contains('confirmation-pulse')).toBe(true);
    expect(await screen.findByText(/Public link: anyone who receives the URL/i)).toBeTruthy();
    expect(screen.getByText('No password')).toBeTruthy();
    expect(screen.getByText('Follows current version')).toBeTruthy();

    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    await user.click(screen.getByRole('button', { name: 'Copy embed link' }));
    expect(writeText).toHaveBeenCalledWith('https://files.example/embed/token-1');
  });

  it('sends the recipient and password for a protected member-only link', async () => {
    const user = userEvent.setup();
    apiMocks.createWorkspaceShare.mockResolvedValue(share({
      recipient_email: 'member@example.com',
      password_protected: true,
    }));
    renderModal();

    await user.click(screen.getByRole('button', { name: 'Specific member' }));
    await user.type(await screen.findByRole('textbox', { name: /Member email/ }), 'member@example.com');
    await user.type(screen.getByLabelText('Password (optional)'), 'share-secret');
    await user.click(await createButton());

    expect(apiMocks.createWorkspaceShare).toHaveBeenCalledWith(
      'workspace-1',
      'file-1',
      {
        email: 'member@example.com',
        duration: '24h',
        password: 'share-secret',
      },
    );
    expect(await screen.findByText(/Members only: member@example.com/i)).toBeTruthy();
    expect(screen.getByText('Password protected')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy embed link' })).toBeNull();
  });

  it('pins the selected retained version and explains that it will not follow uploads', async () => {
    const user = userEvent.setup();
    apiMocks.createWorkspaceShare.mockResolvedValue(share({
      target: 'pinned',
      pinned_version_id: 'version-1',
      pinned_version_number: 1,
    }));
    renderModal();

    await user.click(await screen.findByRole('combobox', { name: 'Version shared' }));
    await user.click(await screen.findByRole('option', { name: /Version 1.*pin this saved copy/i }));
    expect(screen.getByText(/Pinned to Version 1.*will not change/i)).toBeTruthy();
    await user.click(await createButton());

    expect(apiMocks.createWorkspaceShare).toHaveBeenCalledWith(
      'workspace-1',
      'file-1',
      { duration: '24h', version_id: 'version-1' },
    );
    expect(await screen.findByText('Pinned to version 1')).toBeTruthy();
    expect(screen.getByText(/immutable snapshot stays at version 1/i)).toBeTruthy();
  });

  it('fails closed when a previously loaded pinned version is no longer available at creation', async () => {
    const user = userEvent.setup();
    apiMocks.createWorkspaceShare.mockRejectedValue(new Error('file_version_not_found'));
    renderModal();

    await user.click(await screen.findByRole('combobox', { name: 'Version shared' }));
    await user.click(await screen.findByRole('option', { name: /Version 1.*pin this saved copy/i }));
    await user.click(await createButton());

    expect(apiMocks.createWorkspaceShare).toHaveBeenCalledWith(
      'workspace-1',
      'file-1',
      { duration: '24h', version_id: 'version-1' },
    );
    expect(await screen.findByText('file_version_not_found')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: /Share “quarterly.pdf”/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create share' })).toBeTruthy();
    expect(screen.queryByText(/Workspace share created/i)).toBeNull();
  });
});
