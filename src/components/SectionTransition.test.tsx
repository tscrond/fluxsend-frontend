// @vitest-environment jsdom

import type { ReactNode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const motionState = vi.hoisted(() => ({ reduceMotion: false }));

vi.mock('motion/react', () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
  useReducedMotion: () => motionState.reduceMotion,
  motion: {
    div: ({
      children,
      initial,
      exit,
      style,
    }: {
      children: ReactNode;
      initial?: unknown;
      exit?: unknown;
      style?: React.CSSProperties;
    }) => (
      <div
        data-testid="section-transition"
        data-initial={JSON.stringify(initial)}
        data-exit={JSON.stringify(exit)}
        style={style}
      >
        {children}
      </div>
    ),
  },
}));

import SectionTransition from '@/components/SectionTransition';

afterEach(() => {
  cleanup();
  motionState.reduceMotion = false;
});

describe('SectionTransition', () => {
  it('uses the shared enter and exit motion for section changes', () => {
    render(
      <SectionTransition transitionKey="files">
        <div>Files</div>
      </SectionTransition>,
    );

    const wrapper = screen.getByTestId('section-transition');
    expect(wrapper.dataset.initial).toBe('{"opacity":0,"y":8}');
    expect(wrapper.dataset.exit).toContain('"y":-4');
    expect(wrapper.style.willChange).toBe('transform, opacity');
  });

  it('removes movement for reduced motion users', () => {
    motionState.reduceMotion = true;
    render(
      <SectionTransition transitionKey="files">
        <div>Files</div>
      </SectionTransition>,
    );

    const wrapper = screen.getByTestId('section-transition');
    expect(wrapper.dataset.initial).toBe('false');
    expect(wrapper.dataset.exit).toBe('{"opacity":0,"transition":{"duration":0}}');
    expect(wrapper.style.willChange).toBe('');
  });
});
