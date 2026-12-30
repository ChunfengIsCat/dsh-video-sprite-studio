/**
 * Pure motion analysis for sampled character frames. Python produces per-frame
 * silhouette signatures and geometry; this module turns them into motion
 * curves, editable game-state candidates and action keyframes.
 */

export const STATE_PRESETS = {
  idle: { label: '待机', color: '#5b8ff9' },
  move: { label: '移动', color: '#22a88f' },
  attack: { label: '攻击', color: '#ef7a4d' },
  hurt: { label: '受击', color: '#d65a8c' },
  skill: { label: '技能', color: '#8c6be8' },
  custom: { label: '动作', color: '#7b8794' },
};

export const PRESET_KEYS = Object.keys(STATE_PRESETS);

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round(value, digits = 4) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function percentile(values, ratio) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = clamp(ratio, 0, 1) * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function shapeDistance(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return 0;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const av = Number(a[i]) || 0;
    const bv = Number(b[i]) || 0;
    sum += Math.abs(av - bv);
  }
  return sum / a.length;
}

function geometryDistance(prev, next) {
  const pc = Array.isArray(prev.centroid) ? prev.centroid : [0.5, 0.5];
  const nc = Array.isArray(next.centroid) ? next.centroid : [0.5, 0.5];
  const pb = Array.isArray(prev.bbox) ? prev.bbox : [0, 0, 0, 0];
  const nb = Array.isArray(next.bbox) ? next.bbox : [0, 0, 0, 0];
  const dx = (Number(nc[0]) || 0) - (Number(pc[0]) || 0);
  const dy = (Number(nc[1]) || 0) - (Number(pc[1]) || 0);
  const dw = (Number(nb[2]) || 0) - (Number(pb[2]) || 0);
  const dh = (Number(nb[3]) || 0) - (Number(pb[3]) || 0);
  const da = (Number(next.coverage) || 0) - (Number(prev.coverage) || 0);
  return clamp(Math.hypot(dx, dy) * 1.5 + Math.hypot(dw, dh) + Math.abs(da), 0, 1);
}

function smoothCurve(values, radius = 1) {
  if (values.length <= 2) return [...values];
  const out = new Array(values.length).fill(0);
  for (let i = 0; i < values.length; i += 1) {
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(values.length - 1, i + radius); j += 1) {
      sum += values[j];
      count += 1;
    }
    out[i] = sum / count;
  }
  return out;
}

/** Computes raw frame-to-frame motion plus a normalized activity curve. */
export function motionCurve(frames) {
  const raw = new Array(frames.length).fill(0);
  for (let i = 1; i < frames.length; i += 1) {
    const shape = shapeDistance(frames[i - 1].sig, frames[i].sig);
    const geometry = geometryDistance(frames[i - 1], frames[i]);
    raw[i] = 0.78 * shape + 0.22 * geometry;
  }
  const smoothed = smoothCurve(raw, 1);
  smoothed[0] = 0;
  const peak = percentile(smoothed.slice(1), 92);
  const scale = Math.max(0.02, peak);
  const activity = smoothed.map((value) => round(clamp(value / scale, 0, 1.5), 4));
  return { raw, smoothed, peak, scale, activity };
}

function classifyAction(norm, smoothed, start, end, fps) {
  let peak = 0;
  let sum = 0;
  for (let i = start; i <= end; i += 1) {
    peak = Math.max(peak, norm[i]);
    sum += norm[i];
  }
  const mean = sum / Math.max(1, end - start + 1);
  const duration = (end - start + 1) / fps;
  const peaks = [];
  for (let i = Math.max(1, start); i <= Math.min(norm.length - 2, end); i += 1) {
    if (norm[i] >= norm[i - 1] && norm[i] > norm[i + 1] && norm[i] > Math.max(0.32, mean * 0.85)) peaks.push(i);
  }
  let periodic = false;
  // Two peaks are commonly one wind-up + strike; periodicity needs at least
  // two full swings (three peaks) before it outweighs a short burst label.
  if (peaks.length >= 3) {
    const intervals = [];
    for (let i = 1; i < peaks.length; i += 1) intervals.push(peaks[i] - peaks[i - 1]);
    const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    if (avg >= 2) {
      const variance = intervals.reduce((a, b) => a + (b - avg) ** 2, 0) / intervals.length;
      const cv = Math.sqrt(variance) / avg;
      if (cv <= 0.5) periodic = true;
    }
  }
  if (periodic) return 'move';
  if (duration <= 1.35 && peak >= 0.72 && peaks.length <= 2) return 'attack';
  if (duration <= 1.8 && peak >= 0.82 && peaks.length <= 2) return 'skill';
  return 'move';
}

