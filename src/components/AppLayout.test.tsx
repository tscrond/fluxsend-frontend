// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/UploadsPanel', () => ({ default: () => null }));
vi.mock('@/components/GlobalDragUpload', () => ({ default: () => null }));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: null, logout: vi.fn() }),
}));
vi.mock('@/hooks/useThemeMode', () => ({
  useThemeMode: () => ({ mode: 'light', toggleMode: vi.fn() }),
}));
vi.mock('@/hooks/useUploadManager', () => ({
  useUploadManager: () => ({
    drawerOpen: false,
    openDrawer: vi.fn(),
    closeDrawer: vi.fn(),
    pendingCount: 0,
    activeCount: 0,
    failedCount: 0,
  }),
}));
vi.mock('@/api', () => ({
  getUnseenReceivedCount: () => new Promise(() => {}),
  getMyInvites: () => new Promise(() => {}),
}));
vi.mock('@mui/material', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mui/material')>();
  return { ...actual, useMediaQuery: () => true };
});

import AppLayout from '@/components/AppLayout';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('AppLayout mobile navigation', () => {
  it('routes every main sidebar section through the shared page outlet', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/files']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="*" element={null} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const menuButton = container.querySelector('.lucide-menu')?.closest('button');
    fireEvent.click(menuButton!);

    for (const label of [
      'My Files',
      'Uploads',
      'Shared by Me',
      'Received',
      'Send-me links',
      'Workspaces',
      'Versioning',
      'API Keys',
      'Analytics',
      'Settings',
    ]) {
      expect(await screen.findByRole('link', { name: label })).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: 'Send-me links' }).getAttribute('href')).toBe('/send-me');
  });

  it('closes the temporary drawer after navigating to another path', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/files']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="*" element={null} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const menuButton = container.querySelector('.lucide-menu')?.closest('button');
    expect(menuButton).not.toBeNull();
    fireEvent.click(menuButton!);

    expect(await screen.findByRole('link', { name: 'Versioning' })).toBeTruthy();
    const uploadLink = await screen.findByRole('link', { name: 'Uploads' });
    fireEvent.click(uploadLink);

    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'Uploads' })).toBeNull();
    });
  });

  it('renders the destination section after the shared transition completes', async () => {
    render(
      <MemoryRouter initialEntries={['/files']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="files" element={<h1>My files content</h1>} />
            <Route path="analytics" element={<h1>Analytics content</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'My files content' })).toBeTruthy();
    const menuButton = document.querySelector('.lucide-menu')?.closest('button');
    fireEvent.click(menuButton!);
    fireEvent.click(await screen.findByRole('link', { name: 'Analytics' }));

    expect(await screen.findByRole('heading', { name: 'Analytics content' })).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'My files content' })).toBeNull();
    });
  });
});
