import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStudio } from '../lib/studio.js';

const projectId = 'prj_0123456789ab';
const state = { id: 'st_attack', name: '攻击', preset: 'attack', start: 2, end: 6, fps: 8 };
const project = {
  id: projectId,
  name: '多特效接口测试',
  createdAt: '2026-12-30T00:00:00.000Z',
  updatedAt: '2026-12-30T00:00:00.000Z',
  status: { state: 'done', stage: 'ready', progress: 1, message: '' },
  analysis: {
    createdAt: '2026-12-30T00:00:00.000Z',
    width: 320,
    height: 180,
    fps: 8,
    frameCount: 7,
    frames: Array.from({ length: 7 }, (_, index) => ({ index, file: `frames/frame_${index}.png`, keyframe: index === 2 || index === 6 })),
    states: [state],
  },
  effects: [],
  export: null,
};

function pointsFor(first, last, offset = 0.4) {
  return Array.from({ length: last - first + 1 }, (_, index) => ({
    frame: state.start + first + index,
    x: offset + index * 0.04,
    y: 0.5 + (index % 2) * 0.03,
  }));
}

test('manual effect API allows multiple effects and independent ranges without resetting fades', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'vss-effects-api-'));
  const studio = createStudio({ dataDir: join(temp, 'data') });
  await studio._store.createProject(project);
  const server = http.createServer((req, res) => studio.handle(req, res, { authenticated: true }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/video-sprite-studio/api/projects/${projectId}`;
  const request = async (path, { method = 'GET', body } = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const type = response.headers.get('content-type') || '';
    const data = type.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    return { status: response.status, data };
  };
  try {
    const first = await request('/effects/manual', {
      method: 'POST',
      body: {
        stateId: state.id, firstFrame: 1, lastFrame: 3, points: pointsFor(1, 3), element: '剑气',
        style: 'lightning', color: '#55d7ff', width: 1.25, intensity: 1.3, pixelSize: 5,
        lifetime: 2, delay: 0.1, fadeIn: 0.2, fadeOut: 0.35, loop: false,
        direction: 1.5,
      },
    });
    assert.equal(first.status, 200);
    assert.equal(first.data.project.effects.length, 1);
    const a = first.data.effect;
    assert.equal(a.firstFrame, 1);
    assert.equal(a.lastFrame, 3);
    assert.equal(a.source.frameCount, 3);
    assert.deepEqual(a.points.map((point) => point.frame), [3, 4, 5]);
    assert.deepEqual(a.points.map((point) => point.t), [0, 0.125, 0.25]);
    assert.equal(a.stats.duration, 0.25);
    assert.equal(a.direction, 1.5);
    assert.deepEqual(
      { lifetime: a.lifetime, delay: a.delay, fadeIn: a.fadeIn, fadeOut: a.fadeOut, loop: a.loop },
      { lifetime: 2, delay: 0.1, fadeIn: 0.2, fadeOut: 0.35, loop: false },
    );

    const second = await request('/effects/manual', {
      method: 'POST',
      body: {
        stateId: state.id, firstFrame: 0, lastFrame: 4, points: pointsFor(0, 4, 0.2), element: '火焰',
        style: 'flame', color: '#ff7a2f', width: 1, intensity: 1, pixelSize: 4,
        lifetime: 1.2, delay: 0.05, fadeIn: 0.15, fadeOut: 0.3, loop: false,
      },
    });
    assert.equal(second.status, 200);
    assert.equal(second.data.project.effects.length, 2);
    const b = second.data.effect;
    assert.notEqual(b.id, a.id);
    assert.equal(b.direction, null, 'a new effect defaults to automatic direction');
    assert.deepEqual(second.data.project.effects.map((effect) => effect.id), [a.id, b.id]);
    assert.equal(second.data.project.effects[0].lastFrame, 3);

    const rangeOnly = await request(`/effects/${b.id}`, {
      method: 'PATCH',
      body: { firstFrame: 2, lastFrame: 3, points: pointsFor(2, 3, 0.3) },
    });
    assert.equal(rangeOnly.status, 200);
    assert.equal(rangeOnly.data.effect.firstFrame, 2);
    assert.equal(rangeOnly.data.effect.lastFrame, 3);
    assert.deepEqual(rangeOnly.data.effect.points.map((point) => point.frame), [4, 5]);
    assert.deepEqual(
      {
        lifetime: rangeOnly.data.effect.lifetime, delay: rangeOnly.data.effect.delay,
        fadeIn: rangeOnly.data.effect.fadeIn, fadeOut: rangeOnly.data.effect.fadeOut, loop: rangeOnly.data.effect.loop,
      },
      { lifetime: 1.2, delay: 0.05, fadeIn: 0.15, fadeOut: 0.3, loop: false },
    );
    assert.equal(rangeOnly.data.effect.export, null);

    const exported = await request('/effects/export', { method: 'POST', body: { effectId: a.id } });
    assert.equal(exported.status, 200);
    assert.equal(exported.data.effectExport.firstFrame, 1);
    assert.equal(exported.data.effectExport.lastFrame, 3);
    assert.equal(exported.data.effect.export.firstFrame, 1);
    assert.equal(exported.data.effect.export.lastFrame, 3);
    assert.equal(exported.data.effect.export.direction, 1.5);
    assert.ok(exported.data.effect.export.zipBytes > 0);
    const download = await request(`/effects/${a.id}/download`);
    assert.equal(download.status, 200);
    assert.equal(download.data.subarray(0, 2).toString(), 'PK');
    assert.equal(download.data.length, exported.data.effect.export.zipBytes);

    const aPayload = {
      stateId: state.id, firstFrame: 1, lastFrame: 3, points: pointsFor(1, 3), element: '剑气',
      style: 'lightning', color: '#55d7ff', width: 1.25, intensity: 1.3, pixelSize: 5,
      lifetime: 2, delay: 0.1, fadeIn: 0.2, fadeOut: 0.35, loop: false,
    };
    const noop = await request(`/effects/${a.id}`, { method: 'PATCH', body: aPayload });
    assert.equal(noop.status, 200);
    assert.ok(noop.data.effect.export, 'an unchanged save must not invalidate an existing script bundle');
    assert.equal(noop.data.effect.direction, 1.5, 'omitting direction must preserve the saved manual angle');

    const turned = await request(`/effects/${a.id}`, {
      method: 'PATCH',
      body: { ...aPayload, direction: -Math.PI / 2 },
    });
    assert.equal(turned.status, 200);
    assert.equal(turned.data.effect.direction, 4.712389);
    assert.equal(turned.data.effect.export, null, 'changing only the direction invalidates the previous script bundle');
    assert.equal(turned.data.effect.firstFrame, 1);
    assert.equal(turned.data.effect.lifetime, 2);

    const shortened = await request(`/effects/${a.id}`, {
      method: 'PATCH',
      body: { ...aPayload, firstFrame: 2, lastFrame: 3, points: pointsFor(2, 3) },
    });
    assert.equal(shortened.status, 200);
    assert.equal(shortened.data.effect.firstFrame, 2);
    assert.equal(shortened.data.effect.lastFrame, 3);
    assert.equal(shortened.data.effect.stats.duration, 0.125);
    assert.equal(shortened.data.effect.direction, 4.712389);
    assert.deepEqual(
      {
        lifetime: shortened.data.effect.lifetime, delay: shortened.data.effect.delay,
        fadeIn: shortened.data.effect.fadeIn, fadeOut: shortened.data.effect.fadeOut, loop: shortened.data.effect.loop,
      },
      { lifetime: 2, delay: 0.1, fadeIn: 0.2, fadeOut: 0.35, loop: false },
    );
    assert.equal(shortened.data.effect.export, null);
    const gone = await request(`/effects/${a.id}/download`);
    assert.equal(gone.status, 404);
    assert.equal(shortened.data.project.effects.find((effect) => effect.id === b.id).lastFrame, 3);

    const invalidDirection = await request(`/effects/${a.id}`, {
      method: 'PATCH',
      body: { ...aPayload, direction: 'spin' },
    });
    assert.equal(invalidDirection.status, 400);
    const afterInvalid = await request('');
    assert.equal(afterInvalid.status, 200);
    const aAfterInvalid = afterInvalid.data.project.effects.find((effect) => effect.id === a.id);
    assert.equal(aAfterInvalid.direction, 4.712389);
    assert.equal(aAfterInvalid.firstFrame, 2);

    const deleted = await request(`/effects/${a.id}`, { method: 'DELETE' });
    assert.equal(deleted.status, 200);
    assert.deepEqual(deleted.data.project.effects.map((effect) => effect.id), [b.id]);
    assert.equal(deleted.data.project.effects[0].firstFrame, 2);
    assert.equal(deleted.data.project.effects[0].lastFrame, 3);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    studio.dispose();
    await rm(temp, { recursive: true, force: true });
  }
});

test('Anormal VFX presets are validated, saved, vendored and exported with baked frames', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'vss-anormal-api-'));
  const studio = createStudio({ dataDir: join(temp, 'data') });
  await studio._store.createProject(project);
  const server = http.createServer((req, res) => studio.handle(req, res, { authenticated: true }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const root = `http://127.0.0.1:${server.address().port}`;
  const base = `${root}/video-sprite-studio/api/projects/${projectId}`;
  const request = async (path, { method = 'GET', body } = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const type = response.headers.get('content-type') || '';
    const data = type.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    return { status: response.status, data, headers: response.headers };
  };
  try {
    const vendor = await fetch(`${root}/video-sprite-studio/vendor/anormal/catalog.js`);
    assert.equal(vendor.status, 200);
    assert.match(vendor.headers.get('content-type') || '', /javascript/);
    const vendorText = await vendor.text();
    assert.match(vendorText, /export const ANORMAL_PRESETS/);
    assert.match(vendorText, /"id": "fireball_comet"/);

    const payload = {
      stateId: state.id, firstFrame: 0, lastFrame: 4, points: pointsFor(0, 4, 0.2), element: '火球',
      style: 'flame', color: '#e3561e', width: 1, intensity: 1, pixelSize: 4,
      lifetime: 1.6, delay: 0.05, fadeIn: 0.2, fadeOut: 0.3, loop: false,
      engine: 'anormal', presetId: 'fireball_comet', direction: 1.5,
    };
    const created = await request('/effects/manual', { method: 'POST', body: payload });
    assert.equal(created.status, 200);
    assert.equal(created.data.effect.engine, 'anormal');
    assert.equal(created.data.effect.presetId, 'fireball_comet');
    assert.equal(created.data.effect.direction, 1.5);
    const effectId = created.data.effect.id;

    const exported = await request('/effects/export', { method: 'POST', body: { effectId } });
    assert.equal(exported.status, 200);
    assert.equal(exported.data.effectExport.engine, 'anormal');
    assert.equal(exported.data.effectExport.presetId, 'fireball_comet');
    assert.equal(exported.data.effect.export.engine, 'anormal');
    assert.equal(exported.data.effect.export.presetId, 'fireball_comet');
    assert.ok(exported.data.effect.export.zipBytes > 10000);
    const download = await request(`/effects/${effectId}/download`);
    assert.equal(download.status, 200);
    assert.equal(download.data.subarray(0, 2).toString(), 'PK');
    assert.ok(download.data.includes(Buffer.from('preset_sheet.png')));
    assert.ok(download.data.includes(Buffer.from('godot/TrackedEffect.gd')));
    assert.ok(download.data.includes(Buffer.from('unity/TrackedEffect.cs')));
    assert.ok(download.data.includes(Buffer.from('trajectory.json')));
    assert.equal(download.data.length, exported.data.effect.export.zipBytes);

    const changed = await request(`/effects/${effectId}`, {
      method: 'PATCH',
      body: { ...payload, presetId: 'flame_pillar', direction: null },
    });
    assert.equal(changed.status, 200);
    assert.equal(changed.data.effect.presetId, 'flame_pillar');
    assert.equal(changed.data.effect.direction, null);
    assert.equal(changed.data.effect.export, null);

    const badPreset = await request(`/effects/${effectId}`, {
      method: 'PATCH', body: { ...payload, presetId: 'not_a_real_preset' },
    });
    assert.equal(badPreset.status, 400);
    assert.match(badPreset.data.error.message, /预设不存在/);
    const badEngine = await request(`/effects/${effectId}`, {
      method: 'PATCH', body: { ...payload, engine: 'magic' },
    });
    assert.equal(badEngine.status, 400);
    assert.match(badEngine.data.error.message, /渲染引擎无效/);
    const missingPreset = await request('/effects/manual', {
      method: 'POST', body: { ...payload, presetId: null, element: '无预设' },
    });
    assert.equal(missingPreset.status, 400);
    assert.match(missingPreset.data.error.message, /必须选择一个预设/);

    const { presetId: _ignoredPreset, ...withoutPreset } = payload;
    const native = await request(`/effects/${effectId}`, {
      method: 'PATCH', body: { ...withoutPreset, engine: 'native' },
    });
    assert.equal(native.status, 200);
    assert.equal(native.data.effect.engine, 'native');
    assert.equal(native.data.effect.presetId, 'flame_pillar', 'the selected preset is retained when switching engines');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    studio.dispose();
    await rm(temp, { recursive: true, force: true });
  }
});

