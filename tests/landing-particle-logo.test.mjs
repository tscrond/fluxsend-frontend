import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../static-site/landing.html', import.meta.url), 'utf8');

test('landing hero renders the FluxSend mark as interactive particles', () => {
  assert.ok(html.includes('data-particle-logo'));
  assert.ok(html.includes('class="effect-canvas"'));
  assert.ok(html.includes('class="effect-fallback"'));
  assert.match(html, /src="fs\.png"/);
  assert.match(html, /getContext\('webgl'/);
  assert.ok(html.includes('gl.POINTS'));
  assert.ok(html.includes("prefers-reduced-motion: reduce"));
  assert.ok(!html.includes('FluxSend mark'));
  assert.ok(!html.includes('Move to disturb'));
  assert.ok(!html.includes('Private route'));
  assert.ok(!html.includes('hero-caption'));
});

test('landing inline scripts parse', () => {
  const scripts = [
    ...html.matchAll(/<script(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g),
  ].map((match) => match[1]);
  assert.ok(scripts.length >= 2, 'expected landing page inline scripts');
  for (const script of scripts) {
    assert.doesNotThrow(() => new Function(script));
  }
});
