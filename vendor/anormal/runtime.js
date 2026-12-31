// Thin renderer adapter for the vendored Anormal VFX Pix reference cards.
// Upstream: https://github.com/AlanUncommon/anormal-vfx-pix (MIT, see LICENSE/NOTICE.md).
import { ANORMAL_PRESETS, ANORMAL_PRESET_BY_ID } from './catalog.js';
import { ANORMAL_CARD_MODULES } from './cards.js';
import { IndexSurface } from './core/index-surface.js';
import { composeSurface } from './core/compositor.js';
import { renderCustomShapeFrame } from './core/custom-shape.js';
import { generateMonotonicPalette } from './assets/palettes/index.js';
import { fbm2, hash2, hexToRgb } from './core/math.js';
import crescentBladeTexture from './assets/textures/crescent_blade.js';
import arcLightningTexture from './assets/textures/arc_lightning.js';
import flameRibbonTexture from './assets/textures/flame_ribbon.js';
import inkBrushTexture from './assets/textures/ink_brush.js';
import shardEdgeTexture from './assets/textures/shard_edge.js';

export { ANORMAL_PRESETS, ANORMAL_PRESET_BY_ID };

export const ANORMAL_FRAME_SIZE = 128;
export const ANORMAL_FRAME_COUNT = 24;
export const ANORMAL_SHEET_COLUMNS = 6;
export const ANORMAL_BRUSH_TOTAL_FRAMES = 24;
export const ANORMAL_BRUSH_PEAK_FRAME = 12;
export const ANORMAL_BRUSH_SHEET_COLUMNS = 6;

const BRUSH_TEXTURES = [
  crescentBladeTexture,
  arcLightningTexture,
  flameRibbonTexture,
  inkBrushTexture,
  shardEdgeTexture,
];
const BRUSH_TEXTURE_BY_ID = new Map(BRUSH_TEXTURES.map((texture) => [texture.id, texture]));

// Auxiliary strokes derived from the upstream timelines. They are internal
// building blocks, not additional user-selectable brushes:
// - a continuous razor-cold core under the lightning arc;
// - a solid, diagonal-faceted crystal fill without noise erosion.
const ARC_CORE_TEXTURE = {
  ...arcLightningTexture,
  id: 'arc_lightning_core',
  sample(k, v) {
    const center = 1 - Math.abs(v - 0.5) * 2;
    if (center < 0.18) return 0;
    if (center > 0.66) return 6;
    if (center > 0.42) return 5;
    return 4;
  },
};

const SHARD_FACET_TEXTURE = {
  ...shardEdgeTexture,
  id: 'shard_edge_facet',
  sample(k, v) {
    if (v > 0.955) return 6;
    const block = Math.min(2, Math.floor(k * 3));
    const within = k * 3 - block;
    const ridge = 0.31 + within * 0.36 + (block === 1 ? 0.1 : 0);
    if (v > ridge + 0.16) return 5;
    if (v > ridge) return 4;
    if (v > ridge - 0.2) return 3;
    if (v > 0.1) return 2;
    return 1;
  },
};

const CRESCENT_STREAM_TEXTURE = {
  ...crescentBladeTexture,
  id: 'crescent_blade_stream',
  sample(k, v, context = {}) {
    if (v < 0.12 + 0.3 * Math.sin(Math.PI * clampRatio(k))) return 0;
    if (v < 0.08) return 0;
    const drift = 0.04 * Math.sin(k * Math.PI * 2 + (context.life ?? 0.5) * 2.4);
    const flow = 0.5 + 0.5 * Math.sin((v * 4.2 + drift) * Math.PI * 2);
    if (v > 0.94) return 6;
    if (v > 0.8) return 5;
    if (v > 0.62) return flow > 0.78 ? 5 : 4;
    if (v > 0.38) return flow > 0.72 ? 4 : 3;
    if (v > 0.18) return flow > 0.8 ? 3 : 2;
    return 1;
  },
};

const ARC_BOLT_TEXTURE = {
  ...arcLightningTexture,
  id: 'arc_lightning_bolt',
  sample(k, v, context = {}) {
    const center = 1 - Math.abs(v - 0.5) * 2;
    if (center < 0.14) return 0;
    const snap = Math.floor((context.life ?? 0.5) * 12);
    if (hash2(Math.floor(k * 3), snap, (context.seed ?? 0) + 9) < 0.18) return 0;
    if (center > 0.66) return 5;
    if (center > 0.42) return 4;
    return 3;
  },
};

