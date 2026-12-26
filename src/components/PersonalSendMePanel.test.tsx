// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SendMeLink, SendMeLinkUpload } from '@/api';
import PersonalSendMePanel from '@/components/PersonalSendMePanel';
import { ToastProvider } from '@/hooks/ToastProvider';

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

function link(overrides: Partial<SendMeLink> = {}): SendMeLink {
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
    ...overrides,
  };
}

function upload(overrides: Partial<SendMeLinkUpload> = {}): SendMeLinkUpload {
  return {
    id: 'upload-1',
    link_id: 'personal-link-1',
    file_name: 'private-note.txt',
    size: 1024,
    uploaded_at: '2026-12-25T12:00:00Z',
    personal_file_id: 42,
    ...overrides,
  };
}

function renderPanel() {
  return render(
    <ToastProvider>
      <PersonalSendMePanel />
    </ToastProvider>,
  );
}

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
  apiMocks.listPersonalSendMeLinks.mockResolvedValue([]);
  apiMocks.listPersonalSendMeLinkUploads.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PersonalSendMePanel', () => {
  it('shows private storage wording and creates a personal link with folder and expiry', async () => {
    const user = userEvent.setup();
    const created = link({
      id: 'personal-link-new',
      destination_folder: '/Inbox/photos',
      sharing_link: 'https://files.example/send/private-token',
      expires_at: '2026-12-28T10:00:00Z',
      upload_count: 0,
    });
    apiMocks.createPersonalSendMeLink.mockResolvedValue(created);
    renderPanel();

    expect(screen.getByRole('heading', { name: 'Private storage' })).toBeTruthy();
    expect(screen.getByText(/Uploads appear in My Files under the destination folder/)).toBeTruthy();
    expect(await screen.findByText('No private storage send-me links')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Create private link' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Create private storage send-me link')).toBeTruthy();
    expect(within(dialog).getByText(/without signing in/)).toBeTruthy();
    expect(within(dialog).getByText('Folder in your private storage (My Files). Use / for the root folder.')).toBeTruthy();

    const folderInput = within(dialog).getByLabelText('Destination folder');
    await user.clear(folderInput);
    await user.type(folderInput, 'Inbox/photos');
    await user.click(within(dialog).getByRole('combobox', { name: 'Link expires in' }));
    await user.click(await screen.findByRole('option', { name: '7 days' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create private link' }));

    expect(apiMocks.createPersonalSendMeLink).toHaveBeenCalledWith({
      destination_folder: '/Inbox/photos',
      duration: '168h',
    });
    expect(await screen.findByText(/Private storage send-me link created/)).toBeTruthy();
    expect(screen.getByDisplayValue('https://files.example/send/private-token')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(await screen.findByText('/Inbox/photos')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
  });

  it('lists personal links, copies, shows upload history, and revokes them', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const active = link();
    const revoked = link({ status: 'revoked', revoked_at: '2026-12-26T10:00:00Z' });
    apiMocks.listPersonalSendMeLinks
      .mockResolvedValueOnce([active])
      .mockResolvedValue([revoked]);
    apiMocks.listPersonalSendMeLinkUploads.mockResolvedValue([upload()]);
    apiMocks.revokePersonalSendMeLink.mockResolvedValue(revoked);
    renderPanel();

    expect(await screen.findByText('/Inbox')).toBeTruthy();
    expect(screen.getByText('owner@example.com')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Copy link for /Inbox' }));
    expect(writeText).toHaveBeenCalledWith('https://files.example/send/token-1');

    const uploadHistory = screen.getByRole('button', { name: 'Upload history for /Inbox' });
    expect(uploadHistory.className).toContain('MuiButton-outlined');
    expect(uploadHistory.className).not.toContain('MuiButton-text');
    await user.click(uploadHistory);
    expect(apiMocks.listPersonalSendMeLinkUploads).toHaveBeenCalledWith('personal-link-1');
    expect(await screen.findByText('private-note.txt')).toBeTruthy();
    expect(screen.getByText('1 KB')).toBeTruthy();

    const revoke = screen.getByRole('button', { name: 'Revoke send-me link for /Inbox' });
    fireEvent.pointerDown(revoke, { button: 0, pointerId: 1, pointerType: 'touch' });
    await new Promise((resolve) => setTimeout(resolve, 1250));
    fireEvent.pointerUp(revoke, { button: 0, pointerId: 1, pointerType: 'touch' });

    expect(apiMocks.revokePersonalSendMeLink).toHaveBeenCalledWith('personal-link-1');
    expect(await screen.findByText('Send-me link revoked')).toBeTruthy();
    await waitFor(() => expect(apiMocks.listPersonalSendMeLinks).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText('Revoked')).toBeTruthy());
  });
});
