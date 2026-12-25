// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UploadItem } from '@/hooks/useUploadManager';

const mocks = vi.hoisted(() => ({
  deleteOldestVersionAndRetry: vi.fn(),
}));

vi.mock('@/hooks/useUploadManager', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useUploadManager')>();
  return {
    ...actual,
    useUploadManager: () => ({
      uploads: [uploadItem],
      activeCount: 0,
      pendingCount: 0,
      failedCount: 1,
      completedCount: 0,
      cancelUpload: vi.fn(),
      cancelAllUploads: vi.fn(),
      retryUpload: vi.fn(),
      retryFailedUploads: vi.fn(),
      deleteOldestVersionAndRetry: mocks.deleteOldestVersionAndRetry,
      removeUpload: vi.fn(),
      clearCompleted: vi.fn(),
    }),
  };
});

import UploadsPanel from '@/components/UploadsPanel';

const uploadItem: UploadItem = {
  id: 1,
  file: new File(['content'], 'report.pdf', { type: 'application/pdf' }),
  fileName: 'report.pdf',
  size: 2048,
  source: 'upload-page',
  target: { kind: 'personal' },
  status: 'error',
  progress: 0,
  error: 'Storage full',
  quotaRecovery: {
    current_bytes: 900,
    history_bytes: 900,
    total_bytes: 1800,
    incoming_bytes: 2048,
    max_bytes: 2000,
    remaining_bytes: 200,
    candidate: {
      version_id: 'version-1',
      file_id: '7',
      file_name: 'old.pdf',
      version_number: 2,
      size: 1000,
    },
  },
  createdAt: 1,
  updatedAt: 2,
};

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

describe('upload quota recovery confirmation', () => {
  it('requires a hold before deleting an old version and retrying', async () => {
    const user = userEvent.setup();
    mocks.deleteOldestVersionAndRetry.mockResolvedValue(true);

    render(<UploadsPanel />);

    await user.click(screen.getByRole('button', { name: 'Review limit' }));
    const confirm = await screen.findByRole('button', { name: 'Hold to delete and retry' });

    fireEvent.click(confirm);
    expect(mocks.deleteOldestVersionAndRetry).not.toHaveBeenCalled();

    expect(confirm.className).toContain('hold-confirm-button');
    await hold(confirm);

    await waitFor(() => {
      expect(mocks.deleteOldestVersionAndRetry).toHaveBeenCalledWith(1);
    });
  });
});