const FLAME_OUTER_TEXTURE = {
  ...flameRibbonTexture,
  id: 'flame_ribbon_outer',
  sample(k, v) {
    const body = 1 - Math.abs(v - 0.5) * 2;
    if (body < 0.12) return 0;
    return body > 0.56 ? 2 : 1;
  },
};

const INK_DRY_TEXTURE = {
  ...inkBrushTexture,
  id: 'ink_brush_dry',
  sample(k, v, context = {}) {
    const seed = context.seed ?? 0;
    const life = context.life ?? 0.5;
    if (v < 0.025) return 0;
    const grain = fbm2(k * 8 - life * 1.6, v * 10, seed + 5);
    const fiber = fbm2(k * 23 - life * 2.2, v * 19, seed + 9);
    if (v > 0.975) return 6;
    if (v > 0.93 && fiber > 0.34) return 5;
    if (grain > 0.7 && fiber > 0.48) return 4;
    if (grain > 0.56) return 3;
    if (grain > 0.34) return 2;
    return 1;
  },
};

function clampRatio(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

function mixRgb(left, right, amount) {
  const t = clampRatio(amount);
  return left.map((value, index) => Math.round(value + (right[index] - value) * t));
}

function paletteRgb(baseColor) {
  const palette = generateMonotonicPalette(String(baseColor || '#ff7a2f'));
  return palette.map((hex) => hexToRgb(hex));
}

// The chosen main colour stays the body colour. Each brush gets its own
// shadow temperature, highlight family and neutral ink range so the five
// silhouettes do not collapse into the same monochrome ribbon.
const BRUSH_PALETTE_RECIPES = {
  crescent_blade: [
    ['#040713', 0.72], ['#101d34', 0.68], ['#3a536e', 0.55], ['#a9bfd6', 0.48],
    ['#f1f6ff', 0.72], ['#ffffff', 0.9], ['#ffffff', 0.95],
  ],
  arc_lightning: [
    ['#030716', 0.9], ['#081a4a', 0.86], ['#1144a0', 0.82], ['#1a7ed9', 0.8],
    ['#56d7ff', 0.86], ['#cdf9ff', 0.94], ['#ffffff', 0.97],
  ],
  flame_ribbon: [
    ['#1d0606', 0.42], ['#5c130e', 0.36], ['#b72d13', 0.25], ['#ff6a1a', 0.18],
    ['#ff9d2e', 0.50], ['#ffe36e', 0.72], ['#fff9dc', 0.88],
  ],
  ink_brush: [
    ['#050507', 0.92], ['#0f0e13', 0.88], ['#211e27', 0.84], ['#3a333f', 0.82],
    ['#7c727c', 0.85], ['#cfbfb0', 0.82], ['#fff6e4', 0.9],
  ],
  shard_edge: [
    ['#03131f', 0.9], ['#0a3042', 0.86], ['#155c72', 0.8], ['#17819d', 0.78],
    ['#67e5f0', 0.9], ['#d1fbff', 0.94], ['#ffffff', 0.96],
  ],
};

function brushPalette(brushId, baseColor) {
  const base = paletteRgb(baseColor);
  const recipe = BRUSH_PALETTE_RECIPES[brushId];
  if (!recipe) return base;
  return base.map((rgb, index) => {
    const [accent, amount] = recipe[index] || [null, 0];
    return accent ? mixRgb(rgb, hexToRgb(accent), amount) : rgb;
  });
}

const BRUSH_PROFILES = {
  crescent_blade: {
    description: '弓形单刃：顺轨迹流线，凹刃切尾向两端收锋，冷银白刃口。',
    widthScale: 1.42,
    glowScale: 0.12,
    sampleScale: 1,
    // Broaden the concave cut toward the middle, leaving a tapered blade.
    carve(v, rel) {
      return v >= 0.12 + 0.3 * Math.sin(Math.PI * rel);
    },
  },
  arc_lightning: {
    description: '冷白主雷 + 不对称折线短叉与细刺；闪电缺口断续，深夜蓝暗边。',
    widthScale: 0.46,
    glowScale: 0.92,
    sampleScale: 0.92,
  },
  flame_ribbon: {
    description: '主焰下缘橙红热浪 + 根部粗、尖端细的曲卷火舌，金白焰心配半透明外焰。',
    widthScale: 1.26,
    glowScale: 0.28,
    sampleScale: 0.72,
  },
  ink_brush: {
    description: '墨团带断续飞白与淡墨灰阶，外缘拖出参差枯笔；近黑墨色、米白锋边。',
    widthScale: 1.55,
    glowScale: 0.2,
    sampleScale: 1,
  },
  shard_edge: {
    description: '沿轨迹由大到小的菱形/三角硬切晶阵，冰白高光边与顺向飞散碎晶。',
    widthScale: 1.7,
    glowScale: 0.16,
    sampleScale: 1,
  },
};

// custom-shape.js in the pinned upstream snapshot still calls the legacy
// three-argument sample(u, v, context) interface, while the bundled textures
// now accept one object. Provide a small adapter so the five preset strokes
// actually rasterize along the curve instead of only emitting their head glow.
function legacyBrushTexture(texture, profile = {}) {
  const sampleScale = Math.max(0.05, Number(profile.sampleScale) || 1);
  return {
    ...texture,
    sample(k, v, context = {}) {
      const rel = clampRatio(k);
      const originalV = clampRatio(v);
      if (profile.carve && !profile.carve(originalV, rel)) return 0;
      const sampleV = profile.remapV ? clampRatio(profile.remapV(originalV, rel)) : originalV;
      const value = texture.sample({
        s: Math.min(1, rel * sampleScale),
        v: sampleV,
        rel,
        life: context.life ?? 0.5,
        erode: 0,
        reveal: 1,
        seed: context.seed ?? 0,
      });
      return profile.afterSample ? profile.afterSample(value, originalV, rel) : value;
    },
  };
}

export const ANORMAL_BRUSHES = BRUSH_TEXTURES.map((texture) => ({
  id: texture.id,
  name: texture.name,
  description: BRUSH_PROFILES[texture.id]?.description || texture.description || '',
}));

function requirePreset(presetId) {
  const preset = ANORMAL_PRESET_BY_ID.get(String(presetId || ''));
  const card = ANORMAL_CARD_MODULES[preset?.id];
  if (!preset || !card || typeof card.draw !== 'function') {
    throw new Error(`未知或不可用的 Anormal VFX 预设：${String(presetId || '')}`);
  }
  return { preset, card };
}

/**
 * Render deterministic RGBA frames for one reference card. No DOM or Node APIs are used,
 * so the same function drives browser preview and server-side export baking.
 */
export function renderPresetFrames(presetId, baseColor = '#ff7a2f', frameCount = ANORMAL_FRAME_COUNT) {
  const { preset, card } = requirePreset(presetId);
  const count = Math.max(4, Math.min(48, Math.round(Number(frameCount) || ANORMAL_FRAME_COUNT)));
  const duration = Math.max(0.12, Number(card.durationSec) || Number(preset.durationSec) || 1.0);
  const rgb = paletteRgb(baseColor);
  const size = ANORMAL_FRAME_SIZE;
  const frames = [];
  for (let index = 0; index < count; index += 1) {
    const time = (0.02 + (index / Math.max(1, count - 1)) * 0.94) * duration;
    const surf = new IndexSurface(size, size);
    try {
      card.draw(surf, time);
    } catch (error) {
      throw new Error(`Anormal 预设 ${preset.id} 的第 ${index + 1} 帧渲染失败：${error instanceof Error ? error.message : String(error)}`);
    }
    const front = new Uint8ClampedArray(size * size * 4);
    const back = new Uint8ClampedArray(size * size * 4);
    composeSurface(surf, [rgb], front, back, 0.92);
    for (let offset = 0; offset < back.length; offset += 4) {
      if (front[offset + 3] > 0) {
        back[offset] = front[offset];
        back[offset + 1] = front[offset + 1];
        back[offset + 2] = front[offset + 2];
        back[offset + 3] = front[offset + 3];
      }
    }
    frames.push({ width: size, height: size, rgba: back });
  }
  return {
    presetId: preset.id,
    width: size,
    height: size,
    frameCount: count,
    durationSec: duration,
    anchor: preset.anchor,
    baseAngle: preset.baseAngle,
    frames,
  };
}

function makePolylineLocator(anchors) {
  const distances = [0];
  for (let index = 1; index < anchors.length; index += 1) {
    distances.push(distances[index - 1] + Math.hypot(
      anchors[index][0] - anchors[index - 1][0],
      anchors[index][1] - anchors[index - 1][1],
    ));
  }
  const total = distances[distances.length - 1];
  function at(fraction) {
    const first = anchors[0];
    if (total <= 1e-6) return { x: first[0], y: first[1], tx: 1, ty: 0, nx: 0, ny: -1 };
    const target = clampRatio(fraction) * total;
    let low = 0;
    let high = distances.length - 1;
    while (low < high - 1) {
      const middle = (low + high) >> 1;
      if (distances[middle] <= target) low = middle;
      else high = middle;
    }
    const a = anchors[low];
    const b = anchors[low + 1];
    const span = Math.max(1e-6, distances[low + 1] - distances[low]);
    const local = clampRatio((target - distances[low]) / span);
    const tx = (b[0] - a[0]) / span;
    const ty = (b[1] - a[1]) / span;
    return {
      x: a[0] + (b[0] - a[0]) * local,
      y: a[1] + (b[1] - a[1]) * local,
      tx,
      ty,
      nx: -ty,
      ny: tx,
    };
  }
  return { length: total, at };
}

function sliceBrushCurve(locator, from, to, count, offset) {
  const steps = Math.max(1, Math.round(count) - 1);
  const points = [];
  for (let index = 0; index <= steps; index += 1) {
    const u = index / steps;
    const point = locator.at(from + (to - from) * u);
    const displacement = typeof offset === 'function' ? offset(u, point) || {} : {};
    const normal = Number(displacement.normal) || 0;
    points.push([
      point.x + point.nx * normal + (Number(displacement.x) || 0),
      point.y + point.ny * normal + (Number(displacement.y) || 0),
    ]);
  }
  return points;
}

function roundAnchor([x, y]) {
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

function buildBrushCurves(brushId, anchors, locator, baseWidth, endFrame, peak, strength) {
  const curves = [];
  const powerLift = 0.72 + 0.28 * strength;
  const widthLift = 0.9 + 0.1 * strength;
  const add = (points, width, frameStart = 0, textureId = brushId, widthProfile = null) => {
    const curve = {
      mode: 'freehand',
      points: points.map(roundAnchor),
      frameStart,
      frameEnd: endFrame,
      peakFrame: peak,
      widthPeak: Math.max(2, Math.min(28, width * widthLift)),
      brushId: textureId,
    };
    if (widthProfile) curve.widthProfile = widthProfile;
    curves.push(curve);
  };
  const slice = (from, to, count, offset) => sliceBrushCurve(locator, from, to, count, offset);

  if (brushId === 'crescent_blade') {
    // A single bowed blade: full belly, concave trailing cut, pointed ends.
    add(slice(0, 1, 15, (u) => ({
      normal: baseWidth * 0.32 * powerLift * Math.sin(Math.PI * u),
    })), baseWidth * 1.42, 0, 'crescent_blade_stream');
  } else if (brushId === 'arc_lightning') {
    const spine = slice(0, 1, 19, (u) => ({
      normal: (Math.round(u * 18) % 2 === 0 ? 1 : -1)
        * baseWidth * 0.22 * (0.7 + (Math.round(u * 18) % 3) * 0.1) * Math.sin(Math.PI * u),
    }));
    add(spine, baseWidth * 0.5);
    add(spine, baseWidth * 0.24, 0, 'arc_lightning_core');
    const bolt = (from, to, segments, side, width, frameStart) => {
      const vertices = [];
      for (let index = 0; index <= segments; index += 1) {
        const u = index / segments;
        const point = locator.at(from + (to - from) * u);
        const drift = u * 0.42;
        const jag = index === 0 ? 0
          : (index % 2 === 1 ? 0.36 : -0.14) * (0.6 + 0.4 * u);
        const offset = side * baseWidth * (drift + jag) * powerLift;
        vertices.push([point.x + point.nx * offset, point.y + point.ny * offset]);
      }
      add(vertices, baseWidth * width, frameStart, 'arc_lightning_bolt', 'branch-tip');
    };
    // Short, asymmetric angular forks and a couple of hair-thin side spikes.
    bolt(0.16, 0.235, 2, 1, 0.32, 1);
    bolt(0.4, 0.45, 2, -1, 0.24, 0);
    bolt(0.57, 0.64, 3, 1, 0.28, 2);
    bolt(0.75, 0.785, 2, -1, 0.18, 3);
  } else if (brushId === 'flame_ribbon') {
    const body = slice(0, 1, 19, (u) => ({
      y: -baseWidth * 0.17 * powerLift * Math.sin(Math.PI * u)
        + baseWidth * 0.035 * Math.sin(Math.PI * 2 * u),
    }));
    add(body, baseWidth * 1.68, 0, 'flame_ribbon_outer');
    add(body, baseWidth * 1.3);
    add(slice(0.06, 0.96, 14, (u) => ({
      y: baseWidth * 0.38 * powerLift * Math.sin(Math.PI * u),
    })), baseWidth * 0.78, 0, 'flame_ribbon_outer');
    const tongues = [
      [0.12, 0.11, 0.65, 0.8, 1.15, 1],
      [0.33, 0.14, 1.1, 1.25, 1.45, 2],
      [0.61, 0.11, 0.78, 1.0, 1.12, 4],
    ];
    for (const [from, span, height, sweep, width, frameStart] of tongues) {
      const tongue = slice(from, Math.min(1, from + span), 9, (u, point) => {
        const rise = Math.pow(u, 0.95);
        const curl = Math.pow(u, 2.1);
        const along = -baseWidth * sweep * powerLift * curl;
        return {
          x: point.tx * along + baseWidth * 0.08 * Math.sin(Math.PI * u),
          y: point.ty * along - baseWidth * 0.5 * powerLift
            - baseWidth * height * powerLift * rise + baseWidth * 0.04 * Math.sin(Math.PI * u),
        };
      });
      add(tongue, baseWidth * width * 1.55, frameStart, 'flame_ribbon_outer', 'flame-tip');
      add(tongue, baseWidth * width, frameStart, brushId, 'flame-tip');
    }
  } else if (brushId === 'ink_brush') {
    add(anchors, baseWidth * 1.25, 0, 'ink_brush_dry');
    add(slice(0.1, 0.4, 7, (u) => ({
      normal: baseWidth * (0.62 + 0.38 * u + 0.06 * Math.sin(Math.PI * u)),
    })), baseWidth * 0.46, 1, 'ink_brush_dry');
    add(slice(0.44, 0.74, 7, (u) => ({
      normal: -baseWidth * (0.6 + 0.4 * u + 0.08 * Math.sin(Math.PI * u)),
    })), baseWidth * 0.4, 2, 'ink_brush_dry');
    add(slice(0.76, 0.98, 6, (u) => ({
      normal: baseWidth * (0.45 + 0.3 * u),
    })), baseWidth * 0.27, 5, 'ink_brush_dry');
  } else {
    const spans = [
      [0, 0.29, 1.55, 0, 'diamond'],
      [0.32, 0.52, 1.32, 1, 'kite'],
      [0.56, 0.71, 1.05, 3, 'diamond'],
      [0.76, 0.87, 0.82, 5, 'kite'],
    ];
    for (const [from, to, scale, frameStart, profile] of spans) {
      add(slice(from, to, 2), baseWidth * scale, frameStart, 'shard_edge_facet', profile);
    }
    add(slice(0.9, 0.95, 2, () => ({ normal: baseWidth * 0.55 })), baseWidth * 0.66, 7, 'shard_edge_facet', 'diamond');
    add(slice(0.965, 1, 2, () => ({ normal: -baseWidth * 0.65 })), baseWidth * 0.49, 8, 'shard_edge_facet', 'kite');
  }
  return curves;
}

function buildInkCarveSpec(anchors, widthPeak, seed) {
  const segments = [];
  let total = 0;
  for (let index = 1; index < anchors.length; index += 1) {
    const a = anchors[index - 1];
    const b = anchors[index];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dx, dy);
    if (length <= 1e-6) continue;
    segments.push({ ax: a[0], ay: a[1], dx, dy, length, start: total });
    total += length;
  }
  const grooves = [];
  for (let index = 0; index < 3; index += 1) {
    const cuts = [];
    let cursor = 0.045 + hash2(index, 14, seed) * 0.14;
    for (let cut = 0; cut < 5 && cursor < 0.93; cut += 1) {
      const length = 0.04 + Math.pow(hash2(index, 20 + cut, seed), 1.6) * 0.12;
      const end = Math.min(0.98, cursor + length);
      cuts.push({
        start: cursor,
        end,
        half: 0.02 + hash2(index, 30 + cut, seed) * 0.055,
      });
      cursor = end + 0.035 + hash2(index, 40 + cut, seed) * 0.16;
    }
    grooves.push({
      lane: 0.21 + index * 0.29 + (hash2(index, 11, seed) - 0.5) * 0.055,
      phase: hash2(index, 12, seed) * Math.PI * 2,
      sway: 0.016 + hash2(index, 13, seed) * 0.025,
      cuts,
    });
  }
  return { segments, total, widthPeak, seed, grooves };
}

function carveInkDryHoles(rgba, spec) {
  const size = ANORMAL_FRAME_SIZE;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const offset = (y * size + x) * 4;
      if (rgba[offset + 3] <= 0) continue;
      let best = Infinity;
      let bestS = 0;
      let bestSigned = 0;
      for (const segment of spec.segments) {
        const rx = x - segment.ax;
        const ry = y - segment.ay;
        const t = Math.max(0, Math.min(1, (rx * segment.dx + ry * segment.dy) / (segment.length ** 2)));
        const ox = x - (segment.ax + segment.dx * t);
        const oy = y - (segment.ay + segment.dy * t);
        const distance = ox * ox + oy * oy;
        if (distance < best) {
          best = distance;
          bestS = (segment.start + segment.length * t) / spec.total;
          bestSigned = (segment.dx * oy - segment.dy * ox) / segment.length;
        }
      }
      const s = clampRatio(bestS);
      const halfW = spec.widthPeak * 0.5
        * (Math.sin(Math.PI * s) * 0.85 + 0.15) * (0.35 + 0.65 * s);
      if (!(halfW > 0) || Math.abs(bestSigned) > halfW * 1.03) continue;
      const v = clampRatio(0.5 + 0.5 * bestSigned / halfW);
      const dry = clampRatio((s - 0.1) / 0.9);
      let erase = false;
      for (const groove of spec.grooves) {
        const center = groove.lane
          + groove.sway * Math.sin(s * 11 + groove.phase)
          + 0.007 * Math.sin(s * 31 + groove.phase * 1.7);
        for (const cut of groove.cuts) {
          if (s <= cut.start || s >= cut.end) continue;
          const u = (s - cut.start) / (cut.end - cut.start);
          const taper = Math.pow(Math.sin(Math.PI * u), 0.55);
          const half = cut.half * taper * (0.72 + 0.28 * dry);
          if (Math.abs(v - center) < half) erase = true;
        }
        if (erase) break;
      }
      if (v < 0.03 + dry * 0.065 * (0.5 + 0.5 * Math.sin(s * 17 + spec.seed * 0.07))) erase = true;
      if (erase) {
        rgba[offset] = 0;
        rgba[offset + 1] = 0;
        rgba[offset + 2] = 0;
        rgba[offset + 3] = 0;
      }
    }
  }
}

