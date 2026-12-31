import { StudioError } from './errors.js';
import { buildGodotScript, buildUnityScript } from './effect-templates.js';
import {
  normalizeEffectEngine, getAnormalPreset, getAnormalBrush, anormalPixelScale,
  anormalBrushWidthPeak, anormalBrushGlow,
  ANORMAL_FRAME_SIZE, ANORMAL_FRAME_COUNT, ANORMAL_SHEET_COLUMNS,
  ANORMAL_BRUSH_TOTAL_FRAMES, ANORMAL_BRUSH_PEAK_FRAME, ANORMAL_BRUSH_SHEET_COLUMNS,
} from './anormal.js';

export const EFFECT_STYLES = Object.freeze({
  flame: { label: '像素火焰', defaultColor: '#ff7a2f', tailSeconds: 0.26, widthScale: 1.0, glow: 0.42 },
  slash: { label: '像素刀光', defaultColor: '#55d7ff', tailSeconds: 0.2, widthScale: 1.35, glow: 0.34 },
  lightning: { label: '像素雷电', defaultColor: '#ffe066', tailSeconds: 0.16, widthScale: 0.78, glow: 0.48 },
  impact: { label: '像素冲击', defaultColor: '#f56c9a', tailSeconds: 0.12, widthScale: 1.1, glow: 0.36 },
  wind: { label: '像素气流', defaultColor: '#7ee6c4', tailSeconds: 0.34, widthScale: 0.9, glow: 0.28 },
  energy: { label: '能量粒子', defaultColor: '#9a7bff', tailSeconds: 0.3, widthScale: 1.0, glow: 0.5 },
});
export const EFFECT_STYLE_KEYS = Object.keys(EFFECT_STYLES);
export const EFFECT_ID_RE = /^fx_[a-f0-9]{8}$/;
export const EFFECT_EXPORT_ID_RE = /^fxe_[a-z0-9_]+$/;

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

function finiteOr(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function newEffectId(randomBytes) {
  return `fx_${randomBytes(4).toString('hex')}`;
}

export function normalizeEffectSelection(raw) {
  if (!raw || typeof raw !== 'object') throw new StudioError('invalid-selection', '请先在动作首帧框选要跟踪的元素。', 400);
  const x = finiteOr(raw.x, NaN);
  const y = finiteOr(raw.y, NaN);
  const w = finiteOr(raw.w, NaN);
  const h = finiteOr(raw.h, NaN);
  if (![x, y, w, h].every(Number.isFinite)) {
    throw new StudioError('invalid-selection', '框选区域无效，请重新框选。', 400);
  }
  const x0 = clamp(Math.min(x, x + w), 0, 1);
  const y0 = clamp(Math.min(y, y + h), 0, 1);
  const x1 = clamp(Math.max(x, x + w), 0, 1);
  const y1 = clamp(Math.max(y, y + h), 0, 1);
  if (x1 - x0 < 0.006 || y1 - y0 < 0.006) throw new StudioError('invalid-selection', '框选区域太小，请框选更大的元素范围。', 400);
  if (x1 - x0 > 0.85 && y1 - y0 > 0.85) throw new StudioError('invalid-selection', '框选范围接近整帧，请只框选拳头、腿或武器等需要跟踪的元素。', 400);
  const round = (value) => Math.round(value * 100000) / 100000;
  return { x: round(x0), y: round(y0), w: round(x1 - x0), h: round(y1 - y0) };
}

export function normalizeEffectOptions(raw = {}, fallbackStyle = 'flame', defaultLifetime = 1) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const style = EFFECT_STYLE_KEYS.includes(source.style) ? source.style : (EFFECT_STYLE_KEYS.includes(fallbackStyle) ? fallbackStyle : 'flame');
  const meta = EFFECT_STYLES[style];
  const color = /^#[0-9a-fA-F]{6}$/.test(String(source.color || '')) ? String(source.color).toLowerCase() : meta.defaultColor;
  const element = String(source.element ?? '').trim().slice(0, 32) || '拳头';
  const lifetime = Math.round(clamp(finiteOr(source.lifetime, finiteOr(defaultLifetime, 1)), 0.05, 30) * 100) / 100;
  const delay = Math.round(clamp(finiteOr(source.delay, 0), 0, 10) * 100) / 100;
  const fadeIn = Math.round(clamp(finiteOr(source.fadeIn, Math.min(0.15, lifetime * 0.25)), 0, lifetime) * 100) / 100;
  const fadeOut = Math.round(clamp(finiteOr(source.fadeOut, Math.min(0.25, lifetime * 0.35)), 0, lifetime) * 100) / 100;
  return {
    element,
    style,
    color,
    width: Math.round(clamp(finiteOr(source.width, 1), 0.4, 3) * 100) / 100,
    intensity: Math.round(clamp(finiteOr(source.intensity, 1), 0.2, 2) * 100) / 100,
    pixelSize: Math.round(clamp(finiteOr(source.pixelSize, 4), 1, 16)),
    lifetime,
    delay,
    fadeIn,
    fadeOut,
    loop: source.loop === true,
  };
}

