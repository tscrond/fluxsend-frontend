// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WorkspaceFilesBrowser from '@/components/WorkspaceFilesBrowser';
import { ToastProvider } from '@/hooks/ToastProvider';

const getWorkspaceFilesTree = vi.hoisted(() => vi.fn());

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return { ...actual, getWorkspaceFilesTree };
});

vi.mock('@/hooks/useUploadManager', () => ({
  useUploadManager: () => ({
    enqueueUploads: vi.fn(),
    openDrawer: vi.fn(),
  }),
}));

function renderBrowser(canShare: boolean, role = 'viewer') {
  return render(
    <ToastProvider>
      <WorkspaceFilesBrowser
        workspaceId="workspace-1"
        workspaceName="Team"
        role={role}
        canShare={canShare}
      />
    </ToastProvider>,
  );
}

beforeEach(() => {
  getWorkspaceFilesTree.mockResolvedValue({
    path: '/',
    folders: [],
    files: [{
      id: 'file-1',
      name: 'report.pdf',
      file_type: 'application/pdf',
      size: 2048,
      md5_checksum: 'checksum',
      uploaded_by: 'user-1',
      uploaded_by_email: 'owner@example.com',
      created_at: '2026-12-25T10:00:00Z',
    }],
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WorkspaceFilesBrowser sharing visibility', () => {
  it('hides Share from members without share capability', async () => {
    const user = userEvent.setup();
    renderBrowser(false);

    await user.click(await screen.findByRole('button', { name: 'Actions for report.pdf' }));

    expect(screen.getByRole('menuitem', { name: 'Preview' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Share' })).toBeNull();
  });

  it('shows Share when the member has share capability', async () => {
    const user = userEvent.setup();
    renderBrowser(true);

    await user.click(await screen.findByRole('button', { name: 'Actions for report.pdf' }));

    expect(screen.getByRole('menuitem', { name: 'Share' })).toBeTruthy();
  });

  it('lays out toolbar actions and search for a stacked mobile layout', async () => {
    renderBrowser(false, 'editor');

    expect(await screen.findByRole('button', { name: 'Upload' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New Folder' })).toBeTruthy();
    const search = screen.getByPlaceholderText('Search in this folder…');
    expect(search).toBeTruthy();

    const toolbar = screen.getByRole('button', { name: 'Upload' }).closest('.flex-col');
    expect(toolbar).not.toBeNull();
    expect(toolbar?.className).toContain('sm:flex-row');
    expect(toolbar?.className).toContain('sm:justify-between');
  });
});
