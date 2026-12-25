// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import CurrentVersionChip from '@/components/CurrentVersionChip';

afterEach(cleanup);

describe('CurrentVersionChip', () => {
  it('shows the current version number', () => {
    render(<CurrentVersionChip versionNumber={4} />);

    expect(screen.getByText('v4')).toBeTruthy();
    expect(screen.getByLabelText('Current version 4')).toBeTruthy();
  });

  it('stays hidden when version metadata is unavailable', () => {
    const { container } = render(<CurrentVersionChip />);
    expect(container.innerHTML).toBe('');
  });
});
