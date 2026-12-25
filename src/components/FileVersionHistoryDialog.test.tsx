// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type FileVersion } from '@/api';
import FileVersionHistoryDialog from '@/components/FileVersionHistoryDialog';

type DialogProps = ComponentProps<typeof FileVersionHistoryDialog>;

const createdAt = '2026-02-03T04:05:06.000Z';

function version(overrides: Partial<FileVersion> & Pick<FileVersion, 'id' | 'version_number'>): FileVersion {
  return {
    file_id: 'file-1',
    size: 2048,
    mime_type: 'text/plain',
    checksum: 'checksum',
    created_at: createdAt,
    is_current: false,
    ...overrides,
  };
}

function renderDialog(
  versions: FileVersion[],
  overrides: Partial<DialogProps> = {},
  pages: FileVersion[][] = [],
) {
  const loadPage = vi.fn();
  for (const page of pages) {
    loadPage.mockResolvedValueOnce({ versions: page, next_cursor: undefined });
  }
  loadPage.mockResolvedValue({ versions, next_cursor: undefined });
  const props: DialogProps = {
    open: true,
    fileName: 'report.pdf',
    loadPage,
    downloadUrl: (versionId) => `/download/${versionId}`,
    onClose: vi.fn(),
    ...overrides,
  };
  const result = render(<FileVersionHistoryDialog {...props} />);
  return { ...result, props, loadPage };
}

async function findHistory() {
  return screen.findByRole('list', { name: 'Version history for report.pdf' });
}

async function waitForDialogToClose(titleId: string) {
  await waitFor(() => {
    expect(document.querySelector(`[role="dialog"][aria-labelledby="${titleId}"]`)).toBeNull();
  });
}

