// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SendMeLink, SendMeLinkUpload } from '@/api';
import WorkspaceSendMePanel from '@/components/WorkspaceSendMePanel';
import { ToastProvider } from '@/hooks/ToastProvider';

const apiMocks = vi.hoisted(() => ({
  listSendMeLinks: vi.fn(),
  createSendMeLink: vi.fn(),
  revokeSendMeLink: vi.fn(),
  listSendMeLinkUploads: vi.fn(),
}));

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return { ...actual, ...apiMocks };
});

function link(overrides: Partial<SendMeLink> = {}): SendMeLink {
  return {
    id: 'link-1',
    workspace_id: 'workspace-1',
    scope: 'workspace',
    created_by: 'user-1',
    created_by_email: 'owner@example.com',
    destination_folder: '/inbox',
    sharing_token: 'token-1',
    sharing_link: 'https://files.example/send/token-1',
    status: 'active',
    expires_at: '2026-12-27T10:00:00Z',
    revoked_at: null,
    created_at: '2026-12-25T10:00:00Z',
    upload_count: 3,
    last_uploaded_at: '2026-12-25T12:00:00Z',
    ...overrides,
  };
}

function upload(overrides: Partial<SendMeLinkUpload> = {}): SendMeLinkUpload {
  return {
    id: 'upload-1',
    link_id: 'link-1',
    file_name: 'notes.txt',
    size: 2048,
    uploaded_at: '2026-12-25T12:00:00Z',
    ...overrides,
  };
}

function renderPanel() {
  return render(
    <ToastProvider>
      <WorkspaceSendMePanel workspaceId="workspace-1" />
    </ToastProvider>,
  );
}

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
  apiMocks.listSendMeLinks.mockResolvedValue([]);
  apiMocks.listSendMeLinkUploads.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WorkspaceSendMePanel', () => {
  it('lists active, expired, and revoked links with upload counts and upload history', async () => {
    const user = userEvent.setup();
    apiMocks.listSendMeLinks.mockResolvedValue([
      link({ id: 'link-1', destination_folder: '/uploads', upload_count: 3 }),
      link({
        id: 'link-2',
        destination_folder: '/archive',
        status: 'expired',
        expires_at: '2026-12-01T10:00:00Z',
        upload_count: 1,
      }),
      link({
        id: 'link-3',
        destination_folder: '/',
        status: 'revoked',
        expires_at: null,
        revoked_at: '2026-12-24T10:00:00Z',
        upload_count: 0,
      }),
    ]);
    apiMocks.listSendMeLinkUploads
      .mockResolvedValueOnce([upload()]);

    renderPanel();

    expect(await screen.findByText('Active')).toBeTruthy();
    expect(screen.getByText('Expired')).toBeTruthy();
    expect(screen.getByText('Revoked')).toBeTruthy();
    expect(screen.getByText('/uploads')).toBeTruthy();
    expect(screen.getByText('/archive')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('0')).toBeTruthy();
    expect(screen.getByText('Never')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Copy link for /archive' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Copy link for /' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Revoke send-me link for /' }) as HTMLButtonElement).disabled).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Upload history for /uploads' }));

    expect(apiMocks.listSendMeLinkUploads).toHaveBeenCalledWith('workspace-1', 'link-1');
    expect(await screen.findByText('notes.txt')).toBeTruthy();
    expect(screen.getByText('2 KB')).toBeTruthy();

    apiMocks.listSendMeLinkUploads.mockResolvedValueOnce([]);
    await user.click(screen.getByRole('button', { name: 'Upload history for /' }));
    expect(await screen.findByText('No uploads yet')).toBeTruthy();
  });

  it('creates a link with a normalized folder and selected expiration', async () => {
    const user = userEvent.setup();
    const created = link({
      id: 'link-new',
      destination_folder: '/incoming',
      sharing_link: 'https://files.example/send/new-token',
      expires_at: '2026-12-28T10:00:00Z',
      upload_count: 0,
    });
    apiMocks.createSendMeLink.mockResolvedValue(created);
    renderPanel();

    await screen.findByText('No send-me links');
    await user.click(screen.getByRole('button', { name: 'Create link' }));
    const dialog = screen.getByRole('dialog');
    const folderInput = within(dialog).getByLabelText('Destination folder');
    await user.clear(folderInput);
    await user.type(folderInput, 'incoming');
    await user.click(within(dialog).getByRole('combobox', { name: 'Link expires in' }));
    await user.click(await screen.findByRole('option', { name: '7 days' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create link' }));

    expect(apiMocks.createSendMeLink).toHaveBeenCalledWith('workspace-1', {
      destination_folder: '/incoming',
      duration: '168h',
    });
    expect(await screen.findByText(/Copy the link and share it/)).toBeTruthy();
    expect(screen.getByDisplayValue('https://files.example/send/new-token')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(await screen.findByText('/incoming')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
  });

  it('creates a root link that never expires without sending empty fields', async () => {
    const user = userEvent.setup();
    apiMocks.createSendMeLink.mockResolvedValue(link({ id: 'link-new', expires_at: null }));
    renderPanel();

    await screen.findByText('No send-me links');
    await user.click(screen.getByRole('button', { name: 'Create link' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('combobox', { name: 'Link expires in' }));
    await user.click(await screen.findByRole('option', { name: 'Never' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create link' }));

    expect(apiMocks.createSendMeLink).toHaveBeenCalledWith('workspace-1', {});
    expect(await screen.findByText('Never expires')).toBeTruthy();
  });

  it('copies an active link with feedback', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    apiMocks.listSendMeLinks.mockResolvedValue([link()]);
    renderPanel();

    await user.click(await screen.findByRole('button', { name: 'Copy link for /inbox' }));

    expect(writeText).toHaveBeenCalledWith('https://files.example/send/token-1');
    expect(await screen.findByText('Send-me link copied')).toBeTruthy();
  });

  it('revokes a link with hold-to-confirm and refreshes the list', async () => {
    const active = link();
    const revoked = link({ status: 'revoked', revoked_at: '2026-12-26T10:00:00Z' });
    apiMocks.listSendMeLinks
      .mockResolvedValueOnce([active])
      .mockResolvedValue([revoked]);
    apiMocks.revokeSendMeLink.mockResolvedValue(revoked);
    renderPanel();

    const revoke = await screen.findByRole('button', { name: 'Revoke send-me link for /inbox' });
    fireEvent.pointerDown(revoke, { button: 0, pointerId: 1, pointerType: 'touch' });
    await new Promise((resolve) => setTimeout(resolve, 1250));
    fireEvent.pointerUp(revoke, { button: 0, pointerId: 1, pointerType: 'touch' });

    expect(apiMocks.revokeSendMeLink).toHaveBeenCalledWith('workspace-1', 'link-1');
    expect(await screen.findByText('Send-me link revoked')).toBeTruthy();
    await waitFor(() => expect(apiMocks.listSendMeLinks).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText('Revoked')).toBeTruthy());
    await waitFor(() => expect(
      (screen.getByRole('button', { name: 'Revoke send-me link for /inbox' }) as HTMLButtonElement).disabled,
    ).toBe(true));
  });

  it('shows an error instead of an empty list when the workspace is forbidden', async () => {
    apiMocks.listSendMeLinks.mockRejectedValue(new Error('Forbidden'));
    renderPanel();

    expect(await screen.findByText('Forbidden')).toBeTruthy();
    const alerts = screen.getAllByRole('alert');
    expect(alerts.some((alert) => alert.textContent?.includes('Forbidden'))).toBe(true);
    expect(screen.queryByText('No send-me links')).toBeNull();
  });
});
