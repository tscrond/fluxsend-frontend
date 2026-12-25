import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  changeMemberSharePermission,
  createWorkspaceShare,
  getPublicWorkspaceShareDownloadUrl,
  getPublicWorkspaceShareInfo,
  getTargetedWorkspaceShareDownloadUrl,
  getTargetedWorkspaceShareInfo,
  listWorkspaceShares,
  resolvePublicWorkspaceShare,
  resolveTargetedWorkspaceShare,
  revokeWorkspaceShare,
} from '@/api';

function mockResponse(payload: unknown = {}) {
  const fetchMock = vi.fn().mockImplementation(async () => new Response(
    JSON.stringify({ status: 200, response: payload }),
    { status: 200 },
  ));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('workspace share API', () => {
  it('creates a public link that follows the current version without sending empty fields', async () => {
    const fetchMock = mockResponse();

    await createWorkspaceShare('workspace/1', 'file/2', { duration: '24h' });

    expect(fetchMock).toHaveBeenCalledWith(
      '/workspaces/workspace%2F1/files/file%2F2/shares',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ duration: '24h' }),
      },
    );
  });

  it('creates a targeted password share pinned to the selected version', async () => {
    const fetchMock = mockResponse();

    await createWorkspaceShare('workspace-1', 'file-1', {
      email: 'member@example.com',
      duration: '168h',
      password: 'secret',
      version_id: 'version-1',
    });

    expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({
      email: 'member@example.com',
      duration: '168h',
      password: 'secret',
      version_id: 'version-1',
    }));
  });

  it('lists and revokes workspace shares with encoded identifiers', async () => {
    const fetchMock = mockResponse([]);

    await listWorkspaceShares('workspace/1');
    await revokeWorkspaceShare('workspace/1', 'share/2');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/workspaces/workspace%2F1/shares',
      expect.objectContaining({ credentials: 'include' }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/workspaces/workspace%2F1/shares/share%2F2/revoke',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
  });

  it('clears an explicit member share override with JSON null', async () => {
    const fetchMock = mockResponse({
      workspace_id: 'workspace-1',
      user_id: 'user-1',
      can_share: true,
      share_permission_override: null,
    });

    await changeMemberSharePermission('workspace-1', 'user-1', null);

    expect(fetchMock).toHaveBeenCalledWith('/workspaces/members/share-permission', {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workspace_id: 'workspace-1',
        user_id: 'user-1',
        share_permission_override: null,
      }),
    });
  });
});

describe('workspace share recipient API', () => {
  it('loads public and targeted metadata from their separate paths', async () => {
    const fetchMock = mockResponse({
      file_name: 'report.pdf',
      expires_at: '2026-12-26T00:00:00Z',
      password_protected: false,
      target: 'current',
    });

    await getPublicWorkspaceShareInfo('public/token');
    await getTargetedWorkspaceShareInfo('targeted/token');

    expect(fetchMock.mock.calls[0][0]).toBe('/workspace-shares/info/public%2Ftoken');
    expect(fetchMock.mock.calls[1][0]).toBe('/workspace-shares/targeted/info/targeted%2Ftoken');
  });

  it('resolves a password against the chosen recipient scope and download mode', async () => {
    const fetchMock = mockResponse({ url: '/download', file_name: 'report.pdf' });

    await resolvePublicWorkspaceShare('public/token', 'download', 'secret');
    await resolveTargetedWorkspaceShare('targeted/token', 'inline', 'other-secret');

    expect(fetchMock.mock.calls[0]).toEqual([
      '/workspace-shares/resolve/public%2Ftoken?mode=download',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'secret' }),
      },
    ]);
    expect(fetchMock.mock.calls[1]).toEqual([
      '/workspace-shares/targeted/resolve/targeted%2Ftoken?mode=inline',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'other-secret' }),
      },
    ]);
  });

  it('builds public and recipient-only proxy download paths', () => {
    expect(getPublicWorkspaceShareDownloadUrl('public/token', 'inline'))
      .toBe('/workspace-d/public%2Ftoken?mode=inline');
    expect(getTargetedWorkspaceShareDownloadUrl('targeted/token', 'download'))
      .toBe('/workspace-d/private/targeted%2Ftoken?mode=download');
  });
});
