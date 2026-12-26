// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CopyEmbedLinkButton from '@/components/CopyEmbedLinkButton';

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('CopyEmbedLinkButton', () => {
  it('copies the embed link and shows copied feedback', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    render(<CopyEmbedLinkButton url="https://files.example/embed/token" ariaLabel="Copy embed link for report.pdf" />);

    const button = screen.getByRole('button', { name: 'Copy embed link for report.pdf' });
    await user.click(button);

    expect(writeText).toHaveBeenCalledWith('https://files.example/embed/token');
    await waitFor(() => expect(button.textContent).toContain('Link copied'));
  });
});
