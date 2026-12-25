// @vitest-environment jsdom

import type { CSSProperties, ReactNode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppTheme } from '@/theme';

const motionState = vi.hoisted(() => ({ reduceMotion: false }));

vi.mock('motion/react', () => ({
  useReducedMotion: () => motionState.reduceMotion,
}));

vi.mock('@mui/material/Fade', () => ({
  default: ({
    children,
    timeout,
    easing,
    style,
  }: {
    children: ReactNode;
    timeout?: unknown;
    easing?: unknown;
    style?: CSSProperties;
  }) => (
    <div
      data-testid="dialog-transition"
      data-timeout={JSON.stringify(timeout)}
      data-easing={JSON.stringify(easing)}
      style={style}
    >
      {children}
    </div>
  ),
}));

import DialogMotionTransition from '@/components/DialogMotionTransition';

afterEach(() => {
  cleanup();
  motionState.reduceMotion = false;
});

describe('DialogMotionTransition', () => {
  it('is registered as the default transition for every dialog', () => {
    expect(createAppTheme('light').components?.MuiDialog?.defaultProps?.slots?.transition)
      .toBe(DialogMotionTransition);
  });

  it('uses the shared enter and exit timing', () => {
    render(
      <DialogMotionTransition in>
        <div>Dialog content</div>
      </DialogMotionTransition>,
    );

    const transition = screen.getByTestId('dialog-transition');
    expect(transition.dataset.timeout).toBe('{"enter":220,"exit":140}');
    expect(transition.dataset.easing).toContain('cubic-bezier(0.32, 0.72, 0, 1)');
    expect(transition.dataset.easing).toContain('cubic-bezier(0.3, 0, 1, 0.3)');
  });

  it('disables modal motion for reduced motion users', () => {
    motionState.reduceMotion = true;
    render(
      <DialogMotionTransition in>
        <div>Dialog content</div>
      </DialogMotionTransition>,
    );

    const transition = screen.getByTestId('dialog-transition');
    expect(transition.dataset.timeout).toBe('0');
    expect(transition.getAttribute('data-easing')).toBeNull();
  });
});
