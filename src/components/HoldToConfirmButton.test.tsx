// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HoldToConfirmButton from '@/components/HoldToConfirmButton';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('HoldToConfirmButton', () => {
  it('confirms after a full touch hold', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    render(
      <HoldToConfirmButton
        label="Hold to delete"
        holdingLabel="Keep holding"
        confirmingLabel="Deleting"
        onConfirm={onConfirm}
      />,
    );

    const button = screen.getByRole('button', { name: 'Hold to delete' });
    fireEvent.pointerDown(button, { button: 0, pointerId: 1, pointerType: 'touch' });
    expect(screen.getByText('Keep holding')).toBeTruthy();

    act(() => vi.advanceTimersByTime(1199));
    expect(onConfirm).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.getByText('Deleting')).toBeTruthy();

    fireEvent.pointerUp(button, { button: 0, pointerId: 1, pointerType: 'touch' });
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('cancels when the pointer is released early', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    render(
      <HoldToConfirmButton
        label="Hold to delete"
        holdingLabel="Keep holding"
        confirmingLabel="Deleting"
        onConfirm={onConfirm}
      />,
    );

    const button = screen.getByRole('button', { name: 'Hold to delete' });
    fireEvent.pointerDown(button, { button: 0, pointerId: 1 });
    act(() => vi.advanceTimersByTime(600));
    fireEvent.pointerUp(button, { button: 0, pointerId: 1 });
    act(() => vi.advanceTimersByTime(1200));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Hold to delete' })).toBeTruthy();
  });

  it('returns to idle after release so a failed action can be retried', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    render(
      <HoldToConfirmButton
        label="Hold to delete"
        holdingLabel="Keep holding"
        confirmingLabel="Deleting"
        onConfirm={onConfirm}
      />,
    );

    const button = screen.getByRole('button', { name: 'Hold to delete' });
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      fireEvent.pointerDown(button, { button: 0, pointerId: 1 });
      act(() => vi.advanceTimersByTime(1200));
      fireEvent.pointerUp(button, { button: 0, pointerId: 1 });
      expect(onConfirm).toHaveBeenCalledTimes(attempt);
      expect(screen.getByText('Hold to delete')).toBeTruthy();
    }
  });

  it('supports holding Space from the keyboard', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    render(
      <HoldToConfirmButton
        label="Hold to delete"
        holdingLabel="Keep holding"
        confirmingLabel="Deleting"
        onConfirm={onConfirm}
      />,
    );

    const button = screen.getByRole('button', { name: 'Hold to delete' });
    fireEvent.keyDown(button, { key: ' ' });
    act(() => vi.advanceTimersByTime(1200));
    fireEvent.keyUp(button, { key: ' ' });

    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
