// @vitest-environment jsdom

import type { ReactNode } from 'react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SendMeLink } from '@/api';
import WorkspaceSendMePanel from '@/components/WorkspaceSendMePanel';
import { ToastProvider } from '@/hooks/ToastProvider';

const motionState = vi.hoisted(() => ({ reduceMotion: false }));

vi.mock('motion/react', () => ({
  useReducedMotion: () => motionState.reduceMotion,
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
  motion: {
    div: ({
      children,
      initial,
      exit,
      transition,
      style,
    }: {
      children?: ReactNode;
      initial?: unknown;
      exit?: unknown;
      transition?: unknown;
      style?: React.CSSProperties;
    }) => (
      <div
        data-testid="send-me-motion-div"
        data-initial={JSON.stringify(initial)}
        data-exit={JSON.stringify(exit)}
        data-transition={JSON.stringify(transition)}
        style={style}
      >
        {children}
      </div>
    ),
    span: ({
      children,
      initial,
      exit,
      style,
    }: {
      children?: ReactNode;
      initial?: unknown;
      exit?: unknown;
      style?: React.CSSProperties;
    }) => (
      <span
        data-testid="send-me-motion-span"
        data-initial={JSON.stringify(initial)}
        data-exit={JSON.stringify(exit)}
        style={style}
      >
        {children}
      </span>
    ),
  },
}));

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

function createdLink(): SendMeLink {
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
    expires_at: null,
    revoked_at: null,
    created_at: '2026-12-25T10:00:00Z',
    upload_count: 0,
    last_uploaded_at: null,
  };
}

beforeEach(() => {
  motionState.reduceMotion = false;
  apiMocks.listSendMeLinks.mockResolvedValue([]);
  apiMocks.listSendMeLinkUploads.mockResolvedValue([]);
  apiMocks.createSendMeLink.mockResolvedValue(createdLink());
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('SendMeLinksPanel motion alignment', () => {
  it('uses the shared fade-in and dialog form/result motion', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <WorkspaceSendMePanel workspaceId="workspace-1" />
      </ToastProvider>,
    );

    expect(await screen.findByText('No send-me links')).toBeTruthy();
    await waitFor(() => {
      expect(screen.getAllByTestId('send-me-motion-div').some(
        (node) => node.dataset.initial === '{"opacity":0,"y":8}',
      )).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: 'Create link' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByTestId('send-me-motion-div').some(
      (node) => node.dataset.initial === '{"opacity":0,"y":5}'
        && (node.dataset.exit ?? '').includes('"y":-4'),
    )).toBe(true);

    await user.click(within(dialog).getByRole('button', { name: 'Create link' }));

    expect(await screen.findByText(/Copy the link and share it/, {}, { timeout: 2000 })).toBeTruthy();
    expect(apiMocks.createSendMeLink).toHaveBeenCalledWith('workspace-1', { duration: '24h' });
  });

  it('removes the dialog motion for reduced-motion users', async () => {
    motionState.reduceMotion = true;
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <WorkspaceSendMePanel workspaceId="workspace-1" />
      </ToastProvider>,
    );

    await screen.findByText('No send-me links');
    await user.click(screen.getByRole('button', { name: 'Create link' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByTestId('send-me-motion-div').some(
      (node) => node.dataset.initial === 'false'
        && node.dataset.transition === '{"duration":0}',
    )).toBe(true);
  });
});
