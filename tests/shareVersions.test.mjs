import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildShareVersionOptions,
  resolveShareVersionTarget,
} from '../src/lib/shareVersions.ts';

const versions = [
  { id: 'version-2', version_number: 2, is_current: true },
  { id: 'version-1', version_number: 1, is_current: false },
];

test('defaults to following the latest version and describes future uploads', () => {
  const target = resolveShareVersionTarget({
    fileId: 12,
    selectedVersionId: '',
    versions,
    loading: false,
    loadError: false,
  });

  assert.equal(target.valid, true);
  assert.equal(target.pinnedVersionId, undefined);
  assert.match(target.confirmation, /latest version/i);
  assert.match(target.confirmation, /new uploads/i);
});

test('pins a selected current or retained version without confusing the two labels', () => {
  const options = buildShareVersionOptions(versions);
  assert.match(options[1].label, /Version 2 \(current\).*pin this saved copy/i);
  assert.match(options[2].label, /Version 1.*pin this saved copy/i);

  const target = resolveShareVersionTarget({
    fileId: 12,
    selectedVersionId: 'version-1',
    versions,
    loading: false,
    loadError: false,
  });
  assert.equal(target.valid, true);
  assert.equal(target.pinnedVersionId, 'version-1');
  assert.match(target.confirmation, /Pinned to Version 1/);
  assert.match(target.confirmation, /will not change/);
  assert.match(target.confirmation, /stops working if that version is deleted/);
});

test('fails closed when a selected version disappears or the list cannot be loaded', () => {
  const missing = resolveShareVersionTarget({
    fileId: 12,
    selectedVersionId: 'deleted-version',
    versions,
    loading: false,
    loadError: false,
  });
  assert.equal(missing.valid, false);
  assert.match(missing.message, /no longer available/);

  const unavailable = resolveShareVersionTarget({
    fileId: 12,
    selectedVersionId: '',
    versions: [],
    loading: false,
    loadError: true,
  });
  assert.equal(unavailable.valid, true);
  assert.equal(unavailable.pinnedVersionId, undefined);
  assert.match(unavailable.message, /could not be loaded/);
  assert.match(unavailable.confirmation, /latest version/i);
});
