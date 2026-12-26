// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SendMeLink, SendMeLinkUpload } from '@/api';
import PersonalSendMePanel from '@/components/PersonalSendMePanel';
import { ToastProvider } from '@/hooks/ToastProvider';

vi.mock('@mui/material', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mui/material')>();
  return { ...actual, useMediaQuery: () => true };
});

const apiMocks = vi.hoisted(() => ({
  listPersonalSendMeLinks: vi.fn(),
  createPersonalSendMeLink: vi.fn(),
  revokePersonalSendMeLink: vi.fn(),
  listPersonalSendMeLinkUploads: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return { ...actual, ...apiMocks };
});

function personalLink(): SendMeLink {
  return {
    id: 'personal-link-1',
    workspace_id: null,
    scope: 'personal',
    created_by: 'user-1',
    created_by_email: 'owner@example.com',
    destination_folder: '/Inbox',
    sharing_token: 'token-1',
    sharing_link: 'https://files.example/send/token-1',
    status: 'active',
    expires_at: '2026-12-27T10:00:00Z',
    revoked_at: null,
    created_at: '2026-12-25T10:00:00Z',
    upload_count: 2,
    last_uploaded_at: '2026-12-25T12:00:00Z',
  };
}

function personalUpload(): SendMeLinkUpload {
  return {
    id: 'upload-1',
    link_id: 'personal-link-1',
    file_name: 'private-note.txt',
    size: 1024,
    uploaded_at: '2026-12-25T12:00:00Z',
    personal_file_id: 42,
  };
}

beforeEach(() => {
  apiMocks.listPersonalSendMeLinks.mockResolvedValue([personalLink()]);
  apiMocks.listPersonalSendMeLinkUploads.mockResolvedValue([personalUpload()]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Send-me links mobile layout', () => {
  it('uses stacked cards and mobile upload history without scrollable tables', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <PersonalSendMePanel />
      </ToastProvider>,
    );

    expect(await screen.findByText('/Inbox')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('Created by')).toBeTruthy();
    expect(screen.getByText('Uploads')).toBeTruthy();
    expect(screen.getByText('Expires')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy link for /Inbox' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Upload history for /Inbox' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Revoke send-me link for /Inbox' })).toBeTruthy();

    const uploadHistory = screen.getByRole('button', { name: 'Upload history for /Inbox' });
    expect(uploadHistory.className).toContain('MuiButton-outlined');
    expect(uploadHistory.className).not.toContain('MuiButton-text');
    await user.click(uploadHistory);
    expect(await screen.findByText('private-note.txt')).toBeTruthy();
    expect(screen.getByText(/1 KB/)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