export function normalizeDirection(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new StudioError('invalid-direction', '特效方向必须是角度数字，或留空以自动跟随轨迹。', 400);
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new StudioError('invalid-direction', '特效方向必须是有效角度数字，或留空以自动跟随轨迹。', 400);
  }
  const turn = Math.PI * 2;
  let angle = number % turn;
  if (angle < 0) angle += turn;
  const rounded = Math.round(angle * 1000000) / 1000000;
  return rounded === 0 ? 0 : rounded;
}

export function normalizeTrackerResult(raw, fallback) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.points) || raw.points.length < 2) {
    throw new StudioError('tracking-failed', '跟踪结果无效，未获得足够的轨迹点。', 500);
  }
  if (raw.points.length > 360) throw new StudioError('tracking-failed', '跟踪结果帧数异常。', 500);
  const points = raw.points.map((point, index) => {
    const x = finiteOr(point?.x, NaN);
    const y = finiteOr(point?.y, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new StudioError('tracking-failed', '跟踪结果包含无效坐标。', 500);
    return {
      frame: Math.round(finiteOr(point?.frame, (fallback.start ?? 0) + index)),
      t: Math.round(Math.max(0, finiteOr(point?.t, index / Math.max(0.001, fallback.fps))) * 100000) / 100000,
      x: Math.round(clamp(x, 0, 1) * 100000) / 100000,
      y: Math.round(clamp(y, 0, 1) * 100000) / 100000,
      confidence: Math.round(clamp(finiteOr(point?.confidence, 0), 0, 1) * 1000) / 1000,
    };
  });
  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  return {
    selection: normalizeEffectSelection(raw.selection || fallback.selection),
    source: {
      width: Math.max(1, Math.round(finiteOr(raw.source?.width, fallback.width))),
      height: Math.max(1, Math.round(finiteOr(raw.source?.height, fallback.height))),
      fps: Math.max(0.01, Math.round(finiteOr(raw.source?.fps, fallback.fps) * 1000) / 1000),
      frameCount: points.length,
    },
    points,
    stats: {
      averageConfidence: Math.round(clamp(finiteOr(stats.averageConfidence, 0), 0, 1) * 1000) / 1000,
      minConfidence: Math.round(clamp(finiteOr(stats.minConfidence, 0), 0, 1) * 1000) / 1000,
      pathLengthPx: Math.round(Math.max(0, finiteOr(stats.pathLengthPx, 0)) * 100) / 100,
      displacementPx: Math.round(Math.max(0, finiteOr(stats.displacementPx, 0)) * 100) / 100,
      duration: Math.round(Math.max(0, finiteOr(stats.duration, 0)) * 100000) / 100000,
    },
    warnings: Array.isArray(raw.warnings) ? raw.warnings.map((item) => String(item).slice(0, 240)).filter(Boolean).slice(0, 4) : [],
  };
}

export function computeEffectStats(points, source = {}) {
  const width = Math.max(1, Number(source.width) || 1);
  const height = Math.max(1, Number(source.height) || 1);
  let pathLength = 0;
  for (let index = 1; index < points.length; index += 1) {
    pathLength += Math.hypot((points[index].x - points[index - 1].x) * width, (points[index].y - points[index - 1].y) * height);
  }
  const first = points[0] || { x: 0, y: 0 };
  const last = points[points.length - 1] || first;
  const confidences = points.map((point) => clamp(finiteOr(point.confidence, 0), 0, 1));
  const minConfidence = confidences.length ? Math.min(...confidences) : 0;
  return {
    averageConfidence: Math.round((confidences.reduce((sum, value) => sum + value, 0) / Math.max(1, confidences.length)) * 1000) / 1000,
    minConfidence: Math.round(minConfidence * 1000) / 1000,
    pathLengthPx: Math.round(pathLength * 100) / 100,
    displacementPx: Math.round(Math.hypot((last.x - first.x) * width, (last.y - first.y) * height) * 100) / 100,
    duration: Math.round(Math.max(0, finiteOr(last.t, 0) - finiteOr(first.t, 0)) * 100000) / 100000,
  };
}