function despeckleOpaquePixels(rgba, passes = 2) {
  const size = ANORMAL_FRAME_SIZE;
  for (let pass = 0; pass < passes; pass += 1) {
    const solid = new Uint8Array(size * size);
    for (let index = 0; index < solid.length; index += 1) {
      solid[index] = rgba[index * 4 + 3] > 0 ? 1 : 0;
    }
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const index = y * size + x;
        if (!solid[index]) continue;
        let neighbors = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < size && ny < size) neighbors += solid[ny * size + nx];
          }
        }
        if (neighbors < 2) {
          rgba[index * 4] = 0;
          rgba[index * 4 + 1] = 0;
          rgba[index * 4 + 2] = 0;
          rgba[index * 4 + 3] = 0;
        }
      }
    }
  }
}

export function renderBrushFrames({
  points,
  brushId = 'crescent_blade',
  color = '#ff7a2f',
  widthPeak = 11,
  width = 512,
  height = 288,
  glow = 0.9,
  strength = 1,
  seed = 501,
  totalFrames = ANORMAL_BRUSH_TOTAL_FRAMES,
  peakFrame = ANORMAL_BRUSH_PEAK_FRAME,
} = {}) {
  const texture = BRUSH_TEXTURE_BY_ID.get(String(brushId || 'crescent_blade')) || BRUSH_TEXTURES[0];
  const profile = BRUSH_PROFILES[texture.id] || BRUSH_PROFILES.crescent_blade;
  const rasterTexture = legacyBrushTexture(texture, profile);
  const stageWidth = Math.max(1, Number(width) || 512);
  const stageHeight = Math.max(1, Number(height) || 288);
  const side = Math.max(stageWidth, stageHeight);
  const bandWidth = 128 * stageWidth / side;
  const bandHeight = 128 * stageHeight / side;
  const offsetX = (128 - bandWidth) / 2;
  const offsetY = (128 - bandHeight) / 2;
  const anchors = (Array.isArray(points) ? points : [])
    .filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))
    .map((point) => {
      const x = Math.max(0, Math.min(1, point.x));
      const y = Math.max(0, Math.min(1, point.y));
      return [
        Math.round(Math.max(1, Math.min(127, offsetX + x * bandWidth)) * 10) / 10,
        Math.round(Math.max(1, Math.min(127, offsetY + y * bandHeight)) * 10) / 10,
      ];
    });
  let pathLength = 0;
  for (let index = 1; index < anchors.length; index += 1) {
    pathLength += Math.hypot(anchors[index][0] - anchors[index - 1][0], anchors[index][1] - anchors[index - 1][1]);
  }
  const valid = anchors.length >= 2 && pathLength >= 1.5;
  const endFrame = Math.max(4, Math.round(Number(totalFrames) || 24) - 1);
  const peak = Math.max(1, Math.min(endFrame, Math.round(Number(peakFrame) || Math.floor(endFrame * 0.52))));
  const size = ANORMAL_FRAME_SIZE;
  const rgb = brushPalette(texture.id, color);
  const baseWidth = Math.max(2, Math.min(28, Number(widthPeak) || 11));
  const power = Math.max(0.2, Math.min(2, Number(strength) || 1));
  const frameCount = peak + 1;
  const frames = [];
  const curves = valid
    ? buildBrushCurves(texture.id, anchors, makePolylineLocator(anchors), baseWidth, endFrame, peak, power)
    : [];
  const inkCarveSpec = texture.id === 'ink_brush' && valid
    ? buildInkCarveSpec(anchors, baseWidth * 1.25 * (0.9 + 0.1 * power), Number(seed) || 501)
    : null;
  const layer = {
    id: 'trajectory_stroke',
    kind: 'custom_shape',
    hidden: false,
    seed: Number(seed) || 501,
    curves,
    traits: [],
  };
  const haloCurves = curves.filter((curve) => curve.brushId === 'flame_ribbon_outer');
  const solidCurves = haloCurves.length
    ? curves.filter((curve) => curve.brushId !== 'flame_ribbon_outer')
    : curves;
  const auxiliaryTextures = {
    crescent_blade: { crescent_blade_stream: CRESCENT_STREAM_TEXTURE },
    arc_lightning: {
      arc_lightning_core: ARC_CORE_TEXTURE,
      arc_lightning_bolt: ARC_BOLT_TEXTURE,
    },
    flame_ribbon: { flame_ribbon_outer: FLAME_OUTER_TEXTURE },
    ink_brush: { ink_brush_dry: INK_DRY_TEXTURE },
    shard_edge: { shard_edge_facet: SHARD_FACET_TEXTURE },
  }[texture.id] || {};
  const registry = {
    get(type, id) {
      if (type !== 'texture') return null;
      if (id === texture.id) return rasterTexture;
      return auxiliaryTextures[id] || null;
    },
  };
  const renderSurface = (curveList, frame) => {
    const surf = new IndexSurface(size, size);
    try {
      renderCustomShapeFrame(surf, { ...layer, curves: curveList }, registry, frame);
    } catch (error) {
      throw new Error(`Anormal 轨迹笔触 ${texture.id} 的第 ${frame + 1} 帧渲染失败：${error instanceof Error ? error.message : String(error)}`);
    }
    return surf;
  };
  for (let frame = 0; frame < frameCount; frame += 1) {
    const rgba = new Uint8ClampedArray(size * size * 4);
    if (valid) {
      const surf = renderSurface(solidCurves, frame);
      const front = new Uint8ClampedArray(size * size * 4);
      const back = new Uint8ClampedArray(size * size * 4);
      composeSurface(surf, [rgb], front, back,
        Math.max(0.05, Math.min(1.4, (Number(glow) || 0.9) * (Number(profile.glowScale) || 1))));
      rgba.set(back);
      for (let offset = 0; offset < rgba.length; offset += 4) {
        if (front[offset + 3] > 0) {
          rgba[offset] = front[offset];
          rgba[offset + 1] = front[offset + 1];
          rgba[offset + 2] = front[offset + 2];
          rgba[offset + 3] = front[offset + 3];
        }
      }
      if (haloCurves.length > 0) {
        const haloSurface = renderSurface(haloCurves, frame);
        const haloFront = new Uint8ClampedArray(size * size * 4);
        const haloBack = new Uint8ClampedArray(size * size * 4);
        composeSurface(haloSurface, [rgb], haloFront, haloBack, 0);
        const halo = new Uint8ClampedArray(size * size * 4);
        for (let offset = 0; offset < halo.length; offset += 4) {
          const source = haloFront[offset + 3] > 0 ? haloFront : haloBack;
          if (source[offset + 3] <= 0) continue;
          const level = haloSurface.level[offset / 4];
          halo[offset] = source[offset];
          halo[offset + 1] = source[offset + 1];
          halo[offset + 2] = source[offset + 2];
          halo[offset + 3] = Math.round(source[offset + 3] * (level >= 2 ? 0.5 : 0.28));
        }
        const composed = new Uint8ClampedArray(rgba.length);
        for (let offset = 0; offset < composed.length; offset += 4) {
          const bodyAlpha = rgba[offset + 3] / 255;
          const haloAlpha = halo[offset + 3] / 255;
          if (bodyAlpha <= 0) {
            composed[offset] = halo[offset];
            composed[offset + 1] = halo[offset + 1];
            composed[offset + 2] = halo[offset + 2];
            composed[offset + 3] = halo[offset + 3];
          } else if (haloAlpha <= 0 || bodyAlpha >= 0.999) {
            composed[offset] = rgba[offset];
            composed[offset + 1] = rgba[offset + 1];
            composed[offset + 2] = rgba[offset + 2];
            composed[offset + 3] = rgba[offset + 3];
          } else {
            const alpha = bodyAlpha + haloAlpha * (1 - bodyAlpha);
            composed[offset] = Math.round((rgba[offset] * bodyAlpha + halo[offset] * haloAlpha * (1 - bodyAlpha)) / alpha);
            composed[offset + 1] = Math.round((rgba[offset + 1] * bodyAlpha + halo[offset + 1] * haloAlpha * (1 - bodyAlpha)) / alpha);
            composed[offset + 2] = Math.round((rgba[offset + 2] * bodyAlpha + halo[offset + 2] * haloAlpha * (1 - bodyAlpha)) / alpha);
            composed[offset + 3] = Math.round(alpha * 255);
          }
        }
        rgba.set(composed);
      }
      if (inkCarveSpec) carveInkDryHoles(rgba, inkCarveSpec);
      if (texture.id === 'crescent_blade') {
        // The compositor's 4x4 Bayer glow leaves sparse checkerboard flecks.
        // A forged blade has a clean opaque silhouette, so drop those faint pixels.
        for (let offset = 0; offset < rgba.length; offset += 4) {
          if (rgba[offset + 3] < 200) {
            rgba[offset] = 0;
            rgba[offset + 1] = 0;
            rgba[offset + 2] = 0;
            rgba[offset + 3] = 0;
          }
        }
        despeckleOpaquePixels(rgba);
      }
    }
    frames.push({ width: size, height: size, rgba });
  }
  return {
    brushId: texture.id,
    width: size,
    height: size,
    frameCount,
    totalFrames: endFrame + 1,
    peakFrame: peak,
    valid,
    pathLength,
    anchors,
    stageWidth,
    stageHeight,
    side,
    profile: {
      id: texture.id,
      parts: curves.length,
      widthScale: profile.widthScale,
      glowScale: profile.glowScale,
      strength: power,
    },
    frames,
  };
}