function makeState(index, preset, start, end) {
  return {
    id: `st_${index + 1}`,
    name: STATE_PRESETS[preset].label,
    preset,
    color: STATE_PRESETS[preset].color,
    start,
    end,
    fps: null,
    loop: preset !== 'attack' && preset !== 'hurt',
  };
}

/**
 * Splits the frame timeline into contiguous idle / action candidates.
 * Auto labels are deliberately conservative and always editable in the UI.
 */
export function segmentStates(frames, curve, options = {}) {
  const fps = Math.max(0.5, Number(options.fps) || 8);
  const sensitivity = clamp(Number(options.sensitivity) || 0.5, 0, 1);
  const n = frames.length;
  if (n === 0) return [];
  if (n === 1) {
    return [{ ...makeState(0, 'idle', 0, 0), fps, loop: true }];
  }
  const ratio = 0.26 - 0.16 * sensitivity;
  const threshold = Math.max(0.014, curve.peak * ratio);
  const active = new Array(n).fill(false);
  for (let i = 1; i < n; i += 1) active[i] = curve.smoothed[i] >= threshold;

  const minPause = Math.max(1, Math.round(fps * 0.2));
  const minAction = Math.max(1, Math.round(fps * 0.12));
  const minIdle = Math.max(1, Math.round(fps * 0.18));

  // Drop very short isolated action blips, then bridge too-short pauses.
  for (let i = 1; i < n;) {
    if (!active[i]) { i += 1; continue; }
    let j = i;
    while (j < n && active[j]) j += 1;
    if (j - i < minAction) for (let k = i; k < j; k += 1) active[k] = false;
    i = j;
  }
  for (let i = 0; i < n;) {
    if (active[i]) { i += 1; continue; }
    let j = i;
    while (j < n && !active[j]) j += 1;
    if (i > 0 && j < n && j - i < minPause) for (let k = i; k < j; k += 1) active[k] = true;
    i = j;
  }

  const segments = [];
  for (let i = 0; i < n;) {
    let j = i;
    const flag = active[i];
    while (j + 1 < n && active[j + 1] === flag) j += 1;
    segments.push({ start: i, end: j, active: flag });
    i = j + 1;
  }
  // Attach tiny leading/trailing idle stubs to the neighboring action.
  if (segments.length > 1 && !segments[0].active && segments[0].end - segments[0].start + 1 < minIdle) {
    segments[1].start = 0;
    segments.shift();
  }
  if (segments.length > 1 && !segments[segments.length - 1].active) {
    const last = segments[segments.length - 1];
    if (last.end - last.start + 1 < minIdle) {
      segments[segments.length - 2].end = n - 1;
      segments.pop();
    }
  }
  // Merge adjacent segments that ended up with the same classification.
  const classified = [];
  for (const seg of segments) {
    let preset;
    if (!seg.active) preset = 'idle';
    else preset = classifyAction(curve.activity, curve.smoothed, seg.start, seg.end, fps);
    const prev = classified[classified.length - 1];
    if (prev && prev.preset === preset) {
      prev.end = seg.end;
    } else {
      classified.push({ ...seg, preset });
    }
  }
  return classified.map((seg, index) => ({
    ...makeState(index, seg.preset, seg.start, seg.end),
    fps,
    loop: seg.preset !== 'attack' && seg.preset !== 'hurt',
  }));
}

/**
 * Picks sparse action keyframes inside each state. Boundaries are always kept;
 * interior frames compete on motion energy and acceleration peaks.
 */
