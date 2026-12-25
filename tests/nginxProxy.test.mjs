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

test('proxies workspace send-me link management endpoints', () => {
  assert.ok(
    nginx.includes('location ~ ^/workspaces/[0-9a-f-]+/send-me-links(?:/[0-9a-f-]+/(?:revoke|uploads))?$ {'),
  );
});

test('proxies public send-me endpoints with streaming multipart upload settings', () => {
  const match = nginx.match(/location \^~ \/send-me\/ \{[\s\S]*?\n    \}/);
  assert.ok(match, 'expected a /send-me/ proxy block');
  assert.ok(match[0].includes('proxy_pass http://$NGINX_BACKEND_HOST:$NGINX_BACKEND_PORT$request_uri;'));
  assert.ok(match[0].includes('include /etc/nginx/conf.d/proxy-headers.conf;'));
  assert.ok(match[0].includes('client_max_body_size 128M;'));
  assert.ok(match[0].includes('proxy_request_buffering off;'));
});

test('keeps public /send/ and /share/ routes on the SPA fallback', () => {
  assert.match(nginx, /location \/share\/ \{\s*try_files \$uri \/index\.html;\s*\}/);
  assert.match(nginx, /location \/send\/ \{\s*try_files \$uri \/index\.html;\s*\}/);
});
