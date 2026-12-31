import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, writeFile, rename, rm, stat, readdir } from 'node:fs/promises';
import { once } from 'node:events';
import { join, resolve, extname, sep, dirname } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { createStore, newProjectId, newExportId, PROJECT_ID_RE } from './store.js';
import { createToolchain, runCapture } from './toolchain.js';
import { normalizeSettings, normalizeExportConfig, DEFAULT_SETTINGS } from './settings.js';
import { analyzeSequence, PRESET_KEYS, STATE_PRESETS, clamp } from './analysis.js';
import { writeZipFromDirectory } from './zip.js';
import {
  EFFECT_ID_RE, buildEffectFiles, buildEffectManifest, effectZipName, newEffectId,
  normalizeDirection, normalizeEffectOptions, normalizeEffectSelection, normalizeManualPoints, normalizeTrackerResult,
} from './effects.js';
import { StudioError, asStudioError } from './errors.js';
import { normalizeEffectEngine, buildAnormalEffectFiles, buildBrushEffectFiles } from './anormal.js';

export const ROUTE_PREFIX = '/video-sprite-studio';
export const APP_VERSION = '1.1.0';

const ALLOWED_EXTENSIONS = new Set(['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi']);
const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.zip': 'application/zip',
};
const EXPORT_ID_RE = /^exp_[a-z0-9_]+$/;
const VENDOR_ROOT = fileURLToPath(new URL('../vendor/', import.meta.url));

function envNumber(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) ? value : fallback;
}

function logError(context, error) {
  const detail = error instanceof Error ? (error.stack || error.message) : String(error);
  process.stderr.write(`[video-sprite-studio] ${context}: ${detail}\n`);
}

function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.headersSent) return;
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(body.length),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function sendError(res, error) {
  const studio = error instanceof StudioError ? error : asStudioError(error);
  sendJson(res, studio.status, { error: { code: studio.code, message: studio.message } });
}

function decodeSegment(segment) {
  let decoded;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    throw new StudioError('bad-request', '请求路径无效。', 400);
  }
  if (!decoded || decoded === '.' || decoded === '..' || decoded.includes('/') || decoded.includes('\\') || decoded.includes('\0')) {
    throw new StudioError('bad-request', '请求路径无效。', 400);
  }
  return decoded;
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(String(origin)).host === req.headers.host;
  } catch {
    return false;
  }
}

async function readJsonBody(req, limit = 2 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new StudioError('payload-too-large', '请求内容过大。', 413);
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    return parsed;
  } catch {
    throw new StudioError('bad-json', '请求 JSON 格式无效。', 400);
  }
}

function requireContentType(req, expected) {
  const actual = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (actual !== expected) {
    throw new StudioError('unsupported-media-type', `请求类型无效，需要 ${expected}。`, 415);
  }
}

