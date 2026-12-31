import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_SETTINGS } from '../lib/settings.js';

const clientSource = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const cssSource = clientSource.match(/const CSS = `([\s\S]*?)`;\n/)?.[1] || '';

function rule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return cssSource.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1] || '';
}

test('state list is bounded and scrolls vertically inside its own viewport', () => {
  const listRule = rule('.vss-state-list');
  assert.match(listRule, /max-height\s*:/, 'state list must cap its height');
  assert.match(listRule, /overflow-y\s*:\s*auto\b/, 'state list must scroll vertically');
  assert.match(listRule, /overscroll-behavior\s*:\s*contain\b/, 'list scrolling must not chain into the page');
});

test('export panel sits in the left column and uses a single-column form there', () => {
  const left = clientSource.match(/const left = h\('div', \{ className: 'vss-side' \},([\s\S]*?)\n        \);/)?.[1] || '';
  const right = clientSource.match(/const right = h\('div', \{ className: 'vss-main' \},([\s\S]*?)\n        \);/)?.[1] || '';
  assert.match(left, /h\(ExportPanel,/, 'export panel must be in the left column');
  assert.doesNotMatch(right, /h\(ExportPanel,/, 'export panel must not remain in the right column');
  assert.equal((clientSource.match(/className: 'vss-card vss-export-card'/g) || []).length, 1,
    'only the export card must use the narrow export-card layout');
  assert.match(clientSource, /const atlasUrl[^\n]*\n\s*return h\('section', \{ className: 'vss-card vss-export-card' \},/,
    'the export panel root must carry vss-export-card');
  assert.match(rule('.vss-export-card .vss-export-grid'), /grid-template-columns\s*:\s*1fr\b/,
    'export form must fit the narrow left column');
});

test('reset restores extraction defaults and keeps the state sensitivity untouched', () => {
  const match = clientSource.match(/const resetExtractionDraft = \(previous, source, defaults\) => \(\{[\s\S]*?\n    \}\);/);
  assert.ok(match, 'resetExtractionDraft helper must exist');
  const resetExtractionDraft = new Function(`${match[0]}\nreturn resetExtractionDraft;`)();
  const previous = {
    ...DEFAULT_SETTINGS, fps: 16, maxFrames: 200, maxEdge: 1024, startSec: 2, endSec: 8,
    matteMode: 'grabcut', bgColor: '#123456', tolerance: 0.4, feather: 3,
    despill: false, cleanup: false, sensitivity: 0.9,
  };
  const next = resetExtractionDraft(previous, { duration: 15.072 }, DEFAULT_SETTINGS);
  assert.deepEqual(next, { ...DEFAULT_SETTINGS, endSec: 15.072, sensitivity: 0.9 });
  assert.equal(previous.fps, 16, 'reset must not mutate the previous draft');
});

test('settings panel exposes a wired reset button and a visible notice', () => {
  const settingsPanel = clientSource.match(/function SettingsPanel[\s\S]*?\n    \}\n\n    function PreviewPanel/)?.[0] || '';
  assert.match(settingsPanel, /onReset/);
  assert.match(settingsPanel, /onClick:\s*onReset/);
  assert.match(settingsPanel, /T\('重置设置'\)/);
  assert.match(clientSource, /onReset:\s*resetExtractionSettings/);
  assert.match(clientSource, /setNotice\(\{ kind: 'info', text: T\('已恢复默认提取设置/);
});

test('action effects panel is manual per-frame, pixel styled and exports scripts', () => {
  const right = clientSource.match(/const right = h\('div', \{ className: 'vss-main' \},([\s\S]*?)\n        \);/)?.[1] || '';
  assert.doesNotMatch(right, /h\(EffectsPanel,/, 'effects must no longer be squeezed into the right workbench column');
  assert.match(clientSource, /className: 'vss-workspace-full'[\s\S]*?h\(EffectsPanel,/,
    'the full-width effects workspace must sit below the two-column workbench');
  assert.match(clientSource, /function EffectsPanel\(/);
  assert.match(clientSource, /paintEffectPreview/);
  assert.match(clientSource, /onPointerDown: drawingMode \? beginStroke : onPointerDown/);
  assert.match(clientSource, /onPointerMove: drawingMode \? moveStroke : onPointerMove/);
  assert.match(clientSource, /onPointerUp: drawingMode \? finishStroke : finishPointer/);
  assert.match(clientSource, /\/effects\/manual/);
  assert.match(clientSource, /\/effects\/export/);
  assert.match(clientSource, /\/effects\/\$\{trackedEffect\.id\}\/download/);
  assert.match(clientSource, /vss-fx-point-handle/);
  assert.match(clientSource, /data-testid': 'vss-fx-next'/);
  assert.match(clientSource, /T\('上一帧'\)/);
  assert.match(clientSource, /T\('下一帧'\)/);
  assert.match(clientSource, /T\('存留时间（秒）'\)/);
  assert.match(clientSource, /T\('延迟（秒）'\)/);
  assert.match(clientSource, /T\('淡入（秒）'\)/);
  assert.match(clientSource, /T\('淡出（秒）'\)/);
  assert.match(clientSource, /T\('循环播放'\)/);
  assert.match(clientSource, /T\('像素块大小'\)/);
  assert.match(clientSource, /const \[previewDone, setPreviewDone\] = useState\(false\)/);
  assert.match(clientSource, /const canvasIntro = previewing \?/);
  assert.match(clientSource, /const canvasOutro = previewing && fadeOut/);
  assert.match(clientSource, /setPreviewDone\(true\)/);
  assert.match(clientSource, /onPointerDownCapture: wakeEditingPreview/);
  assert.match(clientSource, /'data-fx-play': 'true'/);
  assert.match(clientSource, /T\(previewDone \? '预览结束，点击画面或修改参数继续编辑'/);
  assert.match(clientSource, /淡入 \/ 淡出同时控制成形、透明度与像素消散/);
  assert.match(clientSource, /const \[direction, setDirection\] = useState\(null\)/);
  assert.match(clientSource, /const directionDragRef = useRef\(null\)/);
  assert.match(clientSource, /const committedDirectionRef = useRef\(null\)/);
  assert.match(clientSource, /function fxNormalizeAngle\(angle\)/);
  assert.match(clientSource, /function fxDirectionValue\(value\)/);
  assert.match(clientSource, /function fxAutoHeading\(points, frame, width, height, px = 4\)/);
  assert.match(clientSource, /const manualDirection = direction !== null/);
  assert.match(clientSource, /direction, showPath: !previewing/);
  assert.match(clientSource, /direction: options\.direction !== undefined \? options\.direction : direction/);
  assert.match(clientSource, /'data-testid': 'vss-fx-direction-handle'/);
  assert.match(clientSource, /'data-testid': 'vss-fx-direction-auto'/);
  assert.match(clientSource, /T\('自动方向'\)/);
  assert.match(clientSource, /T\('方向（度）'\)/);
  assert.match(clientSource, /onPointerDown: onDirectionDown, onPointerMove: onDirectionMove/);
  assert.match(clientSource, /const finishDirection = \(event\) =>/);
  assert.match(clientSource, /onCommit: \(value\) => \{\s*void commitDirection/);
  assert.match(clientSource, /const commitDirection = async \(nextDirection, options = \{\}\) =>/);
  assert.match(clientSource, /direction: null,/);
  assert.match(clientSource, /const \[engine, setEngine\] = useState\('native'\)/);
  assert.match(clientSource, /const \[presetId, setPresetId\] = useState\(null\)/);
  assert.match(clientSource, /const ANORMAL_RUNTIME_URL = '\/video-sprite-studio\/vendor\/anormal\/runtime\.js(\?[^']*)?'/);
  assert.match(clientSource, /loadAnormalRuntime\(\)/);
  assert.match(clientSource, /function fxAnormalScale\(pixelSize\)/);
  assert.match(clientSource, /function fxFrameToCanvas\(frame\)/);
  assert.match(clientSource, /anormalRuntime\.renderPresetFrames\(presetId, color/);
  assert.match(clientSource, /'data-testid': 'vss-fx-engine'/);
  assert.match(clientSource, /'data-testid': 'vss-fx-anormal-preset'/);
  assert.match(clientSource, /T\('渲染引擎'\)/);
  assert.match(clientSource, /Anormal VFX 预设/);
  assert.match(clientSource, /engine, presetFrames: presetFrames\?\.frames/);
  assert.match(clientSource, /ctx\.drawImage\(presetFrames\[frameIndex\], -Number\(anchor\[0\] \|\| 0\)/);
  assert.match(clientSource, /engine, presetId: presetId \|\| null/);
  assert.match(clientSource, /setEngine\(\['anormal', 'trajectory'\]\.includes\(effect\.engine\) \? effect\.engine : 'native'\)/);
  assert.match(clientSource, /const \[brushId, setBrushId\] = useState\('crescent_blade'\)/);
  assert.match(clientSource, /return Math\.max\(3, Math\.min\(28, \(Number\(width\) \|\| 1\) \* 11\)\)/);
  assert.match(clientSource, /engine === 'trajectory'\s*\? 0/);
  assert.match(clientSource, /anormalRuntime\.renderBrushFrames\(\{/);
  assert.match(clientSource, /options\.engine === 'anormal'\s*\? 'anormal'\s*:\s*options\.engine === 'trajectory'\s*\? 'trajectory'\s*:\s*'native'/);
  assert.match(clientSource, /engine !== 'trajectory' \|\| !anormalRuntime/);
  assert.match(clientSource, /if \(engine === 'trajectory'\) \{/);
  assert.match(clientSource, /ctx\.drawImage\(brushFrames\[index\], \(width - side\) \/ 2, \(height - side\) \/ 2, side, side\)/);
  assert.match(clientSource, /engine !== 'trajectory' && h\('div', \{ className: 'vss-fx-direction-row' \}/);
  assert.match(clientSource, /h\('option', \{ value: 'trajectory' \}, T\('Anormal 轨迹笔触'\)\)/);
  assert.match(clientSource, /'data-testid': 'vss-fx-brush'/);
  assert.match(clientSource, /T\('笔触类型'\)/);
  assert.match(clientSource, /T\('笔触宽度'\)/);
  assert.match(clientSource, /T\('特效强度'\)/);
  assert.match(clientSource, /strength: Number\(intensity\) \|\| 1/);
  assert.match(clientSource, /width: Number\(options\.width \?\? width\), intensity: Number\(options\.intensity \?\? intensity\)/);
  assert.match(clientSource, /const commitBrushLook = async \(field, value\) =>/);
  assert.match(clientSource, /onPointerUp: \(event\) => \{ void commitBrushLook\('intensity', event\.currentTarget\.value\); \}/);
  assert.match(clientSource, /renderBrushFrames/);
  assert.match(clientSource, /engine, presetId: presetId \|\| null, brushId: options\.brushId \?\? brushId/);
  assert.match(clientSource, /const handleBrush = async \(event\) => \{/);
  assert.match(clientSource, /savePoints\(points, \{ silent: true, brushId: next\.id \}\)/);
  assert.match(clientSource, /if \(engine !== 'anormal' \|\| !presetId \|\| !anormalRuntime\)/);
  assert.match(clientSource, /const \[drawingMode, setDrawingMode\] = useState\(false\)/);
  assert.match(clientSource, /const \[strokeDraft, setStrokeDraft\] = useState\(null\)/);
  assert.match(clientSource, /const \[strokeUndo, setStrokeUndo\] = useState\(null\)/);
  assert.match(clientSource, /function fxSmoothStroke\(raw, iterations = 2\)/);
  assert.match(clientSource, /function fxResampleStroke\(stroke, count, width = 1, height = 1\)/);
  assert.match(clientSource, /function fxPointsFromStroke\(raw, state, firstFrame, lastFrame, fps, width = 1, height = 1\)/);
  assert.match(clientSource, /'data-testid': 'vss-fx-draw-toggle'/);
  assert.match(clientSource, /'data-testid': 'vss-fx-stroke-undo'/);
  assert.match(clientSource, /T\(drawingMode \? '退出画线' : '画线生成轨迹'\)/);
  assert.match(clientSource, /className: 'vss-fx-draw-tools'/);
  assert.match(clientSource, /className: 'vss-fx-stroke'/);
  assert.match(clientSource, /vectorEffect: 'non-scaling-stroke'/);
  assert.match(clientSource, /fxPointsFromStroke\(raw, selectedState, firstFrame, lastFrame, fps, analysis\.width, analysis\.height\)/);
  assert.match(clientSource, /setStrokeUndo\(previous\)/);
  assert.match(clientSource, /T\('已按笔迹生成 \{n0\} 个轨迹点。'/);
  assert.doesNotMatch(clientSource, /\/effects\/track/);
  assert.doesNotMatch(clientSource, /开始跟踪|重新跟踪/);
  assert.match(clientSource, /style === 'flame'/);
  assert.match(clientSource, /style === 'slash'/);
  assert.match(clientSource, /style === 'lightning'/);
  assert.match(clientSource, /style === 'impact'/);
  assert.match(clientSource, /style === 'wind'/);
  assert.match(clientSource, /style === 'energy'/);
  assert.match(clientSource, /const arcRibbon = \(/);
  assert.match(clientSource, /const tongue = \(/);
  assert.match(clientSource, /const beam = \(/);
  assert.match(clientSource, /const ring = \(/);
  assert.match(clientSource, /const disc = \(/);
  assert.match(clientSource, /const diamond = \(/);
  assert.match(clientSource, /const jagged = \(/);
  assert.match(clientSource, /const sparkle = \(/);
  assert.match(clientSource, /palette\.ink/);
  assert.match(clientSource, /pixelfx \(Patch, MIT\) and Jeff FX/);
  assert.match(clientSource, /function fxStageScale\(intro, outro\)/);
  assert.match(clientSource, /function fxDissolveCutoff\(outro\)/);
  assert.match(clientSource, /function fxPreviewLayer\(canvas, width, height\)/);
  assert.match(clientSource, /outCtx\.globalCompositeOperation = 'destination-out'/);
  assert.match(clientSource, /outCtx\.drawImage\(ctx\.canvas, 0, 0, width, height\)/);
  assert.match(clientSource, /function fxDraftRangePoints\(/);
  assert.match(clientSource, /function fxResizePoints\(/);
  assert.match(clientSource, /T\(addingFx \? '新建中…' : '新建特效'\)/);
  assert.match(clientSource, /T\('首帧'\)/);
  assert.match(clientSource, /T\('尾帧'\)/);
  assert.match(clientSource, /handleRangeChange\('first'/);
  assert.match(clientSource, /handleRangeChange\('last'/);
  assert.match(clientSource, /'data-testid': 'vss-fx-tab'/);
  assert.match(clientSource, /'data-testid': 'vss-fx-add'/);
  assert.match(clientSource, /'data-testid': 'vss-fx-range-start'/);
  assert.match(clientSource, /'data-testid': 'vss-fx-range-end'/);
  assert.match(clientSource, /firstFrame: options\.firstFrame \?\? firstFrame/);
  assert.match(clientSource, /首尾帧只限定轨迹采样范围；淡入淡出由生命周期独立控制/);
  assert.match(rule('.vss-fx-tabs'), /flex-wrap\s*:\s*wrap/);
  assert.match(rule('.vss-fx-tab[data-active="true"]'), /font-weight\s*:\s*650/);
  assert.match(rule('.vss-fx-layout'), /grid-template-columns\s*:/);
  assert.match(rule('.vss-workspace-full'), /margin-top\s*:\s*14px/);
  assert.match(rule('.vss-fx-layout'), /1\.35fr/);
  assert.match(rule('.vss-fx-controls'), /grid-template-columns\s*:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(rule('.vss-fx-control-col'), /flex-direction\s*:\s*column/);
  assert.match(rule('.vss-fx-spatial-controls'), /flex-direction\s*:\s*column/);
  assert.match(rule('.vss-fx-draw-tools'), /flex-wrap\s*:\s*wrap/);
  assert.match(rule('.vss-fx-draw-hint'), /flex\s*:\s*1 1 100%/);
  assert.match(rule('.vss-fx-stage--drawing'), /box-shadow\s*:\s*inset/);
  assert.match(rule('.vss-fx-stroke'), /pointer-events\s*:\s*none/);
  assert.match(rule('.vss-fx-stroke-line'), /vector-effect\s*:\s*non-scaling-stroke/);
  assert.match(clientSource, /className: 'vss-fx-spatial-controls'[\s\S]*?T\('首帧'\)[\s\S]*?T\('自动方向'\)/,
    'frame range and direction controls must sit with the stage column');
  assert.match(cssSource, /@media \(max-width: 1280px\) \{[\s\S]*?\.vss-fx-controls \{ grid-template-columns: 1fr; \}/);
  assert.match(rule('.vss-fx-stage'), /touch-action\s*:\s*none/);
  assert.match(rule('.vss-fx-point-handle'), /pointer-events\s*:\s*none/);
  assert.match(rule('.vss-fx-direction'), /pointer-events\s*:\s*none/);
  assert.match(rule('.vss-fx-direction-handle'), /pointer-events\s*:\s*auto/);
  assert.match(rule('.vss-fx-direction-handle'), /touch-action\s*:\s*none/);
  assert.match(rule('.vss-anormal-preset'), /display\s*:\s*flex/);
  assert.match(rule('.vss-fx-preset-error'), /state-error-primary/);
  assert.match(rule('.vss-fx-brush-empty'), /state-warn-primary/);
});

test('direction controls commit on edit, support auto and snap dragging to 15 degrees', () => {
  const numberInput = clientSource.match(/function FxNumberInput\([\s\S]*?\n    \}/)?.[0] || '';
  assert.match(numberInput, /const latestRef = useRef\(null\)/);
  assert.match(numberInput, /const dirtyRef = useRef\(false\)/);
  assert.match(numberInput, /if \(!onCommit \|\| !dirtyRef\.current\) return;/);
  assert.match(numberInput, /onBlur: \(\) => \{\s*commitEdited\(\);/);
  assert.match(clientSource, /const handleAutoDirection = \(event\) =>/);
  assert.match(clientSource, /const snap = Math\.PI \/ 12/);
  assert.match(clientSource, /const delta = Math\.abs\(next - drag\.startAngle\)/);
  assert.match(clientSource, /event\.type === 'pointercancel' \|\| !drag\.moved/);
  assert.match(clientSource, /setDirection\(drag\.previous\)/);
  assert.match(clientSource, /directionFromPointer/);
  assert.match(rule('.vss-fx-direction'), /transform-origin\s*:\s*0 0/);
  assert.match(rule('.vss-fx-auto-direction'), /flex\s*:\s*1 1 120px/);
});

test('direction helpers normalize angles and infer trajectory headings', () => {
  const clampSource = clientSource.match(/function fxClamp\([\s\S]*?\n    \}/)?.[0] || '';
  const sampleSource = clientSource.match(/function fxSampleFrame\([\s\S]*?\n    \}/)?.[0] || '';
  const normalizeSource = clientSource.match(/function fxNormalizeAngle\([\s\S]*?\n    \}/)?.[0] || '';
  const valueSource = clientSource.match(/function fxDirectionValue\([\s\S]*?\n    \}/)?.[0] || '';
  const headingSource = clientSource.match(/function fxAutoHeading\([\s\S]*?\n    \}/)?.[0] || '';
  const { fxNormalizeAngle, fxDirectionValue, fxAutoHeading } = new Function(
    `${clampSource}\n${sampleSource}\n${normalizeSource}\n${valueSource}\n${headingSource}\nreturn { fxNormalizeAngle, fxDirectionValue, fxAutoHeading };`,
  )();
  assert.ok(Math.abs(fxNormalizeAngle(-Math.PI / 2) - Math.PI * 1.5) < 1e-10);
  assert.equal(fxNormalizeAngle(Math.PI * 4 + 0.25), 0.25);
  assert.equal(fxDirectionValue(null), null);
  assert.equal(fxDirectionValue(undefined), null);
  assert.equal(fxDirectionValue(''), null);
  assert.equal(fxDirectionValue('spin'), null);
  assert.equal(fxDirectionValue(String(Math.PI / 2)), fxNormalizeAngle(Math.PI / 2));
  const right = [{ frame: 0, x: 0.2, y: 0.5 }, { frame: 3, x: 0.8, y: 0.5 }];
  assert.ok(Math.abs(fxAutoHeading(right, 0, 512, 288)) < 1e-10);
  const down = [{ frame: 0, x: 0.5, y: 0.2 }, { frame: 3, x: 0.5, y: 0.8 }];
  assert.ok(Math.abs(fxAutoHeading(down, 0, 512, 288) - Math.PI / 2) < 1e-10);
  assert.equal(fxAutoHeading([{ frame: 0, x: 0.5, y: 0.5 }], 0, 512, 288), 0);
});

test('effect staging grows from the target and ends with pixel dissolve', () => {
  const clampSource = clientSource.match(/function fxClamp\([\s\S]*?\n    \}/)?.[0] || '';
  const envelopeSource = clientSource.match(/function fxEnvelope\([\s\S]*?\n    \}/)?.[0] || '';
  const scaleSource = clientSource.match(/function fxStageScale\([\s\S]*?\n    \}/)?.[0] || '';
  const cutoffSource = clientSource.match(/function fxDissolveCutoff\([\s\S]*?\n    \}/)?.[0] || '';
  const { fxEnvelope, fxStageScale, fxDissolveCutoff } = new Function(
    `${clampSource}\n${envelopeSource}\n${scaleSource}\n${cutoffSource}\nreturn { fxEnvelope, fxStageScale, fxDissolveCutoff };`,
  )();
  assert.equal(fxEnvelope(0, { lifetime: 1, delay: 0, fadeIn: 0.2, fadeOut: 0 }), 0);
  assert.equal(fxEnvelope(0.1, { lifetime: 1, delay: 0, fadeIn: 0.2, fadeOut: 0 }), 0.5);
  assert.equal(fxEnvelope(0.5, { lifetime: 1, delay: 0, fadeIn: 0.2, fadeOut: 0 }), 1);
  assert.equal(fxEnvelope(1, { lifetime: 1, delay: 0, fadeIn: 0.2, fadeOut: 0 }), 0);
  assert.ok(fxStageScale(0, 0) < 0.3, 'an effect must start small instead of appearing at full size');
  assert.ok(fxStageScale(0.35, 0) < 0.85, 'intro scaling must be visible during fade-in');
  assert.ok(fxStageScale(0.7, 0) > fxStageScale(0.35, 0));
  assert.equal(fxStageScale(1, 0), 1);
  assert.ok(fxStageScale(1, 0.6) > 1, 'outro should expand before dissolving');
  assert.equal(fxDissolveCutoff(0), 0);
  assert.ok(fxDissolveCutoff(0.5) > 0.4 && fxDissolveCutoff(0.5) < 0.6);
  assert.equal(fxDissolveCutoff(1), 1);
});

test('freehand strokes smooth and resample into editable per-frame trajectory points', () => {
  const clampSource = clientSource.match(/function fxClamp\([\s\S]*?\n    \}/)?.[0] || '';
  const smoothSource = clientSource.match(/function fxSmoothStroke\([\s\S]*?\n    \}/)?.[0] || '';
  const resampleSource = clientSource.match(/function fxResampleStroke\([\s\S]*?\n    \}/)?.[0] || '';
  const pointsSource = clientSource.match(/function fxPointsFromStroke\([\s\S]*?\n    \}/)?.[0] || '';
  const { fxSmoothStroke, fxResampleStroke, fxPointsFromStroke } = new Function(
    `${clampSource}\n${smoothSource}\n${resampleSource}\n${pointsSource}\nreturn { fxSmoothStroke, fxResampleStroke, fxPointsFromStroke };`,
  )();
  const line = [{ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }];
  const sampled = fxResampleStroke(line, 5, 512, 288);
  assert.equal(sampled.length, 5);
  assert.ok(Math.abs(sampled[0].x - 0.2) < 1e-9);
  assert.ok(Math.abs(sampled[2].x - 0.5) < 1e-9);
  assert.ok(Math.abs(sampled[4].x - 0.8) < 1e-9);
  assert.ok(sampled.every((point) => Math.abs(point.y - 0.5) < 1e-9));
  const curve = [{ x: 0.1, y: 0.2 }, { x: 0.5, y: 0.8 }, { x: 0.9, y: 0.2 }];
  const smoothed = fxSmoothStroke(curve, 2);
  assert.ok(smoothed.length > curve.length, 'freehand corners must be smoothed');
  assert.ok(smoothed.every((point) => point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1));
  assert.deepEqual(smoothed[0], curve[0]);
  assert.deepEqual(smoothed[smoothed.length - 1], curve[curve.length - 1]);
  const points = fxPointsFromStroke(curve, { start: 10 }, 2, 6, 8, 512, 288);
  assert.equal(points.length, 5);
  assert.deepEqual(points.map((point) => point.frame), [12, 13, 14, 15, 16]);
  assert.deepEqual(points.map((point) => point.t), [0, 0.125, 0.25, 0.375, 0.5]);
  assert.equal(points.every((point) => point.confidence === 1), true);
  assert.ok(Math.abs(points[0].x - 0.1) < 1e-5);
  assert.ok(Math.abs(points[4].x - 0.9) < 1e-5);
  assert.ok(points.every((point) => point.x >= 0.1 && point.x <= 0.9));
  const single = fxResampleStroke([{ x: 0.4, y: 0.6 }], 3, 512, 288);
  assert.equal(single.length, 3);
  assert.ok(single.every((point) => point.x === 0.4 && point.y === 0.6));
  const empty = fxPointsFromStroke([], { start: 0 }, 0, 0, 8, 512, 288);
  assert.equal(empty.length, 1);
  assert.deepEqual({ x: empty[0].x, y: empty[0].y }, { x: 0.5, y: 0.5 });
});
