import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getPersonalFileVersionOperations,
  getWorkspaceFileVersionOperations,
  updatePersonalFileVersionComment,
  updateWorkspaceFileVersionComment,
  type FileVersion,
} from '@/api';

const updatedVersion: FileVersion = {
  id: 'version-2',
  file_id: 'file-1',
  version_number: 2,
  size: 2048,
  mime_type: 'text/plain',
  checksum: 'checksum',
  created_at: '2026-02-03T04:05:06.000Z',
  is_current: false,
  comment: 'Ready for review',
};

function mockResponse() {
  const fetchMock = vi.fn().mockResolvedValue(new Response(
    JSON.stringify({ status: 200, response: updatedVersion }),
    { status: 200 },
  ));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('version operation API', () => {
  it('requests newest personal activity with a safe opaque cursor', async () => {
    const fetchMock = mockResponse();
    await getPersonalFileVersionOperations(7, 'opaque_cursor-2', 25);
    expect(fetchMock).toHaveBeenCalledWith(
      '/files/7/version-operations?limit=25&cursor=opaque_cursor-2',
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('requests workspace activity with URL-encoded identifiers', async () => {
    const fetchMock = mockResponse();
    await getWorkspaceFileVersionOperations('workspace/1', 'file/2', 'next');
    expect(fetchMock).toHaveBeenCalledWith(
      '/workspaces/workspace%2F1/files/file%2F2/version-operations?limit=25&cursor=next',
      expect.objectContaining({ credentials: 'include' }),
    );
  });
});

describe('version comment API', () => {
  it('patches a personal version with its expected current version', async () => {
    const fetchMock = mockResponse();

    await updatePersonalFileVersionComment(7, 'version-2', 'Ready for review', 'version-1');

    expect(fetchMock).toHaveBeenCalledWith('/files/7/versions/version-2', {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        comment: 'Ready for review',
        expected_current_version_id: 'version-1',
      }),
    });
  });

  it('patches a workspace version and sends an empty string to clear it', async () => {
    const fetchMock = mockResponse();

    await updateWorkspaceFileVersionComment('workspace-1', 'file-1', 'version-2', '');

    expect(fetchMock).toHaveBeenCalledWith('/workspaces/workspace-1/files/file-1/versions/version-2', {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comment: '' }),
    });
  });
});
