import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPersonalSendMeLink,
  createSendMeLink,
  getSendMeLinkInfo,
  listPersonalSendMeLinkUploads,
  listPersonalSendMeLinks,
  listSendMeLinkUploads,
  listSendMeLinks,
  revokePersonalSendMeLink,
  revokeSendMeLink,
  uploadSendMeFile,
} from '@/api';

function mockFetch(...payloads: unknown[]) {
  let index = 0;
  const fetchMock = vi.fn().mockImplementation(async () => {
    const payload = payloads[Math.min(index, payloads.length - 1)];
    index += 1;
    return new Response(
      JSON.stringify({ status: 200, response: payload }),
      { status: 200 },
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const sentXhrs: FakeXMLHttpRequest[] = [];

class FakeXMLHttpRequest {
  method = '';
  url = '';
  status = 200;
  responseText = '';
  withCredentials = false;
  headers: Record<string, string> = {};
  upload = { addEventListener: () => undefined };
  private listeners: Record<string, Array<() => void>> = {};

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  addEventListener(type: string, listener: () => void) {
    (this.listeners[type] ??= []).push(listener);
  }

  send() {
    this.responseText = JSON.stringify({
      status: 200,
      response: { part_number: 1, size: 5 },
    });
    sentXhrs.push(this);
    for (const listener of this.listeners.load ?? []) listener();
  }

  abort() {
    for (const listener of this.listeners.abort ?? []) listener();
  }
}

beforeEach(() => {
  sentXhrs.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('send-me management API', () => {
  it('creates a link with encoded workspace id and only meaningful fields', async () => {
    const fetchMock = mockFetch({ id: 'link-1' });

    await createSendMeLink('workspace/1', {
      destination_folder: ' /inbox ',
      duration: '24h',
    });
    await createSendMeLink('workspace-1', {
      destination_folder: '   ',
      duration: '',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/workspaces/workspace%2F1/send-me-links',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination_folder: '/inbox',
          duration: '24h',
        }),
      },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/workspaces/workspace-1/send-me-links',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
    );
  });

  it('lists, revokes, and loads upload history with encoded identifiers', async () => {
    const fetchMock = mockFetch([], { id: 'link-1', status: 'revoked' }, []);

    await listSendMeLinks('workspace/1');
    await revokeSendMeLink('workspace/1', 'link/2');
    await listSendMeLinkUploads('workspace/1', 'link/2');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/workspaces/workspace%2F1/send-me-links',
      expect.objectContaining({ credentials: 'include' }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/workspaces/workspace%2F1/send-me-links/link%2F2/revoke',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/workspaces/workspace%2F1/send-me-links/link%2F2/uploads',
      expect.objectContaining({ credentials: 'include' }),
    );
  });
});

describe('personal send-me management API', () => {
  it('creates a personal link and trims empty fields', async () => {
    const fetchMock = mockFetch({ id: 'personal-link-1' }, { id: 'personal-link-2' });

    await createPersonalSendMeLink({
      destination_folder: ' /Inbox ',
      duration: '72h',
    });
    await createPersonalSendMeLink({
      destination_folder: '   ',
      duration: '',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/send-me-links',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination_folder: '/Inbox',
          duration: '72h',
        }),
      },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/send-me-links',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
    );
  });

  it('lists, revokes, and loads personal upload history with encoded identifiers', async () => {
    const fetchMock = mockFetch([], { id: 'link-1', status: 'revoked' }, []);

    await listPersonalSendMeLinks();
    await revokePersonalSendMeLink('link/2');
    await listPersonalSendMeLinkUploads('link/2');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/send-me-links',
      expect.objectContaining({ credentials: 'include' }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/send-me-links/link%2F2/revoke',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/send-me-links/link%2F2/uploads',
      expect.objectContaining({ credentials: 'include' }),
    );
  });
});

describe('send-me public API', () => {
  it('loads public link info with an encoded token', async () => {
    const fetchMock = mockFetch({
      status: 'active',
      scope: 'workspace',
      destination_folder: '/inbox',
      workspace_name: 'Acme',
      max_file_size_bytes: 0,
    });

    await getSendMeLinkInfo('token/with space');

    expect(fetchMock).toHaveBeenCalledWith(
      '/send-me/info/token%2Fwith%20space',
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('uploads via init, encoded part, and complete send-me paths', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXMLHttpRequest);
    const fetchMock = mockFetch(
      { upload_id: 'upload/1', chunk_size: 1024 },
      { upload_id: 'upload/1', file_name: 'hello.txt', md5_checksum: 'abc', size: 5 },
    );
    const file = new File(['hello'], 'hello.txt', { type: 'text/plain' });
    const progress: number[] = [];

    const result = await uploadSendMeFile('token/1', file, {
      onProgress: (value) => progress.push(value.fraction),
    });

    expect(result.file_name).toBe('hello.txt');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/send-me/token%2F1/uploads',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: 'hello.txt',
          size: 5,
          content_type: 'text/plain',
        }),
      }),
    );
    expect(sentXhrs).toHaveLength(1);
    expect(sentXhrs[0].method).toBe('POST');
    expect(sentXhrs[0].url).toBe('/send-me/token%2F1/uploads/upload%2F1/parts/1');
    expect(sentXhrs[0].headers['Content-Type']).toBe('application/octet-stream');
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/send-me/token%2F1/uploads/upload%2F1/complete',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
    expect(progress.at(-1)).toBe(1);
  });
});
