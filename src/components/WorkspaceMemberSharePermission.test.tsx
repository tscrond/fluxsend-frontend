// @vitest-environment jsdom

import { useState } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MemberSharePermission, WorkspaceMember } from '@/api';
import WorkspaceMemberSharePermission from '@/components/WorkspaceMemberSharePermission';
import { ToastProvider } from '@/hooks/ToastProvider';

const changePermission = vi.hoisted(() => vi.fn());

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>();
  return { ...actual, changeMemberSharePermission: changePermission };
});

function member(overrides: Partial<WorkspaceMember> = {}): WorkspaceMember {
  return {
    user_id: 'user-2',
    email: 'member@example.com',
    role: 'viewer',
    joined_at: '2026-12-01T10:00:00Z',
    can_share: false,
    share_permission_override: null,
    ...overrides,
  };
}

function Harness({ initial }: { initial: WorkspaceMember }) {
  const [current, setCurrent] = useState(initial);
  return (
    <WorkspaceMemberSharePermission
      workspaceId="workspace-1"
      member={current}
      onUpdated={setCurrent}
    />
  );
}

function renderControl(value: WorkspaceMember) {
  return render(
    <ToastProvider>
      <Harness initial={value} />
    </ToastProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WorkspaceMemberSharePermission', () => {
  it('shows the viewer role default and grants an explicit override', async () => {
    const user = userEvent.setup();
    changePermission.mockResolvedValue({
      workspace_id: 'workspace-1',
      user_id: 'user-2',
      can_share: true,
      share_permission_override: true,
    } satisfies MemberSharePermission);
    renderControl(member());

    expect(screen.getByText('viewer role default: sharing not allowed')).toBeTruthy();
    await user.click(screen.getByRole('combobox', { name: 'Share files for member@example.com' }));
    await user.click(await screen.findByRole('option', { name: 'Allow sharing (explicit)' }));

    expect(changePermission).toHaveBeenCalledWith('workspace-1', 'user-2', true);
    expect(await screen.findByText('Explicit override: sharing allowed')).toBeTruthy();
  });

  it('shows an explicit block distinct from an admin role default', async () => {
    renderControl(member({
      role: 'admin',
      can_share: false,
      share_permission_override: false,
    }));

    expect(screen.getByText('Explicit override: sharing blocked')).toBeTruthy();
    expect(screen.queryByText(/admin role default/i)).toBeNull();
  });

  it('shows an admin/editor role default without inventing an override', () => {
    renderControl(member({
      role: 'editor',
      can_share: true,
      share_permission_override: null,
    }));

    expect(screen.getByText('editor role default: sharing allowed')).toBeTruthy();
  });

  it('keeps owner capability immutable and exposes no override control', () => {
    renderControl(member({
      role: 'owner',
      can_share: true,
      share_permission_override: null,
    }));

    expect(screen.getByText('Always allowed')).toBeTruthy();
    expect(screen.getByText('Owner capability cannot be changed.')).toBeTruthy();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('restores the role default by sending null', async () => {
    const user = userEvent.setup();
    changePermission.mockResolvedValue({
      workspace_id: 'workspace-1',
      user_id: 'user-2',
      can_share: false,
      share_permission_override: null,
    } satisfies MemberSharePermission);
    renderControl(member({
      can_share: true,
      share_permission_override: true,
    }));

    await user.click(screen.getByRole('combobox', { name: 'Share files for member@example.com' }));
    await user.click(await screen.findByRole('option', { name: 'Role default (not allowed)' }));

    expect(changePermission).toHaveBeenCalledWith('workspace-1', 'user-2', null);
    await waitFor(() => {
      expect(screen.getByText('viewer role default: sharing not allowed')).toBeTruthy();
    });
  });
});
