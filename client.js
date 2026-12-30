/**
 * Video Sprite Studio — browser half.
 *
 * A classic module-loader script (no import/export): registers a sidebar entry
 * and the matching main panel, then renders the local video-to-sprite
 * workbench with React.createElement.
 */
window.__ModuleLoader__.load({
  id: 'dsh-video-sprite-studio',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useCallback } = React;

    const PACKAGE = 'dsh-video-sprite-studio';
    const PANEL_ID = 'videoSpriteStudio';
    const NS = 'video-sprite-studio';
    const API_BASE = '/video-sprite-studio/api';
    const DEFAULT_CONFIG = {
      fps: 8, maxFrames: 120, maxEdge: 512, startSec: 0, endSec: null,
      matteMode: 'auto', bgColor: '#00b140', tolerance: 0.2, feather: 1.2,
      despill: true, cleanup: true, sensitivity: 0.5,
    };
    const DEFAULT_EXPORT = { keyOnly: true, trimMode: 'state', padding: 2, columns: 0 };
    const PRESET_ORDER = ['idle', 'move', 'attack', 'hurt', 'skill', 'custom'];
    const PRESET_META = {
      idle: { label: '待机', color: '#5b8ff9' },
      move: { label: '移动', color: '#22a88f' },
      attack: { label: '攻击', color: '#ef7a4d' },
      hurt: { label: '受击', color: '#d65a8c' },
      skill: { label: '技能', color: '#8c6be8' },
      custom: { label: '动作', color: '#7b8794' },
    };
    const MATTE_MODES = [
      ['auto', '智能抠像'],
      ['chroma', '纯色 / 绿幕'],
      ['static', '静态背景'],
      ['grabcut', '主体识别'],
      ['none', '原片保留'],
    ];
    const TRIM_MODES = [
      ['state', '按状态紧贴角色'],
      ['global', '全局统一裁剪'],
      ['none', '保持采样画布'],
    ];
    const ALLOWED_EXT = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi'];

    /* i18n-ignore-start */
    const EN = {
      '序列帧工作室': 'Sprite studio',
      '视频序列帧工作室': 'Video sprite studio',
      '从参考视频提取角色，按动作关键帧拆成游戏状态序列帧。': 'Extract a character from reference video and split action keyframes into game-ready state animations.',
      '项目': 'Project',
      '导入视频': 'Import video',
      '刷新项目列表': 'Refresh projects',
      '关闭提示': 'Dismiss',
      '正在检查本地处理环境…': 'Checking local processing environment…',
      '本地处理环境就绪': 'Local processing environment ready',
      '拖入视频，把角色动作拆成游戏序列帧': 'Drop a video to turn character action into game-ready sprites',
      '自动抠出角色、识别动作关键帧，并按待机 / 移动 / 攻击等状态拆分。全程在本机处理，不上传云端。': 'Automatically matte the character, pick action keyframes, and split candidates such as Idle / Move / Attack. Everything is processed locally.',
      '选择视频': 'Choose video',
      '松开以导入视频': 'Drop to import video',
      '支持 MP4 / MOV / WebM / MKV / M4V / AVI': 'Supports MP4 / MOV / WebM / MKV / M4V / AVI',
      '透明 PNG 序列帧': 'Transparent PNG frames',
      '分状态图集 + Atlas JSON': 'Per-state sheets + Atlas JSON',
      '最大 {n0} MB': 'Up to {n0} MB',
      '本地 FFmpeg 抽帧 · Python 抠像 · 无云端上传': 'Local FFmpeg extraction · Python matting · No cloud upload',
      '最近项目': 'Recent projects',
      '打开项目': 'Open project',
      '删除项目': 'Delete project',
      '状态': 'states', '提取失败': 'Extraction failed',
      '2 列': '2 cols', '3 列': '3 cols', '4 列': '4 cols', '5 列': '5 cols',
      '6 列': '6 cols', '8 列': '8 cols', '10 列': '10 cols', '12 列': '12 cols', '16 列': '16 cols',
      '待机': 'Idle', '移动': 'Move', '攻击': 'Attack', '受击': 'Hurt', '技能': 'Skill', '动作': 'Action',
      '源视频': 'Source video',
      '时长': 'Duration', '原帧率': 'Source FPS', '分辨率': 'Resolution',
      '抽帧采样': 'Frame sampling', '采样帧率': 'Sample rate', '最大帧数': 'Max frames',
      '画面长边': 'Max edge', '片段范围（秒）': 'Clip range (sec)', '开始': 'Start', '结束': 'End',
      '约 {n0} 帧 · 实际采样 {n1} fps': '≈ {n0} frames · effective {n1} fps',
      '已按最大帧数自动降采样': 'Auto-downsampled to fit max frames',
      '角色抠像': 'Character matte', '抠像方式': 'Matte mode',
      '智能抠像': 'Smart matte', '纯色 / 绿幕': 'Solid color / Chroma', '静态背景': 'Static background',
      '主体识别': 'Subject cutout', '原片保留': 'Keep original',
      '主体识别需要 OpenCV，当前环境{status}。': 'Subject cutout needs OpenCV, which is {status} in this environment.',
      '已就绪': 'available', '未安装': 'missing',
      '背景色': 'Background color', '颜色容差': 'Color tolerance', '边缘羽化': 'Edge feather',
      '去绿溢色': 'Despill green/blue cast', '清除细小噪点': 'Remove tiny noise specks',
      '仅纯色/绿幕模式使用；智能模式检测到绿幕时会自动吸取边框色。': 'Used by chroma mode; smart mode samples the border color automatically when it detects a color screen.',
      '复杂实拍背景建议使用「主体识别」；纯色背景可用「纯色 / 绿幕」并微调颜色与容差。': 'Use Subject cutout for complex footage; for a solid backdrop pick Chroma and tune color and tolerance.',
      '提取角色与关键帧': 'Extract character & keyframes',
      '应用设置并重新提取': 'Apply settings & re-extract', '正在提取…': 'Extracting…',
      '全部在本机处理，结果保存在本地项目目录。': 'Everything runs locally; results stay in your local project folder.',
      '正在取消…': 'Cancelling…', '取消任务': 'Cancel job', '处理中': 'Processing',
      '上次处理已中断': 'Previous run interrupted',
      '准备抽帧…': 'Preparing frames…',
      '正在从视频抽帧…': 'Extracting frames from video…',
      '正在抽帧（已解码 {n0} 帧）…': 'Extracting frames ({n0} decoded)…',
      '正在提取角色（{n0}/{n1} 帧）…': 'Matting character ({n0}/{n1} frames)…',
      '正在识别动作关键帧与游戏状态…': 'Detecting action keyframes and game states…',
      '提取完成': 'Extraction complete', '处理失败': 'Processing failed', '已取消': 'Cancelled', '视频已导入': 'Video imported',
      '有 {n0} 帧未识别到前景角色；请用「查看原片」对照，调整抠像方式或容差。': '{n0} frames contain no detected character. Compare with Original and adjust the matte mode or tolerance.',
      '抠像后多数画面仍超过 85% 不透明，背景可能没有完全分离；建议改用纯色/绿幕或主体识别并微调参数。': 'Most frames remain over 85% opaque after matting. Try Solid color / Chroma or Subject cutout and tune the settings.',
      '主体识别为本地半自动分割：背景复杂或角色与背景颜色接近时，请逐帧检查预览与导出结果。': 'Subject cutout is a local semi-automatic matte. With busy backgrounds or similar colours, inspect preview frames and export results carefully.',
      '当前 Python 环境未安装 OpenCV，主体识别已回退为静态背景模式。': 'OpenCV is missing in this Python environment, so Subject cutout fell back to Static background.',
      '没有可用的 OpenCV，自动抠像回退为静态背景模式。': 'OpenCV is unavailable, so Smart matte fell back to Static background.',
      '检测到镜头背景在变化：静态背景模式可能残留背景，可改用「主体识别」或原片不抠像。': 'The camera background appears to move: Static background may leave residue. Try Subject cutout or Keep original.',
      '角色预览': 'Character preview', '原片': 'Original', '抠像': 'Matte',
      '帧 {n0} / {n1}': 'Frame {n0} / {n1}',
      '关键帧': 'Keyframe', '普通帧': 'In-between', '动作强度': 'Motion', '角色覆盖率': 'Character coverage',
      '上一帧': 'Previous frame', '下一帧': 'Next frame',
      '动作时间线': 'Action timeline', '采样 {n0} 帧 · 关键帧 {n1}': '{n0} sampled frames · {n1} keyframes',
      '全部帧': 'All frames', '仅关键帧': 'Keyframes only',
      '点击帧查看，点 ◆ 标记或取消关键帧': 'Click a frame to inspect; click ◆ to toggle a keyframe',
      '标记为关键帧': 'Mark as keyframe', '取消关键帧': 'Remove keyframe',
      '游戏状态编排': 'Game-state timeline',
      '自动识别结果仅作起点：可重命名、选择类型、拆分与合并边界。': 'Auto labels are a starting point: rename, choose a type, split and merge boundaries.',
      '关键帧灵敏度': 'Keyframe sensitivity', '重新自动拆解': 'Re-run auto split',
      '已保存': 'Saved', '保存中…': 'Saving…', '定位': 'Locate', '帧率': 'FPS',
      '循环': 'Loop', '单次': 'Once',
      '当前帧拆分': 'Split at current frame', '与上项合并': 'Merge with previous', '与下项合并': 'Merge with next', '删除': 'Delete',
      '删除并合并': 'Delete & merge',
      '删除该状态并将其帧并入相邻状态（可撤销）': 'Remove this state and merge its frames into a neighbour (undoable)',
      '撤销上一步': 'Undo last edit', '状态类型': 'State type', '有未应用的设置': 'Unapplied settings',
      '先选中该状态内不是首帧的一帧，再拆分': 'Pick a non-first frame inside this state to split',
      '状态预览': 'State preview', '预览按当前导出范围播放': 'Preview follows the current export scope',
      '关键帧序列': 'Keyframe sequence', '全部采样帧': 'All sampled frames',
      '播放': 'Play', '暂停': 'Pause', '第 {n0}–{n1} 帧': 'Frames {n0}–{n1}', '{n0} 个关键帧': '{n0} keyframes',
      '{n0}/{n1} 关键帧': '{n0}/{n1} keyframes', '状态名称': 'State name', '项目名称': 'Project name',
      '导出序列帧': 'Export sprite animation',
      '每个游戏状态独立打包为透明图集、帧 JSON 与单帧 PNG，并附总 Atlas。': 'Each game state gets its own transparent sheet, frame JSON, individual PNGs, plus a combined Atlas.',
      '仅导出动作关键帧（推荐）': 'Export action keyframes only (recommended)',
      '关闭后导出该状态的全部采样帧。': 'Turn off to export every sampled frame in each state.',
      '裁剪方式': 'Trim mode', '按状态紧贴角色': 'Tight crop per state', '全局统一裁剪': 'One shared crop for all states',
      '保持采样画布': 'Keep sampled canvas', '透明边距': 'Padding', '每行列数': 'Columns per row', '自动': 'Auto', '列': 'cols',
      '{n0} 个状态 · {n1} 帧': '{n0} states · {n1} frames',
      '导出序列帧 ZIP': 'Export sprite ZIP', '导出中…': 'Exporting…',
      '正在打包透明图集并压缩 ZIP，请稍候…': 'Packing transparent sheets and ZIP, please wait…',
      '配置已变更，需重新导出': 'Settings changed — export again', '上次导出': 'Previous export',
      '部分状态没有标记关键帧，将自动导出该状态的首尾帧。': 'Some states have no keyframes; their first and last frames will be exported instead.',
      '导出完成': 'Export complete', '下载 ZIP': 'Download ZIP', '下载 Atlas JSON': 'Download Atlas JSON',
      '查看透明图集': 'Open transparent sheet', '帧': 'frames', '图集': 'sheet',
      '文件名': 'File name', '大小': 'Size', '导出时间': 'Exported',
      '若图集超过 8192px 安全尺寸会导出失败：请降低画面长边或最大帧数。': 'Sheets larger than the 8192px safety limit fail to export: lower max edge or max frames.',
      '删除项目？': 'Delete project?',
      '将删除「{n0}」的视频、提取帧、状态编排和导出文件，无法恢复。': 'This removes the video, extracted frames, state edits and exports for “{n0}”. This cannot be undone.',
      '取消': 'Cancel', '确认删除': 'Delete project',
      '无法读取项目列表：{n0}': 'Could not load projects: {n0}',
      '正在上传视频…': 'Uploading video…', '正在导入“{n0}”…': 'Importing “{n0}”…',
      '正在导出，请稍候完成后再导入新视频。': 'Export is in progress. Please wait before importing another video.',
      '仅支持 MP4、M4V、MOV、WebM、MKV、AVI 视频文件。': 'Only MP4, M4V, MOV, WebM, MKV and AVI videos are supported.',
      '视频文件为空，请重新选择。': 'The video file is empty. Choose another file.',
      '视频超过 {n0} MB 上限，请压缩或裁剪后再试。': 'The video exceeds the {n0} MB limit. Compress or trim it and try again.',
      '已导入“{n0}”，正在提取角色…': 'Imported “{n0}”. Extracting the character…',
      '视频导入失败：{n0}': 'Video import failed: {n0}',
      '无法开始提取：{n0}': 'Could not start extraction: {n0}',
      '任务已取消，可调整参数后重新提取。': 'Job cancelled. Adjust settings and extract again.',
      '提取完成！可以查看关键帧并编排游戏状态了。': 'Extraction complete. Review keyframes and arrange game states.',
      '提取失败：{n0}': 'Extraction failed: {n0}', '重新提取': 'Retry extraction',
      '关键帧识别完成，已重新生成状态候选。': 'Keyframes re-detected and state candidates rebuilt.',
      '重新拆解失败：{n0}': 'Auto split failed: {n0}',
      '保存状态失败：{n0}': 'Could not save states: {n0}',
      '序列帧导出完成，可以下载 ZIP 了。': 'Sprite export complete. Your ZIP is ready.',
      '导出失败：{n0}': 'Export failed: {n0}', '项目已删除。': 'Project deleted.',
      '删除失败：{n0}': 'Delete failed: {n0}', '项目名称不能为空。': 'Project name cannot be empty.',
      '还没有可预览的帧，请先提取角色。': 'No frames to preview yet. Extract the character first.',
      '尚未提取角色': 'Character not extracted yet',
      '在左侧调整抽帧和抠像参数，然后点击「提取角色与关键帧」。导入后会自动使用默认参数开始提取。': 'Adjust sampling and matte options on the left, then click “Extract character & keyframes”. Import runs with defaults automatically.',
      '提取中': 'Extracting', '读取项目失败：{n0}': 'Could not load project: {n0}',
      '正在加载项目…': 'Loading project…', '正在加载…': 'Loading…',
      '当前没有关键帧': 'No keyframes in this view', '查看全部帧': 'Show all frames',
    };
    const ZH = Object.fromEntries(Object.keys(EN).map((key) => [key, key]));
    /* i18n-ignore-end */

    let localeService = null;
    const localeListeners = new Set();
    function activeLang() {
      const active = localeService?.getSnapshot?.()?.active;
      return typeof active === 'string' && active.trim().toLowerCase().startsWith('en') ? 'en' : 'zh';
    }
    function fill(text, params) {
      if (!params) return text;
      return String(text).replace(/\{(\w+)\}/gu, (match, name) => (name in params ? String(params[name]) : match));
    }
    function T(key, params) {
      if (activeLang() === 'en') return fill(EN[key] ?? key, params);
      return fill(key, params);
    }
    /** Localizes known backend progress and warning strings for English mode. */
    function backendText(text) {
      if (activeLang() !== 'en' || typeof text !== 'string') return text;
      if (Object.prototype.hasOwnProperty.call(EN, text)) return fill(EN[text]);
      let match = /^正在抽帧（已解码 (\d+) 帧）…$/u.exec(text);
      if (match) return T('正在抽帧（已解码 {n0} 帧）…', { n0: match[1] });
      match = /^正在提取角色（(\d+)\/(\d+) 帧）…$/u.exec(text);
      if (match) return T('正在提取角色（{n0}/{n1} 帧）…', { n0: match[1], n1: match[2] });
      match = /^有 (\d+) 帧未识别到前景角色；/u.exec(text);
      if (match) return T('有 {n0} 帧未识别到前景角色；请用「查看原片」对照，调整抠像方式或容差。', { n0: match[1] });
      return text;
    }
    function useLang() {
      const [, setTick] = useState(0);
      useEffect(() => {
        const fn = () => setTick((value) => value + 1);
        localeListeners.add(fn);
        return () => { localeListeners.delete(fn); };
      }, []);
    }
    function installI18n(ctx) {
      const locale = ctx.get('locale');
      if (!locale || typeof locale.register !== 'function') return;
      try {
        ctx.effect(() => locale.register(NS, { zh: ZH, en: EN }), `${PACKAGE}: i18n dictionary`);
        localeService = locale;
        ctx.effect(() => locale.subscribe(() => {
          for (const listener of [...localeListeners]) {
            try { listener(); } catch { /* a broken view must not block locale updates */ }
          }
        }), `${PACKAGE}: locale re-render`);
      } catch {
        // Locale is optional: the Chinese dictionary remains the built-in fallback.
      }
    }

    function api(path, options) {
      return fetch(`${API_BASE}${path}`, options).then(async (response) => {
        let data = null;
        const type = response.headers.get('content-type') || '';
        if (type.includes('application/json')) {
          try { data = await response.json(); } catch { data = null; }
        }
        if (!response.ok) {
          const error = new Error(data?.error?.message || `${response.status} ${response.statusText}`);
          error.code = data?.error?.code;
          error.status = response.status;
          throw error;
        }
        return data;
      });
    }
    function jsonReq(method, body) {
      return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) };
    }
    function mediaUrl(projectId, relPath, version) {
      const encoded = String(relPath).split('/').map(encodeURIComponent).join('/');
      return `${API_BASE}/projects/${projectId}/media/${encoded}${version ? `?v=${encodeURIComponent(version)}` : ''}`;
    }
    function formatBytes(bytes) {
      const value = Number(bytes) || 0;
      if (value >= 1024 * 1024 * 1024) return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
      if (value >= 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
      if (value >= 1024) return `${(value / 1024).toFixed(1)} KB`;
      return `${value} B`;
    }
    function formatSeconds(value) {
      const n = Number(value);
      if (!Number.isFinite(n)) return '–';
      return `${n.toFixed(2).replace(/\.?0+$/u, '')}s`;
    }
    function formatDuration(value) {
      const n = Number(value) || 0;
      return `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
    }
    function formatDate(iso) {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return '–';
      try {
        return new Intl.DateTimeFormat(activeLang() === 'en' ? 'en' : 'zh-CN', {
          month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        }).format(date);
      } catch {
        return date.toLocaleString();
      }
    }
    function stateCovering(states, index) {
      return (states || []).find((state) => index >= state.start && index <= state.end) || null;
    }
    function framesForState(state, frames, keyOnly) {
      if (!state || !frames) return [];
      let list = [];
      for (let i = state.start; i <= state.end; i += 1) {
        const frame = frames[i];
        if (frame && (!keyOnly || frame.keyframe === true)) list.push(frame);
      }
      if (list.length === 0) {
        list = [frames[state.start]];
        if (state.end !== state.start) list.push(frames[state.end]);
      }
      return list.filter(Boolean);
    }
    function newStateId() {
      return `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }
    function displayStateName(state) {
      const meta = PRESET_META[state.preset];
      if (meta && state.name === meta.label) return T(state.name);
      return state.name;
    }

    function Icon({ name, size = 16, filled = false }) {
      const common = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': 'true', style: { display: 'block', flex: 'none' } };
      const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' };
      switch (name) {
        case 'upload':
          return h('svg', common, h('path', { ...stroke, d: 'M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 16.5V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2.5' }));
        case 'play':
          return h('svg', common, h('path', { d: 'M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8A.8.8 0 0 0 8 5.2z', fill: 'currentColor' }));
        case 'pause':
          return h('svg', common, h('rect', { x: 6, y: 5, width: 4.2, height: 14, rx: 1.2, fill: 'currentColor' }), h('rect', { x: 13.8, y: 5, width: 4.2, height: 14, rx: 1.2, fill: 'currentColor' }));
        case 'left':
          return h('svg', common, h('path', { ...stroke, d: 'M14.5 6L8.5 12l6 6' }));
        case 'right':
          return h('svg', common, h('path', { ...stroke, d: 'M9.5 6l6 6-6 6' }));
        case 'trash':
          return h('svg', common, h('path', { ...stroke, d: 'M4.5 7h15M9.5 7V4.8h5V7m-8 0 .8 12a1 1 0 0 0 1 .9h7.4a1 1 0 0 0 1-.9L17.5 7M10 11v5.5M14 11v5.5' }));
        case 'refresh':
          return h('svg', common, h('path', { ...stroke, d: 'M19.5 8.5V4.8m0 0h-3.7m3.7 0-2.2 2.2a7.5 7.5 0 1 0 1.8 7.4' }));
        case 'download':
          return h('svg', common, h('path', { ...stroke, d: 'M12 4v12m0 0 4.5-4.5M12 16l-4.5-4.5M4.5 20h15' }));
        case 'check':
          return h('svg', common, h('path', { ...stroke, d: 'M5 12.5l4.5 4.5L19 6.5' }));
        case 'alert':
          return h('svg', common, h('path', { ...stroke, d: 'M12 4.5 2.8 19.5h18.4L12 4.5zM12 10v4.5M12 17.4v.2' }));
        case 'info':
          return h('svg', common, h('circle', { ...stroke, cx: 12, cy: 12, r: 8.5 }), h('path', { ...stroke, d: 'M12 11v5m0-8.2v.2' }));
        case 'close':
          return h('svg', common, h('path', { ...stroke, d: 'M6 6l12 12M18 6 6 18' }));
        case 'sparkles':
          return h('svg', common, h('path', { ...stroke, d: 'M11 3.5l1.6 4.6 4.6 1.6-4.6 1.6L11 15.9l-1.6-4.6-4.6-1.6 4.6-1.6L11 3.5zM18.2 14.2l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9.9-2.4z' }));
        case 'film':
          return h('svg', common, h('rect', { ...stroke, x: 3, y: 5, width: 18, height: 14, rx: 2.6 }), h('path', { ...stroke, d: 'M7.2 5v14M16.8 5v14' }));
        case 'key':
          return h('svg', { ...common, viewBox: '0 0 16 16' }, h('path', { d: 'M8 1.8 14.2 8 8 14.2 1.8 8 8 1.8z', fill: filled ? 'currentColor' : 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round' }));
        case 'merge':
          return h('svg', common, h('path', { ...stroke, d: 'M5 8h6m0 0L8.5 5.5M11 8 8.5 10.5M19 12H5m0 0 2.5-2.5M5 12l2.5 2.5' }));
        default:
          return null;
      }
    }

    function StudioGlyph(props) {
      const size = props?.size ?? 18;
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true', style: { display: 'block' } },
        h('rect', { x: 2.4, y: 4.6, width: 19.2, height: 14.8, rx: 3.2, stroke: 'currentColor', strokeWidth: 1.55 }),
        h('path', { d: 'M7 4.8v14.4M17 4.8v14.4', stroke: 'currentColor', strokeWidth: 1.2, opacity: 0.45 }),
        h('rect', { x: 4.5, y: 6.8, width: 1.5, height: 1.9, rx: 0.45, fill: 'currentColor', opacity: 0.72 }),
        h('rect', { x: 4.5, y: 11, width: 1.5, height: 1.9, rx: 0.45, fill: 'currentColor', opacity: 0.72 }),
        h('rect', { x: 4.5, y: 15.2, width: 1.5, height: 1.9, rx: 0.45, fill: 'currentColor', opacity: 0.72 }),
        h('rect', { x: 18, y: 6.8, width: 1.5, height: 1.9, rx: 0.45, fill: 'currentColor', opacity: 0.72 }),
        h('rect', { x: 18, y: 11, width: 1.5, height: 1.9, rx: 0.45, fill: 'currentColor', opacity: 0.72 }),
        h('rect', { x: 18, y: 15.2, width: 1.5, height: 1.9, rx: 0.45, fill: 'currentColor', opacity: 0.72 }),
        h('path', { d: 'M10.1 9.25c0-.55.6-.9 1.07-.63l4.05 2.42c.45.27.45.92 0 1.19l-4.05 2.42c-.47.28-1.07-.07-1.07-.62V9.25z', fill: 'currentColor' }),
        h('path', { d: 'M20.6 2.8l.55 1.55 1.55.55-1.55.55-.55 1.55-.55-1.55-1.55-.55 1.55-.55.55-1.55z', fill: 'currentColor' }),
      );
    }

    function HeroArt() {
      return h('svg', { width: 172, height: 116, viewBox: '0 0 172 116', fill: 'none', 'aria-hidden': 'true', className: 'vss-hero-art' },
        h('rect', { x: 16, y: 20, width: 112, height: 78, rx: 12, fill: 'var(--dsw-alias-bg-layer-2)', stroke: 'var(--dsw-alias-border-l2)', strokeWidth: 1.2, transform: 'rotate(-4 72 59)' }),
        h('rect', { x: 42, y: 12, width: 112, height: 78, rx: 12, fill: 'var(--dsw-alias-bg-layer-1)', stroke: 'var(--dsw-alias-border-l1)', strokeWidth: 1.2 }),
        h('rect', { x: 50, y: 22, width: 22, height: 20, rx: 5, fill: 'var(--dsw-alias-brand-primary)', opacity: 0.9 }),
        h('rect', { x: 76, y: 22, width: 22, height: 20, rx: 5, fill: 'var(--dsw-alias-brand-primary)', opacity: 0.5 }),
        h('rect', { x: 102, y: 22, width: 22, height: 20, rx: 5, fill: 'var(--dsw-alias-brand-primary)', opacity: 0.25 }),
        h('rect', { x: 128, y: 22, width: 18, height: 20, rx: 5, fill: 'var(--dsw-alias-state-success-primary)', opacity: 0.28 }),
        h('path', { d: 'M56 52h58m-58 10h38m-38 10h46', stroke: 'var(--dsw-alias-label-secondary)', strokeWidth: 4, strokeLinecap: 'round', opacity: 0.35 }),
        h('rect', { x: 118, y: 48, width: 26, height: 30, rx: 7, fill: 'var(--dsw-alias-brand-primary)', opacity: 0.14 }),
        h('path', { d: 'M126 56.5c0-.9 1-1.5 1.8-1L135 59.6c.7.4.7 1.5 0 1.9l-7.2 4.1c-.8.5-1.8-.1-1.8-1v-8.1z', fill: 'var(--dsw-alias-brand-primary)' }),
        h('circle', { cx: 150, cy: 19, r: 12, fill: 'var(--dsw-alias-state-success-primary)', opacity: 0.16 }),
        h('path', { d: 'M144.5 19.2l3.6 3.6 7-7.4', stroke: 'var(--dsw-alias-state-success-primary)', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M150 82l4-9 4 9-4 9-4-9z', fill: 'var(--dsw-alias-brand-primary)', opacity: 0.75 }),
        h('circle', { cx: 24, cy: 96, r: 3, fill: 'var(--dsw-alias-brand-primary)', opacity: 0.4 }),
        h('circle', { cx: 160, cy: 52, r: 2.2, fill: 'var(--dsw-alias-brand-primary)', opacity: 0.4 }),
      );
    }

    const CSS = `
.vss-root {
  position: relative; height: 100%; overflow: auto; box-sizing: border-box;
  padding: 20px 24px 44px; background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 1.5;
  font-family: inherit;
}
.vss-root *, .vss-root *::before, .vss-root *::after { box-sizing: border-box; }
.vss-shell { max-width: 1460px; margin: 0 auto; }
.vss-top { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }
.vss-brand { display: flex; align-items: center; gap: 11px; min-width: 0; }
.vss-brand-tile { width: 40px; height: 40px; flex: none; border-radius: 12px; display: flex; align-items: center; justify-content: center;
  color: var(--dsw-alias-brand-primary); border: 1px solid var(--dsw-alias-border-l1);
  background: linear-gradient(145deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1)); }
.vss-brand-text { min-width: 0; }
.vss-brand-title { margin: 0; font-size: 19px; font-weight: 650; letter-spacing: -0.01em; line-height: 1.25; }
.vss-brand-sub { margin: 2px 0 0; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.vss-top-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.vss-project-select { height: 32px; max-width: 230px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); padding: 0 9px; font: inherit; font-size: 12.5px; outline: none; }
.vss-project-select:focus-visible, .vss-input:focus-visible, .vss-select:focus-visible { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.vss-picker-wrap { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.vss-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 12px;
  border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px; font-weight: 500; line-height: 1;
  cursor: pointer; text-decoration: none; white-space: nowrap; transition: background .14s ease, border-color .14s ease, opacity .14s ease; }
.vss-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.vss-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.vss-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.vss-btn--primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: #fff; font-weight: 600; }
.vss-btn--primary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, #000); border-color: transparent; }
.vss-btn--danger { background: var(--dsw-alias-state-error-primary); border-color: transparent; color: #fff; }
.vss-btn--danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, #000); border-color: transparent; }
.vss-btn--quiet { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }
.vss-btn--quiet:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); border-color: transparent; color: var(--dsw-alias-label-primary); }
.vss-btn--danger-quiet { background: transparent; border-color: transparent; color: var(--dsw-alias-state-error-primary); }
.vss-btn--danger-quiet:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); border-color: transparent; }
.vss-btn--sm { height: 26px; padding: 0 8px; border-radius: 6px; font-size: 11.5px; gap: 4px; }
.vss-btn--icon { width: 30px; padding: 0; }
.vss-btn--full { width: 100%; height: 36px; }
.vss-spinner { width: 13px; height: 13px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: vss-spin .8s linear infinite; flex: none; }
@keyframes vss-spin { to { transform: rotate(360deg); } }
.vss-card { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; padding: 15px 16px; min-width: 0; }
.vss-card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 11px; }
.vss-card-title { margin: 0; font-size: 13.5px; font-weight: 650; line-height: 1.3; display: flex; align-items: center; gap: 7px; }
.vss-card-title svg { color: var(--dsw-alias-brand-primary); }
.vss-hint { margin: 0; font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.vss-banner { display: flex; align-items: flex-start; gap: 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  padding: 9px 12px; margin-bottom: 12px; background: var(--dsw-alias-bg-layer-1); font-size: 12.5px; color: var(--dsw-alias-label-primary); }
.vss-banner > svg { margin-top: 2px; }
.vss-banner-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.vss-banner--error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.vss-banner--error > svg { color: var(--dsw-alias-state-error-primary); }
.vss-banner--success { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.vss-banner--success > svg { color: var(--dsw-alias-state-success-primary); }
.vss-banner--info > svg { color: var(--dsw-alias-brand-primary); }
.vss-banner-close { border: none; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; padding: 2px; border-radius: 5px; display: flex; }
.vss-banner-close:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.vss-hero { position: relative; border: 1.5px dashed var(--dsw-alias-border-l2); border-radius: 20px; padding: 38px 24px 30px;
  display: flex; flex-direction: column; align-items: center; text-align: center; gap: 9px; cursor: pointer; outline: none;
  background: linear-gradient(150deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 58%);
  transition: border-color .16s ease, background .16s ease; }
.vss-hero:hover { border-color: var(--dsw-alias-brand-primary); background: linear-gradient(150deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 62%); }
.vss-hero:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 3px; }
.vss-hero-art { margin-bottom: 2px; }
.vss-hero h2 { margin: 0; font-size: 22px; font-weight: 650; letter-spacing: -0.01em; line-height: 1.35; max-width: 700px; }
.vss-hero-desc { margin: 0; max-width: 600px; font-size: 13px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
.vss-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 7px; margin-top: 3px; }
.vss-chip { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; color: var(--dsw-alias-label-secondary);
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); border-radius: 999px; padding: 4px 10px; white-space: nowrap; }
.vss-chip svg { color: var(--dsw-alias-state-success-primary); }
.vss-hero-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; align-items: center; margin-top: 7px; }
.vss-env { display: inline-flex; align-items: center; gap: 7px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); margin-top: 6px; }
.vss-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); flex: none; }
.vss-dot[data-ok="false"] { background: var(--dsw-alias-state-warn-primary); }
.vss-recent { margin-top: 18px; }
.vss-recent-title { font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-secondary); margin: 0 0 8px 2px; }
.vss-recent-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; }
.vss-recent-item { display: flex; gap: 9px; align-items: center; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  border-radius: 10px; padding: 8px 10px; cursor: pointer; text-align: left; color: inherit; font: inherit; min-width: 0; }
.vss-recent-item:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.vss-recent-thumb { width: 42px; height: 42px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); display: flex; align-items: center; justify-content: center; overflow: hidden; flex: none; color: var(--dsw-alias-label-secondary); }
.vss-recent-thumb img { width: 100%; height: 100%; object-fit: contain; }
.vss-recent-text { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.vss-recent-name { font-size: 12.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vss-recent-meta { font-size: 11px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vss-workspace { display: grid; grid-template-columns: 292px minmax(0, 1fr); gap: 16px; align-items: start; }
.vss-side { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.vss-main { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.vss-source-name { font-size: 12.5px; font-weight: 600; margin-bottom: 8px; overflow-wrap: anywhere; }
.vss-meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px 10px; margin-bottom: 12px; }
.vss-meta-item { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.vss-meta-label { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.vss-meta-value { font-size: 12px; font-weight: 550; overflow-wrap: anywhere; }
.vss-form { display: flex; flex-direction: column; gap: 11px; }
.vss-section-title { font-size: 11.5px; font-weight: 650; color: var(--dsw-alias-label-secondary); display: flex; align-items: center; gap: 6px; margin: 2px 0 0; }
.vss-section-title::after { content: ''; flex: 1; height: 1px; background: var(--dsw-alias-border-l1); }
.vss-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.vss-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.vss-field-label { font-size: 11.5px; color: var(--dsw-alias-label-secondary); display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.vss-field-value { color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; font-weight: 550; }
.vss-input, .vss-select { width: 100%; height: 32px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); padding: 0 9px; font: inherit; font-size: 12.5px; outline: none; min-width: 0; }
.vss-input:hover, .vss-select:hover { border-color: var(--dsw-alias-border-l2); }
.vss-input:disabled, .vss-select:disabled { opacity: 0.5; cursor: not-allowed; }
.vss-color-row { display: flex; align-items: center; gap: 8px; }
.vss-color-input { width: 42px; height: 32px; padding: 2px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); cursor: pointer; }
.vss-color-code { font-size: 11.5px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
.vss-range { width: 100%; accent-color: var(--dsw-alias-brand-primary); height: 18px; margin: 0; cursor: pointer; }
.vss-check { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--dsw-alias-label-primary); cursor: pointer; }
.vss-check input { accent-color: var(--dsw-alias-brand-primary); width: 14px; height: 14px; margin: 0; flex: none; }
.vss-check-hint { padding-left: 22px; margin-top: -5px; }
.vss-progress-card { border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); border-radius: 12px; padding: 12px 14px; margin-bottom: 12px; }
.vss-progress-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 7px; }
.vss-progress-msg { display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 550; }
.vss-progress-msg svg { color: var(--dsw-alias-brand-primary); }
.vss-progress-pct { font-size: 11.5px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.vss-progress-track { height: 7px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.vss-progress-fill { height: 100%; width: 0; border-radius: 999px; background: var(--dsw-alias-brand-primary); transition: width .3s ease; }
.vss-progress-sub { margin-top: 7px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.vss-project-title-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 13px; }
.vss-project-title-wrap { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1 1 260px; }
.vss-project-name-input { font-size: 16px; font-weight: 650; height: 34px; border-color: transparent; background: transparent; padding: 0 6px; border-radius: 7px; min-width: 100px; }
.vss-project-name-input:hover { border-color: var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.vss-badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px; font-size: 11px; line-height: 1.5;
  border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1); white-space: nowrap; }
.vss-badge--brand { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.vss-badge--ok { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, var(--dsw-alias-border-l1)); }
.vss-badge--warn { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, var(--dsw-alias-border-l1)); }
.vss-preview-grid { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(210px, 1fr); gap: 14px; align-items: start; }
.vss-stage { position: relative; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; min-height: 252px; padding: 8px;
  display: flex; align-items: center; justify-content: center; overflow: hidden;
  background-color: var(--dsw-alias-bg-base);
  background-image: linear-gradient(45deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 11%, transparent) 25%, transparent 25%),
    linear-gradient(-45deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 11%, transparent) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-secondary) 11%, transparent) 75%),
    linear-gradient(-45deg, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-secondary) 11%, transparent) 75%);
  background-size: 16px 16px; background-position: 0 0, 0 8px, 8px -8px, -8px 0; }
.vss-stage img { display: block; max-width: 100%; max-height: 300px; width: auto; height: auto; object-fit: contain; user-select: none; -webkit-user-drag: none; }
.vss-stage--tall { min-height: 280px; }
.vss-stage-pill { position: absolute; left: 10px; top: 10px; display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 999px;
  font-size: 11.5px; color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, transparent); border: 1px solid var(--dsw-alias-border-l1); backdrop-filter: blur(4px); pointer-events: none; }
.vss-preview-info { min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.vss-preview-big { font-size: 22px; font-weight: 650; line-height: 1.15; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; }
.vss-preview-big small { font-size: 12px; font-weight: 400; color: var(--dsw-alias-label-secondary); margin-left: 4px; }
.vss-preview-badges { display: flex; flex-wrap: wrap; gap: 6px; }
.vss-preview-stats { display: flex; flex-direction: column; gap: 7px; border-top: 1px solid var(--dsw-alias-border-l1); padding-top: 9px; }
.vss-stat-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.vss-stat-row strong { color: var(--dsw-alias-label-primary); font-weight: 550; }
.vss-mini-bar { height: 5px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; margin-top: 2px; }
.vss-mini-bar > span { display: block; height: 100%; border-radius: 999px; background: var(--dsw-alias-brand-primary); }
.vss-controls { display: flex; align-items: center; gap: 7px; margin-top: 9px; }
.vss-controls .vss-range { flex: 1; }
.vss-seg { display: inline-flex; padding: 2px; gap: 2px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); }
.vss-seg button { border: none; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11.5px; padding: 4px 10px; border-radius: 6px; cursor: pointer; line-height: 1.25; white-space: nowrap; }
.vss-seg button[data-active="true"] { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-weight: 600; box-shadow: 0 1px 2px rgba(0, 0, 0, .12); }
.vss-seg button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.vss-warnings { border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, var(--dsw-alias-bg-layer-1)); border-radius: 10px; padding: 9px 11px; display: flex; gap: 8px; font-size: 11.5px; line-height: 1.55; margin-top: 10px; }
.vss-warnings svg { color: var(--dsw-alias-state-warn-primary); margin-top: 2px; flex: none; }
.vss-warnings ul { margin: 0; padding-left: 16px; }
.vss-timeline-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.vss-ribbon { display: flex; height: 28px; border-radius: 8px; overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); margin-bottom: 9px; }
.vss-ribbon-seg { flex-grow: 1; flex-basis: 0; min-width: 26px; border: none; border-right: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 80%, transparent);
  background: color-mix(in srgb, var(--vss-state-color) 21%, var(--dsw-alias-bg-layer-2)); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 11px; padding: 0 6px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; outline: none; }
.vss-ribbon-seg:last-child { border-right: none; }
.vss-ribbon-seg:hover { filter: brightness(0.97); }
.vss-ribbon-seg[data-selected="true"] { box-shadow: inset 0 -3px 0 var(--vss-state-color); font-weight: 600; }
.vss-ribbon-seg:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.vss-film { display: flex; gap: 7px; overflow-x: auto; padding: 3px 2px 10px; scrollbar-width: thin; scrollbar-color: var(--dsw-alias-border-l2) transparent; }
.vss-frame { position: relative; flex: 0 0 auto; width: 70px; padding: 4px 4px 3px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); text-align: center; transition: border-color .12s ease, box-shadow .12s ease; }
.vss-frame:hover { border-color: var(--dsw-alias-border-l2); }
.vss-frame[data-active="true"] { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); }
.vss-frame-select { display: block; width: 100%; border: none; padding: 0; margin: 0; background: transparent; color: inherit; font: inherit; text-align: center; cursor: pointer; border-radius: 7px; outline: none; }
.vss-frame-select:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.vss-frame-img { width: 60px; height: 56px; margin: 0 auto 3px; border-radius: 6px; overflow: hidden; display: flex; align-items: center; justify-content: center;
  background-color: var(--dsw-alias-bg-base);
  background-image: linear-gradient(45deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 25%, transparent 25%),
    linear-gradient(-45deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 75%),
    linear-gradient(-45deg, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 75%);
  background-size: 10px 10px; background-position: 0 0, 0 5px, 5px -5px, -5px 0; }
.vss-frame-img img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; -webkit-user-drag: none; }
.vss-frame-no { font-size: 11px; font-weight: 600; line-height: 1.35; font-variant-numeric: tabular-nums; }
.vss-frame-time { font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.35; font-variant-numeric: tabular-nums; }
.vss-key-btn { position: absolute; top: 1px; right: 1px; width: 20px; height: 20px; border: none; border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 86%, transparent);
  color: var(--dsw-alias-label-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; z-index: 1; }
.vss-key-btn:hover { color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-1); }
.vss-key-btn[data-on="true"] { color: var(--dsw-alias-brand-primary); }
.vss-key-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.vss-key-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.vss-timeline-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 2px; }
.vss-state-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; padding: 9px 11px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
.vss-slider-inline { display: flex; align-items: center; gap: 9px; flex: 1 1 230px; min-width: 0; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.vss-slider-inline .vss-range { flex: 1; min-width: 80px; }
.vss-state-layout { display: grid; grid-template-columns: minmax(0, 1fr) 236px; gap: 14px; align-items: start; }
.vss-state-list { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.vss-state-row { position: relative; border: 1px solid var(--dsw-alias-border-l1); border-left: 3px solid var(--vss-state-color); border-radius: 10px; padding: 9px 11px 8px;
  background: var(--dsw-alias-bg-layer-1); min-width: 0; transition: border-color .12s ease, background .12s ease; }
.vss-state-row:hover { border-color: var(--dsw-alias-border-l2); border-left-color: var(--vss-state-color); }
.vss-state-row[data-selected="true"] { border-color: color-mix(in srgb, var(--vss-state-color) 52%, var(--dsw-alias-border-l2)); border-left-color: var(--vss-state-color);
  background: color-mix(in srgb, var(--vss-state-color) 6%, var(--dsw-alias-bg-layer-1)); }
.vss-state-top { display: flex; align-items: center; gap: 7px; min-width: 0; }
.vss-state-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--vss-state-color); flex: none; }
.vss-state-name { flex: 1 1 110px; height: 29px; font-weight: 600; font-size: 12.5px; }
.vss-state-preset { flex: 0 0 98px; width: 98px; height: 29px; font-size: 12px; }
.vss-state-meta-line { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-top: 7px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.vss-state-meta-line strong { color: var(--dsw-alias-label-primary); font-weight: 550; }
.vss-sep { opacity: 0.45; }
.vss-inline-fps { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; }
.vss-input--tiny { width: 48px; height: 25px; padding: 0 5px; text-align: center; font-size: 11.5px; border-radius: 6px; }
.vss-state-actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-top: 7px; padding-top: 6px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.vss-state-actions .vss-btn--sm { height: 24px; padding: 0 7px; font-size: 11px; }
.vss-state-preview { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-2); padding: 10px; min-width: 0; }
.vss-preview-title-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 7px; }
.vss-preview-title { font-size: 12px; font-weight: 650; }
.vss-preview-name { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vss-preview-stage { position: relative; height: 164px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l1); overflow: hidden; display: flex; align-items: center; justify-content: center; padding: 6px;
  background-color: var(--dsw-alias-bg-base);
  background-image: linear-gradient(45deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 25%, transparent 25%),
    linear-gradient(-45deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 75%),
    linear-gradient(-45deg, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 75%);
  background-size: 12px 12px; background-position: 0 0, 0 6px, 6px -6px, -6px 0; }
.vss-preview-stage img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; -webkit-user-drag: none; }
.vss-preview-foot { display: flex; align-items: center; justify-content: space-between; gap: 7px; margin-top: 8px; }
.vss-preview-foot-info { font-size: 11.5px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; text-align: right; line-height: 1.4; }
.vss-preview-pill { position: absolute; left: 6px; top: 6px; font-size: 11px; padding: 1px 6px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, transparent); color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l1); pointer-events: none; }
.vss-export-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 11px 14px; margin-bottom: 12px; }
.vss-export-summary { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
.vss-export-summary strong { font-weight: 600; font-size: 12.5px; }
.vss-export-result { margin-top: 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 38%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 6%, var(--dsw-alias-bg-layer-1)); border-radius: 12px; padding: 12px 13px; }
.vss-result-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.vss-result-title { display: flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 650; margin: 0 0 4px; }
.vss-result-title svg { color: var(--dsw-alias-state-success-primary); }
.vss-result-meta { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vss-result-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.vss-sheet-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(136px, 1fr)); gap: 8px; margin-top: 12px; }
.vss-sheet-card { display: flex; flex-direction: column; gap: 5px; text-decoration: none; color: inherit; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 9px; background: var(--dsw-alias-bg-layer-1); padding: 6px; min-width: 0; transition: border-color .12s ease; }
.vss-sheet-card:hover { border-color: var(--dsw-alias-brand-primary); }
.vss-sheet-img { height: 96px; border-radius: 6px; display: flex; align-items: center; justify-content: center; overflow: hidden; padding: 3px;
  background-color: var(--dsw-alias-bg-base);
  background-image: linear-gradient(45deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 25%, transparent 25%),
    linear-gradient(-45deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 75%),
    linear-gradient(-45deg, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 75%);
  background-size: 10px 10px; background-position: 0 0, 0 5px, 5px -5px, -5px 0; }
.vss-sheet-img img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
.vss-sheet-meta { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.vss-sheet-meta strong { font-size: 11.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vss-sheet-meta span { font-size: 11px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vss-setup-card { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; padding: 38px 22px; }
.vss-setup-card h3 { margin: 0; font-size: 16px; font-weight: 650; }
.vss-setup-card p { margin: 0; max-width: 460px; font-size: 12.5px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
.vss-skeleton { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 80px 20px; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.vss-drop-overlay { position: absolute; inset: 0; z-index: 30; display: flex; align-items: center; justify-content: center; padding: 24px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 80%, transparent); backdrop-filter: blur(3px); pointer-events: none; }
.vss-drop-card { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 34px 48px; border-radius: 18px; border: 2px dashed var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 15px; font-weight: 600; }
.vss-drop-card svg { color: var(--dsw-alias-brand-primary); }
.vss-modal-backdrop { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; padding: 20px;
  background: rgba(0, 0, 0, .42); }
.vss-modal { width: min(420px, 100%); border-radius: 16px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2);
  padding: 20px; box-shadow: 0 18px 50px rgba(0, 0, 0, .28); }
.vss-modal h3 { margin: 0 0 8px; font-size: 16px; font-weight: 650; }
.vss-modal p { margin: 0 0 18px; font-size: 12.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vss-modal-actions { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.vss-hidden-input { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
@media (max-width: 1080px) {
  .vss-state-layout { grid-template-columns: 1fr; }
  .vss-state-preview { display: grid; grid-template-columns: minmax(0, 1fr) minmax(150px, 220px); gap: 10px; align-items: center; }
  .vss-state-preview .vss-preview-title-row { grid-column: 1 / -1; margin-bottom: 0; }
  .vss-preview-stage { height: 132px; }
  .vss-state-preview .vss-hint { display: none; }
}
@media (max-width: 960px) {
  .vss-workspace { grid-template-columns: 1fr; }
  .vss-side { display: grid; grid-template-columns: 1fr; }
  .vss-preview-grid { grid-template-columns: 1fr; }
  .vss-stage { min-height: 200px; }
}
@media (max-width: 620px) {
  .vss-root { padding: 14px 12px 32px; }
  .vss-hero { padding: 26px 14px 22px; border-radius: 16px; }
  .vss-hero h2 { font-size: 18px; }
  .vss-export-grid { grid-template-columns: 1fr; }
  .vss-top { align-items: flex-start; }
  .vss-project-select { max-width: 160px; }
  .vss-state-preview { display: block; }
  .vss-preview-stage { margin-top: 7px; }
}
@media (prefers-reduced-motion: reduce) {
  .vss-root *, .vss-root *::before, .vss-root *::after { transition: none !important; animation: none !important; }
}
`;

    function Notice({ notice, onDismiss }) {
      if (!notice) return null;
      const kind = notice.kind || 'info';
      const icon = kind === 'error' ? 'alert' : kind === 'success' ? 'check' : 'info';
      return h('div', { className: `vss-banner vss-banner--${kind}`, role: kind === 'error' ? 'alert' : 'status' },
        h(Icon, { name: icon, size: 15 }),
        h('div', { className: 'vss-banner-text' }, notice.text),
        onDismiss && h('button', {
          type: 'button', className: 'vss-banner-close', onClick: onDismiss,
          'aria-label': T('关闭提示'), title: T('关闭提示'),
        }, h(Icon, { name: 'close', size: 13 })),
      );
    }

    function EnvWarning({ health }) {
      if (!health) return null;
      const caps = health.capabilities;
      if (!caps || caps.ok) return null;
      return h('div', { className: 'vss-banner vss-banner--error', role: 'alert' },
        h(Icon, { name: 'alert', size: 15 }),
        h('div', { className: 'vss-banner-text' }, caps.message || health.message || T('正在检查本地处理环境…')),
      );
    }

    function ProgressCard({ project, onCancel, cancelling }) {
      const status = project.status || {};
      if (status.state !== 'running') return null;
      const pct = Math.max(0, Math.min(100, Math.round(Number(status.progress) || 0)));
      const message = backendText(status.message || T('处理中'));
      return h('div', { className: 'vss-progress-card', role: 'status', 'aria-live': 'polite' },
        h('div', { className: 'vss-progress-head' },
          h('div', { className: 'vss-progress-msg' }, h('span', { className: 'vss-spinner' }), message),
          h('span', { className: 'vss-progress-pct' }, `${pct}%`),
        ),
        h('div', {
          className: 'vss-progress-track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100,
          'aria-valuenow': pct, 'aria-label': message,
        }, h('div', { className: 'vss-progress-fill', style: { width: `${pct}%` } })),
        h('div', { className: 'vss-progress-sub' },
          h('span', { className: 'vss-hint' }, T('全部在本机处理，结果保存在本地项目目录。')),
          h('button', {
            type: 'button', className: 'vss-btn vss-btn--sm vss-btn--quiet', onClick: onCancel, disabled: cancelling,
          }, cancelling && h('span', { className: 'vss-spinner' }), T(cancelling ? '正在取消…' : '取消任务')),
        ),
      );
    }

    function EmptyState({ health, projects, uploading, onChoose, onOpen }) {
      const caps = health?.capabilities;
      const envText = !health
        ? T('正在检查本地处理环境…')
        : caps?.ok
          ? T('本地处理环境就绪')
          : (caps?.message || T('正在检查本地处理环境…'));
      const maxMb = health?.limits?.maxUploadMb || 512;
      const activate = () => {
        if (uploading) return;
        onChoose();
      };
      return h('div', null,
        h('div', {
          className: 'vss-hero', onClick: activate,
        },
          h(HeroArt),
          h('h2', null, T('拖入视频，把角色动作拆成游戏序列帧')),
          h('p', { className: 'vss-hero-desc' }, T('自动抠出角色、识别动作关键帧，并按待机 / 移动 / 攻击等状态拆分。全程在本机处理，不上传云端。')),
          h('div', { className: 'vss-chips' },
            h('span', { className: 'vss-chip' }, h(Icon, { name: 'check', size: 12 }), T('支持 MP4 / MOV / WebM / MKV / M4V / AVI')),
            h('span', { className: 'vss-chip' }, h(Icon, { name: 'check', size: 12 }), T('透明 PNG 序列帧')),
            h('span', { className: 'vss-chip' }, h(Icon, { name: 'check', size: 12 }), T('分状态图集 + Atlas JSON')),
            h('span', { className: 'vss-chip' }, h(Icon, { name: 'check', size: 12 }), T('最大 {n0} MB', { n0: maxMb })),
          ),
          h('div', { className: 'vss-hero-actions' },
            h('button', {
              type: 'button', className: 'vss-btn vss-btn--primary',
              onClick: (event) => { event.stopPropagation(); if (!uploading) onChoose(); },
              disabled: uploading,
            }, uploading ? h('span', { className: 'vss-spinner' }) : h(Icon, { name: 'upload', size: 15 }), T(uploading ? '正在上传视频…' : '选择视频')),
            h('span', { className: 'vss-hint' }, T('本地 FFmpeg 抽帧 · Python 抠像 · 无云端上传')),
          ),
          h('div', { className: 'vss-env', title: envText },
            health ? h('span', { className: 'vss-dot', 'data-ok': caps?.ok ? 'true' : 'false' }) : h('span', { className: 'vss-spinner' }),
            h('span', null, envText),
          ),
        ),
        projects.length > 0 && h('div', { className: 'vss-recent' },
          h('p', { className: 'vss-recent-title' }, T('最近项目')),
          h('div', { className: 'vss-recent-list' }, projects.map((item) => h('button', {
            key: item.id, type: 'button', className: 'vss-recent-item', onClick: () => onOpen(item.id),
          },
            h('span', { className: 'vss-recent-thumb' }, item.thumbnail && h('img', { src: mediaUrl(item.id, item.thumbnail, item.updatedAt), alt: '' })),
            h('span', { className: 'vss-recent-text' },
              h('span', { className: 'vss-recent-name' }, item.name),
              h('span', { className: 'vss-recent-meta' }, item.status?.state === 'running'
                ? T('提取中')
                : `${formatSeconds(item.source?.duration)} · ${item.stateCount || 0} ${T('状态')} · ${formatDate(item.updatedAt)}`),
            ),
          ))),
        ),
      );
    }

    function SettingsPanel({ project, draft, setDraftField, health, limits, busy, running, exporting, onAnalyze }) {
      const source = project.source || {};
      const duration = Number(source.duration) || 0;
      const start = Math.max(0, Number(draft.startSec) || 0);
      const rawEnd = draft.endSec === null || draft.endSec === undefined || draft.endSec === '' ? duration : Number(draft.endSec);
      const end = Math.min(duration, Math.max(start + 0.05, Number.isFinite(rawEnd) ? rawEnd : duration));
      const clipDuration = Math.max(0.05, end - start);
      const maxFrames = Math.max(4, Math.min(Number(limits?.maxFrames) || 200, Number(draft.maxFrames) || 120));
      const requestedFps = Math.max(0.5, Number(draft.fps) || 8);
      const sampleFps = Math.min(requestedFps, Math.max(0.1, maxFrames / clipDuration));
      const estimated = Math.max(1, Math.min(maxFrames, Math.ceil(clipDuration * sampleFps - 1e-6) || 1));
      const edges = [256, 320, 384, 512, 640, 768, 1024].filter((value) => value <= (limits?.maxEdge || 1024));
      if (!edges.includes(Number(draft.maxEdge))) edges.push(Number(draft.maxEdge));
      edges.sort((a, b) => a - b);
      const disabled = running || busy === 'analyze' || busy === 'delete' || exporting;
      const cv2 = health?.capabilities?.python?.cv2;
      const persisted = { ...DEFAULT_CONFIG, ...(project.config || {}), endSec: project.config?.endSec ?? project.source?.duration };
      const dirty = ['fps', 'maxFrames', 'maxEdge', 'startSec', 'endSec', 'matteMode', 'bgColor', 'tolerance', 'feather', 'despill', 'cleanup', 'sensitivity']
        .some((key) => {
          const a = draft[key];
          const b = persisted[key];
          if (typeof a === 'boolean' || typeof b === 'boolean') return Boolean(a) !== Boolean(b);
          const na = Number(a);
          const nb = Number(b);
          if (Number.isFinite(na) && Number.isFinite(nb)) return Math.abs(na - nb) > 1e-9;
          return String(a) !== String(b);
        });
      const numberField = (key, min, max, step) => ({
        type: 'number', className: 'vss-input', min, max, step: step || 1,
        value: draft[key] ?? '', disabled,
        onChange: (event) => {
          const value = Number(event.target.value);
          if (Number.isFinite(value)) setDraftField({ [key]: value });
        },
        onBlur: () => {
          const value = Number(draft[key]);
          if (!Number.isFinite(value)) setDraftField({ [key]: DEFAULT_CONFIG[key] });
        },
      });
      const label = (text, value) => h('span', { className: 'vss-field-label' },
        h('span', null, text),
        value !== undefined && h('span', { className: 'vss-field-value' }, value),
      );
      return h('div', { className: 'vss-card' },
        h('div', { className: 'vss-card-head' },
          h('h2', { className: 'vss-card-title' }, h(Icon, { name: 'film', size: 15 }), T('源视频')),
          h('div', { className: 'vss-top-actions' },
            project.analysis && h('span', { className: 'vss-badge vss-badge--brand' }, `${project.analysis.frameCount} ${T('帧')}`),
            dirty && h('span', { className: 'vss-badge vss-badge--warn' }, T('有未应用的设置')),
          ),
        ),
        h('div', { className: 'vss-source-name', title: source.originalName }, source.originalName),
        h('div', { className: 'vss-meta-grid' },
          h('div', { className: 'vss-meta-item' }, h('span', { className: 'vss-meta-label' }, T('时长')), h('span', { className: 'vss-meta-value' }, formatDuration(duration))),
          h('div', { className: 'vss-meta-item' }, h('span', { className: 'vss-meta-label' }, T('分辨率')), h('span', { className: 'vss-meta-value' }, `${source.width}×${source.height}`)),
          h('div', { className: 'vss-meta-item' }, h('span', { className: 'vss-meta-label' }, T('原帧率')), h('span', { className: 'vss-meta-value' }, `${source.fps} fps`)),
          h('div', { className: 'vss-meta-item' }, h('span', { className: 'vss-meta-label' }, T('大小')), h('span', { className: 'vss-meta-value' }, formatBytes(source.size))),
        ),
        h('div', { className: 'vss-form' },
          h('div', { className: 'vss-section-title' }, T('抽帧采样')),
          h('div', { className: 'vss-grid2' },
            h('label', { className: 'vss-field' }, label(T('采样帧率')), h('div', { className: 'vss-input', style: { display: 'flex', alignItems: 'center', padding: 0, overflow: 'hidden' } },
              h('input', { ...numberField('fps', 0.5, 24, 0.5), style: { border: 'none', background: 'transparent', outline: 'none', width: '100%', height: '100%', padding: '0 8px', color: 'inherit', font: 'inherit', minWidth: 0 } }),
              h('span', { className: 'vss-hint', style: { paddingRight: 8, whiteSpace: 'nowrap' } }, 'fps'),
            )),
            h('label', { className: 'vss-field' }, label(T('最大帧数')), h('input', { ...numberField('maxFrames', 4, limits?.maxFrames || 200, 1) })),
          ),
          h('label', { className: 'vss-field' }, label(T('画面长边')), h('select', {
            className: 'vss-select', value: draft.maxEdge, disabled,
            onChange: (event) => setDraftField({ maxEdge: Number(event.target.value) }),
          }, edges.map((value) => h('option', { key: value, value }, `${value} px`)))),
          h('div', { className: 'vss-field' },
            label(T('片段范围（秒）')),
            h('div', { className: 'vss-grid2' },
              h('label', { className: 'vss-field' }, h('span', { className: 'vss-hint' }, T('开始')), h('input', { ...numberField('startSec', 0, duration, 0.1) })),
              h('label', { className: 'vss-field' }, h('span', { className: 'vss-hint' }, T('结束')), h('input', { ...numberField('endSec', 0, duration, 0.1) })),
            ),
          ),
          h('p', { className: 'vss-hint' },
            T('约 {n0} 帧 · 实际采样 {n1} fps', { n0: estimated, n1: sampleFps.toFixed(2) }),
            sampleFps < requestedFps - 0.001 && h('span', { style: { display: 'block', color: 'var(--dsw-alias-state-warn-primary)' } }, T('已按最大帧数自动降采样')),
          ),
          h('div', { className: 'vss-section-title' }, T('角色抠像')),
          h('label', { className: 'vss-field' }, label(T('抠像方式')),
            h('select', {
              className: 'vss-select', value: draft.matteMode, disabled,
              onChange: (event) => setDraftField({ matteMode: event.target.value }),
            }, MATTE_MODES.map(([value, text]) => h('option', { key: value, value }, T(text)))),
          ),
          draft.matteMode === 'grabcut' && cv2 === false && h('p', { className: 'vss-hint' },
            T('主体识别需要 OpenCV，当前环境{status}。', { status: T('未安装') })),
          (draft.matteMode === 'auto' || draft.matteMode === 'chroma') && h('div', { className: 'vss-field' },
            label(T('背景色')),
            h('div', { className: 'vss-color-row' },
              h('input', {
                type: 'color', className: 'vss-color-input', value: draft.bgColor, disabled,
                'aria-label': T('背景色'),
                onChange: (event) => setDraftField({ bgColor: event.target.value }),
              }),
              h('span', { className: 'vss-color-code' }, String(draft.bgColor || '').toUpperCase()),
            ),
            h('p', { className: 'vss-hint' }, T('仅纯色/绿幕模式使用；智能模式检测到绿幕时会自动吸取边框色。')),
          ),
          h('label', { className: 'vss-field' },
            label(T('颜色容差'), Number(draft.tolerance).toFixed(2)),
            h('input', {
              type: 'range', className: 'vss-range', min: 0.02, max: 0.6, step: 0.01, value: draft.tolerance, disabled,
              onChange: (event) => setDraftField({ tolerance: Number(event.target.value) }),
            }),
          ),
          h('label', { className: 'vss-field' },
            label(T('边缘羽化'), `${Number(draft.feather).toFixed(1)} px`),
            h('input', {
              type: 'range', className: 'vss-range', min: 0, max: 6, step: 0.1, value: draft.feather, disabled,
              onChange: (event) => setDraftField({ feather: Number(event.target.value) }),
            }),
          ),
          h('label', { className: 'vss-check' },
            h('input', { type: 'checkbox', checked: draft.despill !== false, disabled, onChange: (event) => setDraftField({ despill: event.target.checked }) }),
            T('去绿溢色'),
          ),
          h('label', { className: 'vss-check' },
            h('input', { type: 'checkbox', checked: draft.cleanup !== false, disabled, onChange: (event) => setDraftField({ cleanup: event.target.checked }) }),
            T('清除细小噪点'),
          ),
          h('p', { className: 'vss-hint' }, T('复杂实拍背景建议使用「主体识别」；纯色背景可用「纯色 / 绿幕」并微调颜色与容差。')),
          h('button', {
            type: 'button', className: 'vss-btn vss-btn--primary vss-btn--full', onClick: onAnalyze,
            disabled,
          }, (busy === 'analyze' || running) ? h('span', { className: 'vss-spinner' }) : h(Icon, { name: 'sparkles', size: 15 }),
          T((busy === 'analyze' || running) ? '正在提取…' : (project.analysis ? '应用设置并重新提取' : '提取角色与关键帧'))),
          h('p', { className: 'vss-hint' }, T('全部在本机处理，结果保存在本地项目目录。')),
        ),
      );
    }

    function PreviewPanel({ project, analysis, activeFrame, onFrameChange, showRaw, onShowRaw }) {
      const frames = analysis.frames || [];
      if (frames.length === 0) return null;
      const index = Math.max(0, Math.min(frames.length - 1, activeFrame));
      const frame = frames[index];
      const matteUsed = analysis.matteUsed || 'none';
      const rawAllowed = matteUsed !== 'none';
      const viewRaw = showRaw && rawAllowed;
      const usedLabel = MATTE_MODES.find(([value]) => value === matteUsed)?.[1] || matteUsed;
      const version = `${analysis.createdAt}-${frame.index}-${viewRaw ? 'r' : 'c'}`;
      const src = mediaUrl(project.id, viewRaw ? frame.raw : frame.file, version);
      const motion = Math.max(0, Math.min(1, Number(frame.motion) || 0));
      return h('section', { className: 'vss-card' },
        h('div', { className: 'vss-card-head' },
          h('h2', { className: 'vss-card-title' }, h(Icon, { name: 'sparkles', size: 15 }), T('角色预览')),
          rawAllowed
            ? h('div', { className: 'vss-seg', role: 'group', 'aria-label': T('角色预览') },
              h('button', { type: 'button', 'data-active': viewRaw ? 'true' : 'false', 'aria-pressed': viewRaw, onClick: () => onShowRaw(true) }, T('原片')),
              h('button', { type: 'button', 'data-active': !viewRaw ? 'true' : 'false', 'aria-pressed': !viewRaw, onClick: () => onShowRaw(false) }, T('抠像')),
            )
            : h('span', { className: 'vss-badge' }, T('原片保留')),
        ),
        h('div', { className: 'vss-preview-grid' },
          h('div', null,
            h('div', { className: 'vss-stage' },
              h('span', { className: 'vss-stage-pill' }, T('帧 {n0} / {n1}', { n0: index + 1, n1: frames.length }), ' · ', frame.time.toFixed(2), 's'),
              h('img', {
                src, alt: viewRaw ? `${T('原片')} ${index + 1}` : `${T('抠像')} ${index + 1}`,
                draggable: false, 'data-testid': 'vss-main-preview',
              }),
            ),
            h('div', { className: 'vss-controls' },
              h('button', {
                type: 'button', className: 'vss-btn vss-btn--icon vss-btn--sm', disabled: index <= 0,
                'aria-label': T('上一帧'), title: T('上一帧'), onClick: () => onFrameChange(index - 1),
              }, h(Icon, { name: 'left', size: 15 })),
              h('input', {
                type: 'range', className: 'vss-range', min: 0, max: frames.length - 1, step: 1, value: index,
                'aria-label': T('帧 {n0} / {n1}', { n0: index + 1, n1: frames.length }),
                onChange: (event) => onFrameChange(Number(event.target.value)),
              }),
              h('button', {
                type: 'button', className: 'vss-btn vss-btn--icon vss-btn--sm', disabled: index >= frames.length - 1,
                'aria-label': T('下一帧'), title: T('下一帧'), onClick: () => onFrameChange(index + 1),
              }, h(Icon, { name: 'right', size: 15 })),
            ),
          ),
          h('div', { className: 'vss-preview-info' },
            h('div', { className: 'vss-preview-big' }, `#${String(index + 1).padStart(2, '0')}`, h('small', null, `${frame.time.toFixed(2)}s`)),
            h('div', { className: 'vss-preview-badges' },
              frame.keyframe
                ? h('span', { className: 'vss-badge vss-badge--brand' }, `◆ ${T('关键帧')}`)
                : h('span', { className: 'vss-badge' }, `◇ ${T('普通帧')}`),
              h('span', { className: 'vss-badge' }, T(usedLabel)),
            ),
            h('div', { className: 'vss-preview-stats' },
              h('div', null,
                h('div', { className: 'vss-stat-row' }, h('span', null, T('动作强度')), h('strong', null, `${Math.round(motion * 100)}%`)),
                h('div', { className: 'vss-mini-bar' }, h('span', { style: { width: `${Math.round(motion * 100)}%` } })),
              ),
              h('div', { className: 'vss-stat-row' }, h('span', null, T('角色覆盖率')), h('strong', null, `${(Math.max(0, Number(frame.coverage) || 0) * 100).toFixed(1)}%`)),
            ),
            analysis.warnings && analysis.warnings.length > 0 && h('div', { className: 'vss-warnings' },
              h(Icon, { name: 'alert', size: 14 }),
              h('ul', null, analysis.warnings.map((warning, warningIndex) => h('li', { key: warningIndex }, backendText(warning)))),
            ),
          ),
        ),
      );
    }

    function TimelinePanel({
      project, analysis, activeFrame, onSelectFrame, showRaw, onToggleKey,
      filmFilter, setFilmFilter, onSelectState, selectedStateId, keyLocked,
    }) {
      const frames = analysis.frames || [];
      const states = analysis.states || [];
      const keyCount = frames.filter((frame) => frame.keyframe === true).length;
      const visibleFrames = filmFilter === 'keys' ? frames.filter((frame) => frame.keyframe === true) : frames;
      const activeCellRef = useRef(null);
      useEffect(() => {
        const cell = activeCellRef.current;
        if (cell && typeof cell.scrollIntoView === 'function') {
          cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }, [activeFrame, filmFilter]);
      return h('section', { className: 'vss-card' },
        h('div', { className: 'vss-card-head' },
          h('div', { className: 'vss-timeline-meta' },
            h('h2', { className: 'vss-card-title' }, h(Icon, { name: 'film', size: 15 }), T('动作时间线')),
            h('span', { className: 'vss-hint' }, T('采样 {n0} 帧 · 关键帧 {n1}', { n0: frames.length, n1: keyCount })),
          ),
          h('div', { className: 'vss-seg', role: 'group', 'aria-label': T('动作时间线') },
            h('button', { type: 'button', 'data-active': filmFilter === 'all' ? 'true' : 'false', 'aria-pressed': filmFilter === 'all', onClick: () => setFilmFilter('all') }, T('全部帧')),
            h('button', { type: 'button', 'data-active': filmFilter === 'keys' ? 'true' : 'false', 'aria-pressed': filmFilter === 'keys', onClick: () => setFilmFilter('keys') }, T('仅关键帧')),
          ),
        ),
        h('div', { className: 'vss-ribbon', role: 'group', 'aria-label': T('游戏状态编排') },
          states.map((state) => h('button', {
            key: state.id, type: 'button', className: 'vss-ribbon-seg',
            style: { '--vss-state-color': state.color || PRESET_META[state.preset]?.color || '#7b8794', flexGrow: Math.max(1, state.end - state.start + 1) },
            'data-selected': state.id === selectedStateId ? 'true' : 'false',
            title: `${displayStateName(state)} · ${T('第 {n0}–{n1} 帧', { n0: state.start + 1, n1: state.end + 1 })}`,
            onClick: () => onSelectState(state),
          }, displayStateName(state))),
        ),
        h('div', { className: 'vss-film', role: 'list', 'aria-label': T('动作时间线') },
          visibleFrames.map((frame) => h('div', {
            key: frame.index, className: 'vss-frame', role: 'listitem',
            ref: frame.index === activeFrame ? activeCellRef : undefined,
            'data-active': frame.index === activeFrame ? 'true' : 'false',
          },
            h('button', {
              type: 'button', className: 'vss-key-btn', 'data-on': frame.keyframe ? 'true' : 'false',
              'aria-pressed': frame.keyframe === true,
              disabled: keyLocked === true,
              'aria-label': T(frame.keyframe ? '取消关键帧' : '标记为关键帧'),
              title: T(frame.keyframe ? '取消关键帧' : '标记为关键帧'),
              onClick: () => onToggleKey(frame.index),
            }, h(Icon, { name: 'key', size: 12, filled: frame.keyframe === true })),
            h('button', {
              type: 'button', className: 'vss-frame-select',
              'aria-label': T('帧 {n0} / {n1}', { n0: frame.index + 1, n1: frames.length }),
              'aria-pressed': frame.index === activeFrame,
              onClick: () => onSelectFrame(frame.index),
            },
              h('div', { className: 'vss-frame-img' },
                h('img', {
                  src: mediaUrl(project.id, showRaw ? frame.thumbRaw : frame.thumb, `${analysis.createdAt}-${frame.index}-${showRaw ? 'r' : 'c'}`),
                  alt: '', loading: 'lazy', draggable: false,
                }),
              ),
              h('div', { className: 'vss-frame-no' }, `#${frame.index + 1}`),
              h('div', { className: 'vss-frame-time' }, `${frame.time.toFixed(2)}s`),
            ),
          )),
        ),
        visibleFrames.length === 0 && h('div', { className: 'vss-hint', style: { display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0' } },
          T(filmFilter === 'keys' && frames.length > 0 ? '当前没有关键帧' : '还没有可预览的帧，请先提取角色。'),
          filmFilter === 'keys' && frames.length > 0 && h('button', {
            type: 'button', className: 'vss-btn vss-btn--sm', onClick: () => setFilmFilter('all'),
          }, T('查看全部帧')),
        ),
        h('div', { className: 'vss-timeline-foot' },
          h('span', { className: 'vss-hint' }, T('点击帧查看，点 ◆ 标记或取消关键帧')),
          h('span', { className: 'vss-badge' }, filmFilter === 'keys' ? T('仅关键帧') : T('全部帧')),
        ),
      );
    }

    function StatesPanel({
      project, analysis, draft, setDraftField, states, selectedState, previewFrames, previewStep, previewPlaying,
      togglePreviewPlay, activeFrame, exportConfig, busy, savingStates, savingKey, exporting, canUndo,
      actions,
    }) {
      const frames = analysis.frames || [];
      const previewIndex = previewFrames.length > 0 ? Math.min(previewStep % previewFrames.length, previewFrames.length - 1) : 0;
      const previewFrame = previewFrames[previewIndex] || frames[selectedState?.start ?? 0];
      const disabledAll = busy === 'resegment' || busy === 'delete' || exporting || analysis.frames.length <= 1;
      const locked = busy === 'delete' || exporting;
      return h('section', { className: 'vss-card' },
        h('div', { className: 'vss-card-head' },
          h('div', null,
            h('h2', { className: 'vss-card-title' }, h(Icon, { name: 'sparkles', size: 15 }), T('游戏状态编排')),
            h('p', { className: 'vss-hint', style: { marginTop: 3 } }, T('自动识别结果仅作起点：可重命名、选择类型、拆分与合并边界。')),
          ),
          h('div', { className: 'vss-timeline-meta' },
            savingStates && h('span', { className: 'vss-badge vss-badge--brand' }, h('span', { className: 'vss-spinner', style: { width: 9, height: 9, borderWidth: 1.5 } }), T('保存中…')),
            !savingStates && savingKey === 'saved' && h('span', { className: 'vss-badge vss-badge--ok' }, h(Icon, { name: 'check', size: 11 }), T('已保存')),
          ),
        ),
        h('div', { className: 'vss-state-toolbar' },
          h('label', { className: 'vss-slider-inline' },
            h('span', { style: { whiteSpace: 'nowrap' } }, T('关键帧灵敏度')),
            h('input', {
              type: 'range', className: 'vss-range', min: 0.05, max: 1, step: 0.05, value: draft.sensitivity,
              disabled: disabledAll || busy === 'analyze',
              onChange: (event) => setDraftField({ sensitivity: Number(event.target.value) }),
            }),
            h('span', { className: 'vss-field-value', style: { minWidth: 32, textAlign: 'right' } }, `${Math.round(Number(draft.sensitivity) * 100)}%`),
          ),
          h('button', {
            type: 'button', className: 'vss-btn vss-btn--sm', onClick: actions.resegment,
            disabled: disabledAll || busy === 'analyze' || savingStates,
            title: T('重新自动拆解'),
          }, (busy === 'resegment') && h('span', { className: 'vss-spinner' }), T('重新自动拆解')),
          canUndo && h('button', {
            type: 'button', className: 'vss-btn vss-btn--sm vss-btn--quiet', onClick: actions.undoStates,
            disabled: locked || busy === 'resegment' || savingStates,
          }, T('撤销上一步')),
        ),
        h('div', { className: 'vss-state-layout' },
          h('div', { className: 'vss-state-list' },
            states.map((state, stateIndex) => {
              const isSelected = selectedState?.id === state.id;
              const stateFrames = frames.slice(state.start, state.end + 1);
              const keyCount = stateFrames.filter((frame) => frame.keyframe).length;
              const canSplit = activeFrame > state.start && activeFrame <= state.end;
              const shownName = displayStateName(state);
              return h('div', {
                key: state.id, className: 'vss-state-row', 'data-selected': isSelected ? 'true' : 'false',
                style: { '--vss-state-color': state.color || PRESET_META[state.preset]?.color || '#7b8794' },
                onClick: (event) => {
                  const tag = event.target?.tagName;
                  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'LABEL' || tag === 'OPTION') return;
                  actions.selectState(state, false);
                },
              },
                h('div', { className: 'vss-state-top' },
                  h('span', { className: 'vss-state-dot' }),
                  h('input', {
                    className: 'vss-input vss-state-name', value: shownName,
                    'aria-label': T('状态名称'), disabled: locked,
                    onChange: (event) => actions.renameStateLocal(state.id, event.target.value),
                    onBlur: actions.saveStates,
                    onKeyDown: (event) => { if (event.key === 'Enter') event.currentTarget.blur(); },
                  }),
                  h('select', {
                    className: 'vss-select vss-state-preset', value: state.preset, disabled: locked,
                    'aria-label': T('状态类型'),
                    onChange: (event) => actions.changePreset(state.id, event.target.value),
                  }, PRESET_ORDER.map((preset) => h('option', { key: preset, value: preset }, T(PRESET_META[preset].label)))),
                  h('button', {
                    type: 'button', className: 'vss-btn vss-btn--sm vss-btn--quiet',
                    onClick: () => actions.selectState(state, true),
                  }, T('定位')),
                ),
                h('div', { className: 'vss-state-meta-line' },
                  h('strong', null, T('第 {n0}–{n1} 帧', { n0: state.start + 1, n1: state.end + 1 })),
                  h('span', { className: 'vss-sep' }, '·'),
                  h('span', null, T('{n0}/{n1} 关键帧', { n0: keyCount, n1: stateFrames.length })),
                  h('label', { className: 'vss-inline-fps' },
                    T('帧率'),
                    h('input', {
                      type: 'number', className: 'vss-input vss-input--tiny', min: 1, max: 60, step: 1, value: state.fps,
                      'aria-label': T('帧率'), disabled: locked,
                      onChange: (event) => actions.setFpsLocal(state.id, Number(event.target.value)),
                      onBlur: actions.saveStates,
                    }),
                    'fps',
                  ),
                  h('label', { className: 'vss-check', style: { marginLeft: 4, fontSize: 11 } },
                    h('input', {
                      type: 'checkbox', checked: state.loop !== false, disabled: locked,
                      onChange: (event) => actions.setLoop(state.id, event.target.checked),
                    }),
                    T('循环'),
                  ),
                ),
                h('div', { className: 'vss-state-actions' },
                  h('button', {
                    type: 'button', className: 'vss-btn vss-btn--sm vss-btn--quiet', disabled: !canSplit || locked,
                    title: canSplit ? T('当前帧拆分') : T('先选中该状态内不是首帧的一帧，再拆分'),
                    onClick: () => actions.splitState(state.id),
                  }, T('当前帧拆分')),
                  h('button', {
                    type: 'button', className: 'vss-btn vss-btn--sm vss-btn--quiet', disabled: stateIndex === 0 || locked,
                    onClick: () => actions.mergePrev(state.id),
                  }, T('与上项合并')),
                  h('button', {
                    type: 'button', className: 'vss-btn vss-btn--sm vss-btn--quiet', disabled: stateIndex === states.length - 1 || locked,
                    onClick: () => actions.mergeNext(state.id),
                  }, T('与下项合并')),
                  h('button', {
                    type: 'button', className: 'vss-btn vss-btn--sm vss-btn--danger-quiet', disabled: states.length <= 1 || locked,
                    style: { marginLeft: 'auto' },
                    title: T('删除该状态并将其帧并入相邻状态（可撤销）'),
                    onClick: () => actions.removeState(state.id),
                  }, T('删除并合并')),
                ),
              );
            }),
          ),
          selectedState && h('div', { className: 'vss-state-preview' },
            h('div', { className: 'vss-preview-title-row' },
              h('span', { className: 'vss-preview-title' }, T('状态预览')),
              h('span', { className: 'vss-preview-name', title: displayStateName(selectedState) }, displayStateName(selectedState)),
            ),
            h('div', { className: 'vss-preview-stage' },
              h('span', { className: 'vss-preview-pill' }, T(exportConfig.keyOnly ? '关键帧序列' : '全部采样帧')),
              previewFrame && h('img', {
                src: mediaUrl(project.id, previewFrame.file, `${analysis.createdAt}-${previewFrame.index}-k`),
                alt: `${displayStateName(selectedState)} ${T('状态预览')}`, draggable: false,
              }),
            ),
            h('div', { className: 'vss-preview-foot' },
              h('button', {
                type: 'button', className: 'vss-btn vss-btn--sm',
                onClick: togglePreviewPlay,
                disabled: previewFrames.length <= 1,
                'aria-label': T(previewPlaying ? '暂停' : '播放'),
              }, h(Icon, { name: previewPlaying ? 'pause' : 'play', size: 12 }),
              T(previewPlaying ? '暂停' : '播放')),
              h('div', { className: 'vss-preview-foot-info' },
                `${previewIndex + 1}/${Math.max(1, previewFrames.length)} · ${selectedState.fps} fps`,
                h('br'),
                T(selectedState.loop !== false ? '循环' : '单次'),
              ),
            ),
            h('p', { className: 'vss-hint', style: { marginTop: 7 } }, T('预览按当前导出范围播放')),
          ),
        ),
      );
    }

    function ExportPanel({ project, analysis, exportConfig, setExportConfig, exporting, onExport }) {
      const states = analysis.states || [];
      const frames = analysis.frames || [];
      const totalFrames = states.reduce((sum, state) => sum + framesForState(state, frames, exportConfig.keyOnly).length, 0);
      const missingKeys = exportConfig.keyOnly
        ? states.filter((state) => !frames.slice(state.start, state.end + 1).some((frame) => frame.keyframe)).length
        : 0;
      const info = project.export;
      const configMatches = Boolean(info?.config)
        && ['keyOnly', 'trimMode', 'padding', 'columns'].every((key) => info.config[key] === exportConfig[key]);
      const stale = Boolean(info && !configMatches);
      const disabled = exporting || states.length === 0;
      const stateLabel = 'state';
      const paddingDisabled = exportConfig.trimMode === 'none';
      const update = (patch) => setExportConfig((current) => ({ ...current, ...patch }));
      const zipUrl = info ? `${API_BASE}/projects/${project.id}/exports/${info.id}/download` : null;
      const atlasUrl = info ? `${mediaUrl(project.id, `exports/${info.id}/files/atlas.json`)}?download=1` : null;
      return h('section', { className: 'vss-card' },
        h('div', { className: 'vss-card-head' },
          h('div', null,
            h('h2', { className: 'vss-card-title' }, h(Icon, { name: 'download', size: 15 }), T('导出序列帧')),
            h('p', { className: 'vss-hint', style: { marginTop: 3 } }, T('每个游戏状态独立打包为透明图集、帧 JSON 与单帧 PNG，并附总 Atlas。')),
          ),
          stale
            ? h('span', { className: 'vss-badge vss-badge--warn' }, T('配置已变更，需重新导出'))
            : info && h('span', { className: 'vss-badge vss-badge--ok' }, h(Icon, { name: 'check', size: 11 }), T('导出完成')),
        ),
        h('div', { className: 'vss-export-grid' },
          h('div', { className: 'vss-field', style: { gridColumn: '1 / -1' } },
            h('label', { className: 'vss-check' },
              h('input', {
                type: 'checkbox', checked: exportConfig.keyOnly !== false, disabled: exporting,
                onChange: (event) => update({ keyOnly: event.target.checked }),
              }),
              T('仅导出动作关键帧（推荐）'),
            ),
            h('p', { className: 'vss-hint vss-check-hint' }, T('关闭后导出该状态的全部采样帧。')),
          ),
          h('label', { className: 'vss-field' },
            h('span', { className: 'vss-field-label' }, T('裁剪方式')),
            h('select', {
              className: 'vss-select', value: exportConfig.trimMode, disabled: exporting,
              onChange: (event) => update({ trimMode: event.target.value }),
            }, TRIM_MODES.map(([value, text]) => h('option', { key: value, value }, T(text)))),
          ),
          h('div', { className: 'vss-grid2' },
            h('label', { className: 'vss-field' },
              h('span', { className: 'vss-field-label' }, T('透明边距')),
              h('input', {
                type: 'number', className: 'vss-input', min: 0, max: 24, step: 1, value: exportConfig.padding,
                disabled: exporting || paddingDisabled,
                onChange: (event) => { const value = Number(event.target.value); if (Number.isFinite(value)) update({ padding: value }); },
              }),
            ),
            h('label', { className: 'vss-field' },
              h('span', { className: 'vss-field-label' }, T('每行列数')),
              h('select', {
                className: 'vss-select', value: exportConfig.columns, disabled: exporting,
                onChange: (event) => update({ columns: Number(event.target.value) }),
              }, [[0, '自动'], [2, '2 列'], [3, '3 列'], [4, '4 列'], [5, '5 列'], [6, '6 列'], [8, '8 列'], [10, '10 列'], [12, '12 列'], [16, '16 列']].map(([value, text]) => h('option', { key: value, value }, T(text)))),
            ),
          ),
        ),
        h('p', { className: 'vss-hint', style: { marginTop: -5, marginBottom: 10 } }, T('若图集超过 8192px 安全尺寸会导出失败：请降低画面长边或最大帧数。')),
        missingKeys > 0 && h('p', { className: 'vss-hint', style: { marginBottom: 8, color: 'var(--dsw-alias-state-warn-primary)' } }, T('部分状态没有标记关键帧，将自动导出该状态的首尾帧。')),
        h('div', { className: 'vss-export-summary' },
          h('div', null,
            h('strong', null, T('{n0} 个状态 · {n1} 帧', { n0: states.length, n1: totalFrames })),
            h('span', { className: 'vss-hint', style: { display: 'block', marginTop: 2 } }, 'PNG + JSON + ZIP'),
          ),
          h('button', {
            type: 'button', className: 'vss-btn vss-btn--primary', onClick: onExport, disabled,
          }, exporting ? h('span', { className: 'vss-spinner' }) : h(Icon, { name: 'download', size: 15 }), T(exporting ? '导出中…' : '导出序列帧 ZIP')),
        ),
        exporting && h('p', { className: 'vss-hint', style: { marginTop: 8 } }, T('正在打包透明图集并压缩 ZIP，请稍候…')),
        info && h('div', { className: 'vss-export-result' },
          h('div', { className: 'vss-result-head' },
            h('div', null,
              h('div', { className: 'vss-result-title' }, h(Icon, { name: 'check', size: 16 }), T(stale ? '上次导出' : '导出完成')),
              h('div', { className: 'vss-result-meta' },
                `${project.name}.zip · ${formatBytes(info.zipBytes)} · ${info.totalStates} ${T('状态')} · ${info.totalFrames} ${T('帧')}`,
                h('br'),
                `${T('导出时间')} ${formatDate(info.createdAt)}`,
              ),
            ),
            h('div', { className: 'vss-result-actions' },
              h('a', { className: 'vss-btn vss-btn--primary', href: zipUrl, download: `${project.name}.zip` }, h(Icon, { name: 'download', size: 14 }), T('下载 ZIP')),
              h('a', { className: 'vss-btn', href: atlasUrl, download: 'atlas.json' }, T('下载 Atlas JSON')),
            ),
          ),
          h('div', { className: 'vss-sheet-grid' },
            (info.states || []).map((state) => {
              const sheetUrl = mediaUrl(project.id, `exports/${info.id}/files/${state.sheet.file}`, info.id);
              return h('a', {
                key: state.key, className: 'vss-sheet-card', href: sheetUrl, target: '_blank', rel: 'noreferrer',
                title: T('查看透明图集'),
              },
                h('div', { className: 'vss-sheet-img' },
                  h('img', { src: sheetUrl, alt: `${displayStateName(state)} ${T('图集')}`, loading: 'lazy', draggable: false }),
                ),
                h('div', { className: 'vss-sheet-meta' },
                  h('strong', null, displayStateName(state)),
                  h('span', null, `${state.frameCount} ${T('帧')} · ${state.sheet.columns}×${state.sheet.rows} · ${state.fps} fps`),
                ),
              );
            }),
          ),
        ),
      );
    }

    function ConfirmDialog({ project, busy, onCancel, onConfirm }) {
      const dialogRef = useRef(null);
      const cancelRef = useRef(onCancel);
      cancelRef.current = onCancel;
      const busyRef = useRef(busy);
      busyRef.current = busy;
      useEffect(() => {
        const previous = document.activeElement;
        const dialog = dialogRef.current;
        const focusable = () => (dialog ? Array.from(dialog.querySelectorAll('button:not([disabled])')) : []);
        const first = focusable()[0];
        if (first && typeof first.focus === 'function') first.focus();
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            if (!busyRef.current) cancelRef.current();
            return;
          }
          if (event.key !== 'Tab') return;
          const list = focusable();
          if (list.length === 0) return;
          const index = list.indexOf(document.activeElement);
          if (event.shiftKey && index <= 0) {
            event.preventDefault();
            list[list.length - 1].focus();
          } else if (!event.shiftKey && index === list.length - 1) {
            event.preventDefault();
            list[0].focus();
          }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => {
          document.removeEventListener('keydown', onKeyDown);
          if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
            try { previous.focus(); } catch { /* previous control may have unmounted */ }
          }
        };
      }, []);
      return h('div', {
        className: 'vss-modal-backdrop',
        onMouseDown: (event) => { if (event.target === event.currentTarget && !busy) onCancel(); },
      },
        h('div', { ref: dialogRef, className: 'vss-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'vss-confirm-title' },
          h('h3', { id: 'vss-confirm-title' }, T('删除项目？')),
          h('p', null, T('将删除「{n0}」的视频、提取帧、状态编排和导出文件，无法恢复。', { n0: project.name })),
          h('div', { className: 'vss-modal-actions' },
            h('button', { type: 'button', className: 'vss-btn', onClick: onCancel, disabled: busy }, T('取消')),
            h('button', { type: 'button', className: 'vss-btn vss-btn--danger', onClick: onConfirm, disabled: busy },
              busy && h('span', { className: 'vss-spinner' }), T('确认删除')),
          ),
        ),
      );
    }

    function StudioApp() {
      useLang();
      const [health, setHealth] = useState(null);
      const [projects, setProjects] = useState([]);
      const [projectsLoading, setProjectsLoading] = useState(true);
      const [activeId, setActiveId] = useState(null);
      const activeIdRef = useRef(null);
      const skipNextLoadRef = useRef(null);
      const [project, setProject] = useState(null);
      const projectRef = useRef(null);
      projectRef.current = project;
      const [loadingProject, setLoadingProject] = useState(false);
      const [uploading, setUploading] = useState(false);
      const [busy, setBusy] = useState(null);
      const [notice, setNotice] = useState(null);
      const [dragActive, setDragActive] = useState(false);
      const dragDepth = useRef(0);
      const fileInputRef = useRef(null);
      const [confirmDelete, setConfirmDelete] = useState(false);
      const [draft, setDraft] = useState(() => ({ ...DEFAULT_CONFIG }));
      const [nameDraft, setNameDraft] = useState('');
      const [activeFrame, setActiveFrame] = useState(0);
      const [selectedStateId, setSelectedStateId] = useState(null);
      const [showRaw, setShowRaw] = useState(false);
      const [filmFilter, setFilmFilter] = useState('all');
      const [previewPlaying, setPreviewPlaying] = useState(false);
      const [previewStep, setPreviewStep] = useState(0);
      const [exportConfig, setExportConfig] = useState(() => ({ ...DEFAULT_EXPORT }));
      const [exporting, setExporting] = useState(false);
      const [savingStates, setSavingStates] = useState(false);
      const [savingKey, setSavingKey] = useState(null);
      const loadedIdRef = useRef(null);
      const loadedAnalysisKeyRef = useRef(null);
      const stateVersionRef = useRef(0);
      const saveQueueRef = useRef(Promise.resolve());
      const pendingSavesRef = useRef(0);
      const lastStateUndoRef = useRef(null);
      const [canUndo, setCanUndo] = useState(false);

      const limits = health?.limits || { maxUploadMb: 512, maxFrames: 200, maxEdge: 1024, maxDurationSec: 300 };
      useEffect(() => { activeIdRef.current = activeId; }, [activeId]);
      useEffect(() => {
        if (!notice || notice.kind === 'error') return undefined;
        const timer = setTimeout(() => setNotice(null), 5200);
        return () => clearTimeout(timer);
      }, [notice]);

      const draftFromProject = (p) => ({
        ...DEFAULT_CONFIG,
        ...(p.config || {}),
        startSec: p.config?.startSec ?? 0,
        endSec: p.config?.endSec ?? p.source?.duration,
      });
      const summaryFromProject = (p) => ({
        id: p.id, name: p.name, createdAt: p.createdAt, updatedAt: p.updatedAt, status: p.status, source: p.source,
        frameCount: p.analysis?.frameCount || 0,
        stateCount: p.analysis?.states?.length || 0,
        keyframeCount: p.analysis?.frames?.filter((frame) => frame.keyframe).length || 0,
        thumbnail: p.analysis?.frames?.[0]?.thumb || null,
        export: p.export ? { id: p.export.id, createdAt: p.export.createdAt, zipBytes: p.export.zipBytes } : null,
      });

      const refreshProjects = useCallback(async () => {
        try {
          const data = await api('/projects');
          setProjects(data.projects || []);
        } catch {
          // A background refresh failure should not interrupt the current editor.
        }
      }, []);

      const handleProjectData = useCallback((p, fullReset = false) => {
        if (!p) return;
        const nextKey = p.analysis?.createdAt ?? null;
        if (fullReset || loadedIdRef.current !== p.id) {
          loadedIdRef.current = p.id;
          loadedAnalysisKeyRef.current = nextKey;
          setDraft(draftFromProject(p));
          setNameDraft(p.name);
          setActiveFrame(0);
          setSelectedStateId(null);
          setShowRaw(false);
          setFilmFilter('all');
          setPreviewPlaying(false);
          setPreviewStep(0);
          setExportConfig(p.exportSettings ? { ...DEFAULT_EXPORT, ...p.exportSettings } : { ...DEFAULT_EXPORT });
          lastStateUndoRef.current = null;
          setCanUndo(false);
        } else if (nextKey !== loadedAnalysisKeyRef.current) {
          loadedAnalysisKeyRef.current = nextKey;
          setDraft(draftFromProject(p));
          setActiveFrame((frame) => (p.analysis ? Math.min(frame, Math.max(0, p.analysis.frameCount - 1)) : 0));
          setSelectedStateId((id) => (p.analysis?.states?.some((state) => state.id === id) ? id : null));
          setPreviewPlaying(false);
          setPreviewStep(0);
          lastStateUndoRef.current = null;
          setCanUndo(false);
        }
        setProject(p);
      }, []);

      useEffect(() => {
        let alive = true;
        (async () => {
          try {
            const data = await api('/health');
            if (alive) setHealth(data);
          } catch (error) {
            if (alive) setHealth({ capabilities: { ok: false, message: error.message } });
          }
          try {
            const data = await api('/projects');
            if (!alive) return;
            setProjects(data.projects || []);
            if (data.projects?.length > 0) setActiveId(data.projects[0].id);
          } catch (error) {
            if (alive) setNotice({ kind: 'error', text: T('无法读取项目列表：{n0}', { n0: error.message }) });
          } finally {
            if (alive) setProjectsLoading(false);
          }
        })();
        return () => { alive = false; };
      }, []);

      useEffect(() => {
        if (!activeId) {
          setProject(null);
          loadedIdRef.current = null;
          loadedAnalysisKeyRef.current = null;
          setLoadingProject(false);
          return undefined;
        }
        if (skipNextLoadRef.current === activeId) {
          skipNextLoadRef.current = null;
          setLoadingProject(false);
          return undefined;
        }
        let alive = true;
        const controller = new AbortController();
        setLoadingProject(true);
        setProject((previous) => (previous && previous.id === activeId ? previous : null));
        api(`/projects/${activeId}`, { signal: controller.signal }).then((data) => {
          if (!alive) return;
          handleProjectData(data.project, loadedIdRef.current !== data.project.id);
        }).catch((error) => {
          if (!alive || error.name === 'AbortError') return;
          setNotice({ kind: 'error', text: T('读取项目失败：{n0}', { n0: error.message }) });
        }).finally(() => {
          if (alive) setLoadingProject(false);
        });
        return () => { alive = false; controller.abort(); };
      }, [activeId, handleProjectData]);

      useEffect(() => {
        if (!project || project.status?.state !== 'running') return undefined;
        const id = project.id;
        const timer = setInterval(async () => {
          try {
            const data = await api(`/projects/${id}`);
            if (activeIdRef.current !== id) return;
            const next = data.project;
            handleProjectData(next);
            setProjects((previous) => previous.map((item) => (item.id === id ? { ...item, status: next.status, updatedAt: next.updatedAt } : item)));
            if (next.status?.state === 'ready') {
              setNotice({ kind: 'success', text: T('提取完成！可以查看关键帧并编排游戏状态了。') });
              void refreshProjects();
            } else if (next.status?.state === 'cancelled') {
              setNotice({ kind: 'info', text: T('任务已取消，可调整参数后重新提取。') });
              void refreshProjects();
            } else if (next.status?.state === 'error') {
              setNotice(null);
              void refreshProjects();
            }
          } catch {
            // Keep the progress banner alive across a transient polling failure.
          }
        }, 650);
        return () => clearInterval(timer);
      }, [project?.id, project?.status?.state, handleProjectData, refreshProjects]);

      const analysis = project?.analysis || null;
      const states = analysis?.states || [];
      const selectedState = states.find((state) => state.id === selectedStateId) || states[0] || null;
      const previewFrames = analysis && selectedState ? framesForState(selectedState, analysis.frames, exportConfig.keyOnly) : [];
      useEffect(() => {
        setPreviewStep(0);
        setPreviewPlaying(false);
      }, [selectedState?.id, exportConfig.keyOnly, analysis?.createdAt]);
      useEffect(() => {
        if (!previewPlaying || !selectedState || previewFrames.length <= 1) return undefined;
        const atEnd = previewStep >= previewFrames.length - 1;
        if (atEnd && selectedState.loop === false) {
          setPreviewPlaying(false);
          return undefined;
        }
        const nextStep = atEnd ? 0 : previewStep + 1;
        const delay = Math.max(33, 1000 / Math.max(0.5, Number(selectedState.fps) || 8));
        const timer = setTimeout(() => setPreviewStep(nextStep), delay);
        return () => clearTimeout(timer);
      }, [previewPlaying, previewStep, selectedState?.id, selectedState?.fps, selectedState?.loop, previewFrames.length]);
      const togglePreviewPlay = () => {
        if (!selectedState) return;
        if (!previewPlaying && selectedState.loop === false && previewStep >= previewFrames.length - 1) {
          setPreviewStep(0);
        }
        setPreviewPlaying(!previewPlaying);
      };

      const chooseFile = () => {
        if (uploading || busy === 'delete' || exporting) return;
        fileInputRef.current?.click();
      };

      const startAnalyze = async (id, settings) => {
        setBusy('analyze');
        setPreviewPlaying(false);
        try {
          const data = await api(`/projects/${id}/analyze`, jsonReq('POST', { settings }));
          if (activeIdRef.current === id) handleProjectData(data.project);
          void refreshProjects();
          return data.project;
        } catch (error) {
          setNotice({ kind: 'error', text: T('无法开始提取：{n0}', { n0: error.message }) });
          throw error;
        } finally {
          setBusy(null);
        }
      };

      const handleFile = async (file) => {
        if (!file || uploading) return;
        if (exporting) {
          setNotice({ kind: 'info', text: T('正在导出，请稍候完成后再导入新视频。') });
          return;
        }
        const name = String(file.name || 'video');
        const ext = name.split('.').pop().toLowerCase();
        if (!ALLOWED_EXT.includes(ext)) {
          setNotice({ kind: 'error', text: T('仅支持 MP4、M4V、MOV、WebM、MKV、AVI 视频文件。') });
          return;
        }
        if (!file.size) {
          setNotice({ kind: 'error', text: T('视频文件为空，请重新选择。') });
          return;
        }
        if (file.size > limits.maxUploadMb * 1024 * 1024) {
          setNotice({ kind: 'error', text: T('视频超过 {n0} MB 上限，请压缩或裁剪后再试。', { n0: limits.maxUploadMb }) });
          return;
        }
        setUploading(true);
        setConfirmDelete(false);
        setNotice({ kind: 'info', text: T('正在导入“{n0}”…', { n0: name }) });
        try {
          const data = await api('/projects/import', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/octet-stream',
              'X-File-Name': encodeURIComponent(name),
              'X-File-Type': file.type || 'application/octet-stream',
            },
            body: file,
          });
          const imported = data.project;
          setProjects((previous) => [summaryFromProject(imported), ...previous]);
          loadedIdRef.current = imported.id;
          loadedAnalysisKeyRef.current = null;
          activeIdRef.current = imported.id;
          skipNextLoadRef.current = imported.id;
          handleProjectData(imported, true);
          setActiveId(imported.id);
          setUploading(false);
          setNotice({ kind: 'info', text: T('已导入“{n0}”，正在提取角色…', { n0: imported.name }) });
          try {
            await startAnalyze(imported.id, draftFromProject(imported));
          } catch {
            // startAnalyze already surfaced a readable notice.
          }
        } catch (error) {
          setUploading(false);
          setNotice({ kind: 'error', text: T('视频导入失败：{n0}', { n0: error.message }) });
        }
      };

      const analyzeCurrent = async () => {
        const current = projectRef.current;
        if (!current || busy || exporting) return;
        setNotice(null);
        try {
          await startAnalyze(current.id, { ...draft });
        } catch {
          // Notice already shown.
        }
      };

      const cancelJob = async () => {
        const current = projectRef.current;
        if (!current || busy === 'cancel') return;
        setBusy('cancel');
        try {
          const data = await api(`/projects/${current.id}/cancel`, jsonReq('POST', {}));
          if (activeIdRef.current === current.id) handleProjectData(data.project);
          if (data.cancelled) setNotice({ kind: 'info', text: T('任务已取消，可调整参数后重新提取。') });
        } catch (error) {
          setNotice({ kind: 'error', text: T('提取失败：{n0}', { n0: error.message }) });
        } finally {
          setBusy(null);
        }
      };

      const commitProjectName = async () => {
        const current = projectRef.current;
        if (!current) return;
        const name = nameDraft.trim();
        if (!name) {
          setNotice({ kind: 'error', text: T('项目名称不能为空。') });
          setNameDraft(current.name);
          return;
        }
        if (name === current.name) return;
        try {
          const data = await api(`/projects/${current.id}`, jsonReq('PATCH', { name }));
          setProject((previous) => (previous && previous.id === current.id ? { ...previous, name: data.project.name } : previous));
          setProjects((previous) => previous.map((item) => (item.id === data.project.id ? { ...item, name: data.project.name } : item)));
          setNameDraft(data.project.name);
        } catch (error) {
          setNotice({ kind: 'error', text: error.message });
          setNameDraft(current.name);
        }
      };

      const handleDeleteConfirm = async () => {
        const current = projectRef.current;
        if (!current || busy === 'delete' || exporting) return;
        setBusy('delete');
        try {
          await api(`/projects/${current.id}`, { method: 'DELETE' });
          setConfirmDelete(false);
          loadedIdRef.current = null;
          loadedAnalysisKeyRef.current = null;
          setProject(null);
          const data = await api('/projects');
          setProjects(data.projects || []);
          activeIdRef.current = data.projects?.[0]?.id ?? null;
          setActiveId(activeIdRef.current);
          setNotice({ kind: 'success', text: T('项目已删除。') });
        } catch (error) {
          setNotice({ kind: 'error', text: T('删除失败：{n0}', { n0: error.message }) });
        } finally {
          setBusy(null);
        }
      };

      const enqueueSaveStates = useCallback((id, nextStates, version) => {
        pendingSavesRef.current += 1;
        setSavingStates(true);
        setSavingKey('saving');
        const run = saveQueueRef.current.catch(() => undefined).then(async () => {
          try {
            const data = await api(`/projects/${id}/states`, jsonReq('PUT', { states: nextStates }));
            if (activeIdRef.current === id && stateVersionRef.current === version) {
              handleProjectData(data.project);
              setSavingKey('saved');
            }
          } catch (error) {
            if (activeIdRef.current === id) {
              setNotice({ kind: 'error', text: T('保存状态失败：{n0}', { n0: error.message }) });
              if (stateVersionRef.current === version) {
                try {
                  const fresh = await api(`/projects/${id}`);
                  if (activeIdRef.current === id) handleProjectData(fresh.project);
                } catch {
                  // Keep the local view when the reload also fails.
                }
              }
            }
          } finally {
            pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
            if (pendingSavesRef.current === 0) setSavingStates(false);
          }
        });
        saveQueueRef.current = run;
      }, [handleProjectData]);

      const commitStates = (nextStates, options = {}) => {
        const current = projectRef.current;
        if (!current?.analysis) return;
        const id = current.id;
        const next = nextStates || current.analysis.states.map((state) => ({ ...state }));
        if (options.undoable !== false) {
          lastStateUndoRef.current = current.analysis.states.map((state) => ({ ...state }));
          setCanUndo(true);
        }
        stateVersionRef.current += 1;
        const version = stateVersionRef.current;
        setProject((previous) => (previous && previous.id === id && previous.analysis
          ? { ...previous, analysis: { ...previous.analysis, states: next }, export: null }
          : previous));
        enqueueSaveStates(id, next, version);
      };
      const patchStateLocal = (id, patch) => {
        setProject((previous) => {
          if (!previous?.analysis) return previous;
          return {
            ...previous,
            analysis: { ...previous.analysis, states: previous.analysis.states.map((state) => (state.id === id ? { ...state, ...patch } : state)) },
            export: null,
          };
        });
      };
      const stateActions = {
        resegment: async () => {
          const current = projectRef.current;
          if (!current || !current.analysis || busy || savingStates || exporting) return;
          setBusy('resegment');
          try {
            await saveQueueRef.current.catch(() => undefined);
            const data = await api(`/projects/${current.id}/resegment`, jsonReq('POST', { sensitivity: Number(draft.sensitivity) }));
            if (activeIdRef.current === current.id) handleProjectData(data.project);
            lastStateUndoRef.current = null;
            setCanUndo(false);
            setSavingKey(null);
            setNotice({ kind: 'success', text: T('关键帧识别完成，已重新生成状态候选。') });
          } catch (error) {
            setNotice({ kind: 'error', text: T('重新拆解失败：{n0}', { n0: error.message }) });
          } finally {
            setBusy(null);
          }
        },
        selectState: (state, locate) => {
          setSelectedStateId(state.id);
          if (locate) setActiveFrame(state.start);
          setPreviewStep(0);
        },
        renameStateLocal: (id, name) => {
          setSavingKey(null);
          patchStateLocal(id, { name });
        },
        saveStates: () => commitStates(),
        undoStates: () => {
          const snapshot = lastStateUndoRef.current;
          if (!snapshot) return;
          lastStateUndoRef.current = null;
          setCanUndo(false);
          setSelectedStateId((currentId) => (snapshot.some((state) => state.id === currentId) ? currentId : snapshot[0]?.id ?? null));
          setSavingKey(null);
          commitStates(snapshot.map((state) => ({ ...state })), { undoable: false });
        },
        changePreset: (id, preset) => {
          const current = projectRef.current?.analysis?.states || [];
          const next = current.map((state) => {
            if (state.id !== id) return state;
            const oldDefault = PRESET_META[state.preset]?.label;
            const meta = PRESET_META[preset] || PRESET_META.custom;
            const keepCustomName = state.name && state.name !== oldDefault;
            return {
              ...state, preset, color: meta.color,
              name: keepCustomName ? state.name : meta.label,
              loop: preset !== 'attack' && preset !== 'hurt',
            };
          });
          setSavingKey(null);
          commitStates(next);
        },
        setFpsLocal: (id, fps) => {
          setSavingKey(null);
          patchStateLocal(id, { fps: Math.max(1, Math.min(60, Number.isFinite(fps) ? fps : 1)) });
        },
        setLoop: (id, loop) => {
          const next = (projectRef.current?.analysis?.states || []).map((state) => (state.id === id ? { ...state, loop: Boolean(loop) } : state));
          setSavingKey(null);
          commitStates(next);
        },
        splitState: (id) => {
          const current = projectRef.current?.analysis?.states || [];
          const index = current.findIndex((state) => state.id === id);
          if (index < 0) return;
          const state = current[index];
          if (!(activeFrame > state.start && activeFrame <= state.end)) return;
          const newId = newStateId();
          const defaultLabel = PRESET_META[state.preset]?.label;
          const baseName = state.name === defaultLabel ? T(state.name) : (state.name || T('动作'));
          const next = current.map((item) => ({ ...item }));
          next[index] = { ...state, end: activeFrame - 1 };
          next.splice(index + 1, 0, {
            ...state, id: newId, start: activeFrame, name: `${baseName} 2`.slice(0, 40),
          });
          setSelectedStateId(newId);
          setSavingKey(null);
          commitStates(next);
        },
        mergePrev: (id) => {
          const current = projectRef.current?.analysis?.states || [];
          const index = current.findIndex((state) => state.id === id);
          if (index <= 0) return;
          const next = current.map((state) => ({ ...state }));
          next[index - 1].end = next[index].end;
          next.splice(index, 1);
          setSelectedStateId(next[index - 1].id);
          setSavingKey(null);
          commitStates(next);
        },
        mergeNext: (id) => {
          const current = projectRef.current?.analysis?.states || [];
          const index = current.findIndex((state) => state.id === id);
          if (index < 0 || index >= current.length - 1) return;
          const next = current.map((state) => ({ ...state }));
          next[index].end = next[index + 1].end;
          const removedId = next[index + 1].id;
          next.splice(index + 1, 1);
          if (selectedStateId === removedId) setSelectedStateId(next[index].id);
          setSavingKey(null);
          commitStates(next);
        },
        removeState: (id) => {
          const current = projectRef.current?.analysis?.states || [];
          if (current.length <= 1) return;
          const index = current.findIndex((state) => state.id === id);
          if (index < 0) return;
          const next = current.map((state) => ({ ...state }));
          if (index > 0) {
            next[index - 1].end = next[index].end;
            next.splice(index, 1);
            setSelectedStateId(next[index - 1].id);
          } else {
            next[1].start = 0;
            next.splice(0, 1);
            setSelectedStateId(next[0].id);
          }
          setSavingKey(null);
          commitStates(next);
        },
      };

      const handleSelectFrame = (index) => {
        const current = projectRef.current;
        if (!current?.analysis) return;
        const nextIndex = Math.max(0, Math.min(current.analysis.frames.length - 1, Number(index) || 0));
        setActiveFrame(nextIndex);
        const covering = stateCovering(current.analysis.states, nextIndex);
        if (covering) setSelectedStateId(covering.id);
        setPreviewStep(0);
      };
      const handleSelectState = (state) => {
        setSelectedStateId(state.id);
        setActiveFrame(state.start);
        setPreviewStep(0);
        setPreviewPlaying(false);
      };
      const handleToggleKey = async (index) => {
        const current = projectRef.current;
        if (!current?.analysis || exporting) return;
        const frame = current.analysis.frames[index];
        if (!frame) return;
        const nextValue = !frame.keyframe;
        const id = current.id;
        setSavingKey(null);
        setProject((previous) => (previous && previous.id === id && previous.analysis
          ? {
            ...previous, export: null,
            analysis: {
              ...previous.analysis,
              frames: previous.analysis.frames.map((item, itemIndex) => (itemIndex === index
                ? { ...item, keyframe: nextValue, keyScore: nextValue ? Math.max(Number(item.keyScore) || 0, 0.5) : item.keyScore }
                : item)),
            },
          }
          : previous));
        try {
          const data = await api(`/projects/${id}/frame/${index}`, jsonReq('PATCH', { keyframe: nextValue }));
          if (activeIdRef.current === id) {
            setProject((previous) => (previous && previous.id === id && previous.analysis
              ? { ...previous, analysis: { ...data.project.analysis, states: previous.analysis.states }, export: null }
              : previous));
          }
        } catch (error) {
          if (activeIdRef.current === id) {
            setProject((previous) => (previous && previous.id === id && previous.analysis
              ? {
                ...previous,
                analysis: { ...previous.analysis, frames: previous.analysis.frames.map((item, itemIndex) => (itemIndex === index ? { ...item, keyframe: !nextValue } : item)) },
              }
              : previous));
            setNotice({ kind: 'error', text: error.message });
          }
        }
      };

      const handleExport = async () => {
        const current = projectRef.current;
        if (!current?.analysis || exporting || busy) return;
        setExporting(true);
        setNotice(null);
        try {
          await saveQueueRef.current.catch(() => undefined);
          const data = await api(`/projects/${current.id}/export`, jsonReq('POST', exportConfig));
          if (activeIdRef.current === current.id) {
            handleProjectData(data.project);
            setNotice({ kind: 'success', text: T('序列帧导出完成，可以下载 ZIP 了。') });
          }
          void refreshProjects();
        } catch (error) {
          setNotice({ kind: 'error', text: T('导出失败：{n0}', { n0: error.message }) });
        } finally {
          setExporting(false);
        }
      };

      const hasFileDrag = (event) => Array.from(event.dataTransfer?.types || []).includes('Files');
      const onDragEnter = (event) => {
        if (!hasFileDrag(event)) return;
        event.preventDefault();
        dragDepth.current += 1;
        setDragActive(true);
      };
      const onDragOver = (event) => {
        if (!hasFileDrag(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      };
      const onDragLeave = (event) => {
        if (!hasFileDrag(event)) return;
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragActive(false);
      };
      const onDrop = (event) => {
        if (!hasFileDrag(event)) return;
        event.preventDefault();
        dragDepth.current = 0;
        setDragActive(false);
        const file = event.dataTransfer?.files?.[0];
        if (file) void handleFile(file);
      };

      const running = project?.status?.state === 'running';
      const exportFresh = Boolean(project?.export?.config)
        && ['keyOnly', 'trimMode', 'padding', 'columns'].every((key) => project.export.config[key] === exportConfig[key]);
      const topBar = h('header', { className: 'vss-top' },
        h('div', { className: 'vss-brand' },
          h('div', { className: 'vss-brand-tile' }, h(StudioGlyph, { size: 25 })),
          h('div', { className: 'vss-brand-text' },
            h('h1', { className: 'vss-brand-title' }, T('视频序列帧工作室')),
            h('p', { className: 'vss-brand-sub' }, T('从参考视频提取角色，按动作关键帧拆成游戏状态序列帧。')),
          ),
        ),
        h('div', { className: 'vss-top-actions' },
          projects.length > 0 && h('label', { className: 'vss-picker-wrap' },
            h('span', null, T('项目')),
            h('select', {
              className: 'vss-project-select', value: activeId || '',
              'aria-label': T('项目'), disabled: uploading || busy === 'delete' || exporting,
              onChange: (event) => { skipNextLoadRef.current = null; setActiveId(event.target.value); },
            }, projects.map((item) => h('option', { key: item.id, value: item.id }, item.name))),
          ),
          h('button', {
            type: 'button', className: 'vss-btn vss-btn--primary', onClick: chooseFile,
            disabled: uploading || busy === 'delete' || exporting,
          }, uploading ? h('span', { className: 'vss-spinner' }) : h(Icon, { name: 'upload', size: 15 }), T(uploading ? '正在上传视频…' : '导入视频')),
          h('button', {
            type: 'button', className: 'vss-btn vss-btn--icon vss-btn--quiet',
            onClick: () => { void refreshProjects(); }, title: T('刷新项目列表'), 'aria-label': T('刷新项目列表'),
          }, h(Icon, { name: 'refresh', size: 15 })),
        ),
      );

      let body;
      if (projectsLoading) {
        body = h('div', { className: 'vss-skeleton', role: 'status' }, h('span', { className: 'vss-spinner' }), T('正在加载…'));
      } else if (!project) {
        if (activeId) {
          body = h('div', { className: 'vss-skeleton', role: 'status' }, h('span', { className: 'vss-spinner' }), T('正在加载项目…'));
        } else {
          body = h(EmptyState, {
            health, projects, uploading,
            onChoose: chooseFile,
            onOpen: (id) => { skipNextLoadRef.current = null; setActiveId(id); },
          });
        }
      } else {
        const titleRow = h('div', { className: 'vss-project-title-row' },
          h('div', { className: 'vss-project-title-wrap' },
            h('input', {
              className: 'vss-input vss-project-name-input', value: nameDraft,
              'aria-label': T('项目名称'), disabled: busy === 'delete' || exporting,
              onChange: (event) => setNameDraft(event.target.value),
              onBlur: commitProjectName,
              onKeyDown: (event) => {
                if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
                if (event.key === 'Escape') { setNameDraft(project.name); event.currentTarget.blur(); }
              },
            }),
            h('span', { className: 'vss-badge' }, `${project.source.width}×${project.source.height}`),
            h('span', { className: 'vss-badge' }, `${formatSeconds(project.source.duration)} · ${project.source.fps} fps`),
            analysis && h('span', { className: 'vss-badge vss-badge--brand' }, `${analysis.frameCount} ${T('帧')} · ${states.length} ${T('状态')}`),
            exportFresh && h('span', { className: 'vss-badge vss-badge--ok' }, T('导出完成')),
          ),
          h('button', {
            type: 'button', className: 'vss-btn vss-btn--danger-quiet vss-btn--sm',
            disabled: running || Boolean(busy) || exporting,
            onClick: () => setConfirmDelete(true),
          }, h(Icon, { name: 'trash', size: 14 }), T('删除项目')),
        );
        const left = h('div', { className: 'vss-side' },
          h(SettingsPanel, {
            project, draft, setDraftField: (patch) => setDraft((current) => ({ ...current, ...patch })),
            health, limits, busy, running, exporting, onAnalyze: analyzeCurrent,
          }),
        );
        const right = h('div', { className: 'vss-main' },
          titleRow,
          !analysis && h('div', { className: 'vss-card vss-setup-card' },
            h(HeroArt),
            h('h3', null, T(running ? '提取中' : '尚未提取角色')),
            h('p', null, T('在左侧调整抽帧和抠像参数，然后点击「提取角色与关键帧」。导入后会自动使用默认参数开始提取。')),
            h('span', { className: 'vss-hint' }, 'MP4 · MOV · WebM · MKV → PNG + Atlas JSON + ZIP'),
          ),
          analysis && h(PreviewPanel, {
            project, analysis, activeFrame, onFrameChange: handleSelectFrame, showRaw, onShowRaw: setShowRaw,
          }),
          analysis && h(TimelinePanel, {
            project, analysis, activeFrame, onSelectFrame: handleSelectFrame, showRaw, onToggleKey: handleToggleKey,
            filmFilter, setFilmFilter, onSelectState: handleSelectState, selectedStateId: selectedState?.id,
            keyLocked: exporting,
          }),
          analysis && h(StatesPanel, {
            project, analysis, draft, setDraftField: (patch) => setDraft((current) => ({ ...current, ...patch })),
            states, selectedState, previewFrames, previewStep, previewPlaying, togglePreviewPlay,
            activeFrame, exportConfig, busy, savingStates, savingKey, exporting, canUndo, actions: stateActions,
          }),
          analysis && h(ExportPanel, {
            project, analysis, exportConfig, setExportConfig, exporting, onExport: handleExport,
          }),
        );
        body = h('div', null,
          h(ProgressCard, { project, onCancel: cancelJob, cancelling: busy === 'cancel' }),
          project.status?.state === 'error' && h('div', { className: 'vss-banner vss-banner--error', role: 'alert' },
            h(Icon, { name: 'alert', size: 15 }),
            h('div', { className: 'vss-banner-text' }, project.status.error || project.status.message || T('提取失败')),
            h('button', {
              type: 'button', className: 'vss-btn vss-btn--sm', onClick: analyzeCurrent,
              disabled: Boolean(busy) || running || exporting,
            }, T('重新提取')),
          ),
          h('div', { className: 'vss-workspace' }, left, right),
        );
      }

      return h('div', {
        className: 'vss-root', onDragEnter, onDragOver, onDragLeave, onDrop,
      },
        h('style', null, CSS),
        h('div', { className: 'vss-shell' },
          topBar,
          h(Notice, { notice, onDismiss: () => setNotice(null) }),
          h(EnvWarning, { health }),
          h('input', {
            ref: fileInputRef, className: 'vss-hidden-input', type: 'file',
            accept: 'video/mp4,video/x-m4v,video/quicktime,video/webm,video/x-matroska,video/x-msvideo,.mp4,.m4v,.mov,.webm,.mkv,.avi',
            'aria-label': T('选择视频'), tabIndex: -1,
            onChange: (event) => {
              const file = event.target.files && event.target.files[0];
              event.target.value = '';
              if (file) void handleFile(file);
            },
          }),
          body,
        ),
        dragActive && h('div', { className: 'vss-drop-overlay' },
          h('div', { className: 'vss-drop-card' },
            h(Icon, { name: 'upload', size: 32 }),
            T('松开以导入视频'),
          ),
        ),
        confirmDelete && project && h(ConfirmDialog, {
          project, busy: busy === 'delete',
          onCancel: () => setConfirmDelete(false),
          onConfirm: handleDeleteConfirm,
        }),
      );
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        installI18n(ctx);
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 45,
          label: () => T('序列帧工作室'),
        }, StudioGlyph));
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
        }, StudioApp));
      },
    };
  },
});
