import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEffectFiles, buildEffectManifest, effectZipName,
  normalizeDirection, normalizeEffectOptions, normalizeEffectSelection, normalizeManualPoints, normalizeTrackerResult, updateEffectPoints,
} from '../lib/effects.js';
import { buildGodotScript } from '../lib/effect-templates.js';
import {
  ANORMAL_PRESETS, ANORMAL_PRESET_BY_ID, ANORMAL_BRUSHES, normalizeEffectEngine, anormalPixelScale,
  anormalBrushWidthPeak, anormalBrushGlow, buildAnormalEffectFiles, buildBrushEffectFiles, renderBrushFrames,
} from '../lib/anormal.js';

const project = { id: 'prj_0123456789ab', name: '小骑士 demo' };
const state = { id: 'st_2', name: '挥剑', preset: 'attack', start: 10, end: 13, fps: 8 };
const tracker = {
  selection: { x: 0.6, y: 0.4, w: 0.12, h: 0.18 },
  source: { width: 512, height: 288, fps: 8, frameCount: 4 },
  points: [
    { frame: 10, t: 0, x: 0.66, y: 0.49, confidence: 1 },
    { frame: 11, t: 0.125, x: 0.72, y: 0.42, confidence: 0.9 },
    { frame: 12, t: 0.25, x: 0.78, y: 0.36, confidence: 0.84 },
    { frame: 13, t: 0.375, x: 0.83, y: 0.31, confidence: 0.8 },
  ],
  stats: { averageConfidence: 0.885, minConfidence: 0.8, pathLengthPx: 107.4, displacementPx: 102.1, duration: 0.375 },
  warnings: [],
};

function brushFrameSummary(frame) {
  const width = frame.width;
  const height = frame.height;
  const solid = new Uint8Array(width * height);
  let opaque = 0;
  let strong = 0;
  let minX = width;
  let maxX = -1;
  let averageLight = 0;
  let saturation = 0;
  let warm = 0;
  let cool = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const offset = index * 4;
      const alpha = frame.rgba[offset + 3];
      if (alpha <= 0) continue;
      opaque += 1;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      if (alpha <= 200) continue;
      strong += 1;
      solid[index] = 1;
      const red = frame.rgba[offset];
      const green = frame.rgba[offset + 1];
      const blue = frame.rgba[offset + 2];
      const high = Math.max(red, green, blue);
      const low = Math.min(red, green, blue);
      averageLight += high;
      saturation += (high - low) / Math.max(1, high);
      if (blue > red) cool += 1;
      else if (red > blue && red > green) warm += 1;
    }
  }
  let components = 0;
  let smallComponents = 0;
  const seen = new Uint8Array(width * height);
  for (let index = 0; index < solid.length; index += 1) {
    if (!solid[index] || seen[index]) continue;
    components += 1;
    seen[index] = 1;
    const stack = [index];
    let size = 0;
    while (stack.length > 0) {
      const current = stack.pop();
      size += 1;
      const x = current % width;
      const y = Math.floor(current / width);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const next = ny * width + nx;
        if (!solid[next] || seen[next]) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    if (size < 20) smallComponents += 1;
  }
  let internalGaps = 0;
  for (let x = 0; x < width; x += 1) {
    let runs = 0;
    let previous = false;
    for (let y = 0; y < height; y += 1) {
      const filled = solid[y * width + x] === 1;
      if (filled && !previous) runs += 1;
      previous = filled;
    }
    if (runs > 1) internalGaps += runs - 1;
  }
  return {
    opaque, minX, maxX, strong, components, smallComponents, internalGaps,
    averageLight: averageLight / Math.max(1, strong),
    saturation: saturation / Math.max(1, strong),
    warm: warm / Math.max(1, strong),
    cool: cool / Math.max(1, strong),
  };
}

test('effect selection and options are normalized and bounded', () => {
  assert.deepEqual(normalizeEffectSelection({ x: 0.7, y: 0.5, w: -0.2, h: -0.1 }), { x: 0.5, y: 0.4, w: 0.2, h: 0.1 });
  assert.throws(() => normalizeEffectSelection({ x: 0.1, y: 0.1, w: 0.001, h: 0.001 }), /太小/);
  assert.deepEqual(normalizeEffectOptions({ element: '  长剑  ', style: 'lightning', color: '#ABCDEF', width: 99, intensity: 0 }),
    { element: '长剑', style: 'lightning', color: '#abcdef', width: 3, intensity: 0.2, pixelSize: 4, lifetime: 1, delay: 0, fadeIn: 0.15, fadeOut: 0.25, loop: false });
  const fallback = normalizeEffectOptions({ style: 'unknown', color: 'bad' });
  assert.equal(fallback.style, 'flame');
  assert.equal(fallback.color, '#ff7a2f');
  const lifecycle = normalizeEffectOptions({ style: 'slash', lifetime: 0.5, delay: -2, fadeIn: 2, fadeOut: 9, loop: true, pixelSize: 99 }, 'slash', 3);
  assert.deepEqual({ lifetime: lifecycle.lifetime, delay: lifecycle.delay, fadeIn: lifecycle.fadeIn, fadeOut: lifecycle.fadeOut, loop: lifecycle.loop, pixelSize: lifecycle.pixelSize },
    { lifetime: 0.5, delay: 0, fadeIn: 0.5, fadeOut: 0.5, loop: true, pixelSize: 16 });
});

