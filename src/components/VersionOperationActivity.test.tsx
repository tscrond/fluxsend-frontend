// @vitest-environment jsdom

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VersionOperation, VersionOperationPage } from '@/api';
import VersionActivityPanel from '@/components/VersionActivityPanel';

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
) {
  return render(
    <VersionActivityPanel
      fileName="report.pdf"
      loadOperations={loadOperations}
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

describe('VersionActivityPanel', () => {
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

  it('shows loading and empty states', async () => {
    let resolveFirst!: (page: VersionOperationPage) => void;
    const loadOperations = vi.fn()
      .mockImplementationOnce(() => new Promise<VersionOperationPage>((resolve) => {
        resolveFirst = resolve;
      }))
      .mockResolvedValueOnce({ operations: [], next_cursor: undefined });

    renderActivity(loadOperations);
    expect(screen.queryByText('Loading activity…')).toBeNull();
    expect(await screen.findByText('Loading activity…', {}, { timeout: 1200 })).toBeTruthy();
    resolveFirst({ operations: [], next_cursor: undefined });
    expect(await screen.findByText('No recorded activity yet.', {}, { timeout: 1200 })).toBeTruthy();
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

});
