import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSequence, motionCurve, percentile } from '../lib/analysis.js';
import { blob, syntheticClip } from './synthetic.mjs';

test('motion curve normalizes activity without blowing up silence', () => {
  const frames = syntheticClip();
  const curve = motionCurve(frames);
  assert.equal(curve.activity.length, frames.length);
  assert.equal(curve.activity[0], 0);
  assert.ok(percentile(curve.raw.slice(1), 90) > 0.01);
  assert.ok(curve.activity.every((v) => v >= 0 && v <= 1.5));
});

test('auto segmentation produces contiguous, editable state candidates', () => {
  const frames = syntheticClip();
  const result = analyzeSequence(frames, { fps: 8, sensitivity: 0.5 });
  assert.equal(result.frames.length, frames.length);
  assert.equal(result.states[0].start, 0);
  assert.equal(result.states.at(-1).end, frames.length - 1);
  for (let i = 1; i < result.states.length; i += 1) {
    assert.equal(result.states[i].start, result.states[i - 1].end + 1);
  }
  const presets = result.states.map((state) => state.preset);
  assert.equal(presets[0], 'idle');
  assert.ok(presets.includes('move'), `expected move candidate, got ${JSON.stringify(result.states)}`);
  assert.ok(presets.includes('attack'), `expected attack candidate, got ${JSON.stringify(result.states)}`);
  assert.equal(presets.at(-1), 'idle');
  const attack = result.states.find((state) => state.preset === 'attack');
  assert.equal(attack.loop, false);
  assert.ok(result.states.filter((state) => state.preset === 'idle').every((state) => state.loop === true));
  const keyframes = result.frames.filter((frame) => frame.keyframe);
  assert.ok(keyframes.length > result.states.length, 'keyframes should include boundaries and interior peaks');
  assert.ok(keyframes.length < frames.length, 'keyframe selection should be sparse');
  for (const state of result.states) {
    assert.equal(result.frames[state.start].keyframe, true);
    assert.equal(result.frames[state.end].keyframe, true);
  }
});

test('higher sensitivity keeps at least as many interior keyframes', () => {
  const frames = syntheticClip();
  const low = analyzeSequence(frames, { fps: 8, sensitivity: 0.1 });
  const high = analyzeSequence(frames, { fps: 8, sensitivity: 1 });
  assert.ok(high.frames.filter((f) => f.keyframe).length >= low.frames.filter((f) => f.keyframe).length);
});

test('single frame and fully idle clips stay valid', () => {
  const one = analyzeSequence([{ index: 0, time: 0, ...blob(8, 8) }], { fps: 8 });
  assert.equal(one.states.length, 1);
  assert.equal(one.states[0].preset, 'idle');
  assert.equal(one.frames[0].keyframe, true);
  const frames = Array.from({ length: 16 }, (_, i) => blob(8, 8, 3, [8, 12], i * 0.001));
  const idle = analyzeSequence(frames, { fps: 8, sensitivity: 0.5 });
  assert.equal(idle.states.length, 1);
  assert.equal(idle.states[0].preset, 'idle');
  assert.equal(idle.states[0].start, 0);
  assert.equal(idle.states[0].end, 15);
});
