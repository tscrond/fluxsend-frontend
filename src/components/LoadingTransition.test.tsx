// @vitest-environment jsdom

import type { ReactNode } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const motionState = vi.hoisted(() => ({ reduceMotion: false }));

vi.mock('motion/react', () => ({
  useReducedMotion: () => motionState.reduceMotion,
  motion: {
    div: ({
      children,
      initial,
      style,
    }: {
      children: ReactNode;
      initial?: unknown;
      style?: React.CSSProperties;
    }) => (
      <div data-testid="fade-content" data-initial={JSON.stringify(initial)} style={style}>
        {children}
      </div>
    ),
  },
}));

import LoadingTransition from '@/components/LoadingTransition';

beforeEach(() => {
  vi.useFakeTimers();
  motionState.reduceMotion = false;
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.clearAllTimers();
});

describe('LoadingTransition', () => {
  it('skips the skeleton for fast loads and fades content in once', () => {
    const { rerender } = render(
      <LoadingTransition loading fallback={<div>Loading files</div>}>
        <div>Files ready</div>
      </LoadingTransition>,
    );

    expect(screen.queryByText('Loading files')).toBeNull();
    expect(screen.queryByText('Files ready')).toBeNull();

    rerender(
      <LoadingTransition loading={false} fallback={<div>Loading files</div>}>
        <div>Files ready</div>
      </LoadingTransition>,
    );

    expect(screen.queryByText('Loading files')).toBeNull();
    expect(screen.getByText('Files ready')).toBeTruthy();
    expect(screen.getByTestId('fade-content').dataset.initial).toBe('{"opacity":0}');
  });

  it('shows the skeleton only after latency and keeps it visible without a content re-fade', () => {
    const { rerender } = render(
      <LoadingTransition loading fallback={<div>Loading files</div>}>
        <div>Files ready</div>
      </LoadingTransition>,
    );

    act(() => {
      vi.advanceTimersByTime(249);
    });
    expect(screen.queryByText('Loading files')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByText('Loading files')).toBeTruthy();
    expect(screen.getByTestId('fade-content').dataset.initial).toBe('{"opacity":0}');

    rerender(
      <LoadingTransition loading={false} fallback={<div>Loading files</div>}>
        <div>Files ready</div>
      </LoadingTransition>,
    );
    act(() => {
      vi.advanceTimersByTime(249);
    });
    expect(screen.getByText('Loading files')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText('Loading files')).toBeNull();
    expect(screen.getByText('Files ready')).toBeTruthy();
    expect(screen.getByTestId('fade-content').dataset.initial).toBe('false');
  });

  it('keeps rendered content visible while a refresh is still within the delay window', () => {
    const { rerender } = render(
      <LoadingTransition loading={false} fallback={<div>Refreshing</div>}>
        <div>Files ready</div>
      </LoadingTransition>,
    );
    expect(screen.getByText('Files ready')).toBeTruthy();

    rerender(
      <LoadingTransition loading fallback={<div>Refreshing</div>}>
        <div>Files ready</div>
      </LoadingTransition>,
    );
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByText('Files ready')).toBeTruthy();
    expect(screen.queryByText('Refreshing')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(screen.getByText('Refreshing')).toBeTruthy();
    expect(screen.queryByText('Files ready')).toBeNull();
  });
});
