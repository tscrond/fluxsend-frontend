// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FileVersionRetention, VersionOperation } from '@/api';

const mocks = vi.hoisted(() => ({
  listWorkspaces: vi.fn(),
  getFilesTree: vi.fn(),
  getWorkspaceFilesTree: vi.fn(),
  getPersonalFileRetention: vi.fn(),
  updatePersonalFileRetention: vi.fn(),
  getWorkspaceFileRetention: vi.fn(),
  updateWorkspaceFileRetention: vi.fn(),
  getPersonalFileVersionOperations: vi.fn(),
  getWorkspaceFileVersionOperations: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return {
    ...actual,
    listWorkspaces: mocks.listWorkspaces,
    getFilesTree: mocks.getFilesTree,
    getWorkspaceFilesTree: mocks.getWorkspaceFilesTree,
    getPersonalFileRetention: mocks.getPersonalFileRetention,
    updatePersonalFileRetention: mocks.updatePersonalFileRetention,
    getWorkspaceFileRetention: mocks.getWorkspaceFileRetention,
    updateWorkspaceFileRetention: mocks.updateWorkspaceFileRetention,
    getPersonalFileVersionOperations: mocks.getPersonalFileVersionOperations,
    getWorkspaceFileVersionOperations: mocks.getWorkspaceFileVersionOperations,
  };
});

import VersioningPage from '@/pages/VersioningPage';

function retention(overrides: Partial<FileVersionRetention> = {}): FileVersionRetention {
  return {
    version_retention_seconds: 604800,
    version_retention_seconds_source: 'plan',
    version_retention_seconds_override: null,
    plan_version_retention_seconds: 604800,
    next_evaluation: 'deferred',
    updated_by: null,
    updated_at: null,
    ...overrides,
  };
}

function operation(): VersionOperation {
  return {
    id: 'operation-1',
    actor_kind: 'session',
    actor_id: 'user-1',
    actor_display: 'Ada Lovelace',
    action: 'upload_complete',
    outcome: 'succeeded',
    created_at: '2026-12-25T11:05:00Z',
    correlation_id: 'request-1',
    detail: {},
    result_version_number: 2,
  };
}

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}{useLocation().search}</div>;
}

function renderPage(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <VersioningPage />
      <LocationProbe />
    </MemoryRouter>,
  );
}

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
});

describe('VersioningPage', () => {
  it('resolves a deep-linked personal file and loads its retention and activity', async () => {
    mocks.listWorkspaces.mockResolvedValue([]);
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
    mocks.getPersonalFileRetention.mockResolvedValue(retention());
    mocks.getPersonalFileVersionOperations.mockResolvedValue({
      operations: [operation()],
      next_cursor: undefined,
    });

    renderPage('/versioning?scope=personal&file=7');

    expect(await screen.findByRole('heading', { name: 'Versioning' })).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Version retention' })).toBeTruthy();
    expect(await screen.findByRole('list', { name: 'Version activity for report.pdf' })).toBeTruthy();
    expect(mocks.getPersonalFileRetention).toHaveBeenCalledWith(7);
    expect(mocks.getPersonalFileVersionOperations).toHaveBeenCalledWith(7, undefined);
  });

  it('keeps the selected folder and file in the URL while browsing personal files', async () => {
    const user = userEvent.setup();
    mocks.listWorkspaces.mockResolvedValue([]);
    mocks.getFilesTree.mockImplementation((path?: string) => Promise.resolve(
      path === 'Projects'
        ? {
            path: 'Projects',
            folders: [],
            files: [{
              id: 8,
              name: 'plan.txt',
              file_type: 'text/plain',
              size: 512,
              md5_checksum: 'checksum',
            }],
          }
        : {
            path: '',
            folders: ['Projects'],
            files: [],
          },
    ));
    mocks.getPersonalFileRetention.mockResolvedValue(retention());
    mocks.getPersonalFileVersionOperations.mockResolvedValue({
      operations: [],
      next_cursor: undefined,
    });

    renderPage('/versioning?scope=personal');

    await user.click(await screen.findByRole('button', { name: 'Projects' }));
    await waitFor(() => expect(mocks.getFilesTree).toHaveBeenCalledWith('Projects'));
    await user.click(await screen.findByRole('button', { name: /plan\.txt/ }));

    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toContain('folder=Projects');
      expect(screen.getByTestId('location').textContent).toContain('file=8');
    });
    expect(await screen.findByRole('heading', { name: 'plan.txt' })).toBeTruthy();
  });

  it('switches to a workspace and hides retention changes for a viewer', async () => {
    const user = userEvent.setup();
    mocks.listWorkspaces.mockResolvedValue([{
      workspace_id: 'workspace-viewer',
      name: 'Client work',
      slug: 'client-work',
      owner_id: 'owner-1',
      created_at: '2026-12-25T09:00:00Z',
      role: 'viewer',
    }]);
    mocks.getFilesTree.mockResolvedValue({
      path: '',
      folders: [],
      files: [],
    });
    mocks.getWorkspaceFilesTree.mockResolvedValue({
      path: '/',
      folders: [],
      files: [{
        id: 'file-1',
        name: 'brief.pdf',
        file_type: 'application/pdf',
        size: 2048,
        md5_checksum: 'checksum',
        uploaded_by: 'owner-1',
        uploaded_by_email: 'owner@example.com',
        created_at: '2026-12-25T09:30:00Z',
      }],
    });
    mocks.getWorkspaceFileVersionOperations.mockResolvedValue({
      operations: [operation()],
      next_cursor: undefined,
    });

    renderPage('/versioning?scope=personal');

    await user.click(await screen.findByRole('tab', { name: 'Workspaces' }));
    await user.click(await screen.findByRole('button', { name: /brief\.pdf/ }));

    expect(await screen.findByText(/Version retention is managed by workspace owners and admins/)).toBeTruthy();
    expect(await screen.findByRole('list', { name: 'Version activity for brief.pdf' })).toBeTruthy();
    expect(mocks.getWorkspaceFileRetention).not.toHaveBeenCalled();
    expect(mocks.getWorkspaceFileVersionOperations).toHaveBeenCalledWith(
      'workspace-viewer',
      'file-1',
      undefined,
    );
  });
});