export function updateEffectPoints(rawPoints, existingPoints, source) {
  if (!Array.isArray(rawPoints) || rawPoints.length !== existingPoints.length) {
    throw new StudioError('invalid-trajectory', '修正后的轨迹点数量必须与原轨迹一致。', 400);
  }
  const byFrame = new Map();
  for (const point of rawPoints) {
    const frame = Number(point?.frame);
    if (!Number.isInteger(frame) || byFrame.has(frame)) {
      throw new StudioError('invalid-trajectory', '修正后的轨迹帧号无效或重复。', 400);
    }
    byFrame.set(frame, point);
  }
  let manualChanged = 0;
  const points = existingPoints.map((old) => {
    const input = byFrame.get(Number(old.frame));
    if (!input) throw new StudioError('invalid-trajectory', '修正后的轨迹缺少某些帧，请重新跟踪后再编辑。', 400);
    const x = finiteOr(input?.x, NaN);
    const y = finiteOr(input?.y, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) {
      throw new StudioError('invalid-trajectory', '轨迹坐标必须在 0 到 1 之间。', 400);
    }
    const nx = Math.round(x * 100000) / 100000;
    const ny = Math.round(y * 100000) / 100000;
    const changed = Math.abs(nx - old.x) > 0.00001 || Math.abs(ny - old.y) > 0.00001;
    if (changed) manualChanged += 1;
    return {
      frame: old.frame,
      t: old.t,
      x: nx,
      y: ny,
      confidence: changed ? 1 : Math.round(clamp(finiteOr(input?.confidence, old.confidence), 0, 1) * 1000) / 1000,
    };
  });
  return { points, stats: computeEffectStats(points, source), manualChanged };
}

export function normalizeManualPoints(rawPoints, start, end, source, fps) {
  const count = end - start + 1;
  if (!Array.isArray(rawPoints) || rawPoints.length !== count) {
    throw new StudioError('invalid-trajectory', `手动轨迹需要为动作的每一帧提供位置（共 ${count} 帧）。`, 400);
  }
  const byFrame = new Map();
  for (const point of rawPoints) {
    const frame = Number(point?.frame);
    if (!Number.isInteger(frame) || byFrame.has(frame)) {
      throw new StudioError('invalid-trajectory', '手动轨迹帧号无效或重复。', 400);
    }
    byFrame.set(frame, point);
  }
  const points = [];
  for (let index = 0; index < count; index += 1) {
    const frame = start + index;
    const input = byFrame.get(frame);
    if (!input) throw new StudioError('invalid-trajectory', `手动轨迹缺少第 ${frame + 1} 帧的位置。`, 400);
    const x = finiteOr(input.x, NaN);
    const y = finiteOr(input.y, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) {
      throw new StudioError('invalid-trajectory', '轨迹坐标必须在 0 到 1 之间。', 400);
    }
    points.push({
      frame,
      t: Math.round((index / Math.max(0.001, finiteOr(fps, 1))) * 100000) / 100000,
      x: Math.round(x * 100000) / 100000,
      y: Math.round(y * 100000) / 100000,
      confidence: 1,
    });
  }
  return {
    selection: { x: 0, y: 0, w: 1, h: 1 },
    points,
    stats: computeEffectStats(points, source),
  };
}

