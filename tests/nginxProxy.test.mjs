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

test('proxies personal send-me link management endpoints', () => {
  const start = nginx.indexOf('location ~ ^/send-me-links');
  assert.notEqual(start, -1, 'expected a personal /send-me-links/ location');
  const end = nginx.indexOf('\n    }', start);
  const block = nginx.slice(start, end);
  assert.ok(block.includes('proxy_pass http://$NGINX_BACKEND_HOST:$NGINX_BACKEND_PORT$request_uri;'));
  assert.ok(block.includes('include /etc/nginx/conf.d/proxy-headers.conf;'));
});

test('serves the dedicated /send-me page through the SPA fallback', () => {
  assert.match(nginx, /location = \/send-me \{\s*try_files \$uri \/index\.html;\s*\}/);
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

test('proxies public embed pages to the backend', () => {
  const match = nginx.match(/location \^~ \/embed\/ \{[\s\S]*?\n    \}/);
  assert.ok(match, 'expected an /embed/ proxy block');
  assert.ok(match[0].includes('proxy_pass http://$NGINX_BACKEND_HOST:$NGINX_BACKEND_PORT$request_uri;'));
  assert.ok(match[0].includes('include /etc/nginx/conf.d/proxy-headers.conf;'));
});
