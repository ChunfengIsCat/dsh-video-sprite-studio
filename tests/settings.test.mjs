import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSettings, normalizeExportConfig } from '../lib/settings.js';

test('sampling is capped by maxFrames and keeps ranges valid', () => {
  const settings = normalizeSettings({ fps: 24, maxFrames: 100, maxEdge: 512, startSec: 1, endSec: 11 }, { duration: 20 }, { maxFrames: 200 });
  assert.equal(settings.fps, 24);
  assert.equal(settings.sampleFps, 10);
  assert.equal(settings.estimatedFrames, 100);
  assert.equal(settings.clipDuration, 10);
});

test('invalid and hostile values fall back to safe allowed values', () => {
  const settings = normalizeSettings({
    fps: 'x', maxFrames: 999999, maxEdge: 8, startSec: -3, endSec: 999,
    matteMode: 'shell', bgColor: 'javascript:alert(1)', tolerance: 999, feather: -8, sensitivity: 9,
  }, { duration: 5 }, { maxFrames: 200 });
  assert.equal(settings.matteMode, 'auto');
  assert.equal(settings.bgColor, '#00b140');
  assert.equal(settings.maxFrames, 200);
  assert.equal(settings.maxEdge, 96);
  assert.equal(settings.startSec, 0);
  assert.equal(settings.endSec, 5);
  assert.ok(settings.tolerance >= 0.02 && settings.tolerance <= 0.6);
  assert.equal(settings.feather, 0);
  assert.equal(settings.sensitivity, 1);
});

test('export config is bounded and defaults to keyframes only', () => {
  assert.deepEqual(normalizeExportConfig({}), { keyOnly: true, trimMode: 'state', padding: 2, columns: 0 });
  const cfg = normalizeExportConfig({ keyOnly: false, trimMode: 'global', padding: 999, columns: 99 });
  assert.equal(cfg.keyOnly, false);
  assert.equal(cfg.padding, 24);
  assert.equal(cfg.columns, 16);
  assert.equal(normalizeExportConfig({ trimMode: 'weird' }).trimMode, 'state');
});