async function holdToConfirm(button: HTMLElement) {
  fireEvent.pointerDown(button, { button: 0, pointerId: 1, pointerType: 'mouse' });
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 1250));
  });
  fireEvent.pointerUp(button, { button: 0, pointerId: 1, pointerType: 'mouse' });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('FileVersionHistoryDialog navigation', () => {
  it('keeps quick history controls separate from retention and activity', async () => {
    const current = version({ id: 'current-id', version_number: 2, is_current: true });
    const older = version({ id: 'old-id', version_number: 1 });
    render(
      <MemoryRouter>
        <FileVersionHistoryDialog
          open
          fileName="report.pdf"
          loadPage={vi.fn().mockResolvedValue({ versions: [current, older], next_cursor: undefined })}
          downloadUrl={(versionId) => `/download/${versionId}`}
          deleteVersion={vi.fn()}
          updateVersionComment={vi.fn()}
          manageVersioningHref="/versioning?scope=personal&file=42"
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(await findHistory()).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Versioning' }).getAttribute('href'))
      .toBe('/versioning?scope=personal&file=42');
    expect(screen.queryByRole('region', { name: 'Version retention' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Version activity for report.pdf' })).toBeNull();
  });
});

describe('FileVersionHistoryDialog deletion', () => {
  it('only exposes delete for eligible non-current versions in history with another version', async () => {
    const current = version({ id: 'v3', version_number: 3, is_current: true, can_delete: true });
    const protectedVersion = version({ id: 'v2', version_number: 2, can_delete: false });
    const eligible = version({ id: 'v1', version_number: 1, can_delete: true });
    const { unmount } = renderDialog([current, protectedVersion, eligible], {
      deleteVersion: vi.fn(),
    });

    await findHistory();
    expect(screen.queryByRole('button', { name: 'Delete version 3' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete version 2' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete version 1' })).toBeTruthy();

    unmount();
    renderDialog([current], { deleteVersion: vi.fn() });
    await findHistory();
    expect(screen.queryByRole('button', { name: /Delete version/ })).toBeNull();
  });

  it('confirms the exact version and cancel makes no request or change', async () => {
    const user = userEvent.setup();
    const current = version({ id: 'v2', version_number: 2, is_current: true });
    const older = version({ id: 'v1', version_number: 1, size: 2048 });
    const deleteVersion = vi.fn().mockResolvedValue(undefined);
    const { loadPage } = renderDialog([current, older], { deleteVersion });

    await findHistory();
    await user.click(screen.getByRole('button', { name: 'Delete version 1' }));

    const confirm = await screen.findByRole('dialog', { name: 'Delete version v1?' });
    expect(confirm.textContent).toContain('report.pdf');
    expect(confirm.textContent).toContain('2 KB');
    expect(confirm.textContent).toContain('Deletion is permanent and releases retained storage');
    expect(confirm.textContent).not.toBe('');
    expect(confirm.textContent).toContain('2026');
    await waitFor(() => {
      expect(document.activeElement).toBe(within(confirm).getByRole('button', { name: 'Cancel' }));
    });

    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));

    await waitForDialogToClose('delete-version-title');
    expect(deleteVersion).not.toHaveBeenCalled();
    expect(loadPage).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Delete version 1' })).toBeTruthy();
  });

  it('sends exactly one pending request and refreshes history while preserving the current file', async () => {
    const user = userEvent.setup();
    let resolveDelete!: () => void;
    const deleteVersion = vi.fn(() => new Promise<void>((resolve) => {
      resolveDelete = resolve;
    }));
    const current = version({ id: 'current-id', version_number: 2, is_current: true });
    const older = version({ id: 'old-id', version_number: 1 });
    const { loadPage } = renderDialog(
      [current, older],
      { deleteVersion },
      [[current, older], [current]],
    );

    await findHistory();
    expect(screen.getByRole('link', { name: 'Download version 2' }).getAttribute('href'))
      .toBe('/download/current-id');
    await user.click(screen.getByRole('button', { name: 'Delete version 1' }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete version v1?' });
    const deleteButton = within(confirm).getByRole('button', { name: 'Hold to delete version' });

    await holdToConfirm(deleteButton);

    expect(deleteVersion).toHaveBeenCalledTimes(1);
    expect(deleteVersion).toHaveBeenCalledWith(older);
    expect((deleteButton as HTMLButtonElement).disabled).toBe(true);
    expect(deleteButton.textContent).toContain('Deleting…');
    expect(loadPage).toHaveBeenCalledTimes(1);

    await act(async () => resolveDelete());

    expect(await screen.findByText(/Version v1 was permanently deleted/)).toBeTruthy();
    expect(loadPage).toHaveBeenCalledTimes(2);
    await waitForDialogToClose('delete-version-title');
    expect(screen.queryByText('v1')).toBeNull();
    expect(screen.getByRole('link', { name: 'Download version 2' }).getAttribute('href'))
      .toBe('/download/current-id');
  });

  it.each([404, 409])('refreshes without retrying another version after a %i response', async (status) => {
    const user = userEvent.setup();
    const current = version({ id: 'current-id', version_number: 3, is_current: true });
    const stale = version({ id: 'stale-id', version_number: 2 });
    const other = version({ id: 'other-id', version_number: 1 });
    const deleteVersion = vi.fn().mockRejectedValue(
      new ApiError(status, JSON.stringify({ msg: 'version_changed' }), 'Version changed'),
    );
    const { loadPage } = renderDialog(
      [current, stale, other],
      { deleteVersion },
      [[current, stale, other], [current, other]],
    );

    await findHistory();
    await user.click(screen.getByRole('button', { name: 'Delete version 2' }));
    await holdToConfirm(screen.getByRole('button', { name: 'Hold to delete version' }));

    expect(await screen.findByText(/Version history has been refreshed/)).toBeTruthy();
    expect(deleteVersion).toHaveBeenCalledTimes(1);
    expect(deleteVersion).toHaveBeenCalledWith(stale);
    expect(loadPage).toHaveBeenCalledTimes(2);
    await waitForDialogToClose('delete-version-title');
    expect(screen.queryByRole('button', { name: 'Delete version 2' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete version 1' })).toBeTruthy();
    expect(screen.queryByText(/could not delete|failed to delete/i)).toBeNull();
  });

  it('keeps the row after another failure and allows an affirmative retry', async () => {
    const user = userEvent.setup();
    const current = version({ id: 'current-id', version_number: 2, is_current: true });
    const older = version({ id: 'old-id', version_number: 1 });
    const deleteVersion = vi.fn()
      .mockRejectedValueOnce(new Error('Storage delete failed'))
      .mockResolvedValueOnce(undefined);
    const { loadPage } = renderDialog(
      [current, older],
      { deleteVersion },
      [[current, older], [current]],
    );

    const history = await findHistory();
    await user.click(screen.getByRole('button', { name: 'Delete version 1' }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete version v1?' });
    await holdToConfirm(within(confirm).getByRole('button', { name: 'Hold to delete version' }));

    const error = await within(confirm).findByText('Storage delete failed');
    expect(error.textContent).toBe('Storage delete failed');
    expect(deleteVersion).toHaveBeenCalledTimes(1);
    expect(loadPage).toHaveBeenCalledTimes(1);
    expect(within(history).getByText('v1')).toBeTruthy();
    expect(within(history).getByLabelText('Delete version 1')).toBeTruthy();
    const retryButton = within(confirm).getByRole('button', { name: 'Hold to delete version' });
    expect((retryButton as HTMLButtonElement).disabled).toBe(false);

    await holdToConfirm(retryButton);

    expect(await screen.findByText(/Version v1 was permanently deleted/)).toBeTruthy();
    expect(deleteVersion).toHaveBeenCalledTimes(2);
    expect(loadPage).toHaveBeenCalledTimes(2);
    await waitForDialogToClose('delete-version-title');
  });
});

describe('FileVersionHistoryDialog comments', () => {
  it('shows comment text and an empty state to viewers without editing controls', async () => {
    const literalText = 'Ship <script>alert("not markup")</script>';
    const current = version({ id: 'current-id', version_number: 2, is_current: true });
    const older = version({ id: 'old-id', version_number: 1, comment: literalText });
    renderDialog([current, older]);

    const history = await findHistory();

    expect(within(history).getByText(literalText).textContent).toBe(literalText);
    expect(document.querySelector('script')).toBeNull();
    expect(within(history).getByText('No comment')).toBeTruthy();
    expect(within(history).queryByRole('button', { name: /comment for version/ })).toBeNull();
  });

  it('focuses the editor, saves once with the expected current version, and refreshes without creating a version', async () => {
    const user = userEvent.setup();
    let resolveSave!: () => void;
    const updateVersionComment = vi.fn(() => new Promise<void>((resolve) => {
      resolveSave = resolve;
    }));
    const current = version({ id: 'current-id', version_number: 2, is_current: true });
    const older = version({ id: 'old-id', version_number: 1 });
    const saved = { ...older, comment: 'Ready for review' };
    const { loadPage } = renderDialog(
      [current, older],
      { updateVersionComment },
      [[current, older], [current, saved]],
    );

    await findHistory();
    await user.click(screen.getByRole('button', { name: 'Add comment for version 1' }));

    const editor = await screen.findByRole('dialog', { name: 'Add comment for version v1' });
    const textbox = within(editor).getByLabelText('Comment') as HTMLTextAreaElement;
    await waitFor(() => expect(document.activeElement).toBe(textbox));
    await user.type(textbox, '  Ready for review  ');
    const saveButton = within(editor).getByRole('button', { name: 'Save comment' });
    fireEvent.click(saveButton);
    fireEvent.click(saveButton);

    expect(updateVersionComment).toHaveBeenCalledTimes(1);
    expect(updateVersionComment).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'old-id' }),
      'Ready for review',
      'current-id',
    );
    expect((saveButton as HTMLButtonElement).disabled).toBe(true);
    expect(saveButton.textContent).toContain('Saving…');
    expect((textbox as HTMLTextAreaElement).disabled).toBe(true);
    expect(loadPage).toHaveBeenCalledTimes(1);

    await act(async () => resolveSave());

    expect(await screen.findByText('Comment saved for version v1.')).toBeTruthy();
    expect(loadPage).toHaveBeenCalledTimes(2);
    await waitForDialogToClose('edit-version-comment-title');
    const history = screen.getByRole('list', { name: 'Version history for report.pdf' });
    expect(within(history).getByText('Ready for review')).toBeTruthy();
    expect(within(history).getAllByRole('link', { name: /Download version/ })).toHaveLength(2);
  });

  it('updates an existing comment and preserves the version list', async () => {
    const user = userEvent.setup();
    const current = version({ id: 'current-id', version_number: 2, is_current: true });
    const older = version({ id: 'old-id', version_number: 1, comment: 'First draft' });
    const updated = { ...older, comment: 'Approved copy' };
    const updateVersionComment = vi.fn().mockResolvedValue(undefined);
    const { loadPage } = renderDialog(
      [current, older],
      { updateVersionComment },
      [[current, older], [current, updated]],
    );

    await findHistory();
    await user.click(screen.getByRole('button', { name: 'Edit comment for version 1' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit comment for version v1' });
    const textbox = within(editor).getByLabelText('Comment');
    await user.clear(textbox);
    await user.type(textbox, 'Approved copy');
    await user.click(within(editor).getByRole('button', { name: 'Save comment' }));

    expect(await screen.findByText('Comment saved for version v1.')).toBeTruthy();
    expect(updateVersionComment).toHaveBeenCalledTimes(1);
    expect(updateVersionComment).toHaveBeenCalledWith(older, 'Approved copy', 'current-id');
    expect(loadPage).toHaveBeenCalledTimes(2);
    await waitForDialogToClose('edit-version-comment-title');
    const history = screen.getByRole('list', { name: 'Version history for report.pdf' });
    expect(within(history).getByText('Approved copy')).toBeTruthy();
    expect(within(history).getAllByRole('link', { name: /Download version/ })).toHaveLength(2);
  });

  it('clears a comment with an empty string', async () => {
    const user = userEvent.setup();
    const current = version({ id: 'current-id', version_number: 2, is_current: true });
    const older = version({ id: 'old-id', version_number: 1, comment: 'Remove this note' });
    const cleared = { ...older, comment: undefined };
    const updateVersionComment = vi.fn().mockResolvedValue(undefined);
    const { loadPage } = renderDialog(
      [current, older],
      { updateVersionComment },
      [[current, older], [current, cleared]],
    );

    await findHistory();
    await user.click(screen.getByRole('button', { name: 'Edit comment for version 1' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit comment for version v1' });
    await user.click(within(editor).getByRole('button', { name: 'Clear comment' }));

    expect(await screen.findByText('Comment cleared for version v1.')).toBeTruthy();
    expect(updateVersionComment).toHaveBeenCalledTimes(1);
    expect(updateVersionComment).toHaveBeenCalledWith(older, '', 'current-id');
    expect(loadPage).toHaveBeenCalledTimes(2);
    await waitForDialogToClose('edit-version-comment-title');
    const history = screen.getByRole('list', { name: 'Version history for report.pdf' });
    expect(within(history).getAllByText('No comment')).toHaveLength(2);
  });

  it('validates comment length without sending a request', async () => {
    const user = userEvent.setup();
    const current = version({ id: 'current-id', version_number: 2, is_current: true });
    const updateVersionComment = vi.fn().mockResolvedValue(undefined);
    renderDialog([current], { updateVersionComment });

    await findHistory();
    await user.click(screen.getByRole('button', { name: 'Add comment for version 2' }));
    const editor = await screen.findByRole('dialog', { name: 'Add comment for version v2' });
    const textbox = within(editor).getByLabelText('Comment');
    fireEvent.change(textbox, { target: { value: 'a'.repeat(281) } });

    expect(within(editor).getByText('Comments can be at most 280 characters.')).toBeTruthy();
    expect((within(editor).getByRole('button', { name: 'Save comment' }) as HTMLButtonElement).disabled)
      .toBe(true);
    expect(updateVersionComment).not.toHaveBeenCalled();
  });

  it('preserves the saved text and draft on failure and exposes a recoverable error', async () => {
    const user = userEvent.setup();
    const current = version({ id: 'current-id', version_number: 2, is_current: true });
    const older = version({ id: 'old-id', version_number: 1, comment: 'Keep me' });
    const updateVersionComment = vi.fn().mockRejectedValue(new Error('Comment service unavailable'));
    const { loadPage } = renderDialog([current, older], { updateVersionComment });

    const history = await findHistory();
    await user.click(screen.getByRole('button', { name: 'Edit comment for version 1' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit comment for version v1' });
    const textbox = within(editor).getByLabelText('Comment');
    await user.clear(textbox);
    await user.type(textbox, 'Unsaved change');
    await user.click(within(editor).getByRole('button', { name: 'Save comment' }));

    expect(await within(editor).findByText('Comment service unavailable')).toBeTruthy();
    expect(within(history).getByText('Keep me')).toBeTruthy();
    expect((textbox as HTMLTextAreaElement).value).toBe('Unsaved change');
    expect((within(editor).getByRole('button', { name: 'Save comment' }) as HTMLButtonElement).disabled)
      .toBe(false);
    expect(updateVersionComment).toHaveBeenCalledTimes(1);
    expect(loadPage).toHaveBeenCalledTimes(1);
  });
});
