// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

type CapturedDialogProps = {
  manageVersioningHref?: string;
};

const mocks = vi.hoisted(() => ({
  captured: { props: null as CapturedDialogProps | null },
  getFilesTree: vi.fn(),
  getWorkspaceFilesTree: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return {
    ...actual,
    getFilesTree: mocks.getFilesTree,
    getWorkspaceFilesTree: mocks.getWorkspaceFilesTree,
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
vi.mock('@/components/FileVersionHistoryDialog', () => ({
  default: (props: CapturedDialogProps) => {
    mocks.captured.props = props;
    return <div data-testid="captured-history-dialog" />;
  },
}));

import WorkspaceFilesBrowser from '@/components/WorkspaceFilesBrowser';
import FilesPage from '@/pages/FilesPage';

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.captured.props = null;
});

async function openVersionHistory(container: HTMLElement, fileName: string) {
  await screen.findByText(fileName);
  const historyButton = container.querySelector('svg.lucide-ellipsis-vertical')?.closest('button');
  expect(historyButton).toBeTruthy();
  fireEvent.click(historyButton!);
  fireEvent.click(await screen.findByText('Version history'));
  await waitFor(() => expect(mocks.captured.props).not.toBeNull());
  return mocks.captured.props!;
}

describe('versioning navigation wiring', () => {
  it('links personal file history to the selected personal file', async () => {
    mocks.getFilesTree.mockResolvedValue({
      path: '',
      folders: [],
      files: [{
        id: 7,
        name: 'report.pdf',
        file_type: 'application/pdf',
        size: 2048,
        md5_checksum: 'checksum',
      }],
    });
    const { container } = render(<FilesPage />);

    const props = await openVersionHistory(container, 'report.pdf');
    expect(props.manageVersioningHref).toBe('/versioning?scope=personal&file=7');
  });

  it.each(['owner', 'admin', 'editor', 'viewer'])('links %s workspace history to the selected workspace file', async (role) => {
    mocks.getWorkspaceFilesTree.mockResolvedValue({
      path: '/',
      folders: [],
      files: [{
        id: 'file-1',
        name: 'report.pdf',
        file_type: 'application/pdf',
        size: 2048,
        uploaded_by: 'user-1',
        uploaded_by_email: 'owner@example.com',
        created_at: '2026-12-25T09:30:00Z',
      }],
    });
    const { container } = render(
      <WorkspaceFilesBrowser workspaceId="workspace-1" workspaceName="Team" role={role} canShare={false} />,
    );

    const props = await openVersionHistory(container, 'report.pdf');
    await waitFor(() => {
      expect(props.manageVersioningHref).toBe(
        '/versioning?scope=workspace&workspace=workspace-1&file=file-1',
      );
    });
    expect(mocks.getWorkspaceFilesTree).toHaveBeenCalledWith('workspace-1', '/');
    expect(
      await screen.findByTestId('captured-history-dialog'),
    ).toBeTruthy();
    expect(
      screen.queryByRole('region', { name: 'Version retention' }),
    ).toBeNull();
  });

  it('preserves the current personal folder when opening Versioning', async () => {
    mocks.getFilesTree.mockImplementation((path?: string) => Promise.resolve(
      path === 'Projects'
        ? {
            path: 'Projects',
            folders: [],
            files: [{
              id: 8,
              name: 'archive.zip',
              file_type: 'application/zip',
              size: 4096,
              md5_checksum: 'checksum',
            }],
          }
        : {
            path: '',
            folders: ['Projects'],
            files: [],
          },
    ));
    const { container } = render(<FilesPage />);

    await screen.findByText('Projects');
    fireEvent.click(screen.getByRole('button', { name: 'Open folder Projects' }));
    await screen.findByText('archive.zip');
    const historyButton = container.querySelector('svg.lucide-ellipsis-vertical')?.closest('button');
    expect(historyButton).toBeTruthy();
    fireEvent.click(historyButton!);
    fireEvent.click(await screen.findByText('Version history'));

    await waitFor(() => {
      expect(mocks.captured.props?.manageVersioningHref).toBe(
        '/versioning?scope=personal&file=8&folder=Projects',
      );
    });
  });
});