function sanitizeFileHeader(req) {
  let raw = String(req.headers['x-file-name'] || '');
  try {
    raw = decodeURIComponent(raw);
  } catch {
    throw new StudioError('bad-filename', '视频文件名无效。', 400);
  }
  const tail = raw.replace(/\\/gu, '/').split('/').pop() || 'video';
  const cleaned = tail.replace(/[\u0000-\u001f\u007f<>:"|?*]/gu, '_').trim().slice(-140);
  if (!cleaned) throw new StudioError('bad-filename', '视频文件名无效。', 400);
  return cleaned;
}

function projectNameFromFile(fileName) {
  const stem = fileName.replace(/\.[^.]+$/u, '').replace(/[_]+/gu, ' ').trim();
  return (stem || '未命名项目').slice(0, 60);
}

function parseRate(rate) {
  if (typeof rate !== 'string' || !rate.includes('/')) {
    const num = Number(rate);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }
  const [a, b] = rate.split('/').map(Number);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) return 0;
  return a / b;
}

function contentDisposition(filename) {
  const fallback = filename.replace(/[^\x20-\x7e]/gu, '_').replace(/["\\]/gu, '_');
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

function cleanStateList(raw, analysis) {
  if (!Array.isArray(raw)) throw new StudioError('invalid-states', '状态列表格式无效。', 400);
  if (raw.length < 1 || raw.length > 64) throw new StudioError('invalid-states', '状态数量需要在 1 到 64 之间。', 400);
  const frameCount = analysis.frames.length;
  const usedIds = new Set();
  const cleaned = raw.map((item, index) => {
    if (!item || typeof item !== 'object') throw new StudioError('invalid-states', `第 ${index + 1} 个状态格式无效。`, 400);
    const start = Number(item.start);
    const end = Number(item.end);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end >= frameCount || start > end) {
      throw new StudioError('invalid-states', `第 ${index + 1} 个状态的帧范围超出时间线。`, 400);
    }
    const preset = PRESET_KEYS.includes(item.preset) ? item.preset : 'custom';
    let name = String(item.name ?? '').trim().slice(0, 40);
    if (!name) name = STATE_PRESETS[preset].label;
    let id = typeof item.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(item.id) ? item.id : '';
    if (!id || usedIds.has(id)) id = `st_${index + 1}_${randomBytes(2).toString('hex')}`;
    usedIds.add(id);
    const color = /^#[0-9a-fA-F]{6}$/.test(String(item.color)) ? String(item.color).toLowerCase() : STATE_PRESETS[preset].color;
    const rawFps = Number(item.fps);
    const fps = Number.isFinite(rawFps) ? Math.round(clamp(rawFps, 1, 60) * 100) / 100 : analysis.fps;
    return {
      id,
      name,
      preset,
      color,
      start,
      end,
      fps,
      loop: item.loop !== false,
    };
  });
  if (cleaned[0].start !== 0) throw new StudioError('invalid-states', '第一个状态必须从第 1 帧开始。', 400);
  for (let i = 1; i < cleaned.length; i += 1) {
    if (cleaned[i].start !== cleaned[i - 1].end + 1) {
      throw new StudioError('invalid-states', '状态边界必须连续覆盖所有帧，不能重叠或留空。可点击「重新自动拆解」恢复。', 400);
    }
  }
  if (cleaned[cleaned.length - 1].end !== frameCount - 1) throw new StudioError('invalid-states', '最后一个状态必须覆盖到时间线最后一帧。', 400);
  return cleaned;
}

function sanitizeDownloadName(name) {
  const cleaned = String(name || 'sprites').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/gu, '_').trim().replace(/\.+$/u, '');
  return `${cleaned || 'sprites'}.zip`;
}

export function createStudio(options = {}) {
  const dataDir = resolve(
    options.dataDir
      || process.env.VSS_DATA_DIR
      || join(process.env.DSH_HOME || join(os.homedir(), '.dsh'), 'video-sprite-studio'),
  );
  const limits = {
    maxUploadMb: Math.max(1, Math.round(options.maxUploadMb ?? envNumber('VSS_MAX_UPLOAD_MB', 512))),
    maxFrames: Math.round(clamp(options.maxFrames ?? envNumber('VSS_MAX_FRAMES', 200), 4, 360)),
    maxEdge: Math.round(clamp(options.maxEdge ?? 1024, 96, 1280)),
    maxDurationSec: Math.max(1, options.maxDurationSec ?? envNumber('VSS_MAX_DURATION_SEC', 300)),
  };
  const store = createStore({ dataDir });
  const toolchain = createToolchain(options);
  const jobs = new Map();
  const exporting = new Set();
  const effectBusy = new Set();
  const pythonDir = fileURLToPath(new URL('../python', import.meta.url));
  let disposed = false;

  async function publicCapabilities(force = false) {
    const tc = await toolchain.detect(force);
    return {
      ok: tc.ok,
      message: tc.message,
      ffmpeg: { ok: tc.ffmpeg.ok, version: tc.ffmpeg.version || null },
      ffprobe: { ok: tc.ffprobe.ok, version: tc.ffprobe.version || null },
      python: { ok: tc.python.ok, version: tc.python.version || null, cv2: Boolean(tc.python.cv2) },
    };
  }

  async function probeVideo(ffprobePath, filePath, fileName, ext, size, mime) {
    const result = await runCapture(ffprobePath, [
      '-v', 'error',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      filePath,
    ], { timeoutMs: 30_000 });
    if (result.error || result.timedOut || result.code !== 0) {
      const tail = (result.stderr || result.error || '').trim().slice(-360);
      throw new StudioError('invalid-video', `无法读取视频“${fileName}”：${tail || '不是受支持的视频文件'}。请确认文件可以正常播放。`, 422);
    }
    let data;
    try {
      data = JSON.parse(result.stdout || '{}');
    } catch {
      throw new StudioError('invalid-video', `无法解析视频“${fileName}”的元数据。`, 422);
    }
    const video = (data.streams || []).find((stream) => stream.codec_type === 'video' && stream.disposition?.attached_pic !== 1);
    if (!video) throw new StudioError('invalid-video', `“${fileName}”里没有可用的视频画面轨道。`, 422);
    const duration = Number(data.format?.duration ?? video.duration);
    let width = Number(video.width);
    let height = Number(video.height);
    let rotation = 0;
    const side = Array.isArray(video.side_data_list) ? video.side_data_list.find((entry) => entry.rotation !== undefined) : null;
    if (side) rotation = Number(side.rotation) || 0;
    if (!rotation && video.tags?.rotate) rotation = Number(video.tags.rotate) || 0;
    if (Math.abs(rotation) % 180 === 90) [width, height] = [height, width];
    const fps = parseRate(video.avg_frame_rate) || parseRate(video.r_frame_rate) || 30;
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
      throw new StudioError('invalid-video', `“${fileName}”的视频宽高或时长无效，无法用于抽帧。`, 422);
    }
    return {
      originalName: fileName,
      file: `source/original.${ext}`,
      ext,
      size,
      mime,
      duration: Math.round(duration * 1000) / 1000,
      width: Math.round(width),
      height: Math.round(height),
      fps: Math.round(fps * 1000) / 1000,
      codec: String(video.codec_name || 'unknown'),
      pixelFormat: String(video.pix_fmt || ''),
    };
  }

  async function saveUpload(req, tempPath, maxBytes) {
    const out = createWriteStream(tempPath);
    let streamError = null;
    out.on('error', (error) => { streamError = error; });
    let total = 0;
    try {
      for await (const chunk of req) {
        total += chunk.length;
        if (total > maxBytes) {
          throw new StudioError('upload-too-large', `视频超过 ${limits.maxUploadMb} MB 上限，请压缩或裁剪后重试。`, 413);
        }
        if (streamError) throw streamError;
        if (!out.write(chunk)) await once(out, 'drain');
      }
      if (streamError) throw streamError;
      await new Promise((resolveDone, rejectDone) => {
        out.once('error', rejectDone);
        out.end(() => resolveDone());
      });
    } catch (error) {
      out.destroy();
      throw error;
    }
    if (streamError) throw streamError;
    return total;
  }

  async function importProject(req, res) {
    requireContentType(req, 'application/octet-stream');
    const fileName = sanitizeFileHeader(req);
    const ext = extname(fileName).replace(/^\./u, '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new StudioError('unsupported-video', '仅支持 MP4、M4V、MOV、WebM、MKV、AVI 视频文件。', 415);
    }
    const maxBytes = limits.maxUploadMb * 1024 * 1024;
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new StudioError('upload-too-large', `视频超过 ${limits.maxUploadMb} MB 上限，请压缩或裁剪后重试。`, 413);
    }
    const tc = await toolchain.detect();
    if (!tc.ok || !tc.ffprobe.ok) {
      throw new StudioError('toolchain-missing', tc.ok ? '未找到可用的 ffprobe，无法读取视频。' : tc.message, 503);
    }
    await store.ensure();
    const tempPath = join(store.incomingRoot, `${randomUUID()}.${ext}`);
    let total = 0;
    try {
      total = await saveUpload(req, tempPath, maxBytes);
      if (total <= 0) throw new StudioError('empty-upload', '没有收到视频数据，请重新拖入或选择视频文件。', 400);
      const source = await probeVideo(tc.ffprobe.path, tempPath, fileName, ext, total, String(req.headers['x-file-type'] || ''));
      if (source.duration > limits.maxDurationSec) {
        throw new StudioError('video-too-long', `视频时长 ${source.duration.toFixed(1)} 秒，超过 ${limits.maxDurationSec} 秒上限，请先裁剪后再导入。`, 422);
      }
      const id = newProjectId();
      const dir = store.projectDir(id);
      await mkdir(join(dir, 'source'), { recursive: true });
      await rename(tempPath, join(dir, 'source', `original.${ext}`));
      const now = new Date().toISOString();
      const project = {
        schemaVersion: 1,
        id,
        name: projectNameFromFile(fileName),
        createdAt: now,
        updatedAt: now,
        source,
        config: { ...DEFAULT_SETTINGS },
        status: { state: 'idle', stage: 'idle', progress: 0, message: '视频已导入', error: null },
         analysis: null,
         export: null,
         exportSettings: null,
         effects: [],
      };
      await store.createProject(project);
      sendJson(res, 201, { project });
    } catch (error) {
      await rm(tempPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async function executeJob(id, settings, job, project) {
    const dir = store.projectDir(id);
    const sourcePath = join(dir, project.source.file);
    const setStatus = (patch) => { Object.assign(job.status, patch); };
    try {
      const tc = await toolchain.detect();
      if (!tc.ok) throw new StudioError('toolchain-missing', tc.message, 503);
      if (job.aborted) throw new Error('ABORTED');
      await store.clearDerived(id);
      const rawDir = join(dir, 'frames', 'raw');
      const cutDir = join(dir, 'frames', 'cut');
      const analysisDir = join(dir, 'analysis');
      await mkdir(rawDir, { recursive: true });
      await mkdir(cutDir, { recursive: true });
      await mkdir(analysisDir, { recursive: true });
      setStatus({ stage: 'extract', progress: 3, message: '正在从视频抽帧…' });

      const scale = `fps=${settings.sampleFps},scale='min(${settings.maxEdge},iw)':'min(${settings.maxEdge},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`;
      const ffmpeg = await runCapture(tc.ffmpeg.path, [
        '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
        '-progress', 'pipe:1', '-nostats',
        '-ss', String(settings.startSec),
        '-i', sourcePath,
        '-t', String(settings.clipDuration),
        '-an', '-sn', '-dn',
        '-vf', scale,
        '-frames:v', String(settings.maxFrames),
        '-pix_fmt', 'rgba',
        '-start_number', '0',
        join(rawDir, 'f_%04d.png'),
      ], {
        timeoutMs: 6 * 60 * 1000,
        onProcess: (child) => { job.child = child; },
        onStdoutLine: (line) => {
          const match = /^frame=(\d+)/u.exec(line.trim());
          if (match) {
            const frameNo = Number(match[1]);
            const ratio = Math.min(1, frameNo / Math.max(1, settings.estimatedFrames));
            setStatus({
              stage: 'extract',
              progress: 3 + Math.round(20 * ratio),
              message: `正在抽帧（已解码 ${frameNo} 帧）…`,
            });
          }
        },
      });
      job.child = null;
      if (job.aborted) throw new Error('ABORTED');
      if (ffmpeg.timedOut) throw new StudioError('extract-timeout', '视频抽帧超时，请降低采样帧率或最大帧数后重试。', 504);
      if (ffmpeg.error || ffmpeg.code !== 0) {
        const tail = (ffmpeg.stderr || ffmpeg.error || '').trim().slice(-500);
        throw new StudioError('extract-failed', `视频抽帧失败：${tail || 'FFmpeg 返回错误'}。请确认视频可以正常播放。`, 422);
      }
      const rawFiles = (await readdir(rawDir)).filter((name) => /^f_\d+\.png$/u.test(name)).sort();
      if (rawFiles.length === 0) throw new StudioError('no-frames', '没有抽取到画面帧，请调整片段范围或采样参数后重试。', 422);
      setStatus({ stage: 'matte', progress: 24, message: `正在提取角色（0/${rawFiles.length} 帧）…` });

      const matte = await runCapture(tc.python.path, [
        join(pythonDir, 'pipeline.py'),
        '--input', rawDir,
        '--output', cutDir,
        '--thumbs', join(dir, 'thumbs'),
        '--meta', join(analysisDir, 'matte.json'),
        '--mode', settings.matteMode,
        '--bg-color', settings.bgColor,
        '--tolerance', String(settings.tolerance),
        '--feather', String(settings.feather),
        '--despill', settings.despill ? '1' : '0',
        '--cleanup', settings.cleanup ? '1' : '0',
      ], {
        timeoutMs: 12 * 60 * 1000,
        env: { PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
        onProcess: (child) => { job.child = child; },
        onStdoutLine: (line) => {
          const trimmed = line.trim();
          if (!trimmed.startsWith('{')) return;
          try {
            const message = JSON.parse(trimmed);
            if (message.type === 'progress' && Number.isFinite(message.done) && Number.isFinite(message.total)) {
              const ratio = Math.min(1, message.done / Math.max(1, message.total));
              setStatus({
                stage: 'matte',
                progress: 24 + Math.round(70 * ratio),
                message: `正在提取角色（${message.done}/${message.total} 帧）…`,
              });
            }
          } catch {
            // Ignore non-JSON trace output from third-party packages.
          }
        },
      });
      job.child = null;
      if (job.aborted) throw new Error('ABORTED');
      if (matte.timedOut) throw new StudioError('matte-timeout', '角色提取超时，请减少最大帧数或降低画面分辨率后重试。', 504);
      if (matte.error || matte.code !== 0) {
        const tail = (matte.stderr || matte.error || '').trim().slice(-600);
        throw new StudioError('matte-failed', `角色提取失败：${tail || '抠像脚本返回错误'}。可尝试更换抠像方式或调整容差。`, 422);
      }
      let meta;
      try {
        meta = JSON.parse(await readFile(join(analysisDir, 'matte.json'), 'utf8'));
      } catch {
        throw new StudioError('matte-failed', '抠像结果文件缺失或损坏，请重新提取。', 500);
      }
      if (!meta || !Array.isArray(meta.frames) || meta.frames.length === 0) {
        throw new StudioError('matte-failed', '抠像没有产出任何帧，请重新提取。', 500);
      }
      const frames = meta.frames.map((frame, index) => ({
        index,
        time: Math.round((settings.startSec + index / Math.max(0.0001, settings.sampleFps)) * 1000) / 1000,
        file: frame.file,
        raw: frame.raw,
        thumb: frame.thumb,
        thumbRaw: `thumbs/raw/${String(index).padStart(6, '0')}.jpg`,
        coverage: frame.coverage,
        bbox: frame.bbox,
        centroid: frame.centroid,
        sig: frame.sig,
      }));
      setStatus({ stage: 'analyze', progress: 97, message: '正在识别动作关键帧与游戏状态…' });
      const result = analyzeSequence(frames, { fps: settings.sampleFps, sensitivity: settings.sensitivity });
      if (job.aborted) throw new Error('ABORTED');
      const analysis = {
        fps: settings.sampleFps,
        frameCount: result.frames.length,
        width: meta.width,
        height: meta.height,
        matteModeRequested: meta.matteModeRequested,
        matteUsed: meta.matteUsed,
        matteBackground: meta.background,
        warnings: Array.isArray(meta.warnings) ? meta.warnings : [],
        frames: result.frames,
        states: result.states,
        keyframeSensitivity: settings.sensitivity,
        createdAt: new Date().toISOString(),
      };
      const now = new Date().toISOString();
      await store.mutateProject(id, (current) => {
        current.config = settings;
        current.analysis = analysis;
        current.export = null;
        current.status = { state: 'ready', stage: 'ready', progress: 100, message: '提取完成', error: null };
        current.updatedAt = now;
        return current;
      });
    } catch (error) {
      job.child = null;
      if (job.aborted) {
        await store.mutateProject(id, (current) => {
          current.status = { state: 'cancelled', stage: 'cancelled', progress: 0, message: '已取消', error: null };
          return current;
        }).catch(() => undefined);
      } else {
        const studio = asStudioError(error);
        if (studio.status >= 500) logError(`analyze ${id}`, error);
        await store.mutateProject(id, (current) => {
          current.status = { state: 'error', stage: 'error', progress: current.status?.progress || 0, message: '处理失败', error: studio.message };
          return current;
        }).catch(() => undefined);
      }
    }
  }

  async function startAnalyze(id, body) {
    if (jobs.has(id)) throw new StudioError('busy', '该项目正在处理，请等待完成或先取消当前任务。', 409);
    if (exporting.has(id)) throw new StudioError('busy', '该项目正在导出，请等待导出完成后再操作。', 409);
    if (effectBusy.has(id)) throw new StudioError('busy', '该项目正在跟踪动作元素或导出特效，请稍候再试。', 409);
    const project = await store.readProject(id);
    const settings = normalizeSettings(body.settings ?? project.config, project.source, limits);
    const job = {
      jobId: randomBytes(4).toString('hex'),
      aborted: false,
      child: null,
      status: { state: 'running', stage: 'extract', progress: 1, message: '准备抽帧…', error: null },
      done: null,
    };
    jobs.set(id, job);
    try {
      let replacedIds = [];
      const updated = await store.mutateProject(id, (current) => {
        current.config = settings;
        current.analysis = null;
        current.export = null;
        current.effects = [];
        current.status = { ...job.status };
        return current;
      });
      job.done = executeJob(id, settings, job, updated).catch((error) => {
        logError(`job ${id}`, error);
      }).finally(() => {
        if (jobs.get(id) === job) jobs.delete(id);
      });
      return { ...updated, status: { ...job.status } };
    } catch (error) {
      if (jobs.get(id) === job) jobs.delete(id);
      throw error;
    }
  }

  async function getProject(id) {
    const project = await store.readProject(id);
    const job = jobs.get(id);
    return job ? { ...project, status: { ...job.status, error: job.status.error ?? null } } : project;
  }

  async function resegment(id, body) {
    if (jobs.has(id)) throw new StudioError('busy', '该项目正在处理，请等待完成或先取消当前任务。', 409);
    if (exporting.has(id)) throw new StudioError('busy', '该项目正在导出，请等待导出完成后再操作。', 409);
    if (effectBusy.has(id)) throw new StudioError('busy', '该项目正在跟踪动作元素或导出特效，请稍候再试。', 409);
    const sensitivity = Math.round(clamp(Number(body.sensitivity), 0.05, 1) * 1000) / 1000;
    if (!Number.isFinite(sensitivity)) throw new StudioError('invalid-settings', '关键帧灵敏度无效。', 400);
    return store.mutateProject(id, (project) => {
      const analysis = project.analysis;
      if (!analysis || !Array.isArray(analysis.frames) || analysis.frames.length === 0) {
        throw new StudioError('no-analysis', '还没有可拆解的角色帧，请先提取角色。', 400);
      }
      const result = analyzeSequence(analysis.frames, { fps: analysis.fps, sensitivity });
      analysis.frames = result.frames;
      analysis.states = result.states;
      analysis.keyframeSensitivity = sensitivity;
      project.config = { ...(project.config || DEFAULT_SETTINGS), sensitivity };
      project.export = null;
      project.effects = [];
      return project;
    });
  }

  async function updateStates(id, body) {
    if (jobs.has(id)) throw new StudioError('busy', '该项目正在处理，请等待完成或先取消当前任务。', 409);
    if (exporting.has(id)) throw new StudioError('busy', '该项目正在导出，请等待导出完成后再操作。', 409);
    if (effectBusy.has(id)) throw new StudioError('busy', '该项目正在跟踪动作元素或导出特效，请稍候再试。', 409);
    return store.mutateProject(id, (project) => {
      const analysis = project.analysis;
      if (!analysis) throw new StudioError('no-analysis', '还没有可编排的角色帧，请先提取角色。', 400);
      analysis.states = cleanStateList(body.states, analysis);
      const currentStates = new Map(analysis.states.map((state) => [state.id, state]));
      if (Array.isArray(project.effects)) {
        project.effects = project.effects.filter((effect) => {
          const state = currentStates.get(effect.stateId);
          return Boolean(state && state.start === effect.start && state.end === effect.end);
        });
      }
      project.export = null;
      return project;
    });
  }

  async function updateKeyframe(id, indexText, body) {
    if (jobs.has(id)) throw new StudioError('busy', '该项目正在处理，请等待完成或先取消当前任务。', 409);
    if (exporting.has(id)) throw new StudioError('busy', '该项目正在导出，请等待导出完成后再操作。', 409);
    if (effectBusy.has(id)) throw new StudioError('busy', '该项目正在跟踪动作元素或导出特效，请稍候再试。', 409);
    const index = Number(indexText);
    if (!Number.isInteger(index) || index < 0) throw new StudioError('invalid-frame', '帧序号无效。', 400);
    return store.mutateProject(id, (project) => {
      const analysis = project.analysis;
      if (!analysis || !analysis.frames[index]) throw new StudioError('invalid-frame', '该帧不在当前时间线中。', 400);
      const frame = analysis.frames[index];
      frame.keyframe = body.keyframe === true;
      if (frame.keyframe) frame.keyScore = Math.max(Number(frame.keyScore) || 0, 0.5);
      project.export = null;
      return project;
    });
  }

  function effectOptionFields(source, existing = null) {
    return {
      element: source?.element ?? existing?.element,
      style: source?.style ?? existing?.style,
      color: source?.color ?? existing?.color,
      width: source?.width ?? existing?.width,
      intensity: source?.intensity ?? existing?.intensity,
      pixelSize: source?.pixelSize ?? existing?.pixelSize,
      lifetime: source?.lifetime ?? existing?.lifetime,
      delay: source?.delay ?? existing?.delay,
      fadeIn: source?.fadeIn ?? existing?.fadeIn,
      fadeOut: source?.fadeOut ?? existing?.fadeOut,
      loop: source?.loop ?? existing?.loop,
    };
  }

  function effectRange(source, existing, state) {
    const count = Math.max(1, state.end - state.start + 1);
    const firstInput = Number(source?.firstFrame ?? existing?.firstFrame ?? 0);
    const lastInput = Number(source?.lastFrame ?? existing?.lastFrame ?? count - 1);
    const first = Math.round(clamp(Number.isFinite(firstInput) ? firstInput : 0, 0, count - 1));
    const last = Math.round(clamp(Number.isFinite(lastInput) ? lastInput : count - 1, first, count - 1));
    return { firstFrame: first, lastFrame: last };
  }

  async function createManualEffect(id, body) {
    if (jobs.has(id)) throw new StudioError('busy', '该项目正在处理，请等待完成或先取消当前任务。', 409);
    if (exporting.has(id) || effectBusy.has(id)) throw new StudioError('busy', '该项目正在导出或处理特效，请稍候再试。', 409);
    effectBusy.add(id);
    try {
      const project = await store.readProject(id);
      const analysis = project.analysis;
      if (!analysis || !Array.isArray(analysis.frames) || !Array.isArray(analysis.states)) {
        throw new StudioError('no-analysis', '还没有可编辑的动作帧，请先提取角色并编排状态。', 400);
      }
      const stateId = String(body?.stateId || '');
      const state = analysis.states.find((item) => item.id === stateId);
      if (!state) throw new StudioError('invalid-state', '请选择需要制作特效的动作状态。', 400);
      const fps = Math.max(0.01, Number(state.fps) || Number(analysis.fps) || 8);
      const range = effectRange(body, null, state);
      const source = {
        width: analysis.width, height: analysis.height, fps,
        frameCount: range.lastFrame - range.firstFrame + 1,
      };
      const manual = normalizeManualPoints(body?.points, state.start + range.firstFrame, state.start + range.lastFrame, source, fps);
      const duration = Math.max(0.05, (state.end - state.start) / fps);
      const options = normalizeEffectOptions(body, 'flame', duration);
      const direction = normalizeDirection(body?.direction);
      const engineSettings = normalizeEffectEngine(body);
      const now = new Date().toISOString();
      const effect = {
        id: newEffectId(randomBytes),
        stateId: state.id,
        stateName: state.name,
        start: state.start,
        end: state.end,
        firstFrame: range.firstFrame,
        lastFrame: range.lastFrame,
        fps,
        ...options,
        direction,
        ...engineSettings,
        selection: manual.selection,
        source,
        points: manual.points,
        stats: manual.stats,
        warnings: [],
        manual: true,
        createdAt: now,
        updatedAt: now,
      };
      const updated = await store.mutateProject(id, (current) => {
        const liveState = current.analysis?.states?.find((item) => item.id === stateId);
        if (!current.analysis || current.analysis.createdAt !== analysis.createdAt || !liveState
          || liveState.start !== state.start || liveState.end !== state.end) {
          throw new StudioError('stale-state', '项目内容已发生变化，请重新选择动作后再保存特效。', 409);
        }
        effect.stateName = liveState.name;
        const existing = Array.isArray(current.effects) ? current.effects : [];
        if (existing.length >= 32) throw new StudioError('too-many-effects', '特效数量已达上限（32 个），请先删除不需要的特效。', 400);
        current.effects = [...existing, effect];
        return current;
      });
      return { project: updated, effect };
    } finally {
      effectBusy.delete(id);
    }
  }

  async function trackEffect(id, body) {
    if (jobs.has(id)) throw new StudioError('busy', '该项目正在处理，请等待完成或先取消当前任务。', 409);
    if (exporting.has(id) || effectBusy.has(id)) throw new StudioError('busy', '该项目正在导出序列帧或处理特效，请稍候再试。', 409);
    const project = await store.readProject(id);
    const analysis = project.analysis;
    if (!analysis || !Array.isArray(analysis.frames) || !Array.isArray(analysis.states)) {
      throw new StudioError('no-analysis', '还没有可跟踪的动作帧，请先提取角色并编排状态。', 400);
    }
    const stateId = String(body?.stateId || '');
    const state = analysis.states.find((item) => item.id === stateId);
    if (!state) throw new StudioError('invalid-state', '请选择需要生成特效的动作状态。', 400);
    if (state.end <= state.start) {
      throw new StudioError('short-state', '所选动作只有 1 帧，无法计算连续轨迹；请选择至少包含 2 帧的动作。', 400);
    }
    const selection = normalizeEffectSelection(body?.selection);
    const fps = Math.max(0.01, Number(state.fps) || Number(analysis.fps) || 8);
    const options = normalizeEffectOptions(body, 'flame', Math.max(0.05, (state.end - state.start) / fps));
    const tc = await toolchain.detect();
    if (!tc.ok || !tc.python.ok) throw new StudioError('toolchain-missing', tc.ok ? 'Python 处理环境不可用，无法跟踪动作元素。' : tc.message, 503);
    if (!tc.python.cv2) throw new StudioError('toolchain-missing', '动作元素跟踪需要 OpenCV，请安装 opencv-python 后重试。', 503);
    effectBusy.add(id);
    const dir = store.projectDir(id);
    const tempKey = randomBytes(4).toString('hex');
    const jobFile = join(dir, 'analysis', `track-job-${tempKey}.json`);
    const outFile = join(dir, 'analysis', `track-out-${tempKey}.json`);
    try {
      await mkdir(join(dir, 'analysis'), { recursive: true });
      await writeFile(jobFile, JSON.stringify({ stateId: state.id, start: state.start, end: state.end, fps, selection }), 'utf8');
      const result = await runCapture(tc.python.path, [
        join(pythonDir, 'tracker.py'),
        '--project', dir,
        '--job', jobFile,
        '--out', outFile,
      ], {
        timeoutMs: 2 * 60 * 1000,
        env: { PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
      });
      if (result.timedOut) throw new StudioError('tracking-timeout', '动作元素跟踪超时，请缩短动作包含的帧数后重试。', 504);
      if (result.error || result.code !== 0) {
        const tail = (result.stderr || result.error || '').trim().replace(/^tracking failed:\s*/u, '').slice(-500);
        throw new StudioError('tracking-failed', `动作元素跟踪失败：${tail || '跟踪脚本返回错误'}`, 422);
      }
      let raw;
      try {
        raw = JSON.parse(await readFile(outFile, 'utf8'));
      } catch {
        throw new StudioError('tracking-failed', '跟踪结果文件缺失或损坏，请重新跟踪。', 500);
      }
      const normalized = normalizeTrackerResult(raw, {
        start: state.start, fps, selection, width: analysis.width, height: analysis.height,
      });
      const now = new Date().toISOString();
      const effect = {
        id: newEffectId(randomBytes),
        stateId: state.id,
        stateName: state.name,
        start: state.start,
        end: state.end,
        firstFrame: 0,
        lastFrame: state.end - state.start,
        fps,
        ...options,
        ...normalized,
        direction: null,
        engine: 'native',
        presetId: null,
        brushId: 'crescent_blade',
        createdAt: now,
        updatedAt: now,
      };
      const updated = await store.mutateProject(id, (current) => {
        const liveState = current.analysis?.states?.find((item) => item.id === stateId);
        if (!current.analysis || current.analysis.createdAt !== analysis.createdAt || !liveState
          || liveState.start !== state.start || liveState.end !== state.end) {
          throw new StudioError('stale-state', '项目内容已发生变化，请重新选择动作后再跟踪。', 409);
        }
        effect.stateName = liveState.name;
        const existing = Array.isArray(current.effects) ? current.effects : [];
        replacedIds = existing.filter((item) => item.stateId === stateId && item.id !== effect.id).map((item) => item.id);
        current.effects = [...existing.filter((item) => item.stateId !== stateId), effect];
        return current;
      });
      for (const oldId of replacedIds) {
        await rm(join(dir, 'effects', `${oldId}.zip`), { force: true }).catch(() => undefined);
      }
      return { project: updated, effect };
    } finally {
      await rm(jobFile, { force: true }).catch(() => undefined);
      await rm(outFile, { force: true }).catch(() => undefined);
      effectBusy.delete(id);
    }
  }

  async function exportEffect(id, effectId, body) {
    if (!EFFECT_ID_RE.test(String(effectId))) throw new StudioError('not-found', '特效记录不存在。', 404);
    if (jobs.has(id)) throw new StudioError('busy', '该项目正在处理，请等待完成或先取消当前任务。', 409);
    if (exporting.has(id) || effectBusy.has(id)) throw new StudioError('busy', '该项目正在导出或处理特效，请稍候再试。', 409);
    effectBusy.add(id);
    const dir = store.projectDir(id);
    const workDir = join(dir, 'effects', `build_${effectId}_${randomBytes(4).toString('hex')}`);
    const zipPath = join(dir, 'effects', `${effectId}.zip`);
    const tempZip = `${zipPath}.${randomBytes(3).toString('hex')}.tmp`;
    try {
      const project = await store.readProject(id);
      const effect = Array.isArray(project.effects) ? project.effects.find((item) => item.id === effectId) : null;
      if (!effect) throw new StudioError('not-found', '该动作元素的跟踪记录不存在，请重新跟踪。', 404);
      const state = project.analysis?.states?.find((item) => item.id === effect.stateId);
      if (!state || state.start !== effect.start || state.end !== effect.end) {
        throw new StudioError('stale-state', '该特效对应的动作范围已变化，请重新框选并跟踪。', 409);
      }
      const options = normalizeEffectOptions(effectOptionFields(body, effect), effect.style, Math.max(0.05, Number(effect.stats?.duration) || 1));
      const createdAt = new Date().toISOString();
      const manifest = buildEffectManifest(project, state, effect, options, createdAt);
      let files;
      try {
        files = manifest.engine === 'anormal'
          ? buildAnormalEffectFiles(manifest)
          : manifest.engine === 'trajectory'
            ? buildBrushEffectFiles(manifest)
            : buildEffectFiles(manifest);
      } catch (error) {
        if (manifest.engine === 'anormal' || manifest.engine === 'trajectory') {
          throw new StudioError('anormal-export-failed', `Anormal VFX 预设烘焙失败：${error.message}`, 500);
        }
        throw error;
      }
      await mkdir(workDir, { recursive: true });
      for (const [relativePath, content] of Object.entries(files)) {
        const target = join(workDir, ...relativePath.split('/'));
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, content, typeof content === 'string' ? 'utf8' : undefined);
      }
      await mkdir(join(dir, 'effects'), { recursive: true });
      const zipped = await writeZipFromDirectory(workDir, tempZip);
      await rename(tempZip, zipPath);
      const exportInfo = {
        createdAt,
        zipBytes: zipped.bytes,
        fileCount: zipped.files,
        filename: effectZipName(project.name, state.name, options.element),
        style: options.style,
        color: options.color,
        width: options.width,
        intensity: options.intensity,
        pixelSize: options.pixelSize,
        lifetime: options.lifetime,
        delay: options.delay,
        fadeIn: options.fadeIn,
        fadeOut: options.fadeOut,
        loop: options.loop,
        firstFrame: effect.firstFrame ?? 0,
        lastFrame: effect.lastFrame ?? (state.end - state.start),
        direction: normalizeDirection(effect.direction),
        engine: ['anormal', 'trajectory'].includes(effect.engine) ? effect.engine : 'native',
        presetId: effect.engine === 'anormal' ? (effect.presetId ?? null) : null,
        brushId: effect.engine === 'trajectory' ? (effect.brushId ?? null) : null,
        targets: ['godot', 'unity', 'json'],
      };
      const updated = await store.mutateProject(id, (current) => {
        const target = Array.isArray(current.effects) ? current.effects.find((item) => item.id === effectId) : null;
        if (!target) throw new StudioError('not-found', '该特效记录已被删除，请重新跟踪。', 409);
        Object.assign(target, options, { export: exportInfo, updatedAt: createdAt });
        return current;
      });
      return {
        project: updated,
        effect: updated.effects.find((item) => item.id === effectId),
        effectExport: exportInfo,
      };
    } catch (error) {
      await rm(tempZip, { force: true }).catch(() => undefined);
      throw error;
    } finally {
      await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
      effectBusy.delete(id);
    }
  }

  async function updateEffect(id, effectId, body) {
    if (!EFFECT_ID_RE.test(String(effectId))) throw new StudioError('not-found', '特效记录不存在。', 404);
    if (jobs.has(id)) throw new StudioError('busy', '该项目正在处理，请等待完成或先取消当前任务。', 409);
    if (exporting.has(id) || effectBusy.has(id)) throw new StudioError('busy', '该项目正在导出或处理特效，请稍候再试。', 409);
    effectBusy.add(id);
    try {
      const project = await store.readProject(id);
      const effect = Array.isArray(project.effects) ? project.effects.find((item) => item.id === effectId) : null;
      if (!effect) throw new StudioError('not-found', '该动作元素的跟踪记录不存在，请重新跟踪。', 404);
      const state = project.analysis?.states?.find((item) => item.id === effect.stateId);
      if (!state || state.start !== effect.start || state.end !== effect.end) {
        throw new StudioError('stale-state', '该特效对应的动作范围已变化，请重新框选并跟踪。', 409);
      }
      const range = effectRange(body, effect, state);
      const fps = Math.max(0.01, Number(state.fps) || Number(project.analysis?.fps) || 8);
      const source = {
        width: project.analysis.width,
        height: project.analysis.height,
        fps,
        frameCount: range.lastFrame - range.firstFrame + 1,
      };
      const corrected = normalizeManualPoints(
        body?.points,
        state.start + range.firstFrame,
        state.start + range.lastFrame,
        source,
        fps,
      );
      const previousByFrame = new Map((effect.points || []).map((point) => [point.frame, point]));
      let manualChanged = 0;
      for (const point of corrected.points) {
        const old = previousByFrame.get(point.frame);
        if (!old || Math.abs(old.x - point.x) > 0.00001 || Math.abs(old.y - point.y) > 0.00001) manualChanged += 1;
      }
      if (range.firstFrame !== (effect.firstFrame ?? 0) || range.lastFrame !== (effect.lastFrame ?? state.end - state.start)) {
        manualChanged += 1;
      }
      const options = normalizeEffectOptions(effectOptionFields(body, effect), effect.style, Math.max(0.05, Number(effect.stats?.duration) || 1));
      const hasDirection = Object.prototype.hasOwnProperty.call(body || {}, 'direction');
      const previousDirection = normalizeDirection(effect.direction);
      const nextDirection = hasDirection ? normalizeDirection(body?.direction) : previousDirection;
      if (nextDirection !== previousDirection) manualChanged += 1;
      const engineSettings = normalizeEffectEngine(body, effect);
      const previousEngine = ['anormal', 'trajectory'].includes(effect.engine) ? effect.engine : 'native';
      if (engineSettings.engine !== previousEngine
        || engineSettings.presetId !== (effect.presetId ?? null)
        || engineSettings.brushId !== (effect.brushId ?? 'crescent_blade')) {
        manualChanged += 1;
      }
      const optionsChanged = Object.keys(options).some((key) => options[key] !== effect[key]);
      if (manualChanged === 0 && !optionsChanged) return { project, effect };
      const updatedAt = new Date().toISOString();
      const updated = await store.mutateProject(id, (current) => {
        const target = Array.isArray(current.effects) ? current.effects.find((item) => item.id === effectId) : null;
        if (!target) throw new StudioError('not-found', '该特效记录已被删除，请重新跟踪。', 409);
        Object.assign(target, options, {
          direction: nextDirection,
          engine: engineSettings.engine,
          presetId: engineSettings.presetId,
          brushId: engineSettings.brushId,
          firstFrame: range.firstFrame,
          lastFrame: range.lastFrame,
          source,
          selection: corrected.selection,
          points: corrected.points,
          stats: corrected.stats,
          manual: true,
          manualEdits: (Number(target.manualEdits) || 0) + manualChanged,
          export: null,
          updatedAt,
        });
        return current;
      });
      await rm(join(store.projectDir(id), 'effects', `${effectId}.zip`), { force: true }).catch(() => undefined);
      return { project: updated, effect: updated.effects.find((item) => item.id === effectId) };
    } finally {
      effectBusy.delete(id);
    }
  }

  async function deleteEffect(id, effectId) {
    if (!EFFECT_ID_RE.test(String(effectId))) throw new StudioError('not-found', '特效记录不存在。', 404);
    if (jobs.has(id)) throw new StudioError('busy', '该项目正在处理，请等待完成或先取消当前任务。', 409);
    if (exporting.has(id) || effectBusy.has(id)) throw new StudioError('busy', '该项目正在导出或处理特效，请稍候再试。', 409);
    effectBusy.add(id);
    try {
      const updated = await store.mutateProject(id, (current) => {
        const existing = Array.isArray(current.effects) ? current.effects : [];
        if (!existing.some((item) => item.id === effectId)) throw new StudioError('not-found', '特效记录不存在。', 404);
        current.effects = existing.filter((item) => item.id !== effectId);
        return current;
      });
      await rm(join(store.projectDir(id), 'effects', `${effectId}.zip`), { force: true }).catch(() => undefined);
      return updated;
    } finally {
      effectBusy.delete(id);
    }
  }

  async function exportProject(id, body) {
    if (jobs.has(id)) throw new StudioError('busy', '该项目正在处理，请等待完成或先取消当前任务。', 409);
    if (exporting.has(id)) throw new StudioError('busy', '该项目正在导出，请等待本次导出完成。', 409);
    if (effectBusy.has(id)) throw new StudioError('busy', '该项目正在处理动作特效，请稍候再试。', 409);
    exporting.add(id);
    try {
      const config = normalizeExportConfig(body);
      const project = await store.readProject(id);
      if (!project.analysis || !Array.isArray(project.analysis.frames) || !Array.isArray(project.analysis.states)) {
        throw new StudioError('no-analysis', '还没有可导出的序列帧，请先提取角色并编排状态。', 400);
      }
      const tc = await toolchain.detect();
      if (!tc.ok || !tc.python.ok) throw new StudioError('toolchain-missing', tc.ok ? 'Python 处理环境不可用，无法导出。' : tc.message, 503);
      const dir = store.projectDir(id);
      const exportId = newExportId();
      const exportDir = join(dir, 'exports', exportId);
      const filesDir = join(exportDir, 'files');
      const jobFile = join(exportDir, 'export-job.json');
      await mkdir(filesDir, { recursive: true });
      try {
      await writeFile(jobFile, JSON.stringify({ project, config }), 'utf8');
      const result = await runCapture(tc.python.path, [
        join(pythonDir, 'export.py'),
        '--project', dir,
        '--job', jobFile,
        '--out', filesDir,
      ], { timeoutMs: 5 * 60 * 1000, env: { PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } });
      if (result.error || result.timedOut || result.code !== 0) {
        const tail = (result.stderr || result.error || '').trim().replace(/^export failed:\s*/u, '').slice(-600);
        const status = result.timedOut ? 504 : 422;
        throw new StudioError(result.timedOut ? 'export-timeout' : 'export-failed', `导出失败：${tail || '序列帧打包脚本返回错误'}`, status);
      }
      const atlasText = await readFile(join(filesDir, 'atlas.json'), 'utf8');
      const atlas = JSON.parse(atlasText);
      const zipPath = join(exportDir, 'sprites.zip');
      const zipped = await writeZipFromDirectory(filesDir, zipPath);
      await rm(jobFile, { force: true }).catch(() => undefined);
      const exportInfo = {
        id: exportId,
        createdAt: new Date().toISOString(),
        zipFile: 'sprites.zip',
        zipBytes: zipped.bytes,
        fileCount: zipped.files,
        config,
        totalFrames: atlas.totalFrames,
        totalStates: atlas.states.length,
        sampling: atlas.sampling,
        sourceCanvas: atlas.sourceCanvas,
        states: atlas.states.map(({ frames, ...state }) => state),
      };
      const updated = await store.mutateProject(id, (current) => {
        current.export = exportInfo;
        current.exportSettings = config;
        return current;
      });
      await pruneExports(dir, exportId, 5).catch(() => undefined);
      return { project: updated, export: exportInfo };
      } catch (error) {
        await rm(exportDir, { recursive: true, force: true }).catch(() => undefined);
        throw error;
      }
    } finally {
      exporting.delete(id);
    }
  }

  async function pruneExports(projectDir, keepId, keepCount) {
    const root = join(projectDir, 'exports');
    const entries = (await readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory() && EXPORT_ID_RE.test(entry.name));
    entries.sort((a, b) => a.name.localeCompare(b.name));
    const removable = entries.filter((entry) => entry.name !== keepId).slice(0, Math.max(0, entries.length - keepCount));
    for (const entry of removable) {
      const target = resolve(root, entry.name);
      if (target.startsWith(`${resolve(root)}${sep}`)) await rm(target, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  function resolveMediaPath(projectDir, rel) {
    if (!Array.isArray(rel) || rel.length < 2) throw new StudioError('bad-path', '媒体路径无效。', 400);
    for (const segment of rel) {
      if (!/^[A-Za-z0-9._-]+$/u.test(segment) || segment === '.' || segment === '..' || segment.startsWith('.')) {
        throw new StudioError('bad-path', '媒体路径无效。', 400);
      }
    }
    const [top, ...rest] = rel;
    if (top === 'source') {
      if (rest.length !== 1 || !/^original\.(mp4|m4v|mov|webm|mkv|avi)$/iu.test(rest[0])) {
        throw new StudioError('bad-path', '媒体路径无效。', 400);
      }
    } else if (top === 'frames') {
      if (rest.length !== 2 || !['cut', 'raw'].includes(rest[0]) || !/\.png$/iu.test(rest[1])) {
        throw new StudioError('bad-path', '媒体路径无效。', 400);
      }
    } else if (top === 'thumbs') {
      if (rest.length !== 2 || !['cut', 'raw'].includes(rest[0]) || !/\.(png|jpe?g)$/iu.test(rest[1])) {
        throw new StudioError('bad-path', '媒体路径无效。', 400);
      }
    } else if (top === 'exports') {
      if (rest.length < 3 || !EXPORT_ID_RE.test(rest[0]) || rest[1] !== 'files') {
        throw new StudioError('bad-path', '媒体路径无效。', 400);
      }
      if (rest.length === 3 && !['atlas.json', 'README.txt'].includes(rest[2])) {
        throw new StudioError('bad-path', '媒体路径无效。', 400);
      }
      if (!/\.(png|jpe?g|webp|json|txt)$/iu.test(rest[rest.length - 1])) {
        throw new StudioError('bad-path', '媒体路径无效。', 400);
      }
    } else {
      throw new StudioError('bad-path', '媒体路径无效。', 400);
    }
    const full = resolve(projectDir, ...rel);
    const base = resolve(projectDir);
    if (!full.startsWith(`${base}${sep}`)) throw new StudioError('bad-path', '媒体路径无效。', 400);
    return full;
  }

  async function sendFile(req, res, filePath, options = {}) {
    let info;
    try {
      info = await stat(filePath);
    } catch {
      throw new StudioError('not-found', '文件不存在或已被删除。', 404);
    }
    if (!info.isFile()) throw new StudioError('not-found', '文件不存在。', 404);
    const ext = extname(filePath).toLowerCase();
    const type = options.contentType || MIME_BY_EXT[ext] || 'application/octet-stream';
    const download = options.downloadName || null;
    const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
    const headers = {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Accept-Ranges': 'bytes',
      ETag: etag,
      'Last-Modified': info.mtime.toUTCString(),
      'Cache-Control': download ? 'no-store' : 'no-cache',
    };
    if (download) headers['Content-Disposition'] = contentDisposition(download);
    if (!download && req.headers['if-none-match'] === etag) {
      res.writeHead(304, headers);
      res.end();
      return;
    }
    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string' && rangeHeader.trim()) {
      const match = /^bytes=(\d*)-(\d*)$/u.exec(rangeHeader.trim());
      let start = 0;
      let end = info.size - 1;
      let valid = Boolean(match);
      if (match) {
        if (match[1] === '' && match[2] !== '') {
          const suffix = Number(match[2]);
          start = Math.max(0, info.size - suffix);
        } else if (match[1] !== '') {
          start = Number(match[1]);
          if (match[2] !== '') end = Math.min(info.size - 1, Number(match[2]));
        } else {
          valid = false;
        }
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= info.size) valid = false;
      }
      if (!valid) {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${info.size}` });
        res.end();
        return;
      }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${info.size}`, 'Content-Length': String(end - start + 1) });
      if (req.method === 'HEAD') { res.end(); return; }
      const stream = createReadStream(filePath, { start, end });
      stream.on('error', () => res.destroy());
      stream.pipe(res);
      return;
    }
    res.writeHead(200, { ...headers, 'Content-Length': String(info.size) });
    if (req.method === 'HEAD') { res.end(); return; }
    const stream = createReadStream(filePath);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  }

  async function handle(req, res, peer) {
    try {
      if (!peer) {
        sendJson(res, 401, { error: { code: 'unauthorized', message: '需要先登录 DSH 才能使用视频工作室。' } });
        return;
      }
      if (!sameOrigin(req)) {
        sendJson(res, 403, { error: { code: 'forbidden-origin', message: '不允许跨站访问视频工作室。' } });
        return;
      }
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (!url.pathname.startsWith(`${ROUTE_PREFIX}/`) && url.pathname !== ROUTE_PREFIX) {
        sendJson(res, 404, { error: { code: 'not-found', message: '接口不存在。' } });
        return;
      }
      const parts = url.pathname.slice(ROUTE_PREFIX.length).split('/').filter(Boolean).map(decodeSegment);
      const method = String(req.method || 'GET').toUpperCase();
      if (parts[0] === 'vendor') {
        if (method !== 'GET' && method !== 'HEAD') throw new StudioError('method-not-allowed', '请求方法不支持。', 405);
        const relative = parts.slice(1);
        if (relative[0] !== 'anormal' || relative.some((segment) => segment === '.' || segment === '..' || /[\\/]/u.test(segment))) {
          throw new StudioError('bad-path', '资源路径无效。', 400);
        }
        const base = resolve(VENDOR_ROOT);
        const filePath = resolve(base, ...relative);
        const extension = extname(filePath).toLowerCase();
        if (!filePath.startsWith(`${base}${sep}`) || !['.js', '.json', '.md', '.txt'].includes(extension)) {
          throw new StudioError('not-found', '资源不存在。', 404);
        }
        await sendFile(req, res, filePath);
        return;
      }
      if (parts[0] !== 'api') throw new StudioError('not-found', '接口不存在。', 404);
      if (parts.length === 2 && parts[1] === 'health') {
        if (method !== 'GET') throw new StudioError('method-not-allowed', '请求方法不支持。', 405);
        sendJson(res, 200, {
          ok: true,
          version: APP_VERSION,
          capabilities: await publicCapabilities(false),
          limits: {
            maxUploadMb: limits.maxUploadMb,
            maxFrames: limits.maxFrames,
            maxEdge: limits.maxEdge,
            maxDurationSec: limits.maxDurationSec,
          },
          defaults: DEFAULT_SETTINGS,
        });
        return;
      }
      if (parts[1] !== 'projects') throw new StudioError('not-found', '接口不存在。', 404);
      if (parts.length === 3 && parts[2] === 'import') {
        if (method !== 'POST') throw new StudioError('method-not-allowed', '请求方法不支持。', 405);
        await importProject(req, res);
        return;
      }
      if (parts.length === 2) {
        if (method !== 'GET') throw new StudioError('method-not-allowed', '请求方法不支持。', 405);
        sendJson(res, 200, { projects: await store.listProjects() });
        return;
      }
      const id = parts[2];
      if (!PROJECT_ID_RE.test(id)) throw new StudioError('not-found', '项目不存在或已被删除。', 404);
      if (parts.length === 3) {
        if (method === 'GET') {
          sendJson(res, 200, { project: await getProject(id) });
          return;
        }
        if (method === 'PATCH') {
          requireContentType(req, 'application/json');
          if (exporting.has(id)) throw new StudioError('busy', '该项目正在导出，请等待导出完成后再操作。', 409);
          const body = await readJsonBody(req);
          const name = String(body.name ?? '').trim();
          if (!name || name.length > 60) throw new StudioError('invalid-name', '项目名称长度需要在 1 到 60 个字符之间。', 400);
          const project = await store.mutateProject(id, (current) => {
            current.name = name;
            return current;
          });
          sendJson(res, 200, { project });
          return;
        }
        if (method === 'DELETE') {
          if (jobs.has(id)) throw new StudioError('busy', '请先取消正在进行的提取任务，再删除项目。', 409);
          if (exporting.has(id)) throw new StudioError('busy', '该项目正在导出，请等待导出完成后再删除。', 409);
          if (effectBusy.has(id)) throw new StudioError('busy', '该项目正在处理动作特效，请稍候再删除。', 409);
          await store.deleteProject(id);
          sendJson(res, 200, { ok: true });
          return;
        }
        throw new StudioError('method-not-allowed', '请求方法不支持。', 405);
      }
      const action = parts[3];
      if (action === 'media' && (method === 'GET' || method === 'HEAD')) {
        const dir = store.projectDir(id);
        await store.readProject(id);
        const filePath = resolveMediaPath(dir, parts.slice(4));
        const downloadName = url.searchParams.get('download') === '1' ? parts[parts.length - 1] : null;
        await sendFile(req, res, filePath, downloadName ? { downloadName } : {});
        return;
      }
      if (action === 'exports' && parts.length === 6 && parts[5] === 'download') {
        if (method !== 'GET' && method !== 'HEAD') throw new StudioError('method-not-allowed', '请求方法不支持。', 405);
        const exportId = parts[4];
        if (!EXPORT_ID_RE.test(exportId)) throw new StudioError('not-found', '导出文件不存在。', 404);
        const project = await store.readProject(id);
        if (!project.export || project.export.id !== exportId) throw new StudioError('not-found', '导出文件不存在或已被清理。', 404);
        const zipPath = join(store.projectDir(id), 'exports', exportId, 'sprites.zip');
        await sendFile(req, res, zipPath, {
          contentType: 'application/zip',
          downloadName: sanitizeDownloadName(project.name),
        });
        return;
      }
      if (action === 'effects') {
        if (parts.length === 6 && parts[5] === 'download' && (method === 'GET' || method === 'HEAD')) {
          const effectId = parts[4];
          if (!EFFECT_ID_RE.test(effectId)) throw new StudioError('not-found', '特效导出文件不存在。', 404);
          const project = await store.readProject(id);
          const effect = Array.isArray(project.effects) ? project.effects.find((item) => item.id === effectId) : null;
          if (!effect?.export) throw new StudioError('not-found', '特效脚本包不存在，请先导出。', 404);
          const zipPath = join(store.projectDir(id), 'effects', `${effectId}.zip`);
          await sendFile(req, res, zipPath, {
            contentType: 'application/zip',
            downloadName: effect.export.filename || effectZipName(project.name, effect.stateName, effect.element),
          });
          return;
        }
        if (parts.length === 5 && parts[4] === 'manual' && method === 'POST') {
          requireContentType(req, 'application/json');
          const body = await readJsonBody(req);
          const result = await createManualEffect(id, body);
          sendJson(res, 200, result);
          return;
        }
        if (parts.length === 5 && parts[4] === 'track' && method === 'POST') {
          requireContentType(req, 'application/json');
          const body = await readJsonBody(req);
          const result = await trackEffect(id, body);
          sendJson(res, 200, result);
          return;
        }
        if (parts.length === 5 && parts[4] === 'export' && method === 'POST') {
          requireContentType(req, 'application/json');
          const body = await readJsonBody(req);
          const result = await exportEffect(id, body?.effectId, body);
          sendJson(res, 200, result);
          return;
        }
        if (parts.length === 5 && method === 'PATCH') {
          requireContentType(req, 'application/json');
          const body = await readJsonBody(req);
          const result = await updateEffect(id, parts[4], body);
          sendJson(res, 200, result);
          return;
        }
        if (parts.length === 5 && method === 'DELETE') {
          const project = await deleteEffect(id, parts[4]);
          sendJson(res, 200, { project, ok: true });
          return;
        }
        throw new StudioError('not-found', '接口不存在。', 404);
      }
      if (action === 'frame' && parts.length === 5) {
        if (method !== 'PATCH') throw new StudioError('method-not-allowed', '请求方法不支持。', 405);
        requireContentType(req, 'application/json');
        const body = await readJsonBody(req);
        const project = await updateKeyframe(id, parts[4], body);
        sendJson(res, 200, { project });
        return;
      }
      if (parts.length !== 4) throw new StudioError('not-found', '接口不存在。', 404);
      if (action === 'analyze' && method === 'POST') {
        requireContentType(req, 'application/json');
        const body = await readJsonBody(req);
        const project = await startAnalyze(id, body);
        sendJson(res, 202, { project });
        return;
      }
      if (action === 'cancel' && method === 'POST') {
        const job = jobs.get(id);
        if (!job) {
          sendJson(res, 200, { ok: true, cancelled: false, project: await getProject(id) });
          return;
        }
        job.aborted = true;
        job.status.message = '正在取消…';
        try { job.child?.kill(); } catch { /* child already exited */ }
        if (job.done) await job.done;
        sendJson(res, 200, { ok: true, cancelled: true, project: await getProject(id) });
        return;
      }
      if (action === 'resegment' && method === 'POST') {
        requireContentType(req, 'application/json');
        const body = await readJsonBody(req);
        const project = await resegment(id, body);
        sendJson(res, 200, { project });
        return;
      }
      if (action === 'states') {
        if (method !== 'PUT') throw new StudioError('method-not-allowed', '请求方法不支持。', 405);
        requireContentType(req, 'application/json');
        const body = await readJsonBody(req);
        const project = await updateStates(id, body);
        sendJson(res, 200, { project });
        return;
      }
      if (action === 'export' && method === 'POST') {
        requireContentType(req, 'application/json');
        const body = await readJsonBody(req);
        const result = await exportProject(id, body);
        sendJson(res, 200, result);
        return;
      }
      throw new StudioError('not-found', '接口不存在。', 404);
    } catch (error) {
      const studio = asStudioError(error);
      if (studio.status >= 500) logError(`${req.method} ${req.url}`, error);
      if (!res.headersSent) sendError(res, studio);
      else res.destroy();
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const job of jobs.values()) {
      job.aborted = true;
      try { job.child?.kill(); } catch { /* ignore */ }
    }
    exporting.clear();
    effectBusy.clear();
  }

  return {
    handle,
    dispose,
    publicCapabilities,
    dataDir,
    limits,
    _store: store,
    _jobs: jobs,
  };
}
