// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getFilesTree: vi.fn(),
  deleteFile: vi.fn(),
  getWorkspaceFilesTree: vi.fn(),
  deleteWorkspaceFile: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return {
    ...actual,
    getFilesTree: mocks.getFilesTree,
    deleteFile: mocks.deleteFile,
    getWorkspaceFilesTree: mocks.getWorkspaceFilesTree,
    deleteWorkspaceFile: mocks.deleteWorkspaceFile,
  };
});

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

vi.mock('@/hooks/useUploadManager', () => ({
  useUploadManager: () => ({
    enqueueUploads: vi.fn(),
    openDrawer: vi.fn(),
  }),
}));

vi.mock('@/components/FilePreviewDrawer', () => ({ default: () => null }));
vi.mock('@/components/WorkspaceFilePreviewDrawer', () => ({ default: () => null }));

import WorkspaceFilesBrowser from '@/components/WorkspaceFilesBrowser';
import FilesPage from '@/pages/FilesPage';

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

describe('file delete hold confirmation', () => {
  it('only deletes a personal file after the confirmation button is held', async () => {
    const user = userEvent.setup();
    mocks.getFilesTree.mockResolvedValue({
      path: '',
      folders: [],
      files: [{
        id: 7,
        name: 'report.pdf',
        file_type: 'application/pdf',
        size: 2048,
        md5_checksum: 'checksum',
        created_at: '2026-12-25T12:00:00Z',
        current_version_number: 3,
      }],
    });
    mocks.deleteFile.mockResolvedValue(undefined);

    render(<FilesPage />);

    expect(await screen.findByLabelText('Current version 3')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Uploaded' })).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Modified' })).toBeNull();
    expect(screen.getByText(new Date('2026-12-25T12:00:00Z').toLocaleDateString())).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: 'More actions for report.pdf' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const confirm = await screen.findByRole('button', { name: 'Hold to delete' });

    expect(confirm.className).toContain('hold-confirm-button');
    await hold(confirm);
    await waitFor(() => expect(mocks.deleteFile).toHaveBeenCalledWith('report.pdf'));
  });

  it('requires a hold before deleting selected workspace files', async () => {
    const user = userEvent.setup();
    mocks.getWorkspaceFilesTree.mockResolvedValue({
      path: '/',
      folders: [],
      files: [{
        id: 'file-1',
        name: 'report.pdf',
        file_type: 'application/pdf',
        size: 2048,
        md5_checksum: 'checksum',
        uploaded_by: 'user-1',
        uploaded_by_email: 'editor@example.com',
        created_at: '2026-12-25T10:00:00Z',
        current_version_number: 4,
      }],
    });
    mocks.deleteWorkspaceFile.mockResolvedValue(undefined);

    render(
      <WorkspaceFilesBrowser
        workspaceId="workspace-1"
        workspaceName="Team"
        role="editor"
        canShare={false}
      />,
    );

    expect(await screen.findByLabelText('Current version 4')).toBeTruthy();
    await user.click(await screen.findByRole('checkbox', { name: 'Select report.pdf' }));
    const confirm = await screen.findByRole('button', {
      name: 'Hold to delete 1 selected file',
    });

    expect(confirm.className).toContain('hold-confirm-button');
    await hold(confirm);
    await waitFor(() => {
      expect(mocks.deleteWorkspaceFile).toHaveBeenCalledWith('workspace-1', 'file-1');
    });
  });
});