test('effect direction is normalized as a shared angle or left automatic', () => {
  assert.equal(normalizeDirection(null), null);
  assert.equal(normalizeDirection(undefined), null);
  assert.equal(normalizeDirection('  '), null);
  assert.equal(normalizeDirection(0), 0);
  assert.equal(normalizeDirection(-0), 0);
  assert.equal(normalizeDirection(Math.PI * 2 + 0.5), 0.5);
  assert.equal(normalizeDirection(-Math.PI / 2), 4.712389);
  assert.equal(normalizeDirection('1.5707963'), 1.570796);
  for (const invalid of [NaN, Infinity, -Infinity, 'spin', {}, [], true]) {
    assert.throws(() => normalizeDirection(invalid), /特效方向必须/);
  }
});

test('tracker output is sanitized before persistence', () => {
  const normalized = normalizeTrackerResult({ ...tracker, points: tracker.points.map((point, index) => ({ ...point, x: index === 1 ? 1.5 : point.x, confidence: 3 })) },
    { start: 10, fps: 8, selection: tracker.selection, width: 512, height: 288 });
  assert.equal(normalized.points.length, 4);
  assert.equal(normalized.points[1].x, 1);
  assert.equal(normalized.points[1].confidence, 1);
  assert.equal(normalized.source.frameCount, 4);
  assert.equal(normalized.selection.w, 0.12);
});

