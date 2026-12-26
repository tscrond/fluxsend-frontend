// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SharedFile } from '@/api';
import SharedPage from '@/pages/SharedPage';
import { ToastProvider } from '@/hooks/ToastProvider';

const apiMocks = vi.hoisted(() => ({
  getSharedByUser: vi.fn(),
  revokeShare: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return { ...actual, ...apiMocks };
});

function sharedFile(overrides: Partial<SharedFile> = {}): SharedFile {
  return {
    file_name: 'reports/quarterly.pdf',
    file_type: 'application/pdf',
    size: 2048,
    shared_by: 'owner@example.com',
    shared_for: 'member@example.com',
    sharing_token: 'share-token',
    sharing_link: 'https://files.example/share/share-token',
    embed_link: 'https://files.example/embed/share-token',
    created_at: '2026-12-01T10:00:00Z',
    expires_at: '2099-01-01T00:00:00Z',
    seen: false,
    ...overrides,
  };
}

beforeEach(() => {
  apiMocks.getSharedByUser.mockResolvedValue({ files: [sharedFile()] });
  apiMocks.revokeShare.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('SharedPage embed links', () => {
  it('lets owners copy an embed link for active shares', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    render(
      <ToastProvider>
        <SharedPage />
      </ToastProvider>,
    );

    const button = await screen.findByRole('button', {
      name: 'Copy embed link for reports/quarterly.pdf',
    });
    await user.click(button);

    expect(writeText).toHaveBeenCalledWith('https://files.example/embed/share-token');
    await waitFor(() => expect(button.textContent).toContain('Link copied'));
  });

  it('falls back to the app origin embed path when the API omits embed_link', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    apiMocks.getSharedByUser.mockResolvedValue({
      files: [sharedFile({ embed_link: undefined, sharing_token: 'fallback-token' })],
    });

    render(
      <ToastProvider>
        <SharedPage />
      </ToastProvider>,
    );

    await user.click(await screen.findByRole('button', {
      name: 'Copy embed link for reports/quarterly.pdf',
    }));

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/embed/fallback-token`);
  });
});
