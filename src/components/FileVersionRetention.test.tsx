// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FileVersion, FileVersionRetention, WorkspaceFileVersionRetention } from '@/api';
import FileVersionHistoryDialog from '@/components/FileVersionHistoryDialog';

const currentVersion: FileVersion = {
  id: 'current',
  file_id: 'file-1',
  version_number: 1,
  size: 2048,
  mime_type: 'text/plain',
  checksum: 'checksum',
  created_at: '2026-12-25T09:30:00Z',
  is_current: true,
};

function policy(overrides: Partial<FileVersionRetention> = {}): FileVersionRetention {
  return {
    version_retention_seconds: 604800,
    version_retention_seconds_source: 'plan',
    version_retention_seconds_override: null,
    plan_version_retention_seconds: 604800,
    next_evaluation: 'deferred',
    updated_by: null,
    updated_at: null,
    ...overrides,
  };
}

function renderDialog(
  loadRetention?: () => Promise<FileVersionRetention>,
  updateRetention?: (seconds: number | null) => Promise<FileVersionRetention>,
) {
  return render(
    <FileVersionHistoryDialog
      open
      fileName="report.pdf"
      loadPage={vi.fn().mockResolvedValue({ versions: [currentVersion], next_cursor: undefined })}
      loadRetention={loadRetention}
      updateRetention={updateRetention}
      downloadUrl={(versionId) => `/download/${versionId}`}
      onClose={vi.fn()}
    />,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('FileVersionHistoryDialog retention', () => {
  it.each([
    {
      name: 'plan',
      value: policy({ version_retention_seconds: 90061 }),
      label: 'Plan default',
    },
    {
      name: 'workspace',
      value: {
        ...policy({
          version_retention_seconds: 90061,
          version_retention_seconds_source: 'workspace',
          plan_version_retention_seconds: 604800,
        }),
        workspace_id: 'workspace-1',
        file_id: 'file-1',
        workspace_version_retention_seconds: 90061,
      } satisfies WorkspaceFileVersionRetention,
      label: 'Workspace default',
    },
  ])('shows the inherited $name duration, source, and exact smaller units', async ({ value, label }) => {
    let resolveLoad!: (result: FileVersionRetention) => void;
    const loadRetention = vi.fn(() => new Promise<FileVersionRetention>((resolve) => {
      resolveLoad = resolve;
    }));
    renderDialog(loadRetention, vi.fn());

    expect(screen.getByText('Loading retention policy…')).toBeTruthy();
    await act(async () => resolveLoad(value));

    const section = await screen.findByRole('region', { name: 'Version retention' });
    expect(within(section).getByText('1 day 1 hour 1 minute 1 second')).toBeTruthy();
    expect(within(section).getByText(`Source: ${label}`)).toBeTruthy();
    expect(within(section).getByText(`This file currently inherits the ${label}.`)).toBeTruthy();
    expect(within(section).queryByRole('button', { name: 'Clear override' })).toBeNull();
    expect((within(section).getByRole('button', { name: 'Save override' }) as HTMLButtonElement).disabled)
      .toBe(true);
  });

  it('saves an explicit duration once, shows saving and success states, and refreshes audit details', async () => {
    const user = userEvent.setup();
    let resolveSave!: (result: FileVersionRetention) => void;
    const updateRetention = vi.fn(() => new Promise<FileVersionRetention>((resolve) => {
      resolveSave = resolve;
    }));
    renderDialog(
      vi.fn().mockResolvedValue(policy({
        version_retention_seconds: 86400,
        version_retention_seconds_source: 'file',
        version_retention_seconds_override: 86400,
      })),
      updateRetention,
    );

    const section = await screen.findByRole('region', { name: 'Version retention' });
    const duration = within(section).getByLabelText('Explicit duration');
    await user.clear(duration);
    await user.type(duration, '2');
    const save = within(section).getByRole('button', { name: 'Save override' });
    fireEvent.click(save);
    fireEvent.click(save);

    expect(updateRetention).toHaveBeenCalledTimes(1);
    expect(updateRetention).toHaveBeenCalledWith(172800);
    expect((save as HTMLButtonElement).disabled).toBe(true);
    expect(save.textContent).toContain('Saving…');
    expect((duration as HTMLInputElement).disabled).toBe(true);

    await act(async () => resolveSave(policy({
      version_retention_seconds: 172800,
      version_retention_seconds_source: 'file',
      version_retention_seconds_override: 172800,
      updated_by: 'admin-user-7',
      updated_at: '2026-12-25T11:05:00Z',
    })));

    expect(await screen.findByText(/File retention override saved for 2 days/)).toBeTruthy();
    expect(within(section).getByText('2 days')).toBeTruthy();
    expect(within(section).getByText('Source: File override')).toBeTruthy();
    expect(within(section).getByText(/by admin-user-7/)).toBeTruthy();
    expect(section.querySelector('time')?.getAttribute('dateTime')).toBe('2026-12-25T11:05:00Z');
    expect(screen.getByRole('list', { name: 'Version history for report.pdf' })).toBeTruthy();
  });

  it('clears an override to the inherited workspace policy', async () => {
    const user = userEvent.setup();
    const loadRetention = vi.fn().mockResolvedValue({
      ...policy({
        version_retention_seconds: 3600,
        version_retention_seconds_source: 'file',
        version_retention_seconds_override: 3600,
        plan_version_retention_seconds: 2592000,
      }),
      workspace_id: 'workspace-1',
      file_id: 'file-1',
      workspace_version_retention_seconds: 604800,
    } satisfies WorkspaceFileVersionRetention);
    const updateRetention = vi.fn().mockResolvedValue({
      ...policy({
        version_retention_seconds: 604800,
        version_retention_seconds_source: 'workspace',
        plan_version_retention_seconds: 2592000,
        updated_by: 'owner-user-1',
        updated_at: '2026-12-25T12:00:00Z',
      }),
      workspace_id: 'workspace-1',
      file_id: 'file-1',
      workspace_version_retention_seconds: 604800,
    } satisfies WorkspaceFileVersionRetention);
    renderDialog(loadRetention, updateRetention);

    const section = await screen.findByRole('region', { name: 'Version retention' });
    expect(within(section).getByText(
      'Clear the override to inherit the Workspace default (7 days).',
    )).toBeTruthy();
    await user.click(within(section).getByRole('button', { name: 'Clear override' }));

    expect(updateRetention).toHaveBeenCalledWith(null);
    expect(await screen.findByText(/File retention override cleared/)).toBeTruthy();
    expect(within(section).getByText('7 days')).toBeTruthy();
    expect(within(section).getByText('Source: Workspace default')).toBeTruthy();
    expect(within(section).queryByRole('button', { name: 'Clear override' })).toBeNull();
  });

  it('validates whole-unit duration bounds without sending invalid requests', async () => {
    const user = userEvent.setup();
    const updateRetention = vi.fn().mockResolvedValue(policy({
      version_retention_seconds: 31536000,
      version_retention_seconds_source: 'file',
      version_retention_seconds_override: 31536000,
    }));
    renderDialog(
      vi.fn().mockResolvedValue(policy({
        version_retention_seconds: 3601,
        version_retention_seconds_source: 'file',
        version_retention_seconds_override: 3601,
      })),
      updateRetention,
    );

    const section = await screen.findByRole('region', { name: 'Version retention' });
    const duration = within(section).getByLabelText('Explicit duration');
    const save = within(section).getByRole('button', { name: 'Save override' });
    fireEvent.change(duration, { target: { value: '3599' } });

    expect(within(section).getByText('Enter a whole number between 1 hour and 365 days.')).toBeTruthy();
    expect((duration as HTMLInputElement).getAttribute('aria-invalid')).toBe('true');
    expect((save as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(duration, { target: { value: '31536001' } });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    expect(updateRetention).not.toHaveBeenCalled();

    fireEvent.change(duration, { target: { value: '31536000' } });
    expect((save as HTMLButtonElement).disabled).toBe(false);
    await user.click(save);
    expect(updateRetention).toHaveBeenCalledWith(31536000);
    expect(await within(section).findByText('365 days')).toBeTruthy();
  });

  it('preserves the saved policy and draft after a failed update and allows retry', async () => {
    const user = userEvent.setup();
    const updateRetention = vi.fn().mockRejectedValue(new Error('Retention service unavailable'));
    renderDialog(
      vi.fn().mockResolvedValue(policy({
        version_retention_seconds: 3600,
        version_retention_seconds_source: 'file',
        version_retention_seconds_override: 3600,
        updated_by: 'owner-user-1',
        updated_at: '2026-12-24T10:00:00Z',
      })),
      updateRetention,
    );

    const section = await screen.findByRole('region', { name: 'Version retention' });
    const duration = within(section).getByLabelText('Explicit duration');
    await user.clear(duration);
    await user.type(duration, '3');
    await user.click(within(section).getByRole('button', { name: 'Save override' }));

    expect(await within(section).findByText('Retention service unavailable')).toBeTruthy();
    expect(within(section).getByText('1 hour')).toBeTruthy();
    expect(within(section).getByText('Source: File override')).toBeTruthy();
    expect((duration as HTMLInputElement).value).toBe('3');
    expect((within(section).getByRole('button', { name: 'Save override' }) as HTMLButtonElement).disabled)
      .toBe(false);
    expect(within(section).getByText(/by owner-user-1/)).toBeTruthy();
  });

  it('does not load or render retention without both authorized callbacks', async () => {
    renderDialog();

    expect(await screen.findByRole('list', { name: 'Version history for report.pdf' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Version retention' })).toBeNull();
  });
});
