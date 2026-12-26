import { describe, expect, it } from 'vitest';
import { resolveEmbedLink } from '@/lib/shareLinks';

describe('resolveEmbedLink', () => {
  it('prefers the backend-provided embed link', () => {
    expect(resolveEmbedLink('https://app.example/embed/abc', 'abc', 'https://origin.example')).toBe(
      'https://app.example/embed/abc',
    );
  });

  it('falls back to the app origin and encodes the token', () => {
    expect(resolveEmbedLink(undefined, 'a/b token', 'https://origin.example')).toBe(
      'https://origin.example/embed/a%2Fb%20token',
    );
  });

  it('ignores blank embed links', () => {
    expect(resolveEmbedLink('   ', 'tok', 'https://origin.example')).toBe(
      'https://origin.example/embed/tok',
    );
  });
});
