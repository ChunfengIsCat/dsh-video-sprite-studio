import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join } from 'node:path';
import os from 'node:os';

const MAX_CAPTURE = 64 * 1024;

/**
 * Runs a child process without a shell, collecting bounded stdout/stderr.
 * Optional line handlers receive decoded output as it arrives.
 */
export function runCapture(command, args, options = {}) {
  const {
    timeoutMs = 30_000,
    cwd,
    env,
    onStdoutLine,
    onStderrLine,
    onProcess,
  } = options;
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let stdoutPending = '';
    let stderrPending = '';
    let settled = false;
    let timer = null;
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env: env ? { ...process.env, ...env } : process.env,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,
      });
    } catch (error) {
      resolve({ code: null, stdout: '', stderr: '', error: error.message, timedOut: false, spawnError: error });
      return;
    }
    if (onProcess) onProcess(child);
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        try { child.kill(); } catch { /* process already gone */ }
        finish({ code: null, stdout, stderr, timedOut: true, error: `进程超时（${Math.round(timeoutMs / 1000)} 秒）` });
      }, timeoutMs);
      timer.unref?.();
    }
    child.stdout.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      if (stdout.length < MAX_CAPTURE) stdout += text.slice(0, MAX_CAPTURE - stdout.length);
      if (onStdoutLine) {
        stdoutPending += text;
        let pos;
        while ((pos = stdoutPending.indexOf('\n')) >= 0) {
          const line = stdoutPending.slice(0, pos).replace(/\r$/u, '');
          stdoutPending = stdoutPending.slice(pos + 1);
          try { onStdoutLine(line); } catch { /* progress callback must not kill the child */ }
        }
        if (stdoutPending.length > 32_000) stdoutPending = stdoutPending.slice(-16_000);
      }
    });
    child.stderr.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      if (stderr.length < MAX_CAPTURE) stderr += text.slice(0, MAX_CAPTURE - stderr.length);
      if (onStderrLine) {
        stderrPending += text;
        let pos;
        while ((pos = stderrPending.indexOf('\n')) >= 0) {
          const line = stderrPending.slice(0, pos).replace(/\r$/u, '');
          stderrPending = stderrPending.slice(pos + 1);
          try { onStderrLine(line); } catch { /* ignore */ }
        }
        if (stderrPending.length > 32_000) stderrPending = stderrPending.slice(-16_000);
      }
    });
    child.on('error', (error) => {
      finish({ code: null, stdout, stderr, error: error.message, spawnError: error, timedOut: false });
    });
    child.on('close', (code, signal) => {
      finish({ code, signal, stdout, stderr, timedOut: false, error: null });
    });
  });
}

function bundledPython() {
  const home = process.env.DSH_HOME || join(os.homedir(), '.dsh');
  return join(home, 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'python', process.platform === 'win32' ? 'python.exe' : 'bin/python');
}

async function exists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function findOnPath(name) {
  const finder = process.platform === 'win32' ? 'where.exe' : 'which';
  const result = await runCapture(finder, [name], { timeoutMs: 5000 });
  if (result.code !== 0) return null;
  const first = result.stdout.split(/\r?\n/u).map((line) => line.trim()).find(Boolean);
  return first || null;
}

async function probeExecutable(candidate, args, versionPattern) {
  const result = await runCapture(candidate, args, { timeoutMs: 12_000 });
  const text = `${result.stdout || ''}\n${result.stderr || ''}`;
  if (result.error || result.code !== 0) {
    return { ok: false, path: candidate, error: result.error || text.trim().slice(0, 240) || `exit ${result.code}` };
  }
  const match = versionPattern.exec(text);
  return { ok: true, path: candidate, version: match ? match[1] : 'unknown', error: null };
}

async function probeFfmpeg(candidates, tool, versionPattern) {
  const tried = [];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const result = await probeExecutable(candidate, tool === 'ffmpeg' ? ['-hide_banner', '-version'] : ['-hide_banner', '-version'], versionPattern);
    if (result.ok) return result;
    tried.push(`${candidate}: ${result.error}`);
    // A bare command that cannot spawn may still be discoverable on PATH.
    if (candidate === tool) {
      const located = await findOnPath(process.platform === 'win32' ? `${tool}.exe` : tool);
      if (located && located !== candidate) {
        const second = await probeExecutable(located, ['-hide_banner', '-version'], versionPattern);
        if (second.ok) return second;
        tried.push(`${located}: ${second.error}`);
      }
    }
  }
  return { ok: false, path: null, version: null, error: tried.join(' | ').slice(0, 600) };
}