export function buildEffectManifest(project, state, effect, options, createdAt) {
  const style = EFFECT_STYLES[options.style] || EFFECT_STYLES.flame;
  const direction = normalizeDirection(effect.direction);
  const engineSettings = normalizeEffectEngine({}, effect);
  const preset = engineSettings.engine === 'anormal' ? getAnormalPreset(engineSettings.presetId) : null;
  const brush = engineSettings.engine === 'trajectory' ? getAnormalBrush(engineSettings.brushId) : null;
  const stateFrameCount = state.end - state.start + 1;
  const firstFrame = Math.round(clamp(finiteOr(effect.firstFrame, 0), 0, Math.max(0, stateFrameCount - 1)));
  const lastFrame = Math.round(clamp(finiteOr(effect.lastFrame, stateFrameCount - 1), firstFrame, Math.max(firstFrame, stateFrameCount - 1)));
  return {
    schemaVersion: 1,
    generator: 'dsh-video-sprite-studio',
    createdAt,
    direction,
    directionSource: direction === null ? 'trajectory' : 'manual',
    engine: engineSettings.engine,
    presetId: engineSettings.presetId,
    brushId: engineSettings.brushId,
    anormal: preset ? {
      id: preset.id,
      name: preset.name,
      anchor: preset.anchor,
      baseAngle: preset.baseAngle,
      durationSec: preset.durationSec,
      defaultColor: preset.defaultColor,
      frameSize: ANORMAL_FRAME_SIZE,
      frameCount: ANORMAL_FRAME_COUNT,
      sheetColumns: ANORMAL_SHEET_COLUMNS,
      scale: anormalPixelScale(options.pixelSize),
    } : null,
    brush: brush ? {
      id: brush.id,
      name: brush.name,
      description: brush.description,
      widthPeak: anormalBrushWidthPeak(options.width),
      glow: anormalBrushGlow(options.intensity),
      frameSize: ANORMAL_FRAME_SIZE,
      totalFrames: ANORMAL_BRUSH_TOTAL_FRAMES,
      peakFrame: ANORMAL_BRUSH_PEAK_FRAME,
      frameCount: ANORMAL_BRUSH_PEAK_FRAME + 1,
      sheetColumns: ANORMAL_BRUSH_SHEET_COLUMNS,
    } : null,
    project: { id: project.id, name: project.name },
    state: { id: state.id, name: state.name, preset: state.preset, start: state.start, end: state.end, fps: state.fps, frameCount: state.end - state.start + 1 },
    range: {
      firstFrame,
      lastFrame,
      firstGlobalFrame: state.start + firstFrame,
      lastGlobalFrame: state.start + lastFrame,
      frameCount: lastFrame - firstFrame + 1,
    },
    element: options.element,
    style: options.style,
    styleLabel: style.label,
    color: options.color,
    width: options.width,
    intensity: options.intensity,
    pixelSize: options.pixelSize,
    lifetime: options.lifetime,
    delay: options.delay,
    fadeIn: options.fadeIn,
    fadeOut: options.fadeOut,
    loop: options.loop,
    lifecycle: {
      delay: options.delay,
      lifetime: options.lifetime,
      fadeIn: options.fadeIn,
      fadeOut: options.fadeOut,
      loop: options.loop,
    },
    tailSeconds: style.tailSeconds,
    coordinateSystem: { space: 'normalized', origin: 'top-left', xAxis: 'right', yAxis: 'down', range: [0, 1] },
    source: effect.source,
    timing: { fps: effect.source.fps, frameCount: effect.points.length, duration: effect.stats.duration },
    selection: effect.selection,
    points: effect.points,
    stats: effect.stats,
    warnings: effect.warnings || [],
    targets: ['godot', 'unity', 'json'],
  };
}

