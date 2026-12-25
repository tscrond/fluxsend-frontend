import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const nginx = readFileSync(new URL('../nginx.conf', import.meta.url), 'utf8');

test('proxies personal version history and retention endpoints', () => {
  assert.ok(nginx.includes('|retention|version-operations)$ {'));
});

test('proxies workspace version history through the workspace file rule', () => {
  assert.ok(nginx.includes('location ~ ^/workspaces/[0-9a-f-]+/files/ {'));
});