export function pickKeyframes(frames, curve, states, options = {}) {
  const fps = Math.max(0.5, Number(options.fps) || 8);
  const sensitivity = clamp(Number(options.sensitivity) ?? 0.5, 0, 1);
  const n = frames.length;
  const selected = new Array(n).fill(false);
  const scores = new Array(n).fill(0);
  const activity = curve.activity;
  const accel = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i += 1) accel[i] = Math.abs(activity[i + 1] - 2 * activity[i] + activity[i - 1]);
  const accelScale = Math.max(0.08, percentile(accel.slice(1, Math.max(2, n - 1)), 90));
  for (let i = 0; i < n; i += 1) scores[i] = clamp(0.6 * activity[i] + 0.4 * clamp(accel[i] / accelScale, 0, 1), 0, 1);

  const threshold = 0.45 - 0.28 * sensitivity;
  const radius = Math.max(1, Math.round(fps * 0.08));
  const minGap = Math.max(1, Math.round(fps * (0.2 - 0.1 * sensitivity)));

  for (const state of states) {
    const start = state.start;
    const end = state.end;
    const count = end - start + 1;
    if (count <= 0) continue;
    selected[start] = true;
    selected[end] = true;
    scores[start] = Math.max(scores[start], 1);
    scores[end] = Math.max(scores[end], 1);
    if (count <= 4) {
      for (let i = start; i <= end; i += 1) selected[i] = true;
      continue;
    }
    const cap = Math.max(3, Math.ceil(count * (0.25 + 0.3 * sensitivity)));
    const accepted = [start, end];
    const candidates = [];
    for (let i = start + 1; i < end; i += 1) {
      let isLocalMax = true;
      for (let j = Math.max(start + 1, i - radius); j <= Math.min(end - 1, i + radius); j += 1) {
        if (j !== i && scores[j] > scores[i]) { isLocalMax = false; break; }
        if (j === i - 1 && scores[j] === scores[i] && scores[j] > threshold) { isLocalMax = false; break; }
      }
      if (isLocalMax && scores[i] >= threshold) candidates.push(i);
    }
    candidates.sort((a, b) => scores[b] - scores[a] || a - b);
    let interiorAccepted = 0;
    for (const index of candidates) {
      if (accepted.length >= cap) break;
      if (accepted.some((other) => Math.abs(other - index) < minGap)) continue;
      accepted.push(index);
      selected[index] = true;
      interiorAccepted += 1;
    }
    if (interiorAccepted === 0 && count >= 5) {
      const mid = Math.round((start + end) / 2);
      selected[mid] = true;
      scores[mid] = Math.max(scores[mid], 0.4);
    }
  }
  return frames.map((frame, index) => ({
    ...frame,
    keyframe: selected[index],
    keyScore: round(scores[index], 3),
  }));
}

/** Runs motion, segmentation and keyframe selection over sampled frames. */
export function analyzeSequence(frames, options = {}) {
  const fps = Math.max(0.5, Number(options.fps) || 8);
  const sensitivity = clamp(Number(options.sensitivity) ?? 0.5, 0, 1);
  const curve = motionCurve(frames);
  const rawStates = segmentStates(frames, curve, { fps, sensitivity });
  const states = rawStates.map((state) => ({ ...state, fps, loop: state.loop !== false }));
  const withScores = pickKeyframes(frames, curve, states, { fps, sensitivity });
  const resultFrames = withScores.map((frame, index) => ({
    ...frame,
    motion: round(clamp(curve.activity[index], 0, 1), 3),
    keyframe: Boolean(frame.keyframe),
  }));
  return {
    frames: resultFrames,
    states,
    threshold: round(Math.max(0.014, curve.peak * (0.26 - 0.16 * sensitivity)), 4),
  };
}

/** Rebuilds worker/export helper metadata without exposing internal curves. */
export function summarizeStates(states) {
  return states.map((state) => ({
    id: state.id,
    name: state.name,
    preset: state.preset,
    start: state.start,
    end: state.end,
  }));
}