test('trajectory brush effects validate brush types and export a baked brush sheet', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'vss-brush-api-'));
  const studio = createStudio({ dataDir: join(temp, 'data') });
  await studio._store.createProject(project);
  const server = http.createServer((req, res) => studio.handle(req, res, { authenticated: true }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/video-sprite-studio/api/projects/${projectId}`;
  const request = async (path, { method = 'GET', body } = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const type = response.headers.get('content-type') || '';
    const data = type.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    return { status: response.status, data };
  };
  try {
    const payload = {
      stateId: state.id, firstFrame: 0, lastFrame: 4, points: pointsFor(0, 4, 0.2), element: '轨迹刀光',
      style: 'slash', color: '#55d7ff', width: 1.3, intensity: 1.1, pixelSize: 4,
      lifetime: 1.6, delay: 0.05, fadeIn: 0.2, fadeOut: 0.3, loop: false,
      engine: 'trajectory', brushId: 'arc_lightning',
    };
    const created = await request('/effects/manual', { method: 'POST', body: payload });
    assert.equal(created.status, 200);
    assert.equal(created.data.effect.engine, 'trajectory');
    assert.equal(created.data.effect.brushId, 'arc_lightning');
    const effectId = created.data.effect.id;
    const exported = await request('/effects/export', { method: 'POST', body: { effectId } });
    assert.equal(exported.status, 200);
    assert.equal(exported.data.effectExport.engine, 'trajectory');
    assert.equal(exported.data.effectExport.brushId, 'arc_lightning');
    assert.ok(exported.data.effect.export.zipBytes > 10000);
    const download = await request(`/effects/${effectId}/download`);
    assert.equal(download.status, 200);
    assert.equal(download.data.subarray(0, 2).toString(), 'PK');
    assert.ok(download.data.includes(Buffer.from('preset_sheet.png')));
    assert.ok(download.data.includes(Buffer.from('godot/TrackedEffect.gd')));
    assert.ok(download.data.includes(Buffer.from('unity/TrackedEffect.cs')));
    const changed = await request(`/effects/${effectId}`, {
      method: 'PATCH', body: { ...payload, brushId: 'ink_brush' },
    });
    assert.equal(changed.status, 200);
    assert.equal(changed.data.effect.brushId, 'ink_brush');
    assert.equal(changed.data.effect.export, null);
    const invalid = await request(`/effects/${effectId}`, {
      method: 'PATCH', body: { ...payload, brushId: 'not_a_brush' },
    });
    assert.equal(invalid.status, 400);
    assert.match(invalid.data.error.message, /笔触类型无效/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    studio.dispose();
    await rm(temp, { recursive: true, force: true });
  }
});