const PY_PROBE = [
  'import sys, json',
  'mods = {}',
  'for name in ("numpy", "PIL", "cv2"):',
  '    try:',
  '        __import__(name)',
  '        mods[name] = True',
  '    except Exception:',
  '        mods[name] = False',
  'print(json.dumps({"version": sys.version.split()[0], "mods": mods}))',
].join('\n');

async function probePython(candidates) {
  const tried = [];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const result = await runCapture(candidate, ['-c', PY_PROBE], { timeoutMs: 12_000 });
    if (!result.error && result.code === 0) {
      try {
        const parsed = JSON.parse(result.stdout.trim().split(/\r?\n/u).pop() || '{}');
        const mods = parsed.mods || {};
        if (parsed.version && mods.numpy && mods.PIL) {
          return {
            ok: true,
            path: candidate,
            version: parsed.version,
            numpy: true,
            pillow: true,
            cv2: Boolean(mods.cv2),
            error: null,
          };
        }
        tried.push(`${candidate}: 缺少 ${!mods.numpy ? 'numpy ' : ''}${!mods.PIL ? 'Pillow' : ''}（实际为 ${JSON.stringify(mods)}）`);
      } catch (error) {
        tried.push(`${candidate}: 无法解析探测结果 ${error.message}`);
      }
    } else {
      tried.push(`${candidate}: ${result.error || result.stderr.trim().slice(0, 180) || `exit ${result.code}`}`);
    }
  }
  return { ok: false, path: null, version: null, numpy: false, pillow: false, cv2: false, error: tried.join(' | ').slice(0, 800) };
}

/** Creates a small cache around local executable capability probes. */
export function createToolchain(options = {}) {
  let cache = null;
  let cachedAt = 0;
  return {
    async detect(force = false) {
      const now = Date.now();
      if (!force && cache && (cache.ok || now - cachedAt < 4000)) return cache;
      const ffmpegCandidates = [
        options.ffmpegPath,
        process.env.VSS_FFMPEG,
        'ffmpeg',
      ].filter(Boolean);
      const ffprobeCandidates = [
        options.ffprobePath,
        process.env.VSS_FFPROBE,
        'ffprobe',
      ].filter(Boolean);
      const pythonCandidates = [
        options.pythonPath,
        process.env.VSS_PYTHON,
        'python',
        'python3',
        bundledPython(),
      ].filter(Boolean);
      const [ffmpeg, ffprobe, python] = await Promise.all([
        probeFfmpeg(ffmpegCandidates, 'ffmpeg', /ffmpeg version\s+(\S+)/iu),
        probeFfmpeg(ffprobeCandidates, 'ffprobe', /ffprobe version\s+(\S+)/iu),
        probePython(pythonCandidates),
      ]);
      const parts = [];
      if (!ffmpeg.ok || !ffprobe.ok) {
        parts.push('未找到可用的 FFmpeg（需要 ffmpeg 与 ffprobe）。请安装 FFmpeg 并加入 PATH，或用环境变量 VSS_FFMPEG / VSS_FFPROBE 指定可执行文件路径。');
      }
      if (!python.ok) {
        parts.push('未找到可用的 Python 图像环境（需要 Python 3.10+、numpy、Pillow；主体识别还需要 opencv-python）。请安装后加入 PATH，或用环境变量 VSS_PYTHON 指定解释器路径。');
      }
      const ok = ffmpeg.ok && ffprobe.ok && python.ok;
      cache = {
        ok,
        version: 1,
        message: ok ? '本地处理环境就绪' : parts.join(' '),
        ffmpeg: { ok: ffmpeg.ok, version: ffmpeg.version, path: ffmpeg.path, error: ffmpeg.error },
        ffprobe: { ok: ffprobe.ok, version: ffprobe.version, path: ffprobe.path, error: ffprobe.error },
        python: { ok: python.ok, version: python.version, path: python.path, cv2: python.cv2, numpy: python.numpy, pillow: python.pillow, error: python.error },
      };
      cachedAt = now;
      return cache;
    },
  };
}

export { exists as fileExists };
