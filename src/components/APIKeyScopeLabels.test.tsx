// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PrivateAPIKeysPanel from '@/components/PrivateAPIKeysPanel';
import WorkspaceAPIKeysPanel from '@/components/WorkspaceAPIKeysPanel';
import { ToastProvider } from '@/hooks/ToastProvider';

const apiMocks = vi.hoisted(() => ({
  listPrivateAPIKeys: vi.fn(),
  listWorkspaceAPIKeys: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return { ...actual, ...apiMocks };
});

beforeEach(() => {
  apiMocks.listPrivateAPIKeys.mockResolvedValue({ api_keys: [] });
  apiMocks.listWorkspaceAPIKeys.mockResolvedValue({ api_keys: [] });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.sessionStorage.clear();
});

describe('API key scope labels', () => {
  it('shows both mnemonic and backend permission identifiers for private API keys', async () => {
    render(
      <ToastProvider>
        <PrivateAPIKeysPanel />
      </ToastProvider>,
    );

    expect(await screen.findByText('private_files:read')).toBeTruthy();
    expect(screen.getByText('Private files: read')).toBeTruthy();
    expect(screen.getByText('private_files:write')).toBeTruthy();
    expect(screen.getByText('private_files:delete')).toBeTruthy();
    expect(screen.getByText('private_files:share')).toBeTruthy();
  });

  it('shows both mnemonic and backend permission identifiers for workspace API keys', async () => {
    render(
      <ToastProvider>
        <WorkspaceAPIKeysPanel workspaceId="workspace-1" />
      </ToastProvider>,
    );

    expect(await screen.findByText('workspaces:read')).toBeTruthy();
    expect(screen.getByText('Workspace metadata: read')).toBeTruthy();
    expect(screen.getByText('workspaces:members:manage')).toBeTruthy();
    expect(screen.getByText('workspaces:files:delete')).toBeTruthy();
  });
});
