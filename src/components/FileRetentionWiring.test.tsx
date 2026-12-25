// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

type RetentionCallback = (seconds: number | null) => Promise<unknown>;
type CapturedDialogProps = {
  loadRetention?: () => Promise<unknown>;
  updateRetention?: RetentionCallback;
};

const mocks = vi.hoisted(() => ({
  captured: { props: null as CapturedDialogProps | null },
  getFilesTree: vi.fn(),
  getWorkspaceFilesTree: vi.fn(),
  getPersonalFileRetention: vi.fn(),
  updatePersonalFileRetention: vi.fn(),
  getWorkspaceFileRetention: vi.fn(),
  updateWorkspaceFileRetention: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return {
    ...actual,
    getFilesTree: mocks.getFilesTree,
    getWorkspaceFilesTree: mocks.getWorkspaceFilesTree,
    getPersonalFileRetention: mocks.getPersonalFileRetention,
    updatePersonalFileRetention: mocks.updatePersonalFileRetention,
    getWorkspaceFileRetention: mocks.getWorkspaceFileRetention,
    updateWorkspaceFileRetention: mocks.updateWorkspaceFileRetention,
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

describe('file retention wiring', () => {
  it('wires owner-only personal retention to the personal API', async () => {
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
    mocks.getPersonalFileRetention.mockResolvedValue({});
    mocks.updatePersonalFileRetention.mockResolvedValue({});
    const { container } = render(<FilesPage />);

    const props = await openVersionHistory(container, 'report.pdf');
    expect(props.loadRetention).toBeTypeOf('function');
    expect(props.updateRetention).toBeTypeOf('function');
    await act(async () => {
      await props.loadRetention!();
      await props.updateRetention!(3600);
    });

    expect(mocks.getPersonalFileRetention).toHaveBeenCalledWith(7);
    expect(mocks.updatePersonalFileRetention).toHaveBeenCalledWith(7, 3600);
  });

  it.each(['owner', 'admin'])('wires %s workspace retention to the workspace API', async (role) => {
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
    mocks.getWorkspaceFileRetention.mockResolvedValue({});
    mocks.updateWorkspaceFileRetention.mockResolvedValue({});
    const { container } = render(
      <WorkspaceFilesBrowser workspaceId="workspace-1" workspaceName="Team" role={role} canShare={false} />,
    );

    const props = await openVersionHistory(container, 'report.pdf');
    expect(props.loadRetention).toBeTypeOf('function');
    expect(props.updateRetention).toBeTypeOf('function');
    await act(async () => {
      await props.loadRetention!();
      await props.updateRetention!(null);
    });

    expect(mocks.getWorkspaceFileRetention).toHaveBeenCalledWith('workspace-1', 'file-1');
    expect(mocks.updateWorkspaceFileRetention).toHaveBeenCalledWith('workspace-1', 'file-1', null);
  });

  it.each(['editor', 'viewer'])('does not expose or request retention for a workspace %s', async (role) => {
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
    expect(props.loadRetention).toBeUndefined();
    expect(props.updateRetention).toBeUndefined();
    expect(mocks.getWorkspaceFileRetention).not.toHaveBeenCalled();
    expect(mocks.updateWorkspaceFileRetention).not.toHaveBeenCalled();
  });
});
