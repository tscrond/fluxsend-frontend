// @vitest-environment jsdom

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FileVersion, VersionOperation, VersionOperationPage } from '@/api';
import FileVersionHistoryDialog from '@/components/FileVersionHistoryDialog';

const versions: FileVersion[] = [
  {
    id: 'current',
    file_id: '42',
    version_number: 2,
    size: 10,
    mime_type: 'text/plain',
    checksum: 'new',
    created_at: '2026-12-25T11:00:00Z',
    is_current: true,
  },
  {
    id: 'old',
    file_id: '42',
    version_number: 1,
    size: 10,
    mime_type: 'text/plain',
    checksum: 'old',
    created_at: '2026-12-24T11:00:00Z',
    is_current: false,
  },
];

function operation(overrides: Partial<VersionOperation>): VersionOperation {
  return {
    id: 'operation-1',
    actor_kind: 'session',
    actor_id: 'user-1',
    actor_display: 'Ada Lovelace',
    action: 'restore',
    outcome: 'succeeded',
    reason: 'version_restored',
    created_at: '2026-12-25T11:05:00Z',
    correlation_id: 'request-1',
    detail: {},
    source_version_number: 1,
    result_version_number: 3,
    ...overrides,
  };
}

function renderActivity(
  loadOperations: (cursor?: string) => Promise<VersionOperationPage>,
  extra: Partial<React.ComponentProps<typeof FileVersionHistoryDialog>> = {},
) {
  return render(
    <FileVersionHistoryDialog
      open
      fileName="report.pdf"
      loadPage={vi.fn().mockResolvedValue({ versions })}
      loadOperations={loadOperations}
      downloadUrl={(versionId) => `/download/${versionId}`}
      onClose={vi.fn()}
      {...extra}
    />,
  );
}

async function findActivity() {
  return screen.findByRole('list', { name: 'Version activity for report.pdf' });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('FileVersionHistoryDialog activity', () => {
  it('renders newest-first human-readable activity without exposing detail payloads', async () => {
    const newest = operation({
      id: 'newest',
      actor_kind: 'api_key',
      actor_id: 'api-key-stable-id',
      actor_display: 'Deploy key (abcd1234…)',
      action: 'delete',
      outcome: 'denied',
      reason: 'forbidden',
      created_at: '2026-12-25T11:10:00Z',
      detail: { forbidden_secret_text: 'MUST_NOT_RENDER' },
    });
    const older = operation({ id: 'older' });
    const loadOperations = vi.fn().mockResolvedValue({
      operations: [newest, older],
      next_cursor: undefined,
    });

    renderActivity(loadOperations);

    const activity = await findActivity();
    const rows = within(activity).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Deploy key (abcd1234…)');
    expect(rows[0].textContent).toContain('Deleted a version');
    expect(rows[0].textContent).toContain('Denied');
    expect(rows[0].textContent).toContain('Permission denied');
    expect(rows[0].textContent).toContain('v1 → v3');
    expect(rows[0].querySelector('time')?.getAttribute('dateTime')).toBe(newest.created_at);
    expect(rows[1].textContent).toContain('Restored a version');
    expect(activity.textContent).not.toContain('MUST_NOT_RENDER');
  });

  it('loads and appends older activity in server order', async () => {
    const user = userEvent.setup();
    const loadOperations = vi.fn()
      .mockResolvedValueOnce({
        operations: [operation({ id: 'new' })],
        next_cursor: 'page-2',
      })
      .mockResolvedValueOnce({
        operations: [operation({ id: 'old', action: 'comment_update', outcome: 'succeeded' })],
        next_cursor: undefined,
      });

    renderActivity(loadOperations);
    const activity = await findActivity();
    await user.click(within(activity).getByRole('button', { name: 'Load older activity' }));

    await waitFor(() => expect(loadOperations).toHaveBeenCalledWith('page-2'));
    const rows = within(activity).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Restored a version');
    expect(rows[1].textContent).toContain('Updated a comment');
    expect(within(activity).queryByRole('button', { name: 'Load older activity' })).toBeNull();
  });

  it('shows loading and empty states independently of versions', async () => {
    let resolveFirst!: (page: VersionOperationPage) => void;
    const loadOperations = vi.fn()
      .mockImplementationOnce(() => new Promise<VersionOperationPage>((resolve) => {
        resolveFirst = resolve;
      }))
      .mockResolvedValueOnce({ operations: [], next_cursor: undefined });

    renderActivity(loadOperations);
    expect(screen.getByText('Loading activity…')).toBeTruthy();
    resolveFirst({ operations: [], next_cursor: undefined });
    expect(await screen.findByText('No recorded activity yet.')).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Version history for report.pdf' })).toBeTruthy();
  });

  it('offers an activity-only retry after a load error', async () => {
    const user = userEvent.setup();
    const loadOperations = vi.fn()
      .mockRejectedValueOnce(new Error('Activity unavailable'))
      .mockResolvedValueOnce({ operations: [operation({ id: 'recovered' })], next_cursor: undefined });
    renderActivity(loadOperations);

    expect(await screen.findByText('Activity unavailable')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Retry activity' }));

    expect(await findActivity()).toBeTruthy();
    expect(loadOperations).toHaveBeenCalledTimes(2);
  });

  it('keeps existing version controls intact while activity stays read-only', async () => {
    const loadOperations = vi.fn().mockResolvedValue({ operations: [operation({})], next_cursor: undefined });
    const deleteVersion = vi.fn().mockResolvedValue(undefined);
    renderActivity(loadOperations, {
      deleteVersion,
      updateVersionComment: vi.fn().mockResolvedValue(undefined),
    });

    const activity = await findActivity();
    expect(within(activity).queryByRole('button', { name: /delete|restore|comment/i })).toBeNull();
    const history = await screen.findByRole('list', { name: 'Version history for report.pdf' });
    expect(within(history).getByRole('button', { name: 'Delete version 1' })).toBeTruthy();
    expect(within(history).getByRole('button', { name: 'Add comment for version 1' })).toBeTruthy();
  });
});
