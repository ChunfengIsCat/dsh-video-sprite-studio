import { StudioError } from './errors.js';
import { encodePngRgba } from './png.js';
import {
  buildAnormalGodotScript, buildAnormalUnityScript, buildAnormalReadme,
  buildBrushGodotScript, buildBrushUnityScript, buildBrushReadme,
} from './anormal-export-templates.js';
import {
  ANORMAL_PRESETS, ANORMAL_PRESET_BY_ID, ANORMAL_FRAME_SIZE, ANORMAL_FRAME_COUNT,
  ANORMAL_SHEET_COLUMNS, ANORMAL_BRUSHES, ANORMAL_BRUSH_SHEET_COLUMNS,
  ANORMAL_BRUSH_TOTAL_FRAMES, ANORMAL_BRUSH_PEAK_FRAME,
  renderPresetFrames, renderBrushFrames, packPresetSheet,
} from '../vendor/anormal/runtime.js';

export {
  ANORMAL_PRESETS, ANORMAL_PRESET_BY_ID, ANORMAL_FRAME_SIZE, ANORMAL_FRAME_COUNT,
  ANORMAL_SHEET_COLUMNS, ANORMAL_BRUSHES, ANORMAL_BRUSH_SHEET_COLUMNS,
  ANORMAL_BRUSH_TOTAL_FRAMES, ANORMAL_BRUSH_PEAK_FRAME,
  renderPresetFrames, renderBrushFrames, packPresetSheet,
};

export const EFFECT_ENGINES = ['native', 'anormal', 'trajectory'];
const BRUSH_BY_ID = new Map(ANORMAL_BRUSHES.map((brush) => [brush.id, brush]));

export function getAnormalPreset(presetId) {
  return ANORMAL_PRESET_BY_ID.get(String(presetId || '')) || null;
}

export function getAnormalBrush(brushId) {
  return BRUSH_BY_ID.get(String(brushId || '')) || BRUSH_BY_ID.get('crescent_blade');
}

export function anormalPixelScale(pixelSize) {
  return 0.55 + (Math.max(1, Math.min(16, Number(pixelSize) || 4)) - 1) * 0.12;
}

export function anormalBrushWidthPeak(width) {
  return Math.max(3, Math.min(28, (Number(width) || 1) * 11));
}

export function anormalBrushGlow(intensity) {
  return Math.max(0.4, Math.min(1.1, 0.55 + (Number(intensity) || 1) * 0.3));
}

export function buildBrushEffectFiles(manifest) {
  const brush = manifest.brush;
  if (!brush) throw new Error('Anormal 轨迹导出清单缺少笔触信息。');
  if (!manifest.points || manifest.points.length < 2) throw new Error('轨迹笔触至少需要两个位置点。');
  const rendered = renderBrushFrames({
    points: manifest.points,
    brushId: brush.id,
    color: manifest.color,
    widthPeak: brush.widthPeak,
    width: manifest.source.width,
    height: manifest.source.height,
    glow: brush.glow,
    strength: manifest.intensity ?? 1,
    totalFrames: brush.totalFrames,
    peakFrame: brush.peakFrame,
  });
  if (!rendered.valid) throw new Error('轨迹笔触过短，请先画一条更长的轨迹。');
  const sheet = packPresetSheet(rendered, brush.sheetColumns);
  const png = encodePngRgba(sheet.width, sheet.height, sheet.rgba);
  const sheetInfo = {
    width: sheet.width,
    height: sheet.height,
    cols: sheet.cols,
    rows: sheet.rows,
    base64: png.toString('base64'),
  };
  return {
    'preset_sheet.png': png,
    'README.md': buildBrushReadme(manifest),
    'godot/TrackedEffect.gd': buildBrushGodotScript(manifest, sheetInfo),
    'unity/TrackedEffect.cs': buildBrushUnityScript(manifest, sheetInfo),
    'trajectory.json': `${JSON.stringify(manifest, null, 2)}\n`,
  };
}

export function buildAnormalEffectFiles(manifest) {
  const preset = manifest.anormal;
  if (!preset) throw new Error('Anormal 导出清单缺少预设信息。');
  const rendered = renderPresetFrames(preset.id, manifest.color, preset.frameCount);
  const sheet = packPresetSheet(rendered, preset.sheetColumns);
  const png = encodePngRgba(sheet.width, sheet.height, sheet.rgba);
  const sheetInfo = {
    width: sheet.width,
    height: sheet.height,
    cols: sheet.cols,
    rows: sheet.rows,
    base64: png.toString('base64'),
  };
  return {
    'preset_sheet.png': png,
    'README.md': buildAnormalReadme(manifest),
    'godot/TrackedEffect.gd': buildAnormalGodotScript(manifest, sheetInfo),
    'unity/TrackedEffect.cs': buildAnormalUnityScript(manifest, sheetInfo),
    'trajectory.json': `${JSON.stringify(manifest, null, 2)}\n`,
  };
}

export function normalizeEffectEngine(raw = {}, existing = null) {
  const body = raw && typeof raw === 'object' ? raw : {};
  const hasEngine = Object.prototype.hasOwnProperty.call(body, 'engine');
  const engineValue = hasEngine ? body.engine : (existing?.engine ?? 'native');
  const engine = EFFECT_ENGINES.includes(engineValue) ? engineValue : 'native';
  if (hasEngine && !EFFECT_ENGINES.includes(engineValue)) {
    throw new StudioError('invalid-engine', '特效渲染引擎无效，请选择原生像素、Anormal VFX 或 Anormal 轨迹笔触。', 400);
  }
  const hasPreset = Object.prototype.hasOwnProperty.call(body, 'presetId');
  const presetValue = hasPreset ? body.presetId : (existing?.presetId ?? null);
  let presetId = null;
  if (presetValue !== null && presetValue !== undefined) {
    if (typeof presetValue !== 'string') {
      throw new StudioError('invalid-preset', 'Anormal VFX 预设标识无效。', 400);
    }
    const trimmed = presetValue.trim();
    if (trimmed) {
      if (!ANORMAL_PRESET_BY_ID.has(trimmed)) {
        throw new StudioError('invalid-preset', '所选 Anormal VFX 预设不存在，请重新选择。', 400);
      }
      presetId = trimmed;
    }
  }
  if (engine === 'anormal' && !presetId) {
    throw new StudioError('invalid-preset', '使用 Anormal VFX 引擎时必须选择一个预设。', 400);
  }
  const hasBrush = Object.prototype.hasOwnProperty.call(body, 'brushId');
  const brushValue = hasBrush ? body.brushId : (existing?.brushId ?? 'crescent_blade');
  let brushId = 'crescent_blade';
  if (brushValue !== null && brushValue !== undefined && brushValue !== '') {
    if (typeof brushValue !== 'string' || !BRUSH_BY_ID.has(brushValue)) {
      throw new StudioError('invalid-brush', 'Anormal 轨迹笔触类型无效，请重新选择。', 400);
    }
    brushId = brushValue;
  }
  return { engine, presetId, brushId };
}