/** Pack rendered frames into a tightly packed grid sprite sheet (no resampling). */
export function packPresetSheet(rendered, columns = ANORMAL_SHEET_COLUMNS) {
  const frames = Array.isArray(rendered?.frames) ? rendered.frames : [];
  if (!frames.length) throw new Error('没有可打包的 Anormal VFX 帧。');
  const frameWidth = Number(frames[0].width) || ANORMAL_FRAME_SIZE;
  const frameHeight = Number(frames[0].height) || ANORMAL_FRAME_SIZE;
  const cols = Math.max(1, Math.min(frames.length, Math.round(Number(columns) || ANORMAL_SHEET_COLUMNS)));
  const rows = Math.ceil(frames.length / cols);
  const width = cols * frameWidth;
  const height = rows * frameHeight;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < frames.length; index += 1) {
    const frame = frames[index];
    const cellX = (index % cols) * frameWidth;
    const cellY = Math.floor(index / cols) * frameHeight;
    for (let y = 0; y < frameHeight; y += 1) {
      const srcStart = y * frameWidth * 4;
      const dstStart = ((cellY + y) * width + cellX) * 4;
      rgba.set(frame.rgba.subarray(srcStart, srcStart + frameWidth * 4), dstStart);
    }
  }
  return {
    width,
    height,
    cols,
    rows,
    frameWidth,
    frameHeight,
    frameCount: frames.length,
    rgba,
  };
}
