import { StudioError } from './errors.js';
import { clamp } from './analysis.js';

export const DEFAULT_SETTINGS = Object.freeze({
  fps: 8,
  maxFrames: 120,
  maxEdge: 512,
  startSec: 0,
  endSec: null,
  matteMode: 'auto',
  bgColor: '#00b140',
  tolerance: 0.2,
  feather: 1.2,
  despill: true,
  cleanup: true,
  sensitivity: 0.5,
});

export const MATTE_MODES = ['auto', 'chroma', 'static', 'grabcut', 'none'];

function numberOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeSettings(input, source = {}, limits = {}) {
  const raw = input && typeof input === 'object' ? input : {};
  const duration = Number(source.duration);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new StudioError('invalid-source', '视频时长无效，无法计算抽帧参数。');
  }
  const fps = clamp(numberOr(raw.fps, DEFAULT_SETTINGS.fps), 0.5, 24);
  const maxFrames = Math.round(clamp(numberOr(raw.maxFrames, DEFAULT_SETTINGS.maxFrames), 4, limits.maxFrames ?? 200));
  const maxEdge = Math.round(clamp(numberOr(raw.maxEdge, DEFAULT_SETTINGS.maxEdge), 96, limits.maxEdge ?? 1024));
  const startSec = clamp(numberOr(raw.startSec, 0), 0, Math.max(0, duration - 0.05));
  const requestedEnd = raw.endSec === null || raw.endSec === undefined || raw.endSec === '' ? duration : numberOr(raw.endSec, duration);
  const endSec = clamp(requestedEnd, startSec + 0.05, duration);
  if (!(endSec > startSec)) throw new StudioError('invalid-settings', '片段结束时间必须晚于开始时间。');
  const clipDuration = endSec - startSec;
  const sampleFps = Math.min(fps, Math.max(0.1, maxFrames / clipDuration));
  const matteMode = MATTE_MODES.includes(raw.matteMode) ? raw.matteMode : DEFAULT_SETTINGS.matteMode;
  const bgColor = /^#[0-9a-fA-F]{6}$/.test(String(raw.bgColor)) ? String(raw.bgColor).toLowerCase() : DEFAULT_SETTINGS.bgColor;
  const normalized = {
    fps: Math.round(fps * 100) / 100,
    maxFrames,
    maxEdge,
    startSec: Math.round(startSec * 1000) / 1000,
    endSec: Math.round(endSec * 1000) / 1000,
    matteMode,
    bgColor,
    tolerance: Math.round(clamp(numberOr(raw.tolerance, DEFAULT_SETTINGS.tolerance), 0.02, 0.6) * 1000) / 1000,
    feather: Math.round(clamp(numberOr(raw.feather, DEFAULT_SETTINGS.feather), 0, 6) * 100) / 100,
    despill: raw.despill !== false,
    cleanup: raw.cleanup !== false,
    sensitivity: Math.round(clamp(numberOr(raw.sensitivity, DEFAULT_SETTINGS.sensitivity), 0.05, 1) * 1000) / 1000,
    sampleFps: Math.round(sampleFps * 1000) / 1000,
    estimatedFrames: Math.max(1, Math.min(maxFrames, Math.ceil(clipDuration * sampleFps - 1e-6) || 1)),
    clipDuration: Math.round(clipDuration * 1000) / 1000,
  };
  return normalized;
}

export function normalizeExportConfig(input = {}) {
  const raw = input && typeof input === 'object' ? input : {};
  const trimMode = ['state', 'global', 'none'].includes(raw.trimMode) ? raw.trimMode : 'state';
  return {
    keyOnly: raw.keyOnly !== false,
    trimMode,
    padding: Math.round(clamp(numberOr(raw.padding, 2), 0, 24)),
    columns: Math.round(clamp(numberOr(raw.columns, 0), 0, 16)),
  };
}