function bundleReadme(manifest) {
  return `# 分层像素动作特效脚本包

- 项目：${manifest.project.name}
- 状态：${manifest.state.name}（第 ${manifest.state.start + 1}–${manifest.state.end + 1} 帧，${manifest.state.fps} fps）
- 元素：${manifest.element}
- 特效风格：${manifest.styleLabel}（${manifest.style}）
- 主色：${manifest.color}
- 轨迹：手动逐帧编排，动作第 ${manifest.range.firstFrame + 1}–${manifest.range.lastFrame + 1} 帧（共 ${manifest.range.frameCount} 帧），${manifest.points.length} 个位置点
- 生命周期：延迟 ${manifest.delay}s，存留 ${manifest.lifetime}s，淡入 ${manifest.fadeIn}s，淡出 ${manifest.fadeOut}s，循环 ${manifest.loop ? '开启' : '关闭'}
- 像素块大小：${manifest.pixelSize} px，拖尾宽度 ${manifest.width}×，强度 ${manifest.intensity}×
- 方向：${manifest.direction === null ? '自动（跟随轨迹；火焰默认向上）' : `手动 ${Math.round(manifest.direction * 180 / Math.PI * 10) / 10}°（0° 向右，顺时针为正）`}

## 包内文件

- \`trajectory.json\`：完整手动轨迹、时序、生命周期、像素风格参数与来源信息。
- \`godot/TrackedEffect.gd\`：Godot 4 分层像素绘制脚本，使用 Node2D 的实时绘制。
- \`unity/TrackedEffect.cs\`：Unity 运行时像素纹理脚本，在子物体上创建点采样的 SpriteRenderer，不需要 LineRenderer。

## 六种造型

- flame（像素火焰）：白热焰心、不规则火焰团、卷曲火舌、冷却烟团与上升火星。
- slash（月牙刀光）：弯月主刃、内侧回声、亮边、虚线残迹、尖端星芒与飞散火星。
- lightning（分叉雷链）：白热电核、抖动主干、递归枝杈、电弧与四向星芒。
- impact（星爆冲击）：菱形白热核心、非对称十字光束、扩散冲击环、碎屑与火花。
- wind（旋风气流）：椭圆形旋涡盘、多条旋转弧带、中心风眼与沿轨迹摆动的风须。
- energy（星核能量）：白热能量核、交叉轨道环、星芒、环绕晶体与带电拖尾。

## 坐标约定

轨迹点是 0–1 的归一化坐标，原点在帧左上角，X 向右，Y 向下。

- Godot：把脚本挂到 Node2D 上，将节点放在角色帧左上角对应的位置，并让 \`reference_size\` 等于单帧显示像素尺寸。脚本直接按 Y 向下绘制。
- Unity：把脚本挂到位于角色帧中心的 GameObject 上，\`reference_size\` 使用单帧像素尺寸。脚本自动创建子物体 PixelFxBuffer，用 \`pixel_size\` 计算低分辨率网格并以点采样显示；不需要手动配置 LineRenderer。若宿主物体本身有 Renderer，会沿用其 sorting layer 并排在上一层。

## 生命周期与调整

时间线：延迟（DELAY）→存留（LIFETIME）→结束；尾帧只限定轨迹采样范围，不会截断或重置生命周期与淡出。存留期间前 FADE_IN 秒从目标点缩放成形并渐亮，最后 FADE_OUT 秒向外扩散并逐像素溶解消散。两者为 0 时才跳过对应阶段；LOOPS 为 true 时循环整个周期。轨迹点按动作帧率 FRAME_TIME 采样，存留时间比动作更长时停在最后一帧位置。

Godot 与 Unity 脚本都暴露 \`speed\`、\`effect_color\`（Unity 为 effectColor）、\`trail_width\`（trailWidth）、\`intensity\`、\`pixel_size\`（pixelSize）等参数；风格在导出时写入固定 STYLE。导出脚本较多层绘制，但为适配引擎保留了比在线预览略少的粒子数量。

方向约定：\`trajectory.json\` 中的 \`direction\` 以弧度保存，\`null\` 表示自动，否则为整条特效共用的手动方向；\`directionSource\` 为 \`manual\` 或 \`trajectory\`。Godot 脚本可在检查器中编辑 \`follow_trajectory\` 与 \`direction_degrees\`，Unity 脚本对应 \`followTrajectory\` 与 \`directionDegrees\`。关闭跟随轨迹后，造型朝向改用指定角度：火焰的火舌沿该方向喷出，雷电的头部电弧围绕该方向呈扇形分布；启用跟随时继续按轨迹推算，火焰自动模式仍向上。

## 参考与许可

造型与分层思路参考了以下 MIT 开源项目，并按其许可在脚本头部保留署名：

- pixelfx（Patch 与贡献者，MIT）：月牙主刃/回声/尖端闪光的刀光结构、抖动主干与递归枝杈的雷电结构、白热核心加十字光束与冲击环的命中结构、火焰舌与烟团、分形闪电着色等。
- Jeff FX（Jeff Studio，MIT）：特效由多个可独立开关的层构成的思路、风刃球体的旋转弧带与风眼结构、分叉雷链与星爆粒子的运动方式。
- 这两个项目还参考了 Sprite Fusion 的开放像素特效配方（Hugo Duprez，MIT）。
- 本插件为这些思路独立编写的 Canvas / Godot / Unity 实现；完整第三方许可见插件目录的 THIRD_PARTY_NOTICES.md。

## 验证说明

脚本由模板生成并经过结构测试；当前环境未启动 Godot 或 Unity 编辑器，未在引擎内实际编译运行。Godot 版本直接绘制矩形像素块；Unity 版本每帧把彩色像素写入小型 Texture2D 并用内置 SpriteRenderer 显示。两者与在线预览共享同一套造型词汇，但未保证逐像素完全一致。
`;
}
export function buildEffectFiles(manifest) {
  if (manifest.engine && manifest.engine !== 'native') {
    throw new StudioError('anormal-export', 'Anormal VFX 特效需要烘焙帧导出，请使用专门的导出流程。', 500);
  }
  return {
    'trajectory.json': `${JSON.stringify(manifest, null, 2)}\n`,
    'README.md': bundleReadme(manifest),
    'godot/TrackedEffect.gd': buildGodotScript(manifest),
    'unity/TrackedEffect.cs': buildUnityScript(manifest),
  };
}

export function effectZipName(projectName, stateName, element) {
  const clean = (value, fallback) => String(value || '').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/gu, '_').trim().replace(/\s+/gu, '-').replace(/\.+$/u, '').slice(0, 40) || fallback;
  return `${clean(projectName, 'project')}_${clean(stateName, 'action')}_${clean(element, 'fx')}_effect.zip`;
}