test('manifest and engine scripts carry the tracked motion and selected style', () => {
  const effect = normalizeTrackerResult(tracker, { start: 10, fps: 8, selection: tracker.selection, width: 512, height: 288 });
  const options = normalizeEffectOptions({ element: '长剑', style: 'lightning', color: '#ffe066', width: 1.2, intensity: 1.3, pixelSize: 6, lifetime: 1.4, delay: 0.1, fadeIn: 0.2, fadeOut: 0.35, loop: true });
  const manifest = buildEffectManifest(project, state, effect, options, '2026-12-30T08:00:00.000Z');
  assert.equal(manifest.timing.fps, 8);
  assert.equal(manifest.timing.duration, 0.375);
  assert.equal(manifest.state.name, '挥剑');
  assert.equal(manifest.points[2].x, 0.78);
  assert.equal(manifest.styleLabel, '像素雷电');
  assert.equal(manifest.pixelSize, 6);
  assert.equal(manifest.direction, null);
  assert.equal(manifest.directionSource, 'trajectory');
  assert.deepEqual(manifest.lifecycle, { delay: 0.1, lifetime: 1.4, fadeIn: 0.2, fadeOut: 0.35, loop: true });
  assert.deepEqual(manifest.range, { firstFrame: 0, lastFrame: 3, firstGlobalFrame: 10, lastGlobalFrame: 13, frameCount: 4 });
  assert.deepEqual(manifest.coordinateSystem.range, [0, 1]);
  const files = buildEffectFiles(manifest);
  assert.deepEqual(Object.keys(files).sort(), ['README.md', 'godot/TrackedEffect.gd', 'trajectory.json', 'unity/TrackedEffect.cs']);
  const readme = files['README.md'];
  assert.match(readme, /长剑/);
  assert.match(readme, /像素雷电/);
  assert.match(readme, /动作第 1–4 帧（共 4 帧），4 个位置点/);
  assert.match(readme, /尾帧只限定轨迹采样范围，不会截断或重置生命周期与淡出/);
  assert.match(readme, /生命周期：延迟 0.1s，存留 1.4s，淡入 0.2s，淡出 0.35s，循环 开启/);
  const godot = files['godot/TrackedEffect.gd'];
  assert.match(godot, /^# Generated by Video Sprite Studio for Godot 4/);
  assert.match(godot, /extends Node2D/);
  assert.match(godot, /const STYLE := "lightning"/);
  assert.match(godot, /Vector2\(0\.78, 0\.36\)/);
  assert.match(godot, /func _draw\(\) -> void:/);
  assert.match(godot, /reference_size: Vector2 = Vector2\(512, 288\)/);
  assert.match(godot, /pixel_size: int = 6/);
  assert.match(godot, /@export var follow_trajectory: bool = true/);
  assert.match(godot, /@export var direction_degrees: float = 0/);
  assert.match(godot, /const DELAY := 0\.1/);
  assert.match(godot, /const LIFETIME := 1\.4/);
  assert.match(godot, /const FADE_IN := 0\.2/);
  assert.match(godot, /const FADE_OUT := 0\.35/);
  assert.match(godot, /const LOOPS := true/);
  assert.match(godot, /func _envelope\(time: float\) -> float:/);
  assert.match(godot, /func _put\(pos: Vector2, color: Color, alpha: float = 1\.0, cells: int = 1\) -> void:/);
  assert.match(godot, /func _disc\(/);
  assert.match(godot, /func _tongue\(/);
  assert.match(godot, /func _arc_ribbon\(/);
  assert.match(godot, /func _jagged\(/);
  assert.match(godot, /func _beam\(/);
  assert.match(godot, /func _ring\(/);
  assert.match(godot, /func _draw_flame\(\) -> void:/);
  assert.match(godot, /func _draw_slash\(\) -> void:/);
  assert.match(godot, /func _draw_lightning\(\) -> void:/);
  assert.match(godot, /func _draw_impact\(\) -> void:/);
  assert.match(godot, /func _draw_wind\(\) -> void:/);
  assert.match(godot, /func _draw_energy\(\) -> void:/);
  assert.match(godot, /pixelfx \(Patch, MIT\)/);
  assert.match(godot, /var _intro := 1\.0/);
  assert.match(godot, /var _outro := 0\.0/);
  assert.match(godot, /draw_set_transform\(_head \* \(1\.0 - stage_scale\)/);
  assert.match(godot, /var noise := _hash\(float\(cell_x\)/);
  const unity = files['unity/TrackedEffect.cs'];
  assert.match(unity, /^\/\/ Generated by Video Sprite Studio for Unity/);
  assert.match(unity, /public class TrackedEffect : MonoBehaviour/);
  assert.match(unity, /private const string Style = "lightning";/);
  assert.match(unity, /\[SerializeField\] private bool followTrajectory = true;/);
  assert.match(unity, /\[SerializeField\] private float directionDegrees = 0f;/);
  assert.match(unity, /new Vector2\(0\.78f, 0\.36f\)/);
  assert.match(unity, /private Vector3 ToLocal\(Vector2 normalized\)/);
  assert.match(unity, /OnDrawGizmosSelected/);
  assert.match(unity, /private Texture2D bufferTexture/);
  assert.match(unity, /private SpriteRenderer bufferRenderer/);
  assert.match(unity, /new Texture2D\(gridWidth, gridHeight, TextureFormat\.RGBA32, false\)/);
  assert.match(unity, /Sprite\.Create\(bufferTexture/);
  assert.match(unity, /private void Tongue\(/);
  assert.match(unity, /private void ArcRibbon\(/);
  assert.match(unity, /private Vector2\[\] Jagged\(/);
  assert.match(unity, /private void Beam\(/);
  assert.match(unity, /private void Ring\(/);
  assert.match(unity, /private void DrawFlame\(\)/);
  assert.match(unity, /private void DrawSlash\(\)/);
  assert.match(unity, /private void DrawLightning\(\)/);
  assert.match(unity, /private void DrawImpact\(\)/);
  assert.match(unity, /private void DrawWind\(\)/);
  assert.match(unity, /private void DrawEnergy\(\)/);
  assert.match(unity, /pixelfx \(Patch, MIT\)/);
  assert.match(unity, /private Color\[\] stagePixels/);
  assert.match(unity, /private void CompositeStage\(\)/);
  assert.match(unity, /if \(noise <= outro \* outro \* \(3f - 2f \* outro\)\) continue;/);
  assert.match(unity, /stageScale = \(0\.2f \+ 0\.8f \* reveal/);
  assert.match(unity, /private const float Delay = 0\.1f;/);
  assert.match(unity, /private const float Lifetime = 1\.4f;/);
  assert.match(unity, /private const float FadeIn = 0\.2f;/);
  assert.match(unity, /private const float FadeOut = 0\.35f;/);
  assert.match(unity, /private const bool Loops = true;/);
  assert.match(unity, /private float Envelope\(float time\)/);
  assert.match(unity, /private Vector3 Snap\(Vector3 position\)/);
  assert.equal((godot.match(/Vector2\(/g) || []).length > 4, true);
  assert.equal((unity.match(/new Vector2\(/g) || []).length >= 5, true);
  const parsed = JSON.parse(files['trajectory.json']);
  assert.equal(parsed.points.length, 4);
  assert.equal(parsed.style, 'lightning');
  assert.equal(parsed.lifecycle.lifetime, 1.4);
  assert.equal(parsed.pixelSize, 6);
  assert.equal(parsed.range.frameCount, 4);
  const subset = buildEffectManifest(project, state, { ...effect, firstFrame: 1, lastFrame: 2 }, options, '2026-12-30T08:00:00.000Z');
  assert.deepEqual(subset.range, { firstFrame: 1, lastFrame: 2, firstGlobalFrame: 11, lastGlobalFrame: 12, frameCount: 2 });
  assert.match(effectZipName('小骑士 demo', '挥剑', '长剑'), /^小骑士-demo_挥剑_长剑_effect\.zip$/);
});

test('manual direction drives the manifest, exported fields, flame plume and lightning fan', () => {
  const effect = {
    ...normalizeTrackerResult(tracker, { start: 10, fps: 8, selection: tracker.selection, width: 512, height: 288 }),
    direction: Math.PI,
  };
  const flameOptions = normalizeEffectOptions({
    element: '火舌', style: 'flame', color: '#ff7a2f', width: 1.2, intensity: 1.2, pixelSize: 4,
    lifetime: 1.2, delay: 0.05, fadeIn: 0.15, fadeOut: 0.25, loop: false,
  });
  const flameManifest = buildEffectManifest(project, state, effect, flameOptions, '2026-12-30T08:00:00.000Z');
  assert.equal(flameManifest.direction, normalizeDirection(Math.PI));
  assert.equal(flameManifest.directionSource, 'manual');
  const files = buildEffectFiles(flameManifest);
  const godot = files['godot/TrackedEffect.gd'];
  assert.match(godot, /@export var follow_trajectory: bool = false/);
  assert.match(godot, /@export var direction_degrees: float = 180/);
  assert.match(godot, /if not follow_trajectory:\s*\n\s*_heading = deg_to_rad\(direction_degrees\)/);
  assert.match(godot, /var plume_angle := _heading if not follow_trajectory else -PI \* 0\.5/);
  assert.match(godot, /_tongue\(root, plume_angle \+ lean/);
  assert.match(godot, /angle = _heading \+ \(float\(k\) \/ float\(maxi\(1, branch_count - 1\)\) - 0\.5\) \* 2\.5/);
  const unity = files['unity/TrackedEffect.cs'];
  assert.match(unity, /\[SerializeField\] private bool followTrajectory = false;/);
  assert.match(unity, /\[SerializeField\] private float directionDegrees = 180f;/);
  assert.match(unity, /if \(!followTrajectory\) heading = directionDegrees \* Mathf\.Deg2Rad;/);
  assert.match(unity, /float plumeAngle = followTrajectory \? -Mathf\.PI \* 0\.5f : heading;/);
  assert.match(unity, /Tongue\(root, plumeAngle \+ lean/);
  assert.match(unity, /angle = heading \+ \(branchCount > 1 \?/);
  assert.match(files['README.md'], /方向：手动 180°/);
  assert.match(files['README.md'], /follow_trajectory/);
  assert.match(files['README.md'], /direction_degrees/);

  const lightningManifest = buildEffectManifest(project, state, { ...effect, direction: 0 }, {
    ...flameOptions, element: '雷链', style: 'lightning', color: '#ffe066',
  }, '2026-12-30T08:00:00.000Z');
  assert.equal(lightningManifest.direction, 0);
  assert.equal(lightningManifest.directionSource, 'manual', 'zero degrees is a manual direction, not automatic');
  const lightningGodot = buildGodotScript(lightningManifest);
  assert.match(lightningGodot, /@export var follow_trajectory: bool = false/);
  assert.match(lightningGodot, /@export var direction_degrees: float = 0/);

  const autoFlame = buildEffectManifest(project, state, { ...effect, direction: null }, flameOptions, '2026-12-30T08:00:00.000Z');
  const autoGodot = buildGodotScript(autoFlame);
  assert.match(autoGodot, /@export var follow_trajectory: bool = true/);
  assert.match(autoGodot, /@export var direction_degrees: float = 270/, 'auto flame exposes 270° as the starting manual angle');
});

test('manual per-frame points fill timing and compute trajectory stats', () => {
  const raw = tracker.points.map((point, index) => ({ frame: point.frame, x: point.x + (index === 1 ? 0.05 : 0), y: point.y }));
  const result = normalizeManualPoints(raw, 10, 13, tracker.source, 8);
  assert.equal(result.points.length, 4);
  assert.equal(result.points[0].t, 0);
  assert.equal(result.points[3].t, 0.375);
  assert.equal(result.points[1].x, 0.77);
  assert.equal(result.points.every((point) => point.confidence === 1), true);
  assert.equal(result.stats.averageConfidence, 1);
  assert.ok(result.stats.pathLengthPx > 0);
  assert.deepEqual(result.selection, { x: 0, y: 0, w: 1, h: 1 });
  assert.throws(() => normalizeManualPoints(raw.slice(0, 3), 10, 13, tracker.source, 8), /每一帧/);
  const hostile = raw.map((point, index) => (index === 2 ? { ...point, y: -0.2 } : point));
  assert.throws(() => normalizeManualPoints(hostile, 10, 13, tracker.source, 8), /0 到 1/);
});

test('manual trajectory corrections update points and derived statistics', () => {
  const effect = normalizeTrackerResult(tracker, { start: 10, fps: 8, selection: tracker.selection, width: 512, height: 288 });
  const edited = effect.points.map((point, index) => (index === 2 ? { ...point, x: 0.82, y: 0.5, confidence: 0.3 } : { ...point }));
  const result = updateEffectPoints(edited, effect.points, effect.source);
  assert.equal(result.manualChanged, 1);
  assert.equal(result.points[2].x, 0.82);
  assert.equal(result.points[2].y, 0.5);
  assert.equal(result.points[2].confidence, 1);
  assert.equal(result.points[1].confidence, 0.9);
  assert.ok(result.stats.pathLengthPx > effect.stats.pathLengthPx);
  assert.ok(result.stats.displacementPx > 0);
  assert.equal(result.stats.duration, 0.375);
  assert.throws(() => updateEffectPoints(edited.slice(0, 2), effect.points, effect.source), /数量/);
  const outside = edited.map((point, index) => (index === 1 ? { ...point, x: 1.5 } : point));
  assert.throws(() => updateEffectPoints(outside, effect.points, effect.source), /0 到 1/);
});

test('Anormal VFX catalog pins 60 renderable reference presets and engine validation', () => {
  assert.equal(ANORMAL_PRESETS.length, 60);
  assert.equal(ANORMAL_PRESET_BY_ID.size, 60);
  const fireball = ANORMAL_PRESET_BY_ID.get('fireball_comet');
  assert.equal(fireball.name, '烈焰彗星火球');
  assert.deepEqual(fireball.anchor, [98, 64]);
  assert.match(fireball.defaultColor, /^#[0-9a-f]{6}$/i);
  assert.ok(fireball.durationSec >= 0.12);
  assert.equal(ANORMAL_PRESET_BY_ID.get('flame_pillar').baseAngle, 270);
  assert.equal(ANORMAL_PRESET_BY_ID.get('lightning_strike').baseAngle, 90);
  assert.deepEqual(normalizeEffectEngine({}), { engine: 'native', presetId: null, brushId: 'crescent_blade' });
  assert.deepEqual(normalizeEffectEngine({ engine: 'anormal', presetId: 'fireball_comet' }),
    { engine: 'anormal', presetId: 'fireball_comet', brushId: 'crescent_blade' });
  assert.deepEqual(normalizeEffectEngine({ engine: 'native' }, { engine: 'anormal', presetId: 'fireball_comet' }),
    { engine: 'native', presetId: 'fireball_comet', brushId: 'crescent_blade' }, 'switching back preserves the selected preset');
  assert.deepEqual(normalizeEffectEngine({ engine: 'trajectory', brushId: 'flame_ribbon' }),
    { engine: 'trajectory', presetId: null, brushId: 'flame_ribbon' });
  assert.throws(() => normalizeEffectEngine({ engine: 'trajectory', brushId: 'not_a_brush' }), /笔触类型无效/);
  assert.throws(() => normalizeEffectEngine({ engine: 'anormal' }), /必须选择一个预设/);
  assert.throws(() => normalizeEffectEngine({ engine: 'anormal', presetId: 'missing' }), /预设不存在/);
  assert.throws(() => normalizeEffectEngine({ engine: 'magic' }), /渲染引擎无效/);
  assert.throws(() => normalizeEffectEngine({ presetId: 42 }), /预设标识无效/);
  assert.equal(anormalPixelScale(4), 0.91);
  assert.ok(anormalPixelScale(16) > anormalPixelScale(4));
});

test('Anormal preset manifest bakes a PNG sheet and engine frame players', () => {
  const baseEffect = normalizeTrackerResult(tracker, { start: 10, fps: 8, selection: tracker.selection, width: 512, height: 288 });
  const effect = {
    ...baseEffect, engine: 'anormal', presetId: 'fireball_comet', direction: Math.PI / 2,
    source: { width: 512, height: 288, fps: 8, frameCount: 4 },
    points: baseEffect.points,
  };
  const options = normalizeEffectOptions({
    element: '火球', style: 'flame', color: ANORMAL_PRESET_BY_ID.get('fireball_comet').defaultColor,
    width: 1, intensity: 1, pixelSize: 4, lifetime: 1.4, delay: 0.1, fadeIn: 0.2, fadeOut: 0.35, loop: false,
  });
  const manifest = buildEffectManifest(project, state, effect, options, '2026-12-31T08:00:00.000Z');
  assert.equal(manifest.engine, 'anormal');
  assert.equal(manifest.presetId, 'fireball_comet');
  assert.equal(manifest.anormal.name, '烈焰彗星火球');
  assert.deepEqual(manifest.anormal.anchor, [98, 64]);
  assert.equal(manifest.anormal.baseAngle, 0);
  assert.equal(manifest.anormal.frameCount, 24);
  assert.equal(manifest.anormal.frameSize, 128);
  assert.equal(manifest.anormal.sheetColumns, 6);
  assert.equal(manifest.anormal.scale, 0.91);
  assert.throws(() => buildEffectFiles(manifest), /烘焙帧导出/);
  const files = buildAnormalEffectFiles(manifest);
  assert.deepEqual(Object.keys(files).sort(), [
    'README.md', 'godot/TrackedEffect.gd', 'preset_sheet.png', 'trajectory.json', 'unity/TrackedEffect.cs',
  ]);
  const png = files['preset_sheet.png'];
  assert.equal(Buffer.isBuffer(png), true);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 768);
  assert.equal(png.readUInt32BE(20), 512);
  assert.ok(png.length > 1000);
  const base64 = png.toString('base64');
  const godot = files['godot/TrackedEffect.gd'];
  assert.match(godot, /Anormal VFX preset/);
  assert.match(godot, /@export var pixel_scale: float = 0\.91/);
  assert.match(godot, /@export var use_auto_direction: bool = false/);
  assert.match(godot, /@export var direction_degrees: float = 90/);
  assert.match(godot, /const CARD_FRAME_COUNT := 24/);
  assert.match(godot, /const SHEET_COLUMNS := 6/);
  assert.match(godot, /Marshalls\.base64_to_raw\(SHEET_PNG_BASE64\)/);
  assert.match(godot, /draw_texture_rect_region\(_sheet, Rect2\(-ANCHOR\.x, -ANCHOR\.y/);
  assert.match(godot, /draw_set_transform\(head, rotation, Vector2\(draw_scale, draw_scale\)\)/);
  assert.ok(godot.includes(base64.slice(0, 400)));
  const unity = files['unity/TrackedEffect.cs'];
  assert.match(unity, /Anormal VFX preset/);
  assert.match(unity, /private float pixelScale = 0\.91f/);
  assert.match(unity, /private bool useAutoDirection = false/);
  assert.match(unity, /private float directionDegrees = 90f/);
  assert.match(unity, /private const int FrameSize = 128/);
  assert.match(unity, /Convert\.FromBase64String\(SheetPngBase64\)/);
  assert.match(unity, /sheetTexture\.LoadImage\(png, false\)/);
  assert.match(unity, /Sprite\.Create\(sheetTexture, rect/);
  assert.match(unity, /Quaternion\.Euler\(0f, 0f, rotation\)/);
  assert.ok(unity.includes(base64.slice(0, 400)));
  const readme = files['README.md'];
  assert.match(readme, /预设：烈焰彗星火球（fireball_comet）/);
  assert.match(readme, /方向：手动 90°/);
  assert.match(readme, /逐像素消散在导出播放器中以透明度淡出近似/);
  assert.match(readme, /Anormal VFX Pix/);
  const trajectory = JSON.parse(files['trajectory.json']);
  assert.equal(trajectory.engine, 'anormal');
  assert.equal(trajectory.presetId, 'fireball_comet');
  assert.equal(trajectory.direction, normalizeDirection(Math.PI / 2));

  const autoManifest = buildEffectManifest(project, state, {
    ...effect, presetId: 'flame_pillar', direction: null,
  }, { ...options, style: 'flame' }, '2026-12-31T08:00:00.000Z');
  const autoGodot = buildAnormalEffectFiles(autoManifest)['godot/TrackedEffect.gd'];
  assert.match(autoGodot, /@export var use_auto_direction: bool = true/);
  assert.match(autoGodot, /@export var direction_degrees: float = 270/);
});

test('Anormal trajectory mode generates a selected brush along the drawn path and exports it', () => {
  assert.equal(ANORMAL_BRUSHES.length, 5);
  assert.deepEqual(ANORMAL_BRUSHES.map((brush) => brush.id),
    ['crescent_blade', 'arc_lightning', 'flame_ribbon', 'ink_brush', 'shard_edge']);
  assert.equal(new Set(ANORMAL_BRUSHES.map((brush) => brush.description)).size, 5);
  const points = tracker.points.map((point) => ({ x: point.x, y: point.y }));
  const drawnCurve = Array.from({ length: 15 }, (_, index) => {
    const u = index / 14;
    return { x: 0.1 + u * 0.8, y: 0.75 - Math.sin(u * Math.PI) * 0.35 };
  });
  const renderedById = new Map();
  for (const brush of ANORMAL_BRUSHES) {
    const rendered = renderBrushFrames({
      points: drawnCurve, brushId: brush.id, color: '#d42b55', widthPeak: 13, width: 512, height: 288, glow: 0.9,
    });
    renderedById.set(brush.id, rendered);
    assert.equal(rendered.valid, true, `${brush.id} must render along the drawn path`);
    assert.equal(rendered.frameCount, 13);
    assert.equal(rendered.peakFrame, 12);
    assert.equal(rendered.frames.length, 13);
    assert.ok(rendered.frames.every((frame) => frame.width === 128 && frame.height === 128 && frame.rgba.length === 128 * 128 * 4));
    const peak = rendered.frames[rendered.peakFrame];
    let opaque = 0;
    let minX = 128;
    let maxX = -1;
    for (let y = 0; y < 128; y += 1) {
      for (let x = 0; x < 128; x += 1) {
        if (peak.rgba[(y * 128 + x) * 4 + 3] > 0) {
          opaque += 1;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
        }
      }
    }
    assert.ok(opaque > 150, `${brush.id} must rasterize the whole stroke, not only a head glow`);
    assert.ok(maxX - minX > 60, `${brush.id} must cover the drawn curve at its peak frame`);
  }
  const partsByBrush = {
    crescent_blade: 1, arc_lightning: 6, flame_ribbon: 9, ink_brush: 4, shard_edge: 6,
  };
  const peakByBrush = {};
  for (const [brushId, parts] of Object.entries(partsByBrush)) {
    const rendered = renderedById.get(brushId);
    assert.equal(rendered.profile.parts, parts, `${brushId} must use its own silhouette recipe`);
    const first = brushFrameSummary(rendered.frames[0]);
    const peak = brushFrameSummary(rendered.frames[rendered.peakFrame]);
    peakByBrush[brushId] = peak;
    assert.ok(first.opaque > 0 && first.opaque < peak.opaque * 0.3,
      `${brushId} must grow gradually instead of revealing all parts at once`);
    assert.ok(first.maxX < peak.maxX - 30,
      `${brushId} must start near the beginning of the drawn path`);
  }
  // Distinct silhouettes and palettes: the styles must not collapse into one recoloured ribbon.
  assert.ok(peakByBrush.shard_edge.components >= 5,
    'crystal shards must be separated by visible breaks');
  assert.equal(peakByBrush.shard_edge.smallComponents, 0,
    'crystal shards must not be swallowed by stray speckle pixels');
  assert.equal(peakByBrush.shard_edge.opaque, peakByBrush.shard_edge.strong,
    'crystal shards must stay crisp instead of generating a noisy halo');
  assert.ok(peakByBrush.shard_edge.cool > peakByBrush.shard_edge.warm * 2,
    'crystal shards must keep their cool ice facets even with a warm base colour');
  assert.ok(peakByBrush.arc_lightning.cool > peakByBrush.arc_lightning.warm * 2,
    'arc lightning must keep cool electric highlights');
  assert.ok(peakByBrush.arc_lightning.averageLight > 150,
    'arc lightning must retain a bright razor spine inside its blue rim');
  assert.ok(peakByBrush.flame_ribbon.saturation > 0.5,
    'flame ribbon must keep a hot, high-saturation core');
  assert.ok(peakByBrush.flame_ribbon.opaque - peakByBrush.flame_ribbon.strong > 100,
    'flame ribbon must expose a visibly translucent outer flame instead of only a hard outline');
  assert.ok(peakByBrush.ink_brush.averageLight < 110,
    'ink brush must stay dark instead of inheriting the bright body colour');
  assert.ok(peakByBrush.ink_brush.internalGaps >= 40,
    'ink brush must contain transparent flying-white channels through the body');
  assert.ok(peakByBrush.crescent_blade.averageLight > 150
    && peakByBrush.crescent_blade.warm > peakByBrush.crescent_blade.cool,
  'crescent blade must keep a bright, warm metallic edge');
  const flameLow = renderBrushFrames({
    points: drawnCurve, brushId: 'flame_ribbon', color: '#d42b55', widthPeak: 13, width: 512, height: 288, glow: 0.9, strength: 0.2,
  });
  const flameHigh = renderBrushFrames({
    points: drawnCurve, brushId: 'flame_ribbon', color: '#d42b55', widthPeak: 13, width: 512, height: 288, glow: 0.9, strength: 2,
  });
  assert.equal(flameLow.profile.strength, 0.2);
  assert.equal(flameHigh.profile.strength, 2);
  assert.ok(brushFrameSummary(flameHigh.frames[12]).opaque > brushFrameSummary(flameLow.frames[12]).opaque * 1.15,
    'effect strength must enlarge flame tongues as well as the glow');
  const flat = renderBrushFrames({ points: points.slice(0, 1), brushId: 'crescent_blade' });
  assert.equal(flat.valid, false, 'a single point must not generate a stroke');
  assert.equal(anormalBrushWidthPeak(1.5), 16.5);
  assert.ok(Math.abs(anormalBrushGlow(1.2) - 0.91) < 1e-9);
  const baseEffect = normalizeTrackerResult(tracker, { start: 10, fps: 8, selection: tracker.selection, width: 512, height: 288 });
  const effect = {
    ...baseEffect, engine: 'trajectory', brushId: 'flame_ribbon', presetId: null, direction: Math.PI / 2,
    source: { width: 512, height: 288, fps: 8, frameCount: 4 },
  };
  const options = normalizeEffectOptions({
    element: '火舌', style: 'flame', color: '#ffb347', width: 1.5, intensity: 1.2, pixelSize: 4,
    lifetime: 1.6, delay: 0.05, fadeIn: 0.2, fadeOut: 0.3, loop: false,
  });
  const manifest = buildEffectManifest(project, state, effect, options, '2026-12-31T09:00:00.000Z');
  assert.equal(manifest.engine, 'trajectory');
  assert.equal(manifest.brushId, 'flame_ribbon');
  assert.equal(manifest.anormal, null);
  assert.equal(manifest.brush.id, 'flame_ribbon');
  assert.equal(manifest.brush.name, '炽焰火舌');
  assert.equal(manifest.brush.widthPeak, 16.5);
  assert.equal(manifest.brush.frameCount, 13);
  assert.equal(manifest.brush.totalFrames, 24);
  assert.equal(manifest.brush.peakFrame, 12);
  assert.throws(() => buildEffectFiles(manifest), /烘焙帧导出/);
  const files = buildBrushEffectFiles(manifest);
  assert.deepEqual(Object.keys(files).sort(), [
    'README.md', 'godot/TrackedEffect.gd', 'preset_sheet.png', 'trajectory.json', 'unity/TrackedEffect.cs',
  ]);
  const png = files['preset_sheet.png'];
  assert.equal(Buffer.isBuffer(png), true);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 768);
  assert.equal(png.readUInt32BE(20), 384);
  const godot = files['godot/TrackedEffect.gd'];
  assert.match(godot, /Anormal VFX trajectory stroke/);
  assert.match(godot, /const CARD_FRAME_COUNT := 13/);
  assert.match(godot, /const SHEET_COLUMNS := 6/);
  assert.match(godot, /draw_set_transform\(reference_size \* 0\.5, 0\.0, Vector2\(stage_scale, stage_scale\)\)/);
  assert.match(godot, /draw_texture_rect_region\(_sheet, Rect2\(-side \* 0\.5, -side \* 0\.5, side, side\)/);
  const unity = files['unity/TrackedEffect.cs'];
  assert.match(unity, /Anormal VFX trajectory stroke/);
  assert.match(unity, /new GameObject\("AnormalTrajectoryBrush"\)/);
  assert.match(unity, /Sprite\.Create\(sheetTexture, rect, new Vector2\(0\.5f, 0\.5f\), 1f\)/);
  assert.match(unity, /float unitScale = side \/ FrameSize \* stageScale/);
  const readme = files['README.md'];
  assert.match(readme, /笔触类型：炽焰火舌（flame_ribbon）/);
  assert.match(readme, /轨迹形状已烘焙进图集/);
  assert.match(readme, /特效强度：1\.2×/);
  const trajectory = JSON.parse(files['trajectory.json']);
  assert.equal(trajectory.engine, 'trajectory');
  assert.equal(trajectory.brushId, 'flame_ribbon');
  assert.equal(trajectory.brush.widthPeak, 16.5);
  assert.equal(trajectory.intensity, 1.2);
});
