// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  type CompleteMultipartUploadResponse,
  type SendMeLinkPublicInfo,
  type UploadFileOptions,
} from '@/api';
import SendMePage from '@/pages/SendMePage';

const mocks = vi.hoisted(() => ({
  getSendMeLinkInfo: vi.fn(),
  uploadSendMeFile: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return { ...actual, ...mocks };
});

function activeInfo(overrides: Partial<SendMeLinkPublicInfo> = {}): SendMeLinkPublicInfo {
  return {
    status: 'active',
    scope: 'workspace',
    destination_folder: '/inbox',
    workspace_name: 'Acme Workspace',
    expires_at: '2026-12-27T10:00:00Z',
    max_file_size_bytes: 1024 * 1024,
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/send/token-1']}>
      <Routes>
        <Route path="/send/:token" element={<SendMePage />} />
        <Route path="/login" element={<div>Login page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

function selectFiles(files: File[]) {
  const input = screen.getByLabelText('Select files to upload') as HTMLInputElement;
  Object.defineProperty(input, 'files', {
    value: files,
    configurable: true,
  });
  fireEvent.change(input);
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe('SendMePage', () => {
  it('shows destination details and uploads multiple files with progress, success, and errors', async () => {
    mocks.getSendMeLinkInfo.mockResolvedValue(activeInfo());
    let resolveFirst!: (value: CompleteMultipartUploadResponse) => void;
    const firstUpload = new Promise<CompleteMultipartUploadResponse>((resolve) => {
      resolveFirst = resolve;
    });
    mocks.uploadSendMeFile
      .mockImplementationOnce((...args: unknown[]) => {
        const options = args[2] as UploadFileOptions | undefined;
        options?.onProgress?.({ uploadedBytes: 50, totalBytes: 100, fraction: 0.5 });
        return firstUpload;
      })
      .mockRejectedValueOnce(new ApiError(
        413,
        JSON.stringify({ status: 413, msg: 'file_too_large' }),
        'file_too_large',
      ));
    const files = [
      new File(['hello'], 'first.txt', { type: 'text/plain' }),
      new File(['large'], 'report.pdf', { type: 'application/pdf' }),
    ];

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Send files' })).toBeTruthy();
    expect(screen.getAllByText('Acme Workspace').length).toBeGreaterThan(0);
    expect(screen.getByText('/inbox')).toBeTruthy();
    expect(screen.getByText('Maximum file size: 1 MB per file')).toBeTruthy();
    expect(screen.getByText(/Link expires/)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button', { name: /download|preview|browse/i })).toBeNull();

    selectFiles(files);

    await waitFor(() => expect(mocks.uploadSendMeFile).toHaveBeenCalledTimes(2));
    expect(mocks.uploadSendMeFile.mock.calls[0][0]).toBe('token-1');
    expect(mocks.uploadSendMeFile.mock.calls[0][1]).toBe(files[0]);
    expect(await screen.findByText(/50%/)).toBeTruthy();
    expect(await screen.findByText('file_too_large')).toBeTruthy();

    await act(async () => {
      resolveFirst({
        upload_id: 'upload-1',
        file_name: 'first.txt',
        md5_checksum: 'abc',
        size: 5,
      });
    });

    expect(await screen.findByText(/Uploaded/)).toBeTruthy();
    expect(screen.getByText('1 uploaded, 1 failed. You can retry failed files.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry report.pdf' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /download|preview|browse/i })).toBeNull();
  });

  it('shows personal links as uploading to private storage without a workspace name', async () => {
    mocks.getSendMeLinkInfo.mockResolvedValue(activeInfo({
      scope: 'personal',
      workspace_name: '',
      destination_folder: '/Inbox',
    }));

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Send files' })).toBeTruthy();
    expect(screen.getByText('Private storage')).toBeTruthy();
    expect(screen.getByText('Upload files to your private storage destination. No account is needed.')).toBeTruthy();
    expect(screen.getByText('/Inbox')).toBeTruthy();
    expect(screen.getByText('Maximum file size: 1 MB per file')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Select files' })).toBeTruthy();
    expect(screen.queryByText('Workspace')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button', { name: /download|preview|browse/i })).toBeNull();
  });

  it('shows an expired state without upload controls', async () => {
    mocks.getSendMeLinkInfo.mockResolvedValue(activeInfo({ status: 'expired' }));
    const { container } = renderPage();

    expect(await screen.findByRole('heading', { name: 'Link expired' })).toBeTruthy();
    expect(screen.getByText(/Ask the workspace owner for a new link/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Select files' })).toBeNull();
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('shows a revoked state without upload controls', async () => {
    mocks.getSendMeLinkInfo.mockResolvedValue(activeInfo({ status: 'revoked' }));
    const { container } = renderPage();

    expect(await screen.findByRole('heading', { name: 'Link revoked' })).toBeTruthy();
    expect(screen.getByText(/can no longer accept files/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Select files' })).toBeNull();
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('shows a not-found state for an unknown link without redirecting to login', async () => {
    mocks.getSendMeLinkInfo.mockRejectedValue(new ApiError(
      404,
      JSON.stringify({ status: 404, msg: 'send_me_link_not_found' }),
      'send_me_link_not_found',
    ));
    const { container } = renderPage();

    expect(await screen.findByRole('heading', { name: 'Link not found' })).toBeTruthy();
    expect(screen.getByText(/doesn’t exist or has been removed/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Select files' })).toBeNull();
    expect(container.querySelector('input[type="file"]')).toBeNull();
    expect(window.location.pathname).not.toBe('/login');
  });

  it('refreshes link status when an upload is rejected after expiration or revocation', async () => {
    mocks.getSendMeLinkInfo
      .mockResolvedValueOnce(activeInfo())
      .mockResolvedValueOnce(activeInfo({ status: 'revoked' }));
    mocks.uploadSendMeFile.mockRejectedValueOnce(new ApiError(
      410,
      JSON.stringify({ status: 410, msg: 'send_me_link_revoked' }),
      'send_me_link_revoked',
    ));

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Send files' })).toBeTruthy();
    selectFiles([new File(['hello'], 'late.txt', { type: 'text/plain' })]);

    expect(await screen.findByRole('heading', { name: 'Link revoked' })).toBeTruthy();
    expect(mocks.getSendMeLinkInfo).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Select files' })).toBeNull();
  });
});
