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
    const resetExtractionDraft = (previous, source, defaults) => ({
      ...previous,
      fps: defaults.fps,
      maxFrames: defaults.maxFrames,
      maxEdge: defaults.maxEdge,
      startSec: defaults.startSec ?? 0,
      endSec: source?.duration ?? defaults.endSec,
      matteMode: defaults.matteMode,
      bgColor: defaults.bgColor,
      tolerance: defaults.tolerance,
      feather: defaults.feather,
      despill: defaults.despill !== false,
      cleanup: defaults.cleanup !== false,
    });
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
    const FX_STYLE_META = {
      flame: { label: '像素火焰', color: '#ff7a2f', tailSeconds: 0.26 },
      slash: { label: '像素刀光', color: '#55d7ff', tailSeconds: 0.2 },
      lightning: { label: '像素雷电', color: '#ffe066', tailSeconds: 0.16 },
      impact: { label: '像素冲击', color: '#f56c9a', tailSeconds: 0.12 },
      wind: { label: '像素气流', color: '#7ee6c4', tailSeconds: 0.34 },
      energy: { label: '能量粒子', color: '#9a7bff', tailSeconds: 0.3 },
    };
    const FX_STYLE_ORDER = Object.keys(FX_STYLE_META);
    const FX_ELEMENT_PRESETS = ['拳头', '腿', '剑', '武器', '自定义'];
    const ANORMAL_RUNTIME_URL = '/video-sprite-studio/vendor/anormal/runtime.js?v=brush-8';
    const ANORMAL_THEME_LABELS = {
      fire: '火焰', ice: '冰霜', lightning: '雷电', holy: '神圣', shadow: '暗影',
      arcane: '奥术', melee: '近战', weapon_martial: '武器武技',
      explosion_impact: '爆炸冲击', water_nature_scifi: '自然科技',
    };
    const ANORMAL_PHASE_LABELS = {
      anticipation: '起势', process: '过程', dissipation: '消散', composite: '复合',
    };
    const ANORMAL_BRUSH_FALLBACK = [
      { id: 'crescent_blade', name: '月牙斩刃', description: '弓形单刃：顺轨迹流线，凹刃切尾向两端收锋，冷银白刃口。' },
      { id: 'arc_lightning', name: '高压电弧', description: '冷白主雷 + 不对称折线短叉与细刺；闪电缺口断续，深夜蓝暗边。' },
      { id: 'flame_ribbon', name: '炽焰火舌', description: '主焰下缘橙红热浪 + 根部粗、尖端细的曲卷火舌，金白焰心配半透明外焰。' },
      { id: 'ink_brush', name: '水墨飞白', description: '墨团带断续飞白与淡墨灰阶，外缘拖出参差枯笔；近黑墨色、米白锋边。' },
      { id: 'shard_edge', name: '晶刃破片', description: '沿轨迹由大到小的菱形/三角硬切晶阵，冰白高光边与顺向飞散碎晶。' },
    ];
    let anormalRuntimePromise = null;
    function loadAnormalRuntime() {
      if (!anormalRuntimePromise) {
        anormalRuntimePromise = import(ANORMAL_RUNTIME_URL).catch((error) => {
          anormalRuntimePromise = null;
          throw error;
        });
      }
      return anormalRuntimePromise;
    }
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
      '重置设置': 'Reset settings',
      '已恢复默认提取设置，点击“应用设置并重新提取”后生效。': 'Default extraction settings restored. Click “Apply settings & re-extract” to use them.',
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
      '动作特效': 'Action effects',
      '在所选动作首帧框选拳头、腿、剑等元素，跟踪连续帧轨迹并生成特效脚本。': 'Box an element such as a fist, leg or sword on the first frame of the selected action, track it through the sequence, and generate an effect.',
      '在首帧拖拽框选元素': 'Drag on the first frame to box an element',
      '已框选 · 可重新拖拽': 'Selected · drag again to replace',
      '元素名称': 'Element name', '特效风格': 'Effect style', '主色': 'Color',
      '拖尾宽度': 'Trail width', '特效强度': 'Intensity',
      '导出特效脚本包 ZIP': 'Export effect script ZIP', '打包中…': 'Building ZIP…',
      '下载特效脚本包': 'Download effect scripts', '重新框选': 'Reselect', '删除特效': 'Delete effect',
      '已跟踪 {n0} 帧 · 平均置信度 {n1}% · 位移 {n2} px': '{n0} frames tracked · average confidence {n1}% · displacement {n2} px',
      '该动作只有 1 帧，无法计算连续轨迹，请选择至少包含 2 帧的动作。': 'This action has only one frame. Select an action with at least two frames to track a trajectory.',
      '请先在首帧画面上拖拽框选要跟踪的元素。': 'Drag a box around the element to track on the first frame first.',
      '框选区域太小，请拖拽框住完整元素。': 'The selection is too small. Drag to enclose the whole element.',
      '轨迹已生成，可切换风格、颜色后导出。': 'Trajectory ready. Adjust the style or color, then export.',
      '特效脚本包已生成，可下载 ZIP。': 'Effect script ZIP is ready to download.',
      '跟踪失败：{n0}': 'Tracking failed: {n0}', '导出特效失败：{n0}': 'Effect export failed: {n0}',
      '删除特效失败：{n0}': 'Could not delete effect: {n0}',
      '已删除该动作的特效记录。': 'The effect record for this action was removed.',
      '正在跟踪元素轨迹…': 'Tracking the selected element…',
      'Godot 4 + Unity C# + 轨迹 JSON': 'Godot 4 + Unity C# + trajectory JSON',
      '火焰拖尾': 'Flame trail', '刀光弧线': 'Blade arc', '雷电链': 'Lightning chain',
      '冲击火花': 'Impact sparks', '气流拖尾': 'Wind trail', '能量粒子': 'Energy particles',
      '拳头': 'Fist', '腿': 'Leg', '剑': 'Sword', '武器': 'Weapon', '自定义': 'Custom',
      '跟踪置信度偏低：目标可能被遮挡、移出画面或外观变化较大。建议换一段元素连续可见的动作，或暂停后拖动圆点逐帧修正轨迹。': 'Tracking confidence is low: the target may be occluded, leave the frame or change shape. Try an action where it stays visible, or pause and drag the dot to correct frames.',
      '部分帧置信度较低：元素可能被遮挡或发生形变，请检查轨迹；可暂停后拖动画面上的圆点逐帧修正，或重新框选更紧的元素范围。': 'Some frames have low confidence: the element may be occluded or change shape. Pause and drag the dot to correct frames, or box the element more tightly and track again.',
      '预览帧': 'Preview frame', '平均置信度': 'Average confidence', '位移': 'Displacement',
      '特效脚本包已生成': 'Effect script ZIP ready', '删除中…': 'Deleting…',
      '导出内容包括完整轨迹 JSON、Godot 4 分层像素绘制脚本和 Unity 运行时像素纹理脚本。': 'Includes the full trajectory JSON, a layered pixel-art Godot 4 script, and a Unity runtime pixel-texture script.',
      '拖动圆点修正当前帧': 'Drag the dot to correct this frame',
      '尽量贴紧元素框选，让框的中心落在元素上': 'Box the element tightly so the box centre sits on it',
      '播放特效预览': 'Playing effect preview',
      '预览结束': 'Preview ended', '重播': 'Replay',
      '轨迹已修正，请重新导出特效脚本包。': 'Trajectory corrected. Export the effect ZIP again.',
      '轨迹修正保存失败：{n0}': 'Could not save trajectory correction: {n0}',
      '像素火焰': 'Pixel flame', '像素刀光': 'Pixel blade arc', '像素雷电': 'Pixel lightning',
      '像素冲击': 'Pixel impact', '像素气流': 'Pixel wind',
      '手动逐帧编排：在画面上拖动标记设置特效位置，用上一帧/下一帧逐帧定位，不自动跟踪。': 'Manual frame-by-frame authoring: drag the marker on the frame to place the effect, and use Previous / Next frame instead of auto tracking.',
      '手动逐帧编排画布': 'Manual frame-by-frame effect canvas',
      '拖动标记设置当前帧位置': 'Drag the marker to set this frame’s position',
      '暂停后拖动圆点，逐帧设置位置': 'Pause, then drag the dot to place each frame',
      '预览结束，点击画面或修改参数继续编辑': 'Preview ended. Click the canvas or edit a setting to return to editing.',
      '淡入 / 淡出同时控制成形、透明度与像素消散；设为 0 会立即出现或消失。': 'Fade in and fade out also drive growth, opacity and pixel dissolve. Set either to 0 for an instant appearance or disappearance.',
      '自动方向': 'Auto direction', '方向（度）': 'Direction (deg)',
      '拖动旋转特效方向（按住 Shift 吸附 15°）': 'Drag to rotate the effect; hold Shift to snap to 15°',
      '0° 向右、顺时针增大。自动方向由轨迹推算（火焰默认向上）；拖动画面上的箭头可旋转方向，按住 Shift 吸附 15°。取消自动或拖动箭头后会保存为手动方向。': '0° points right and angles increase clockwise. Auto direction follows the trajectory (flames point up by default). Drag the arrow on the canvas to rotate it; hold Shift to snap to 15°. Unchecking Auto or dragging the arrow saves a manual direction.',
      '方向已保存。': 'Direction saved.', '已切换为自动方向。': 'Switched to auto direction.',
      '已切换为手动方向，拖动箭头或输入角度调整。': 'Switched to manual direction. Drag the arrow or enter an angle to adjust.',
      '方向保存失败，已恢复原方向。': 'Could not save the direction. The previous direction was restored.',
      '渲染引擎': 'Rendering engine', '原生像素引擎': 'Native pixel engine',
      'Anormal VFX 预设': 'Anormal VFX preset', '预设加载失败': 'Could not load presets',
      '正在加载预设…': 'Loading presets…',
      'Anormal VFX 预设加载失败：{n0}': 'Could not load Anormal VFX presets: {n0}',
      'Anormal VFX 预设渲染失败：{n0}': 'Could not render the Anormal VFX preset: {n0}',
      '正在准备预设帧…': 'Preparing preset frames…',
      'Anormal 预设自带造型与内部动画；像素块大小控制整体缩放，主色、方向、生命周期和逐帧轨迹仍可调整。': 'Anormal presets provide their own shape and internal animation. Pixel size controls overall scale; colour, direction, lifecycle and per-frame trajectory remain adjustable.',
      '像素大小（缩放）': 'Pixel size (scale)',
      '0° 向右、顺时针增大。自动方向保持 Anormal 预设的原始朝向；拖动箭头或输入角度后会整张旋转并保存为手动方向，按住 Shift 吸附 15°。': '0° points right and angles increase clockwise. Auto direction keeps the preset’s canonical orientation. Dragging the arrow or entering an angle rotates the whole preset and saves a manual direction; hold Shift to snap to 15°.',
      'Anormal VFX 预设帧已烘焙进导出包：Godot/Unity 播放脚本会跟随轨迹、缩放、旋转并按生命周期淡入淡出；逐像素消散在导出脚本中以透明度淡出近似。': 'Anormal VFX preset frames are baked into the export bundle. Godot and Unity players follow the trajectory, scale and rotation and fade with the lifecycle; per-pixel dissolve is approximated by alpha fade in the exported players.',
      '画线生成轨迹': 'Draw trajectory', '退出画线': 'Exit drawing', '撤销画线': 'Undo drawing',
      '在画面上按住并画线，松开后自动平滑并分配到首尾帧；画线会替换当前轨迹，可随时撤销。': 'Press and draw a stroke on the canvas. On release it is smoothed and distributed across the first–last frames, replacing the current trajectory. You can undo it at any time.',
      '也可以直接在画面上画一笔，自动生成整条逐帧轨迹。': 'You can also draw one stroke on the canvas to generate the entire per-frame trajectory.',
      '按住并拖动鼠标或触控笔，在画面上画线生成轨迹': 'Press and drag with the mouse or pen on the canvas to draw a trajectory.',
      '线条太短，请在画面上拖动绘制更长的一笔。': 'The stroke is too short. Drag a longer stroke on the canvas.',
      '已按笔迹生成 {n0} 个轨迹点。': 'Generated {n0} trajectory points from the stroke.',
      '已撤销画线生成。': 'Stroke-generated trajectory undone.',
      'Anormal 轨迹笔触': 'Anormal trajectory stroke', '笔触类型': 'Stroke type',
      '正在沿轨迹生成笔触…': 'Generating the stroke along the trajectory…',
      '轨迹笔触渲染失败：{n0}': 'Could not render the trajectory stroke: {n0}',
      '当前轨迹过短：点击“画线生成轨迹”，在画面上画一笔。': 'The trajectory is too short. Click “Draw trajectory” and draw a longer stroke on the canvas.',
      '五种笔触各有独立的骨架、刃口、飞白与切面；主色作为基调，冷白电芯、金白焰心、墨色与冰青晶面会按类型变化。': 'Each brush has its own skeleton, edge, dry-brush gaps and facets. The chosen base colour sets the tone, while cold-white lightning cores, gold flame hearts, ink tones and ice-cyan crystal faces vary by type.',
      '笔触宽度': 'Stroke width',
      '轨迹笔触会沿画线方向从起点生长到终点，再按生命周期淡出；导出包包含烘焙的笔触帧图集与 Godot/Unity 播放脚本。': 'The trajectory stroke grows from the start to the end of the drawn line and then fades with the lifecycle. The export bundle contains a baked brush-frame sheet plus Godot and Unity players.',
      '月牙斩刃': 'Crescent blade', '高压电弧': 'Arc lightning', '炽焰火舌': 'Flame ribbon',
      '水墨飞白': 'Ink brush', '晶刃破片': 'Shard edge',
      '火焰': 'Fire', '冰霜': 'Ice', '雷电': 'Lightning', '神圣': 'Holy', '暗影': 'Shadow',
      '奥术': 'Arcane', '近战': 'Melee', '武器武技': 'Weapon arts', '爆炸冲击': 'Explosion & impact',
      '自然科技': 'Nature & tech', '起势': 'Anticipation', '过程': 'Process', '消散': 'Dissipation', '复合': 'Composite',
      '像素块大小': 'Pixel block size', '循环播放': 'Loop playback', '生命周期': 'Lifecycle',
      '存留时间（秒）': 'Lifetime (sec)', '延迟（秒）': 'Delay (sec)', '淡入（秒）': 'Fade in (sec)', '淡出（秒）': 'Fade out (sec)',
      '手动逐帧': 'Manual frames', '手动轨迹已保存。': 'Manual trajectory saved.',
      '第 {n0} 帧位置已保存。': 'Frame {n0} position saved.',
      '第 {n0} 帧': 'Frame {n0}',
      '首帧': 'First frame', '尾帧': 'Last frame', '特效首帧': 'Effect first frame', '特效尾帧': 'Effect last frame',
      '每个动作可添加多个特效，逐帧拖动标记定位；首尾帧只限定轨迹，淡入淡出独立控制。': 'Add multiple effects per action and drag the marker frame by frame; the first and last frames limit trajectory sampling only, while fades stay independent.',
      '首尾帧只限定轨迹采样范围；淡入淡出由生命周期独立控制，超过尾帧时会停在最后位置继续播放并淡出。': 'First and last frames limit trajectory sampling only. Fades are controlled independently by lifecycle; past the last frame the effect holds its final position and keeps playing while fading out.',
      '动作特效列表': 'Action effects', '切换到此特效': 'Switch to this effect',
      '新建特效': 'New effect', '新建中…': 'Creating…', '特效': 'Effect',
      '已新建特效并切换过去。': 'New effect created and selected.',
      '特效范围已更新；淡入淡出保持不变。': 'Effect frame range updated; fade settings unchanged.',
      '已删除该特效。': 'Effect deleted.',
      '轨迹保存失败：{n0}': 'Could not save trajectory: {n0}', '特效创建失败：{n0}': 'Could not create effect: {n0}',
      '已删除该动作的特效记录，可重新手动编排。': 'The effect record was removed. You can author it manually again.',
      '分层像素特效：火焰与热烟、月牙刀光与火星、分叉雷链、星爆冲击、旋风气流和星核能量；淡入时从目标点成形，淡出时像素消散，生命周期与尾帧独立。': 'Layered pixel VFX: flame and hot smoke, crescent slash with sparks, forked lightning, star-burst impact, swirling wind and an energy core. It grows from the target point on fade-in and dissolves into pixels on fade-out, independent of the tail frame.',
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
        case 'pen':
          return h('svg', common, h('path', { ...stroke, d: 'M4 20l4.3-1.1L18.5 8.7a2 2 0 0 0 0-2.8l-.4-.4a2 2 0 0 0-2.8 0L5.1 15.7 4 20zM13.9 6.9l3.2 3.2' }));
        case 'undo':
          return h('svg', common, h('path', { ...stroke, d: 'M8.6 7.5H14a5 5 0 0 1 0 10h-2.8M8.6 7.5 12 4M8.6 7.5 12 11' }));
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
.vss-settings-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.vss-settings-actions .vss-btn { height: 36px; }
.vss-settings-actions .vss-btn--primary { flex: 1 1 176px; min-width: 0; }
.vss-settings-actions .vss-settings-reset { flex: 0 0 auto; padding: 0 10px; font-size: 12px; }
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
.vss-workspace { display: grid; grid-template-columns: 292px minmax(0, 1fr); gap: 14px 16px; align-items: start; }
.vss-side { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.vss-main { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.vss-workspace-full { margin-top: 14px; min-width: 0; }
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
.vss-state-list { display: flex; flex-direction: column; gap: 8px; min-width: 0;
  max-height: clamp(280px, 50vh, 440px); overflow-y: auto; overscroll-behavior: contain;
  padding-right: 4px; scrollbar-width: thin; scrollbar-color: var(--dsw-alias-border-l2) transparent; scrollbar-gutter: stable; }
.vss-state-list::-webkit-scrollbar { width: 6px; }
.vss-state-list::-webkit-scrollbar-track { background: transparent; }
.vss-state-list::-webkit-scrollbar-thumb { background: var(--dsw-alias-border-l2); border-radius: 999px; }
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
.vss-export-card .vss-export-grid { grid-template-columns: 1fr; gap: 10px; }
.vss-export-card .vss-export-summary { flex-direction: column; align-items: stretch; gap: 9px; }
.vss-export-card .vss-export-summary .vss-btn { width: 100%; }
.vss-export-card .vss-result-actions { width: 100%; }
.vss-export-card .vss-result-actions .vss-btn { flex: 1 1 auto; }
.vss-export-card .vss-sheet-grid { grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); }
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
.vss-fx-tabs { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0 0 11px; padding: 7px 8px; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
.vss-fx-tab { display: inline-flex; align-items: center; gap: 5px; min-width: 0; max-width: 100%; padding: 5px 9px; border: 1px solid transparent; border-radius: 8px;
  background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11.5px; line-height: 1.35; cursor: pointer; }
.vss-fx-tab:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, var(--dsw-alias-bg-layer-1)); }
.vss-fx-tab[data-active="true"] { color: var(--dsw-alias-label-primary); font-weight: 650;
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1)); }
.vss-fx-tab:disabled { opacity: .55; cursor: not-allowed; }
.vss-fx-tab:focus-visible, .vss-fx-add:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.vss-fx-tab-dot { width: 8px; height: 8px; border-radius: 2px; flex: none; box-shadow: 0 0 0 1px rgba(0, 0, 0, .16); }
.vss-fx-tab-name { max-width: 115px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vss-fx-tab-range { font-size: 10.5px; font-weight: 400; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.vss-fx-tab[data-active="true"] .vss-fx-tab-range { color: color-mix(in srgb, var(--dsw-alias-brand-primary) 68%, var(--dsw-alias-label-secondary)); }
.vss-fx-tab ~ .vss-fx-add { margin-left: auto; }
.vss-fx-add { border-style: dashed; }
.vss-fx-range-hint { margin-top: -3px; line-height: 1.55; }
.vss-fx-lifecycle-hint { margin-top: -3px; line-height: 1.55; }
.vss-fx-direction-hint { margin-top: -3px; line-height: 1.55; }
.vss-anormal-preset { display: flex; flex-direction: column; gap: 6px; }
.vss-fx-preset-hint { margin-top: -2px; line-height: 1.55; }
.vss-fx-preset-error { margin-top: -2px; line-height: 1.55; color: var(--dsw-alias-state-error-primary); }
.vss-fx-brush-empty { margin-top: -2px; line-height: 1.55; color: var(--dsw-alias-state-warn-primary); }
.vss-fx-direction-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px; }
.vss-fx-auto-direction { flex: 1 1 120px; min-height: 37px; }
.vss-fx-direction-number { flex: 0 0 118px; width: 118px; }
.vss-fx-layout { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1.85fr); gap: 16px; align-items: start; }
.vss-fx-visual { min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.vss-fx-spatial-controls { display: flex; flex-direction: column; gap: 10px; min-width: 0; margin-top: 2px; }
.vss-fx-draw-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.vss-fx-draw-hint { flex: 1 1 100%; line-height: 1.55; margin-top: -2px; }
.vss-fx-stage { position: relative; width: 100%; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; overflow: hidden; cursor: crosshair; touch-action: none; user-select: none;
  background-color: var(--dsw-alias-bg-base);
  background-image: linear-gradient(45deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 25%, transparent 25%),
    linear-gradient(-45deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 75%),
    linear-gradient(-45deg, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-secondary) 10%, transparent) 75%);
  background-size: 14px 14px; background-position: 0 0, 0 7px, 7px -7px, -7px 0; }
.vss-fx-stage:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.vss-fx-stage--drawing { box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 72%, transparent); }
.vss-fx-frame, .vss-fx-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.vss-fx-frame { object-fit: contain; pointer-events: none; user-select: none; -webkit-user-drag: none; }
.vss-fx-canvas { pointer-events: none; }
.vss-fx-stage-pill { position: absolute; left: 8px; top: 8px; z-index: 3; padding: 3px 8px; border-radius: 999px; font-size: 11px; color: var(--dsw-alias-label-primary);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 86%, transparent); border: 1px solid var(--dsw-alias-border-l1); backdrop-filter: blur(4px); pointer-events: none; }
.vss-fx-select-box { position: absolute; z-index: 2; border: 2px solid var(--vss-fx-color, var(--dsw-alias-brand-primary)); border-radius: 4px; pointer-events: none;
  background: color-mix(in srgb, var(--vss-fx-color, var(--dsw-alias-brand-primary)) 12%, transparent);
  box-shadow: 0 0 0 1px rgba(0,0,0,.4), inset 0 0 0 1px rgba(255,255,255,.25); }
.vss-fx-select-tag { position: absolute; left: 2px; top: 2px; max-width: calc(100% - 4px); padding: 1px 5px; border-radius: 4px; font-size: 10.5px; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  color: #fff; background: color-mix(in srgb, var(--vss-fx-color, var(--dsw-alias-brand-primary)) 78%, #000); }
.vss-fx-point-handle { position: absolute; z-index: 4; width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; pointer-events: none;
  background: color-mix(in srgb, var(--vss-fx-color, var(--dsw-alias-brand-primary)) 62%, #fff);
  border: 2px solid #fff; box-shadow: 0 0 0 2px var(--vss-fx-color, var(--dsw-alias-brand-primary)), 0 2px 8px rgba(0,0,0,.45); }
.vss-fx-direction { position: absolute; z-index: 5; width: 0; height: 0; transform-origin: 0 0; pointer-events: none; will-change: transform; }
.vss-fx-direction-line { position: absolute; left: 12px; top: -1px; width: 42px; height: 2px; border-radius: 2px;
  background: linear-gradient(90deg, rgba(255,255,255,.55), #fff 72%, var(--vss-fx-color, var(--dsw-alias-brand-primary)));
  box-shadow: 0 0 0 1px rgba(10,6,18,.55), 0 2px 5px rgba(0,0,0,.4); }
.vss-fx-direction-line::after { content: ''; position: absolute; right: -8px; top: 50%; transform: translateY(-50%);
  border-left: 9px solid #fff; border-top: 5px solid transparent; border-bottom: 5px solid transparent;
  filter: drop-shadow(0 0 1px rgba(10,6,18,.75)); }
.vss-fx-direction-handle { position: absolute; left: 68px; top: -14px; width: 28px; height: 28px; padding: 0; border-radius: 50%;
  border: 2px solid #fff; background: color-mix(in srgb, var(--vss-fx-color, var(--dsw-alias-brand-primary)) 72%, #fff);
  box-shadow: 0 0 0 2px rgba(12,8,20,.65), 0 3px 9px rgba(0,0,0,.45); cursor: grab; touch-action: none; pointer-events: auto; }
.vss-fx-direction-handle > span { position: absolute; inset: 6px; border-radius: 50%; border: 1px solid rgba(255,255,255,.78); }
.vss-fx-direction-handle:hover:not(:disabled) { filter: brightness(1.1); }
.vss-fx-direction-handle:active:not(:disabled) { cursor: grabbing; }
.vss-fx-direction-handle:disabled { opacity: .45; cursor: not-allowed; }
.vss-fx-direction-handle:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
.vss-fx-stroke { position: absolute; inset: 0; z-index: 7; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.vss-fx-stroke-shadow { stroke: rgba(8, 5, 14, .78); stroke-width: 6px; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.vss-fx-stroke-line { stroke: #fff; stroke-width: 2.5px; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke;
  filter: drop-shadow(0 0 2px color-mix(in srgb, var(--vss-fx-color, #fff) 75%, transparent)); }
.vss-fx-stage-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.vss-fx-controls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 14px; align-items: start; min-width: 0; }
.vss-fx-control-col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.vss-fx-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
.vss-fx-actions .vss-btn { height: 34px; }
.vss-fx-actions .vss-btn--primary { flex: 1 1 120px; }
.vss-fx-actions .vss-btn--fx-export { flex: 1 1 160px; }
.vss-fx-next { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 42%, var(--dsw-alias-border-l1)); color: var(--dsw-alias-brand-primary); font-weight: 600; }
.vss-fx-next:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1)); border-color: var(--dsw-alias-brand-primary); }
.vss-fx-loop { align-self: end; min-height: 30px; }
.vss-fx-stats { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 9px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2); font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.vss-fx-stats strong { color: var(--dsw-alias-label-primary); font-weight: 600; }
.vss-fx-export { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 9px 10px; border-radius: 9px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 38%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 6%, var(--dsw-alias-bg-layer-1)); }
.vss-fx-export-meta { min-width: 0; }
.vss-fx-export-meta strong { display: block; font-size: 12px; font-weight: 600; }
.vss-fx-export-meta span { display: block; font-size: 11px; color: var(--dsw-alias-label-secondary); margin-top: 1px; }
.vss-fx-style-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; vertical-align: 0; }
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
@media (max-width: 1280px) {
  .vss-fx-layout { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .vss-fx-controls { grid-template-columns: 1fr; }
}
@media (max-width: 960px) {
  .vss-workspace { grid-template-columns: 1fr; }
  .vss-side, .vss-main { display: contents; }
  .vss-side > *, .vss-main > * { min-width: 0; }
  .vss-main > * { order: 1; }
  .vss-side > .vss-export-card { order: 2; }
  .vss-preview-grid { grid-template-columns: 1fr; }
  .vss-stage { min-height: 200px; }
}
@media (max-width: 900px) {
  .vss-fx-layout { grid-template-columns: 1fr; }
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

    function SettingsPanel({ project, draft, setDraftField, health, limits, busy, running, exporting, onAnalyze, onReset }) {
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
          h('div', { className: 'vss-settings-actions' },
            h('button', {
              type: 'button', className: 'vss-btn vss-btn--primary', onClick: onAnalyze,
              disabled,
            }, (busy === 'analyze' || running) ? h('span', { className: 'vss-spinner' }) : h(Icon, { name: 'sparkles', size: 15 }),
            T((busy === 'analyze' || running) ? '正在提取…' : (project.analysis ? '应用设置并重新提取' : '提取角色与关键帧'))),
            h('button', {
              type: 'button', className: 'vss-btn vss-settings-reset', onClick: onReset,
              disabled,
            }, T('重置设置')),
          ),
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

    function fxClamp(value, low, high) {
      return Math.max(low, Math.min(high, value));
    }
    function fxRgb(hex) {
      let value = String(hex || '').replace('#', '');
      if (!/^[0-9a-fA-F]{6}$/.test(value)) value = 'ff7a2f';
      return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
    }
    function fxRgba(hex, alpha) {
      const [r, g, b] = fxRgb(hex);
      return `rgba(${r}, ${g}, ${b}, ${fxClamp(Number(alpha) || 0, 0, 1).toFixed(3)})`;
    }
    function fxMix(hex, target, amount) {
      const from = fxRgb(hex);
      const to = fxRgb(target);
      const t = fxClamp(Number(amount) || 0, 0, 1);
      return `#${from.map((value, index) => Math.round(value + (to[index] - value) * t).toString(16).padStart(2, '0')).join('')}`;
    }
    function fxEnvelope(time, options) {
      const local = Number(time) - Number(options.delay || 0);
      const lifetime = Math.max(0.05, Number(options.lifetime) || 1);
      if (!Number.isFinite(local) || local < 0 || local >= lifetime) return 0;
      const fadeIn = Number(options.fadeIn) || 0;
      const fadeOut = Number(options.fadeOut) || 0;
      const a = fadeIn > 0.0001 ? fxClamp(local / fadeIn, 0, 1) : 1;
      const b = fadeOut > 0.0001 ? fxClamp((lifetime - local) / fadeOut, 0, 1) : 1;
      return Math.min(a, b);
    }
    function fxStageScale(intro, outro) {
      const i = fxClamp(Number(intro) || 0, 0, 1);
      const o = fxClamp(Number(outro) || 0, 0, 1);
      const reveal = 1 - Math.pow(1 - i, 2.4);
      const grow = 0.2 + 0.8 * reveal + 0.06 * Math.sin(Math.PI * i);
      const disperse = o * o * (3 - 2 * o);
      return grow * (1 + 0.12 * disperse);
    }
    function fxDissolveCutoff(outro) {
      const o = fxClamp(Number(outro) || 0, 0, 1);
      return o * o * (3 - 2 * o);
    }
    const FX_PREVIEW_LAYERS = new WeakMap();
    function fxPreviewLayer(canvas, width, height) {
      let layer = FX_PREVIEW_LAYERS.get(canvas);
      if (!layer) {
        layer = document.createElement('canvas');
        FX_PREVIEW_LAYERS.set(canvas, layer);
      }
      if (layer.width !== width) layer.width = width;
      if (layer.height !== height) layer.height = height;
      return layer;
    }
    function fxSampleFrame(points, frame) {
      if (!points || points.length === 0) return { x: 0.5, y: 0.5 };
      const index = fxClamp(Number(frame) || 0, 0, points.length - 1);
      const before = Math.floor(index);
      const after = Math.min(points.length - 1, before + 1);
      const t = index - before;
      return {
        x: points[before].x + (points[after].x - points[before].x) * t,
        y: points[before].y + (points[after].y - points[before].y) * t,
      };
    }
    function fxNormalizeAngle(angle) {
      const turn = Math.PI * 2;
      let value = Number(angle) % turn;
      if (value < 0) value += turn;
      return value;
    }
    function fxDirectionValue(value) {
      if (value === null || value === undefined || value === '') return null;
      const number = Number(value);
      return Number.isFinite(number) ? fxNormalizeAngle(number) : null;
    }
    function fxAnormalScale(pixelSize) {
      const px = Math.max(1, Math.min(16, Number(pixelSize) || 4));
      return 0.55 + (px - 1) * 0.12;
    }
    function fxBrushWidthPeak(width) {
      return Math.max(3, Math.min(28, (Number(width) || 1) * 11));
    }
    function fxBrushGlow(intensity) {
      return Math.max(0.4, Math.min(1.1, 0.55 + (Number(intensity) || 1) * 0.3));
    }
    function fxFrameToCanvas(frame) {
      const canvas = document.createElement('canvas');
      canvas.width = frame.width;
      canvas.height = frame.height;
      const ctx = canvas.getContext('2d');
      const image = ctx.createImageData(frame.width, frame.height);
      image.data.set(frame.rgba);
      ctx.putImageData(image, 0, 0);
      return canvas;
    }
    function fxAutoHeading(points, frame, width, height, px = 4) {
      const sample = (value) => {
        const p = fxSampleFrame(points, value);
        return { x: p.x * width, y: p.y * height };
      };
      const p = sample(frame);
      for (const span of [0.35, 0.7, 1.1, 1.8, 2.8, 4.5, 8]) {
        const q = sample(frame - span);
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        if (Math.hypot(dx, dy) > px * 0.45) return Math.atan2(dy, dx);
      }
      for (const span of [0.35, 0.7, 1.1, 1.8, 2.8, 4.5, 8]) {
        const q = sample(frame + span);
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        if (Math.hypot(dx, dy) > px * 0.45) return Math.atan2(dy, dx);
      }
      return 0;
    }
    function fxHash(value) {
      const x = Math.sin(value * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    }
    function fxDraftPoints(state, fps) {
      if (!state) return [];
      const count = state.end - state.start + 1;
      return Array.from({ length: count }, (_, index) => ({
        frame: state.start + index,
        t: Math.round((index / Math.max(0.001, fps)) * 100000) / 100000,
        x: 0.5,
        y: 0.5,
        confidence: 1,
      }));
    }
    function fxDraftRangePoints(state, firstFrame, lastFrame, fps) {
      if (!state) return [];
      const points = [];
      for (let local = firstFrame; local <= lastFrame; local += 1) {
        points.push({
          frame: state.start + local,
          t: Math.round((local - firstFrame) / Math.max(0.001, fps) * 100000) / 100000,
          x: 0.5,
          y: 0.5,
          confidence: 1,
        });
      }
      return points;
    }
    function fxResizePoints(points, stateStart, firstFrame, lastFrame, fps) {
      const existing = Array.isArray(points) ? points : [];
      const byLocal = new Map(existing.map((point) => [point.frame - stateStart, point]));
      const locals = [...byLocal.keys()].sort((a, b) => a - b);
      const nearest = (local) => {
        let best = locals[0];
        for (const candidate of locals) {
          if (Math.abs(candidate - local) < Math.abs(best - local)) best = candidate;
        }
        return best === undefined ? { x: 0.5, y: 0.5 } : byLocal.get(best);
      };
      const resized = [];
      for (let local = firstFrame; local <= lastFrame; local += 1) {
        const source = byLocal.get(local) || nearest(local);
        resized.push({
          frame: stateStart + local,
          t: Math.round((local - firstFrame) / Math.max(0.001, fps) * 100000) / 100000,
          x: source.x,
          y: source.y,
          confidence: 1,
        });
      }
      return resized;
    }
    function fxSmoothStroke(raw, iterations = 2) {
      const source = (Array.isArray(raw) ? raw : [])
        .filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))
        .map((point) => ({ x: fxClamp(point.x, 0, 1), y: fxClamp(point.y, 0, 1) }));
      const cleaned = source.filter((point, index) => index === 0
        || Math.hypot(point.x - source[index - 1].x, point.y - source[index - 1].y) > 0.00001);
      if (cleaned.length <= 2) return cleaned;
      let points = cleaned;
      for (let pass = 0; pass < Math.max(0, iterations); pass += 1) {
        const next = [points[0]];
        for (let index = 0; index < points.length - 1; index += 1) {
          const a = points[index];
          const b = points[index + 1];
          next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
          next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
        }
        next.push(points[points.length - 1]);
        points = next;
      }
      return points;
    }
    function fxResampleStroke(stroke, count, width = 1, height = 1) {
      const totalSamples = Math.max(1, Math.round(Number(count) || 1));
      const points = fxSmoothStroke(stroke);
      if (points.length === 0) return Array.from({ length: totalSamples }, () => ({ x: 0.5, y: 0.5 }));
      if (totalSamples === 1) return [{ ...points[0] }];
      if (points.length === 1) return Array.from({ length: totalSamples }, () => ({ ...points[0] }));
      const distances = [0];
      for (let index = 1; index < points.length; index += 1) {
        const dx = (points[index].x - points[index - 1].x) * Math.max(0.0001, Number(width) || 1);
        const dy = (points[index].y - points[index - 1].y) * Math.max(0.0001, Number(height) || 1);
        distances.push(distances[index - 1] + Math.hypot(dx, dy));
      }
      const total = distances[distances.length - 1];
      if (!(total > 0)) return Array.from({ length: totalSamples }, () => ({ ...points[points.length - 1] }));
      const samples = [];
      let segment = 1;
      for (let index = 0; index < totalSamples; index += 1) {
        const target = total * index / (totalSamples - 1);
        while (segment < points.length - 1 && distances[segment] < target) segment += 1;
        const before = distances[segment - 1];
        const after = distances[segment];
        const ratio = after > before ? fxClamp((target - before) / (after - before), 0, 1) : 0;
        samples.push({
          x: points[segment - 1].x + (points[segment].x - points[segment - 1].x) * ratio,
          y: points[segment - 1].y + (points[segment].y - points[segment - 1].y) * ratio,
        });
      }
      return samples;
    }
    function fxPointsFromStroke(raw, state, firstFrame, lastFrame, fps, width = 1, height = 1) {
      if (!state) return [];
      const first = Math.round(Number(firstFrame) || 0);
      const last = Math.max(first, Math.round(Number(lastFrame) || first));
      const count = last - first + 1;
      const samples = fxResampleStroke(raw, count, width, height);
      const rate = Math.max(0.001, Number(fps) || 8);
      return samples.map((point, index) => ({
        frame: state.start + first + index,
        t: Math.round((index / rate) * 100000) / 100000,
        x: Math.round(fxClamp(point.x, 0, 1) * 100000) / 100000,
        y: Math.round(fxClamp(point.y, 0, 1) * 100000) / 100000,
        confidence: 1,
      }));
    }
    // Layered pixel-art VFX inspired by pixelfx (Patch, MIT) and Jeff FX (Jeff Studio, MIT).
    // Techniques: crescent / echo / glint, jagged forked lightning, churning flame tongues, star-burst impact, spiral wind and energy core.
    function paintEffectPreview(outCtx, width, height, points, options) {
      outCtx.imageSmoothingEnabled = false;
      if (!points || points.length === 0) {
        outCtx.clearRect(0, 0, width, height);
        return;
      }
      const style = options.style || 'flame';
      const engine = options.engine === 'anormal'
        ? 'anormal'
        : options.engine === 'trajectory'
          ? 'trajectory'
          : 'native';
      const color = options.color || FX_STYLE_META.flame.color;
      const meta = FX_STYLE_META[style] || FX_STYLE_META.flame;
      const widthScale = Math.max(0.2, Number(options.width) || 1);
      const intensity = Math.max(0.1, Number(options.intensity) || 1);
      const px = Math.max(1, Math.round(Number(options.pixelSize) || 4));
      const fps = Math.max(0.01, Number(options.fps) || 8);
      const actionFrame = fxClamp((Number(options.actionTime) || 0) * fps, 0, points.length - 1);
      const phase = Math.max(0, Number(options.phaseTime) || 0);
      const phaseFrame = phase * fps;
      const tick = Math.floor(phaseFrame * 2);
      const micro = Math.floor(phaseFrame * 4);
      const env = fxClamp(Number(options.envelope ?? 1), 0, 1);
      const intro = fxClamp(Number(options.intro ?? 1), 0, 1);
      const outro = fxClamp(Number(options.outro ?? 0), 0, 1);
      const staged = intro < 0.999 || outro > 0.001;
      const layer = staged ? fxPreviewLayer(outCtx.canvas, width, height) : null;
      const ctx = staged ? layer.getContext('2d') : outCtx;
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = false;
      if (staged) outCtx.clearRect(0, 0, width, height);
      const scale = fxClamp(Math.min(width, height) / 288, 0.72, 4) * 1.45;
      const tailFrames = Math.max(2.2, (meta.tailSeconds || 0.24) * fps);
      const baseTail = { flame: 1.55, slash: 1.7, lightning: 1.55, impact: 1, wind: 1.6, energy: 1.4 }[style] || 1.4;
      const trailFrames = tailFrames * baseTail;
      const palette = {
        ink: fxMix(color, '#07040b', 0.9),
        deep: fxMix(color, '#1d0825', 0.68),
        base: color,
        mid: fxMix(color, '#ffffff', 0.34),
        light: fxMix(color, '#fff5dd', 0.75),
        white: fxMix(color, '#ffffff', 0.97),
        hot: fxMix(color, '#fff0a6', 0.72),
        cool: fxMix(color, '#b6f4ff', 0.66),
      };
      const sample = (frame) => {
        const p = fxSampleFrame(points, frame);
        return { x: p.x * width, y: p.y * height };
      };
      const manualAngle = fxDirectionValue(options.direction);
      const manualDirection = manualAngle !== null;
      const head = sample(actionFrame);
      let heading;
      if (manualDirection) heading = manualAngle;
      else if (engine === 'anormal') heading = fxNormalizeAngle((Number(options.presetBaseAngle) || 0) * Math.PI / 180);
      else heading = fxAutoHeading(points, actionFrame, width, height, px);
      const headTail = sample(Math.max(0, actionFrame - trailFrames));
      const motion = Math.hypot(head.x - headTail.x, head.y - headTail.y);
      const moving = motion > px * 0.8;
      const fwdX = Math.cos(heading);
      const fwdY = Math.sin(heading);
      const sideX = -fwdY;
      const sideY = fwdX;
      const trailTangent = (frame, span = 0.35) => {
        const a = sample(Math.max(0, frame - span));
        const b = sample(Math.min(points.length - 1, frame + span));
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.001) return { x: fwdX, y: fwdY };
        dx /= len;
        dy /= len;
        return { x: dx, y: dy };
      };
      const put = (x, y, units = 1, hex = color, alpha = 1) => {
        const a = fxClamp(Number(alpha) || 0, 0, 1);
        if (a <= 0.003) return;
        const cells = Math.max(1, Math.round(Number(units) || 1));
        const size = cells * px;
        const bx = Math.round(x / px) * px;
        const by = Math.round(y / px) * px;
        ctx.fillStyle = a >= 0.999 ? hex : fxRgba(hex, a);
        ctx.fillRect(Math.round(bx - size / 2), Math.round(by - size / 2), size, size);
      };
      const disc = (cx, cy, radius, hex, alpha, rough = 0, seed = 0, sx = 1, sy = 1, rot = 0) => {
        const r = Math.max(0.42, radius);
        if (r < 0.72) {
          put(cx, cy, 1, hex, alpha);
          return;
        }
        const cr = Math.cos(rot);
        const sr = Math.sin(rot);
        const limit = Math.ceil(r * Math.max(sx, sy)) + 1;
        const wobblePhase = phase * 6.5;
        for (let gy = -limit; gy <= limit; gy += 1) {
          for (let gx = -limit; gx <= limit; gx += 1) {
            const lx = gx * px;
            const ly = gy * px;
            const ux = (lx * cr + ly * sr) / sx;
            const uy = (-lx * sr + ly * cr) / sy;
            const distance = Math.hypot(ux, uy) / px;
            if (distance > r * 1.45) continue;
            let edge = r;
            if (rough > 0) {
              const angle = Math.atan2(uy, ux);
              edge = r * (1 + rough * (Math.sin(angle * 3 + seed * 1.7 + wobblePhase) * 0.5
                + Math.sin(angle * 7 - wobblePhase * 0.8 + seed * 2.3) * 0.32));
            }
            if (distance <= edge) put(cx + lx, cy + ly, 1, hex, alpha);
          }
        }
      };
      const ring = (cx, cy, rx, ry, thick, hex, alpha, rot = 0, dash = 0, dashShift = 0) => {
        const cr = Math.cos(rot);
        const sr = Math.sin(rot);
        const arcSteps = Math.max(28, Math.ceil(Math.PI * (rx + ry) / 0.58));
        for (let layer = 0; layer < Math.max(1, thick); layer += 0.55) {
          for (let i = 0; i < arcSteps; i += 1) {
            if (dash > 0) {
              const gate = (i + dashShift) % dash;
              if (gate >= dash * 0.52) continue;
            }
            const angle = (i / arcSteps) * Math.PI * 2;
            const rrx = (rx + layer) * px;
            const rry = (ry + layer) * px;
            const lx = Math.cos(angle) * rrx;
            const ly = Math.sin(angle) * rry;
            put(cx + lx * cr - ly * sr, cy + lx * sr + ly * cr, 1, hex, alpha * (1 - layer * 0.14));
          }
        }
      };
      const stroke = (x0, y0, x1, y1, units, hex, alpha) => {
        const length = Math.hypot(x1 - x0, y1 - y0);
        if (length < 0.01) {
          put(x0, y0, units, hex, alpha);
          return;
        }
        const steps = Math.max(1, Math.ceil(length / Math.max(1, px * 0.55)));
        for (let i = 0; i <= steps; i += 1) {
          const u = i / steps;
          put(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, units, hex, alpha);
        }
      };
      const polyline = (pts, units, hex, alpha) => {
        for (let i = 1; i < pts.length; i += 1) {
          stroke(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], units, hex, alpha);
        }
      };
      const jagged = (ax, ay, bx, by, depth, seed) => {
        const dx = bx - ax;
        const dy = by - ay;
        const len = Math.hypot(dx, dy);
        if (depth <= 0 || len < px * 1.7) return [[ax, ay], [bx, by]];
        const offset = (fxHash(seed) - 0.5) * len * 0.42;
        const mx = (ax + bx) / 2 - (dy / len) * offset;
        const my = (ay + by) / 2 + (dx / len) * offset;
        const a = jagged(ax, ay, mx, my, depth - 1, seed * 1.371 + 5.3);
        const b = jagged(mx, my, bx, by, depth - 1, seed * 1.913 + 17.7);
        a.push(...b.slice(1));
        return a;
      };
      const bolt = (ax, ay, bx, by, depth, seed, weight, alpha, forks = 0) => {
        const main = jagged(ax, ay, bx, by, depth, seed);
        const thin = weight <= 0.72;
        if (!thin) polyline(main, weight + 2.2, palette.deep, alpha * 0.42);
        polyline(main, weight + (thin ? 0 : 0.8), thin ? palette.mid : palette.base, alpha * 0.92);
        polyline(main, Math.max(1, weight * (thin ? 0.7 : 0.58)), thin ? palette.light : palette.light, alpha * 0.96);
        if (!thin) polyline(main, Math.max(1, weight * 0.38), palette.white, alpha);
        for (let fork = 0; fork < forks; fork += 1) {
          const at = Math.min(main.length - 2, Math.max(2, Math.floor(main.length * (0.24 + fork * 0.24))));
          const anchor = main[at];
          const ahead = main[Math.min(main.length - 1, at + 1)];
          const baseAngle = Math.atan2(ahead[1] - main[Math.max(0, at - 1)][1], ahead[0] - main[Math.max(0, at - 1)][0]);
          const dir = (fork % 2 === 0 ? 1 : -1) * (0.58 + 0.26 * fxHash(seed + fork * 4.3));
          const length = (weight * 3.4 + 3.2 + 1.3 * intensity) * (0.72 + fxHash(seed + fork * 7.1) * 0.55) * px;
          const ex = anchor[0] + Math.cos(baseAngle + dir) * length;
          const ey = anchor[1] + Math.sin(baseAngle + dir) * length;
          const branch = jagged(anchor[0], anchor[1], ex, ey, Math.max(1, depth - 1), seed * 2.7 + fork * 13.1);
          polyline(branch, Math.max(1, weight * 0.56) + 0.9, palette.mid, alpha * 0.62);
          polyline(branch, Math.max(1, weight * 0.34), palette.white, alpha * 0.9);
        }
      };
      const sparkle = (cx, cy, arm, alpha, warm = false) => {
        const n = Math.max(1, Math.round(arm));
        const glowColor = warm ? palette.hot : palette.light;
        for (let i = 1; i <= n; i += 1) {
          const u = i / n;
          const hex = u < 0.32 ? palette.white : u < 0.7 ? glowColor : palette.mid;
          const size = i <= Math.max(1, n * 0.22) ? 2 : 1;
          const a = alpha * (1 - u * 0.72);
          put(cx + i * px, cy, size, hex, a);
          put(cx - i * px, cy, size, hex, a);
          put(cx, cy + i * px, size, hex, a);
          put(cx, cy - i * px, size, hex, a);
          if (i <= n * 0.48) {
            put(cx + i * px * 0.7, cy + i * px * 0.7, 1, glowColor, a * 0.8);
            put(cx - i * px * 0.7, cy + i * px * 0.7, 1, glowColor, a * 0.8);
            put(cx + i * px * 0.7, cy - i * px * 0.7, 1, glowColor, a * 0.8);
            put(cx - i * px * 0.7, cy - i * px * 0.7, 1, glowColor, a * 0.8);
          }
        }
        put(cx, cy, 2, palette.white, alpha);
      };
      const beam = (cx, cy, angle, len, widthCells, alpha) => {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const full = Math.max(1, len) * px;
        const step = Math.max(1, px * 0.58);
        for (let d = 0; d <= full; d += step) {
          const u = d / full;
          const half = widthCells * px * Math.pow(1 - u, 1.55);
          const hex = u < 0.23 ? palette.white : u < 0.48 ? palette.light : u < 0.74 ? palette.mid : u < 0.93 ? palette.base : palette.deep;
          const a = alpha * Math.pow(1 - u, 0.62);
          if (half < px * 0.55) {
            put(cx + c * d, cy + s * d, 1, hex, a);
          } else {
            for (let q = -half; q <= half; q += px * 0.68) {
              put(cx + c * d - s * q, cy + s * d + c * q, 1, hex, a);
            }
          }
        }
      };
      const diamond = (cx, cy, radius, fill, rim, alpha) => {
        const n = Math.max(1, Math.round(radius));
        for (let gy = -n - 1; gy <= n + 1; gy += 1) {
          for (let gx = -n - 1; gx <= n + 1; gx += 1) {
            const m = Math.abs(gx) + Math.abs(gy);
            if (m <= n) put(cx + gx * px, cy + gy * px, 1, fill, alpha);
            else if (m === n + 1) put(cx + gx * px, cy + gy * px, 1, rim, alpha);
          }
        }
      };
      const arcRibbon = (cx, cy, rx, ry, rot, start, span, thick, alpha, seed, bright = false) => {
        const cr = Math.cos(rot);
        const sr = Math.sin(rot);
        const steps = Math.max(12, Math.ceil(Math.abs(span) * (rx + ry) * 0.8));
        for (let i = 0; i <= steps; i += 1) {
          const u = i / steps;
          const angle = start + span * u;
          const taper = Math.pow(Math.sin(Math.PI * u), 0.42);
          const w = thick * taper * (0.82 + 0.18 * Math.sin(u * Math.PI * 4 + phase * 7.0 + seed * 1.9));
          if (w < 0.25) continue;
          for (let q = -w; q <= w; q += 0.78) {
            const rel = (q + w) / (2 * w + 0.001);
            const hex = bright
              ? (rel < 0.28 ? palette.mid : rel < 0.68 ? palette.light : palette.white)
              : (rel < 0.22 ? palette.deep : rel < 0.58 ? palette.base : rel < 0.86 ? palette.mid : palette.light);
            const rrx = (rx + q) * px;
            const rry = (ry + q) * px;
            const lx = Math.cos(angle) * rrx;
            const ly = Math.sin(angle) * rry;
            put(cx + lx * cr - ly * sr, cy + lx * sr + ly * cr, 1, hex,
              alpha * (0.35 + 0.65 * taper) * (bright ? 0.9 : 1));
          }
        }
      };
      const tongue = (rootX, rootY, angle, lengthCells, widthCells, alpha, seed, heat = 1) => {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const nx = -s;
        const ny = c;
        const layers = [
          [1.12, 1.02, 0.3, palette.ink],
          [0.98, 0.96, 0.55, palette.deep],
          [0.80, 0.9, 0.95, palette.base],
          [0.58, 0.82, 0.98, palette.mid],
          [0.36, 0.67, 1, palette.light],
          [0.17, 0.44, 1, palette.white],
        ];
        for (let layer = 0; layer < layers.length; layer += 1) {
          const [wm, lm, la, hex] = layers[layer];
          const len = Math.max(1, lengthCells * lm);
          const halfWidth = widthCells * wm;
          const drift = (fxHash(seed + 3.3) - 0.5) * halfWidth * 2.25;
          for (let d = 0; d <= len; d += 0.55) {
            const u = d / len;
            const bend = drift * u * u + Math.sin(u * 5.2 + phase * 8.1 + seed) * halfWidth * 0.62 * u;
            const half = halfWidth * Math.pow(1 - u, 0.78) * Math.min(1, (u + 0.09) / 0.22);
            const tx = rootX + c * d * px + nx * bend * px;
            const ty = rootY + s * d * px + ny * bend * px;
            const a = alpha * la * (layer >= 3 ? heat : 1) * (0.94 - u * 0.38);
            if (half < 0.42) {
              put(tx, ty, 1, hex, a);
            } else {
              for (let q = -half; q <= half; q += 0.78) {
                put(tx + nx * q * px, ty + ny * q * px, 1, hex, a);
              }
            }
          }
        }
      };

      if (options.showPath && points.length > 1) {
        const dot = Math.max(1, Math.round(px * 0.5));
        ctx.fillStyle = fxRgba(color, 0.34);
        for (let f = 0; f <= points.length - 1; f += 0.5) {
          const p = sample(f);
          ctx.fillRect(Math.round(p.x / px) * px - dot / 2, Math.round(p.y / px) * px - dot / 2, dot, dot);
        }
      }
      ctx.save();

      if (engine === 'trajectory') {
        const brushFrames = Array.isArray(options.brushFrames) ? options.brushFrames : [];
        if (brushFrames.length > 0) {
          const index = Math.max(0, Math.min(brushFrames.length - 1, Math.round(Number(options.brushFrameIndex) || 0)));
          const side = Math.max(width, height);
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.globalAlpha = fxClamp(env, 0, 1);
          ctx.drawImage(brushFrames[index], (width - side) / 2, (height - side) / 2, side, side);
          ctx.restore();
        }
      } else if (engine === 'anormal') {
        const presetFrames = Array.isArray(options.presetFrames) ? options.presetFrames : [];
        if (presetFrames.length > 0) {
          const duration = Math.max(0.12, Number(options.presetDuration) || 1);
          const loopUnit = ((phase / duration) % 1 + 1) % 1;
          const frameIndex = Math.min(presetFrames.length - 1, Math.floor(loopUnit * presetFrames.length));
          const anchor = Array.isArray(options.presetAnchor) ? options.presetAnchor : [64, 64];
          const baseAngle = fxNormalizeAngle((Number(options.presetBaseAngle) || 0) * Math.PI / 180);
          const rotation = manualDirection ? manualAngle - baseAngle : 0;
          const presetScale = fxAnormalScale(px);
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.translate(head.x, head.y);
          ctx.rotate(rotation);
          ctx.scale(presetScale, presetScale);
          ctx.globalAlpha = fxClamp(env, 0, 1);
          ctx.drawImage(presetFrames[frameIndex], -Number(anchor[0] || 0), -Number(anchor[1] || 0));
          ctx.restore();
        }
      } else if (style === 'flame') {
        const R = Math.max(3.2, 4.35 + widthScale * 1.65 + intensity * 0.55) * scale;
        const hotLen = R * (2.25 + 0.42 * intensity + 0.22 * widthScale);
        disc(head.x, head.y, R * 2.25, palette.deep, env * 0.12, 0.06, 2);
        const puffCount = Math.round(10 + intensity * 4);
        for (let k = puffCount - 1; k >= 0; k -= 1) {
          const life = ((k * 0.137 + phase * 0.95 + 0.11) % 1 + 1) % 1;
          const behind = Math.max(0, actionFrame - life * trailFrames * 1.55);
          const p = sample(behind);
          const t = trailTangent(behind, 0.45);
          const lateral = (fxHash(k + 2.7) - 0.5) * R * (0.75 + life * 0.95);
          const sway = Math.sin(k * 2.1 + phase * 4.2) * R * 0.22 * life;
          const x = p.x - t.y * (lateral + sway) + fwdX * px * life * 0.8;
          const y = p.y + t.x * (lateral + sway) - px * life * life * (4.5 + 3.2 * intensity);
          if (life < 0.62) {
            const rr = R * (0.38 + life * 0.68) * (0.8 + fxHash(k + 1.8) * 0.32);
            if (life > 0.38) disc(x + px * 0.5, y - px * 0.4, rr + 1.0, palette.ink, env * (0.5 - life * 0.32), 0.16, k);
            disc(x, y, rr + (life > 0.38 ? 0.45 : 0), life > 0.42 ? palette.deep : palette.base, env * (0.9 - life * 0.34), 0.17, k + 3);
            disc(x - px * 0.15, y - px * 0.45, rr * 0.64, life < 0.2 ? palette.mid : palette.base, env * (0.8 - life * 0.32), 0.14, k + 6);
            if (life < 0.35) disc(x - px * 0.45, y - px * 0.6, rr * 0.33, life < 0.16 ? palette.white : palette.light, env * 0.8, 0, k);
          } else {
            const age = (life - 0.62) / 0.38;
            const rr = R * (0.72 + age * 0.95) * (0.72 + fxHash(k + 2.5) * 0.32);
            disc(x, y, rr, palette.ink, env * 0.25 * (1 - age), 0.22, k);
            disc(x + px * 0.45, y - px * 0.5, rr * 0.55, palette.deep, env * 0.2 * (1 - age), 0.22, k + 5);
          }
        }
        if (moving) {
          const trailLayers = [
            [0.95, 0.98, palette.deep, 0.8],
            [0.76, 0.9, palette.base, 0.9],
            [0.52, 0.78, palette.mid, 0.94],
            [0.29, 0.6, palette.light, 0.96],
          ];
          for (const [wm, lm, hex, la] of trailLayers) {
            const frames = trailFrames * lm;
            const steps = Math.max(8, Math.ceil(frames * 3.2));
            for (let i = 0; i <= steps; i += 1) {
              const u = i / steps;
              const frame = Math.max(0, actionFrame - u * frames);
              const p = sample(frame);
              const tangent = trailTangent(frame, 0.25);
              const nx = -tangent.y;
              const ny = tangent.x;
              const taper = Math.pow(1 - u, 0.7);
              const half = R * wm * 0.64 * taper * (0.87 + 0.13 * Math.sin(u * 13 + phase * 7 + wm * 8));
              const drift = Math.sin(u * 8.2 - phase * 8.4 + wm * 5) * R * 0.16 * u;
              const cx = p.x + nx * drift;
              const cy = p.y - px * u * R * 0.22 + ny * drift;
              if (half < 0.42) {
                put(cx, cy, 1, hex, env * la * (0.62 - u * 0.36));
              } else {
                for (let q = -half; q <= half; q += 0.8) {
                  put(cx + nx * q * px, cy + ny * q * px, 1, hex, env * la * (0.76 - u * 0.42));
                }
              }
            }
          }
        }
        disc(head.x, head.y, R * 1.2, palette.ink, env * 0.88, 0.14, 1);
        disc(head.x, head.y, R * 1.09, palette.deep, env, 0.15, 1);
        disc(head.x, head.y, R * 0.94, palette.base, env, 0.16, 2);
        disc(head.x - px * 0.25, head.y - px * 0.35, R * 0.69, palette.mid, env, 0.15, 3);
        disc(head.x - px * 0.4, head.y - px * 0.55, R * 0.44, palette.light, env, 0.1, 4);
        disc(head.x - px * 0.35, head.y - px * 0.65, R * 0.22, palette.white, env, 0, 0);
        const tongueSeeds = [0.8, 1.7, 2.5, 3.9, 5.1, 6.2, 7.4];
        const tongueMoves = [-1.25, -0.7, -0.24, 0.08, 0.42, 0.82, 1.16];
        const tongueScale = [0.68, 0.9, 1.06, 1.24, 1.04, 0.88, 0.66];
        const tongueWidths = [0.72, 0.86, 0.98, 1.02, 0.97, 0.84, 0.7];
        const tongueHeat = [0.4, 0.64, 0.86, 1, 0.88, 0.62, 0.38];
        const plumeAngle = manualDirection ? heading : -Math.PI / 2;
        const plumeFwdX = Math.cos(plumeAngle);
        const plumeFwdY = Math.sin(plumeAngle);
        const plumeSideX = -plumeFwdY;
        const plumeSideY = plumeFwdX;
        for (let k = 0; k < 7; k += 1) {
          const slot = (k - 3) / 3;
          const sideOffset = slot * R * 0.9 * widthScale + Math.sin(k * 1.9 + phase * 3.6) * px * 1.2;
          const radialOffset = R * (0.1 + 0.48 * Math.cos(slot * 1.38)) - Math.cos(k * 1.4 + phase * 3.1) * px * 0.6;
          const ox = head.x + plumeSideX * sideOffset + plumeFwdX * radialOffset;
          const oy = head.y + plumeSideY * sideOffset + plumeFwdY * radialOffset;
          const lean = slot * 0.32 + tongueMoves[k] * 0.075 + Math.sin(phase * 4.7 + k * 1.3) * 0.12;
          tongue(ox, oy, plumeAngle + lean, hotLen * tongueScale[k]
            * (0.93 + 0.09 * Math.sin(phase * 6 + k * 2.1)),
          R * 0.41 * (0.8 + widthScale * 0.24) * tongueWidths[k], env, tongueSeeds[k], tongueHeat[k]);
        }
        const emberCount = Math.round(18 + intensity * 9);
        for (let k = 0; k < emberCount; k += 1) {
          const life = ((k * 0.137 + phase * 1.1 + fxHash(k + 9) * 0.2) % 1 + 1) % 1;
          if (life > 0.9) continue;
          const origin = sample(Math.max(0, actionFrame - life * trailFrames * 1.45));
          const angle = k * 2.399 + phase * 1.7;
          const spread = R * (0.15 + life * (0.75 + 0.25 * intensity));
          const x = origin.x + Math.cos(angle) * spread * 0.82 + Math.sin(k + phase * 5.1) * px * (0.6 + life * 1.6);
          const y = origin.y + Math.sin(angle) * spread * 0.38 - px * life * (5.5 + 4.5 * intensity);
          const hex = life < 0.2 ? palette.white : life < 0.42 ? palette.light : life < 0.68 ? palette.hot : palette.base;
          const size = life < 0.28 ? 2 : 1;
          const a = env * Math.pow(1 - life, 0.72);
          put(x, y, size, hex, a);
          put(x - px * 0.55, y + px * (size === 2 ? 1.35 : 0.8), 1, life < 0.45 ? palette.light : palette.base, a * 0.68);
          if (k % 4 === 0 && life < 0.42) put(x + px * 0.8, y - px * 0.8, 1, palette.white, a * 0.8);
        }
        for (let k = 0; k < 7; k += 1) {
          const life = ((k * 0.173 + phase * 1.35 + 0.3) % 1 + 1) % 1;
          const origin = sample(Math.max(0, actionFrame - life * trailFrames * 0.8));
          const angle = heading + Math.PI + (fxHash(k + 13) - 0.5) * 1.5;
          const dist = px * (R * 0.5 + life * (R * 1.9 + intensity * 3.5));
          const x = origin.x + Math.cos(angle) * dist;
          const y = origin.y + Math.sin(angle) * dist - px * life * life * 1.2;
          const a = env * (1 - life) * 0.88;
          stroke(x + Math.cos(angle) * px * 1.8, y + Math.sin(angle) * px * 1.8, x, y, 1, palette.hot, a * 0.65);
          put(x, y, 1, palette.white, a);
        }
      } else if (style === 'slash') {
        const R = Math.max(3.2, 4.5 + widthScale * 1.75 + intensity * 0.5) * scale;
        const maxW = R * 0.96;
        let side = 1;
        const pA = sample(actionFrame);
        const pB = sample(Math.max(0, actionFrame - trailFrames * 0.35));
        const pC = sample(Math.max(0, actionFrame - trailFrames * 0.78));
        const cross = (pB.x - pA.x) * (pC.y - pB.y) - (pB.y - pA.y) * (pC.x - pB.x);
        if (Math.abs(cross) > px * px * 0.65) side = cross > 0 ? -1 : 1;
        else {
          const nxTest = -fwdY * side;
          const nyTest = fwdX * side;
          if (nyTest > 0.04) side = -side;
          else if (Math.abs(nyTest) <= 0.04 && nxTest > 0) side = -side;
        }
        const slashRibbon = (frames, halfWidth, offsetMul, lengthMul, alpha, echo) => {
          const steps = Math.max(12, Math.ceil(frames * 4.2));
          for (let i = steps; i >= 0; i -= 1) {
            const u = i / steps;
            const frame = Math.max(0, actionFrame - u * frames * lengthMul);
            const p = sample(frame);
            const tangent = trailTangent(frame, 0.22);
            const nx = -tangent.y * side;
            const ny = tangent.x * side;
            const taper = Math.pow(1 - u, 0.74) * Math.min(1, 0.16 + u * 7.5);
            const half = halfWidth * taper;
            const drift = Math.sin(u * 7.4 - phase * 6.2 + (echo ? 1.7 : 0)) * maxW * 0.08 * u;
            const cx = p.x - nx * offsetMul * maxW * taper + nx * drift;
            const cy = p.y - ny * offsetMul * maxW * taper + ny * drift;
            const dotRun = half < 0.52;
            for (let q = -half; q <= half + 0.001; q += dotRun ? 1.65 : 0.82) {
              const rel = fxClamp((q / Math.max(0.4, half) + 1) / 2, 0, 1);
              let hex;
              if (echo) hex = rel < 0.36 ? palette.mid : rel < 0.8 ? palette.light : palette.white;
              else hex = rel < 0.15 ? palette.deep : rel < 0.47 ? palette.base : rel < 0.74 ? palette.mid : rel < 0.92 ? palette.light : palette.white;
              if (!echo && rel < 0.04) hex = palette.ink;
              put(cx + nx * q * px, cy + ny * q * px, 1, hex,
                env * alpha * (0.92 - u * 0.5) * (echo ? 0.9 : 1));
            }
          }
        };
        if (moving) {
          slashRibbon(trailFrames * 0.9, maxW * 0.58, 0.02, 1, 0.72, false);
          const oldStart = Math.max(0, actionFrame - trailFrames * 1.85);
          const oldEnd = Math.max(0, actionFrame - trailFrames * 0.8);
          for (let f = oldStart; f < oldEnd; f += 0.62) {
            const p = sample(f);
            if (Math.hypot(p.x - head.x, p.y - head.y) > px * 1.2) {
              put(p.x, p.y, 1, palette.mid, env * 0.22 * (1 - (f - oldStart) / Math.max(0.1, oldEnd - oldStart) * 0.6));
            }
          }
        }
        arcRibbon(head.x, head.y, R * 1.94, R * 1.18, heading, -1.3, 2.6, R * 0.53, env * 0.98, 4.2);
        arcRibbon(head.x, head.y, R * 1.57, R * 0.94, heading, -1.02, 2.04, R * 0.17, env * 0.72, 6.3, true);
        arcRibbon(head.x, head.y, R * 2.11, R * 1.33, heading, -1.12, 2.24, R * 0.15, env * 0.95, 5.8, true);
        const glintX = head.x + fwdX * px * R * 0.14;
        const glintY = head.y + fwdY * px * R * 0.14;
        sparkle(glintX, glintY, R * (0.62 + intensity * 0.16), env, false);
        put(glintX + fwdX * px * 2.3, glintY + fwdY * px * 2.3, 1, palette.white, env);
        const sparkCount = Math.round(12 + intensity * 5);
        for (let k = 0; k < sparkCount; k += 1) {
          const life = ((k * 0.127 + phase * 0.96 + fxHash(k + 4) * 0.12) % 1 + 1) % 1;
          if (life > 0.86) continue;
          const origin = sample(Math.max(0, actionFrame - life * trailFrames * 0.66));
          const tangent = trailTangent(Math.max(0, actionFrame - life * trailFrames * 0.66), 0.25);
          const angle = Math.atan2(tangent.y, tangent.x) + (fxHash(k + 7.1) - 0.5) * 1.8;
          const dist = px * (R * 0.35 + life * R * (1.2 + 0.95 * intensity) * (0.65 + fxHash(k + 2.1) * 0.7));
          const x = origin.x + Math.cos(angle) * dist;
          const y = origin.y + Math.sin(angle) * dist + px * life * life * 2.4;
          const hex = life < 0.28 ? palette.white : life < 0.58 ? palette.light : palette.mid;
          const a = env * Math.pow(1 - life, 0.8);
          stroke(x - Math.cos(angle) * px * 2.2, y - Math.sin(angle) * px * 2.2, x, y, 1, hex, a * 0.75);
          put(x, y, 1, palette.white, a);
          if (k % 3 === 0 && life < 0.45) sparkle(x, y, Math.max(1, R * 0.24), a * 0.8, false);
        }
      } else if (style === 'lightning') {
        const R = Math.max(3.4, 4.1 + widthScale * 1.05 + intensity * 0.42) * scale;
        const weight = (1.55 + widthScale * 0.5) * (0.82 + 0.28 * scale);
        disc(head.x, head.y, R * 2.05, palette.deep, env * 0.14, 0.08, 3);
        const seedBase = actionFrame * 7.13 + tick * 4.17 + 11.7;
        if (moving) {
          const anchors = [];
          for (let i = 0; i <= 3; i += 1) anchors.push(sample(Math.max(0, actionFrame - trailFrames * i / 3)));
          let trunk = [];
          for (let i = 0; i < anchors.length - 1; i += 1) {
            const segment = jagged(anchors[i].x, anchors[i].y, anchors[i + 1].x, anchors[i + 1].y, 2, seedBase + i * 9.3);
            if (i > 0) segment.shift();
            trunk.push(...segment);
          }
          polyline(trunk, weight + 2.3, palette.deep, env * 0.34);
          for (let i = 1; i < trunk.length; i += 1) {
            const fall = 1 - (i / trunk.length) * 0.42;
            stroke(trunk[i - 1][0], trunk[i - 1][1], trunk[i][0], trunk[i][1], weight + 0.8, palette.base, env * 0.9 * fall);
            stroke(trunk[i - 1][0], trunk[i - 1][1], trunk[i][0], trunk[i][1], Math.max(1, weight * 0.55), palette.light, env * 0.95);
            stroke(trunk[i - 1][0], trunk[i - 1][1], trunk[i][0], trunk[i][1], Math.max(1, weight * 0.34), palette.white, env * fall);
          }
          for (let k = 0; k < 3; k += 1) {
            const at = Math.min(trunk.length - 2, Math.floor(trunk.length * (0.24 + k * 0.22)));
            const a = trunk[at];
            const b = trunk[Math.min(trunk.length - 1, at + 1)];
            const tangent = Math.atan2(b[1] - a[1], b[0] - a[0]);
            const dir = (k % 2 === 0 ? 1 : -1) * (0.55 + 0.34 * fxHash(seedBase + k * 5.1));
            const length = px * (weight * 3.0 + 3.4 + 2.0 * intensity) * (0.72 + 0.35 * fxHash(seedBase + k * 8.3)) * scale;
            const ex = a[0] + Math.cos(tangent + dir) * length;
            const ey = a[1] + Math.sin(tangent + dir) * length;
            const branch = jagged(a[0], a[1], ex, ey, 2, seedBase * 2.2 + k * 9.1);
            polyline(branch, weight + 1.3, palette.deep, env * 0.28);
            polyline(branch, Math.max(1, weight * 0.64) + 0.45, palette.base, env * 0.82);
            polyline(branch, Math.max(1, weight * 0.36), palette.white, env * 0.94);
            if (k < 2) {
              const mid = branch[Math.floor(branch.length * 0.55)];
              const side2 = k % 2 === 0 ? -1 : 1;
              const len2 = length * (0.38 + 0.18 * fxHash(seedBase + k * 12.7));
              const twig = jagged(mid[0], mid[1], mid[0] + Math.cos(tangent + dir + side2 * 0.85) * len2,
                mid[1] + Math.sin(tangent + dir + side2 * 0.85) * len2, 1, seedBase * 3.1 + k * 3.7);
              polyline(twig, Math.max(1, weight * 0.3), palette.light, env * 0.8);
            }
          }
        }
        const branchCount = Math.round(5 + intensity * 2.2);
        for (let k = 0; k < branchCount; k += 1) {
          const angle = manualDirection
            ? heading + (branchCount > 1 ? (k / (branchCount - 1) - 0.5) * 2.5 : 0) + 0.22 * Math.sin(phase * 2.7 + k)
            : (k / branchCount) * Math.PI * 2 + 0.35 * Math.sin(phase * 2.7 + k) + heading * 0.15;
          const len = px * R * (1.25 + 0.55 * fxHash(seedBase + k * 3.7) + 0.25 * intensity);
          const ex = head.x + Math.cos(angle) * len;
          const ey = head.y + Math.sin(angle) * len;
          const arc = jagged(head.x, head.y, ex, ey, 3, seedBase * 4.3 + k * 6.7);
          polyline(arc, weight * (k % 2 === 0 ? 1.0 : 0.66), palette.deep, env * 0.28);
          polyline(arc, Math.max(1, weight * (k % 2 === 0 ? 0.58 : 0.38)), k % 3 === 0 ? palette.base : palette.light, env * 0.94);
          if (k % 2 === 0) polyline(arc, Math.max(1, weight * 0.28), palette.white, env);
        }
        disc(head.x, head.y, R * 1.4, palette.deep, env * 0.9, 0.08, 2);
        disc(head.x, head.y, R * 1.05, palette.base, env, 0.07, 3);
        disc(head.x, head.y, R * 0.76, palette.mid, env, 0.06, 4);
        disc(head.x, head.y, R * 0.48, palette.light, env, 0, 1);
        disc(head.x, head.y, R * 0.24, palette.white, env, 0, 0);
        sparkle(head.x, head.y, R * (0.95 + 0.22 * intensity), env, false);
        const sparkCount = Math.round(13 + intensity * 5);
        for (let k = 0; k < sparkCount; k += 1) {
          const life = ((k * 0.137 + phase * 1.48 + fxHash(k + 3.1) * 0.15) % 1 + 1) % 1;
          if (life > 0.82) continue;
          const angle = fxHash(k + 21.7) * Math.PI * 2 + 0.5 * Math.sin(phase * 3.1 + k);
          const origin = moving ? sample(Math.max(0, actionFrame - life * trailFrames * 0.45)) : head;
          const dist = px * R * (0.7 + life * (1.5 + 0.6 * intensity) * (0.55 + fxHash(k + 4.9) * 0.6));
          const x = origin.x + Math.cos(angle) * dist;
          const y = origin.y + Math.sin(angle) * dist + px * life * life * 1.2;
          const a = env * Math.pow(1 - life, 0.72);
          const hex = life < 0.25 ? palette.white : life < 0.55 ? palette.light : palette.cool;
          stroke(x - Math.cos(angle) * px * (1.4 + life * 1.8), y - Math.sin(angle) * px * (1.4 + life * 1.8), x, y, 1, hex, a * 0.82);
          put(x, y, 1, palette.white, a);
          if (k % 4 === 0) sparkle(x, y, Math.max(1, R * 0.34), a * 0.85, false);
        }
      } else if (style === 'impact') {
        const R = Math.max(3.4, 3.9 + widthScale * 1.15 + intensity * 0.45) * scale;
        const cycle = ((phase * 2.35 + 0.18) % 1 + 1) % 1;
        const beat = .84 + .16 * Math.sin(phase * Math.PI * 2 * 2.2 + 0.4);
        disc(head.x, head.y, R * 2.65, palette.deep, env * 0.11, 0.02, 1);
        disc(head.x, head.y, R * 1.72, palette.base, env * 0.14, 0.02, 2);
        for (let ringIndex = 0; ringIndex < 2; ringIndex += 1) {
          const age = ((cycle + ringIndex * 0.5) % 1 + 1) % 1;
          const rr = R * (1.15 + age * (2.3 + 0.25 * intensity));
          ring(head.x, head.y, rr, rr * 0.74, 1.05 + (1 - age) * 0.7,
            age < 0.24 ? palette.light : age < 0.55 ? palette.base : palette.mid,
            env * Math.pow(1 - age, 1.28) * 0.88, heading, 0, 0);
        }
        for (let pass = 0; pass < 2; pass += 1) {
          const fade = pass === 0 ? 0.55 : 1;
          const add = pass === 0 ? 0.95 : 0;
          beam(head.x, head.y, heading, R * (2.3 + 0.55 * intensity) * beat, 1.55 + widthScale * 0.32 + add, env * fade * (pass === 0 ? 0.8 : 1));
          beam(head.x, head.y, heading + Math.PI, R * (0.78 + 0.16 * intensity), 1.25 + widthScale * 0.2 + add, env * fade * 0.9);
          beam(head.x, head.y, heading + Math.PI / 2, R * (1.18 + 0.32 * intensity), 1.28 + widthScale * 0.22 + add, env * fade);
          beam(head.x, head.y, heading - Math.PI / 2, R * (0.82 + 0.28 * intensity), 1.16 + widthScale * 0.2 + add, env * fade * 0.93);
          beam(head.x, head.y, heading - Math.PI / 4, R * (0.58 + 0.18 * intensity), 0.74 + widthScale * 0.08 + add * 0.5, env * fade * 0.8);
          beam(head.x, head.y, heading + 3 * Math.PI / 4, R * (0.48 + 0.16 * intensity), 0.7 + widthScale * 0.08 + add * 0.5, env * fade * 0.76);
          if (pass === 0) {
            diamond(head.x, head.y, R * 1.1, palette.deep, palette.ink, env * 0.86);
          } else {
            diamond(head.x, head.y, R * 0.78, palette.light, palette.base, env);
            diamond(head.x, head.y, R * 0.62, palette.white, palette.light, env);
            beam(head.x, head.y, heading, R * (2.05 + 0.55 * intensity) * beat, 0.7 + widthScale * 0.15, env);
            beam(head.x, head.y, heading + Math.PI / 2, R * (1.0 + 0.3 * intensity), 0.54 + widthScale * 0.12, env);
            beam(head.x, head.y, heading - Math.PI / 2, R * (0.72 + 0.26 * intensity), 0.48 + widthScale * 0.1, env);
          }
        }
        sparkle(head.x, head.y, R * (0.48 + 0.12 * intensity), env, true);
        const chipCount = Math.round(13 + intensity * 5);
        for (let k = 0; k < chipCount; k += 1) {
          const life = ((k * 0.137 + phase * 1.33 + fxHash(k + 2.3) * 0.12) % 1 + 1) % 1;
          if (life > 0.88) continue;
          const angle = k * 2.399 + 0.41 + 0.16 * Math.sin(phase * 4.2 + k);
          const dist = px * R * (0.55 + life * (1.65 + 0.56 * intensity) * (0.7 + fxHash(k + 5.7) * 0.55));
          const x = head.x + Math.cos(angle) * dist + fwdX * px * life * 1.1;
          const y = head.y + Math.sin(angle) * dist * 0.8 + px * life * life * (3.4 + 1.4 * intensity);
          const darkChip = k % 5 === 0;
          const hex = darkChip ? (life < 0.4 ? palette.deep : palette.ink)
            : (life < 0.22 ? palette.white : life < 0.48 ? palette.hot : life < 0.74 ? palette.light : palette.base);
          const a = env * Math.pow(1 - life, 0.7) * (darkChip ? 0.9 : 1);
          const size = life < 0.28 ? 2 : 1;
          put(x, y, size, hex, a);
          if (k % 3 === 0) {
            put(x + px * 0.7, y - px * 0.7, 1, palette.mid, a * 0.72);
          }
        }
        const sparkCount = Math.round(10 + intensity * 4);
        for (let k = 0; k < sparkCount; k += 1) {
          const life = ((k * 0.173 + phase * 1.75 + fxHash(k + 8.3) * 0.22) % 1 + 1) % 1;
          if (life > 0.7) continue;
          const angle = heading + (fxHash(k + 14.1) - 0.5) * 1.65;
          const dist = px * R * (0.5 + life * (1.8 + 0.85 * intensity) * (0.7 + fxHash(k + 1.1) * 0.5));
          const x = head.x + Math.cos(angle) * dist;
          const y = head.y + Math.sin(angle) * dist + px * life * life * 1.5;
          const a = env * Math.pow(1 - life, 0.62);
          const hex = life < 0.3 ? palette.white : life < 0.62 ? palette.hot : palette.light;
          stroke(x - Math.cos(angle) * px * 2.3, y - Math.sin(angle) * px * 2.3, x, y, 1, hex, a * 0.8);
          put(x, y, 1, palette.white, a);
        }
      } else if (style === 'wind') {
        const R = Math.max(3.4, 4.45 + widthScale * 1.55 + intensity * 0.5) * scale;
        const rx = R * (1.55 + 0.16 * widthScale);
        const ry = R * (0.83 + 0.08 * widthScale);
        const swirl = phase * 2.8;
        disc(head.x, head.y, R * 1.95, palette.deep, env * 0.14, 0.04, 2, 1.26, 0.74, heading);
        disc(head.x, head.y, R * 1.36, palette.base, env * 0.08, 0.05, 3, 1.22, 0.76, heading);
        if (moving) {
          for (let strand = 0; strand < 4; strand += 1) {
            const steps = Math.max(14, Math.ceil(trailFrames * 3.2));
            for (let i = 0; i <= steps; i += 1) {
              const u = i / steps;
              if (strand === 3 && i % 3 === 0) continue;
              const frame = Math.max(0, actionFrame - u * trailFrames * (0.92 - strand * 0.1));
              const p = sample(frame);
              const tangent = trailTangent(frame, 0.25);
              const nx = -tangent.y;
              const ny = tangent.x;
              const wave = Math.sin(u * Math.PI * 3.1 - phase * 7.2 + strand * 2.1) * R * (0.32 + u * 0.48);
              const offset = R * 0.19 * (strand - 1.5) * (1 - u * 0.3) + wave;
              const x = p.x + nx * offset;
              const y = p.y + ny * offset;
              const hex = strand === 0 ? palette.white : strand === 1 ? palette.light : strand === 2 ? palette.base : palette.mid;
              const a = env * (0.7 - u * 0.4) * (strand === 4 ? 0.5 : 1);
              put(x, y, strand < 2 ? 2 : 1, hex, a);
              if (i % 5 === 0) put(x - tangent.x * px * 1.8, y - tangent.y * px * 1.8, 1, palette.base, a * 0.55);
            }
          }
        }
        const arms = 6;
        for (let arm = arms - 1; arm >= 0; arm -= 1) {
          const dir = arm % 2 === 0 ? 1 : -1;
          const start = heading + arm * (Math.PI * 2 / arms) + swirl * (0.72 + arm * 0.045) + 0.16 * Math.sin(phase * 2 + arm);
          const span = dir * (1.15 + 0.3 * (arm % 3));
          const rxArm = rx * (0.7 + 0.105 * (arm % 4));
          const ryArm = ry * (0.7 + 0.105 * (arm % 4));
          const thick = 1.55 + widthScale * 0.72 + (arm % 2) * 0.34;
          arcRibbon(head.x, head.y, rxArm, ryArm, heading, start, span, thick, env * (0.52 + arm * 0.05), arm + 1.7);
        }
        arcRibbon(head.x, head.y, rx * 1.06, ry * 1.06, heading, heading + 0.6 - swirl * 0.55, 1.68, 0.58 + widthScale * 0.15,
          env * 0.95, 7.3, true);
        arcRibbon(head.x, head.y, rx * 0.94, ry * 0.94, heading, heading + 2.8 + swirl * 0.42, 1.36, 0.42 + widthScale * 0.11,
          env * 0.84, 9.1, true);
        arcRibbon(head.x, head.y, rx * 1.16, ry * 1.16, heading, heading - 1.85 - swirl * 0.37, 1.02, 0.3 + widthScale * 0.07,
          env * 0.76, 11.4, true);
        disc(head.x, head.y, R * 0.56, palette.deep, env * 0.78, 0.04, 1);
        disc(head.x, head.y, R * 0.44, palette.base, env * 0.9, 0.03, 2);
        disc(head.x, head.y, R * 0.29, palette.mid, env * 0.94, 0.02, 3);
        disc(head.x, head.y, R * 0.16, palette.light, env, 0, 0);
        sparkle(head.x, head.y, Math.max(2, R * 0.42), env * 0.86, false);
        const fleckCount = Math.round(15 + intensity * 4);
        for (let k = 0; k < fleckCount; k += 1) {
          const ratio = 0.3 + 0.7 * ((k * 0.618033 + 0.17) % 1);
          const angle = heading + swirl * (1.1 + (k % 3) * 0.13) + k * 2.399;
          const rr = rx * ratio * (0.9 + 0.09 * Math.sin(phase * 3 + k));
          const rry = ry * ratio * (0.9 + 0.09 * Math.sin(phase * 3 + k));
          const lx = Math.cos(angle) * rr;
          const ly = Math.sin(angle) * rry;
          const cr = Math.cos(heading);
          const sr = Math.sin(heading);
          const x = head.x + lx * cr - ly * sr;
          const y = head.y + lx * sr + ly * cr;
          const angle2 = angle - 0.15;
          const lx2 = Math.cos(angle2) * rr;
          const ly2 = Math.sin(angle2) * rry;
          const x2 = head.x + lx2 * cr - ly2 * sr;
          const y2 = head.y + lx2 * sr + ly2 * cr;
          const a = env * (0.5 + 0.4 * fxHash(k + 3.3));
          stroke(x2, y2, x, y, 1, k % 4 === 0 ? palette.light : palette.mid, a * 0.65);
          put(x, y, k % 6 === 0 ? 2 : 1, k % 3 === 0 ? palette.white : palette.light, a);
          if (k % 5 === 0) put(x + px * 0.8, y - px * 0.8, 1, palette.white, a * 0.82);
        }
      } else if (style === 'energy') {
        const R = Math.max(3.3, 4.15 + widthScale * 1.18 + intensity * 0.42) * scale;
        const pulse = 0.9 + 0.1 * Math.sin(phase * Math.PI * 2 * 1.35 + 0.4);
        disc(head.x, head.y, R * 2.25, palette.deep, env * 0.12, 0.02, 1);
        disc(head.x, head.y, R * 1.62, palette.base, env * 0.12, 0.04, 2);
        if (moving) {
          const wakeSteps = 7;
          for (let i = wakeSteps; i >= 1; i -= 1) {
            const u = i / wakeSteps;
            const p = sample(Math.max(0, actionFrame - u * trailFrames * 0.86));
            const rr = R * (0.82 - u * 0.48);
            disc(p.x, p.y, rr * 1.2, palette.deep, env * (0.32 - u * 0.2), 0.05, i, 1.15, 0.82, heading);
            disc(p.x, p.y, rr * 0.8, u < 0.45 ? palette.base : palette.mid, env * (0.5 - u * 0.32), 0.05, i + 2);
            if (i % 2 === 0) put(p.x + Math.sin(i * 2.4 + phase * 4) * px * 2.0, p.y - px * u * 1.2, 1, palette.light, env * (0.55 - u * 0.36));
          }
        }
        const orbitA = heading + phase * 0.95;
        const orbitB = heading - 0.92 + phase * 0.74;
        ring(head.x, head.y, R * 1.58, R * 0.57, 1.0 + widthScale * 0.12, palette.light, env * 0.9, orbitA, 0, 0);
        ring(head.x, head.y, R * 1.3, R * 0.46, 1.0, palette.mid, env * 0.76, orbitB, 7, tick * 2);
        for (let k = 0; k < 8; k += 1) {
          const a = orbitA + k * Math.PI / 4 + phase * 0.5;
          const rrX = R * 1.58;
          const rrY = R * 0.57;
          const cr = Math.cos(orbitA);
          const sr = Math.sin(orbitA);
          const lx = Math.cos(a) * rrX;
          const ly = Math.sin(a) * rrY;
          put(head.x + lx * cr - ly * sr, head.y + lx * sr + ly * cr, k % 4 === 0 ? 2 : 1, k % 4 === 0 ? palette.white : palette.light, env * 0.78);
        }
        sparkle(head.x, head.y, R * (1.3 + 0.22 * intensity), env * 0.94, false);
        beam(head.x, head.y, heading, R * 1.9 * pulse, 0.54 + widthScale * 0.1, env * 0.9);
        beam(head.x, head.y, heading + Math.PI, R * 0.9 * pulse, 0.42 + widthScale * 0.08, env * 0.8);
        diamond(head.x, head.y, R * 1.06, palette.deep, palette.ink, env * 0.9);
        disc(head.x, head.y, R * 0.94, palette.base, env, 0.055, 2);
        disc(head.x - px * 0.15, head.y - px * 0.2, R * 0.73, palette.mid, env, 0.035, 3);
        disc(head.x - px * 0.25, head.y - px * 0.3, R * 0.48, palette.light, env, 0, 1);
        disc(head.x - px * 0.25, head.y - px * 0.3, R * 0.24, palette.white, env, 0, 0);
        const orbCount = 3;
        for (let k = 0; k < orbCount; k += 1) {
          const rot = k === 0 ? orbitA : orbitB + 0.32;
          const rxO = R * (1.58 - k * 0.13);
          const ryO = R * (0.57 - k * 0.035);
          const angle = phase * (1.65 + k * 0.34) + k * 2.094 + heading + 0.2;
          const cr = Math.cos(rot);
          const sr = Math.sin(rot);
          const trace = (a) => {
            const lx = Math.cos(a) * rxO;
            const ly = Math.sin(a) * ryO;
            return [head.x + lx * cr - ly * sr, head.y + lx * sr + ly * cr];
          };
          const [x, y] = trace(angle);
          const [x2, y2] = trace(angle - 0.28);
          const [x3, y3] = trace(angle - 0.54);
          stroke(x3, y3, x2, y2, 1, palette.mid, env * 0.4);
          stroke(x2, y2, x, y, 1, palette.light, env * 0.72);
          put(x, y, k === 0 ? 2 : 1, palette.white, env);
          put(x + px * 0.8, y - px * 0.8, 1, palette.light, env * 0.78);
        }
        for (let k = 0; k < 4; k += 1) {
          const angle = phase * 0.72 + k * Math.PI / 2 + heading;
          const rr = R * (1.86 + 0.12 * Math.sin(phase * 2 + k));
          const x = head.x + Math.cos(angle) * rr;
          const y = head.y + Math.sin(angle) * rr * 0.72;
          const lx = Math.cos(angle) * rr;
          const ly = Math.sin(angle) * rr * 0.72;
          const cr = Math.cos(heading);
          const sr = Math.sin(heading);
          const wx = head.x + lx * cr - ly * sr;
          const wy = head.y + lx * sr + ly * cr;
          diamond(wx, wy, k % 2 === 0 ? 1.32 : 0.84, k % 2 === 0 ? palette.light : palette.mid, palette.deep, env * (0.78 + 0.12 * Math.sin(phase * 3 + k)));
          put(wx, wy, 1, palette.white, env * 0.92);
        }
        const motes = Math.round(7 + intensity * 2.4);
        for (let k = 0; k < motes; k += 1) {
          const life = ((k * 0.173 + phase * 1.17 + fxHash(k + 2.8) * 0.15) % 1 + 1) % 1;
          if (life > 0.82) continue;
          const angle = k * 2.399 + phase * 1.4;
          const dist = px * R * (0.45 + life * (1.95 + 0.4 * intensity));
          const x = head.x + Math.cos(angle) * dist;
          const y = head.y + Math.sin(angle) * dist * 0.83 - px * life * 0.8;
          const a = env * Math.pow(1 - life, 0.72);
          put(x, y, k % 5 === 0 ? 2 : 1, life < 0.24 ? palette.white : life < 0.52 ? palette.light : palette.mid, a);
          put(x - Math.cos(angle) * px * 1.5, y - Math.sin(angle) * px * 1.5, 1, palette.mid, a * 0.64);
        }
      }

      ctx.restore();
      if (staged) {
        outCtx.save();
        outCtx.imageSmoothingEnabled = false;
        outCtx.globalCompositeOperation = 'source-over';
        const stageScale = fxStageScale(intro, outro);
        const stageAnchor = engine === 'trajectory' ? { x: width * 0.5, y: height * 0.5 } : head;
        outCtx.translate(stageAnchor.x, stageAnchor.y);
        outCtx.scale(stageScale, stageScale);
        outCtx.translate(-stageAnchor.x, -stageAnchor.y);
        outCtx.drawImage(ctx.canvas, 0, 0, width, height);
        outCtx.restore();
        const cutoff = fxDissolveCutoff(outro);
        if (cutoff > 0.001) {
          const styleSeed = (style.charCodeAt(0) || 0) * 1.37 + (style.charCodeAt(1) || 0) * 0.73;
          outCtx.save();
          outCtx.globalCompositeOperation = 'destination-out';
          outCtx.fillStyle = '#000';
          for (let gy = 0; gy < height; gy += px) {
            for (let gx = 0; gx < width; gx += px) {
              const noise = fxHash(gx * 0.093 + gy * 0.147 + styleSeed) * 0.72
                + fxHash(gx * 0.271 + gy * 0.337 + styleSeed * 1.9) * 0.28;
              if (noise <= cutoff) {
                outCtx.fillRect(gx, gy, Math.min(px, width - gx), Math.min(px, height - gy));
              }
            }
          }
          outCtx.restore();
        }
      }
    }
    function FxNumberInput({ label, value, min, max, step = 0.05, disabled, onChange, onCommit }) {
      const [text, setText] = useState(String(value));
      const latestRef = useRef(null);
      const dirtyRef = useRef(false);
      useEffect(() => { setText(String(value)); }, [value]);
      const commitEdited = () => {
        if (!onCommit || !dirtyRef.current) return;
        dirtyRef.current = false;
        if (latestRef.current !== null) onCommit(latestRef.current);
      };
      return h('label', { className: 'vss-field' },
        h('span', { className: 'vss-field-label' }, label),
        h('input', {
          type: 'text', inputMode: 'decimal', className: 'vss-input', value: text, disabled,
          onChange: (event) => {
            const raw = event.target.value;
            setText(raw);
            dirtyRef.current = true;
            if (raw.trim() === '') {
              latestRef.current = null;
              return;
            }
            const number = Number(raw);
            if (Number.isFinite(number)) {
              const next = fxClamp(number, min, max);
              latestRef.current = next;
              onChange(next);
            } else latestRef.current = null;
          },
          onBlur: () => {
            commitEdited();
            setText(String(value));
          },
          onKeyDown: (event) => { if (event.key === 'Enter') event.currentTarget.blur(); },
        }),
      );
    }

    function EffectsPanel({ project, analysis, selectedState, busy, running, exporting, onProjectChange }) {
      const [element, setElement] = useState('拳头');
      const [style, setStyle] = useState('flame');
      const [color, setColor] = useState(FX_STYLE_META.flame.color);
      const [width, setWidth] = useState(1);
      const [intensity, setIntensity] = useState(1);
      const [pixelSize, setPixelSize] = useState(4);
      const [lifetime, setLifetime] = useState(1);
      const [delay, setDelay] = useState(0);
      const [fadeIn, setFadeIn] = useState(0.15);
      const [fadeOut, setFadeOut] = useState(0.25);
      const [loop, setLoop] = useState(false);
      const [direction, setDirection] = useState(null);
      const [engine, setEngine] = useState('native');
      const [presetId, setPresetId] = useState(null);
      const [brushId, setBrushId] = useState('crescent_blade');
      const [anormalRuntime, setAnormalRuntime] = useState(null);
      const [anormalCatalog, setAnormalCatalog] = useState([]);
      const [anormalBrushes, setAnormalBrushes] = useState(ANORMAL_BRUSH_FALLBACK);
      const [anormalLoadError, setAnormalLoadError] = useState(null);
      const [presetFrames, setPresetFrames] = useState(null);
      const [presetLoading, setPresetLoading] = useState(false);
      const [presetError, setPresetError] = useState(null);
      const [brushFrames, setBrushFrames] = useState(null);
      const [brushLoading, setBrushLoading] = useState(false);
      const [brushError, setBrushError] = useState(null);
      const [drawingMode, setDrawingMode] = useState(false);
      const [strokeDraft, setStrokeDraft] = useState(null);
      const [strokeUndo, setStrokeUndo] = useState(null);
      const [points, setPoints] = useState([]);
      const [stats, setStats] = useState(null);
      const [trackedEffect, setTrackedEffect] = useState(null);
      const [firstFrame, setFirstFrame] = useState(0);
      const [lastFrame, setLastFrame] = useState(0);
      const [frameStep, setFrameStep] = useState(0);
      const [playing, setPlaying] = useState(false);
      const [previewDone, setPreviewDone] = useState(false);
      const [playTime, setPlayTime] = useState(0);
      const [savingPoints, setSavingPoints] = useState(false);
      const [addingFx, setAddingFx] = useState(false);
      const [exportingFx, setExportingFx] = useState(false);
      const [deletingFx, setDeletingFx] = useState(false);
      const [notice, setNotice] = useState(null);
      const stageRef = useRef(null);
      const canvasRef = useRef(null);
      const dragRef = useRef(null);
      const directionDragRef = useRef(null);
      const committedDirectionRef = useRef(null);
      const presetCacheRef = useRef(new Map());
      const brushCacheRef = useRef(new Map());
      const strokeDragRef = useRef(null);
      const savingRef = useRef(false);
      const addingRef = useRef(false);
      const visitedRef = useRef(new Set());
      const fps = Math.max(0.01, Number(selectedState?.fps) || Number(analysis?.fps) || 8);
      const stateFrameCount = selectedState ? selectedState.end - selectedState.start + 1 : 0;
      const stateKey = selectedState
        ? `${project.id}:${analysis.createdAt}:${selectedState.id}:${selectedState.start}:${selectedState.end}`
        : '';
      const stateEffects = selectedState
        ? (project.effects || []).filter((item) => item.stateId === selectedState.id && item.start === selectedState.start && item.end === selectedState.end)
        : [];
      const applyEffect = (saved) => {
        if (!selectedState || !saved) return;
        const count = Math.max(1, stateFrameCount);
        const effectFirst = fxClamp(Math.round(Number(saved.firstFrame) || 0), 0, count - 1);
        const effectLast = fxClamp(Math.round(Number(saved.lastFrame ?? count - 1)), effectFirst, count - 1);
        const duration = Math.round(Math.max(0.05, (selectedState.end - selectedState.start) / fps) * 100) / 100;
        const savedLifetime = Math.round(Math.max(0.05, Number(saved.lifetime) || duration) * 100) / 100;
        let effectPoints = Array.isArray(saved.points) ? saved.points
          .filter((point) => point.frame >= selectedState.start + effectFirst && point.frame <= selectedState.start + effectLast)
          .sort((a, b) => a.frame - b.frame) : [];
        if (effectPoints.length !== effectLast - effectFirst + 1) {
          effectPoints = fxDraftRangePoints(selectedState, effectFirst, effectLast, fps);
        }
        setPlaying(false);
        setPreviewDone(false);
        setPlayTime(0);
        setFrameStep(0);
        setFirstFrame(effectFirst);
        setLastFrame(effectLast);
        setElement(saved.element || '拳头');
        setStyle(saved.style || 'flame');
        setColor(saved.color || FX_STYLE_META[saved.style]?.color || FX_STYLE_META.flame.color);
        setWidth(Number(saved.width) || 1);
        setIntensity(Number(saved.intensity) || 1);
        setPixelSize(Math.round(Number(saved.pixelSize) || 4));
        setLifetime(savedLifetime);
        setDelay(Math.max(0, Number(saved.delay) || 0));
        setFadeIn(Math.max(0, Number(saved.fadeIn ?? Math.min(0.15, savedLifetime * 0.25))));
        setFadeOut(Math.max(0, Number(saved.fadeOut ?? Math.min(0.25, savedLifetime * 0.35))));
        setLoop(saved.loop === true);
        const savedDirection = fxDirectionValue(saved.direction);
        committedDirectionRef.current = savedDirection;
        setDirection(savedDirection);
        setEngine(['anormal', 'trajectory'].includes(saved.engine) ? saved.engine : 'native');
        setPresetId(saved.presetId || null);
        setBrushId(saved.brushId || 'crescent_blade');
        setPresetFrames(null);
        setBrushFrames(null);
        setDrawingMode(false);
        setStrokeDraft(null);
        setStrokeUndo(null);
        strokeDragRef.current = null;
        setPoints(effectPoints);
        setStats(saved.stats || null);
        setTrackedEffect(saved);
        visitedRef.current = new Set(effectPoints.map((point) => point.frame - selectedState.start));
      };
      const resetDraft = () => {
        if (!selectedState) return;
        const count = Math.max(1, stateFrameCount);
        const duration = Math.round(Math.max(0.05, (selectedState.end - selectedState.start) / fps) * 100) / 100;
        setPlaying(false);
        setPreviewDone(false);
        setPlayTime(0);
        setFrameStep(0);
        setFirstFrame(0);
        setLastFrame(count - 1);
        setElement('拳头');
        setStyle('flame');
        setColor(FX_STYLE_META.flame.color);
        setWidth(1);
        setIntensity(1);
        setPixelSize(4);
        setLifetime(duration);
        setDelay(0);
        setFadeIn(Math.min(0.15, duration * 0.25));
        setFadeOut(Math.min(0.25, duration * 0.35));
        setLoop(false);
        committedDirectionRef.current = null;
        setDirection(null);
        setEngine('native');
        setPresetId(null);
        setBrushId('crescent_blade');
        setPresetFrames(null);
        setBrushFrames(null);
        setDrawingMode(false);
        setStrokeDraft(null);
        setStrokeUndo(null);
        strokeDragRef.current = null;
        setPoints(fxDraftPoints(selectedState, fps));
        setStats(null);
        setTrackedEffect(null);
        visitedRef.current = new Set([0]);
      };
      useEffect(() => {
        if (!selectedState) return;
        const saved = (project.effects || []).find((item) => item.stateId === selectedState.id && item.start === selectedState.start && item.end === selectedState.end);
        setNotice(null);
        if (saved) applyEffect(saved);
        else resetDraft();
      }, [stateKey]);
      useEffect(() => {
        let active = true;
        loadAnormalRuntime().then((runtime) => {
          if (!active) return;
          setAnormalRuntime(runtime);
          setAnormalCatalog(runtime.ANORMAL_PRESETS || []);
          setAnormalBrushes(runtime.ANORMAL_BRUSHES?.length ? runtime.ANORMAL_BRUSHES : ANORMAL_BRUSH_FALLBACK);
          setAnormalLoadError(null);
        }).catch((error) => {
          if (active) setAnormalLoadError(String(error?.message || error));
        });
        return () => { active = false; };
      }, []);
      useEffect(() => {
        if (!playing) return undefined;
        let last = performance.now();
        const timer = setInterval(() => {
          const now = performance.now();
          const delta = Math.min(0.2, Math.max(0, (now - last) / 1000));
          last = now;
          setPlayTime((previous) => {
            const total = Math.max(0.05, delay + lifetime);
            let next = previous + delta;
            if (next >= total) next = loop ? next % total : total;
            return next;
          });
        }, 40);
        return () => clearInterval(timer);
      }, [playing, delay, lifetime, loop]);
      useEffect(() => {
        if (!playing || loop) return;
        if (playTime >= delay + lifetime - 0.0001) {
          setPlaying(false);
          setPlayTime(delay + lifetime);
          setPreviewDone(true);
          setFrameStep(Math.max(0, points.length - 1));
        }
      }, [playing, loop, playTime, delay, lifetime, points.length]);
      const actionDuration = Math.max(0, (Math.max(1, points.length) - 1) / fps);
      const localPlay = Math.max(0, playTime - delay);
      const playIndex = Math.min(Math.max(0, points.length - 1), Math.floor(Math.min(localPlay, actionDuration) * fps + 0.0001));
      const displayStep = playing ? playIndex : Math.min(Math.max(0, frameStep), Math.max(0, points.length - 1));
      const canvasActionTime = playing ? Math.min(localPlay, actionDuration) : frameStep / fps;
      const canvasPhaseTime = playing ? localPlay : frameStep / fps;
      const previewing = playing || previewDone;
      const previewLocal = Math.max(0, playTime - delay);
      const canvasEnvelope = previewing ? fxEnvelope(playTime, { lifetime, delay, fadeIn, fadeOut }) : 1;
      const canvasIntro = previewing ? (fadeIn > 0.0001 ? fxClamp(previewLocal / fadeIn, 0, 1) : 1) : 1;
      const canvasOutro = previewing && fadeOut > 0.0001
        ? fxClamp((previewLocal - (lifetime - fadeOut)) / fadeOut, 0, 1) : 0;
      const pixelBlock = Math.max(1, Math.round(Number(pixelSize) || 4));
      const currentPreset = presetId ? anormalCatalog.find((item) => item.id === presetId) || null : null;
      const currentBrush = anormalBrushes.find((item) => item.id === brushId)
        || ANORMAL_BRUSH_FALLBACK.find((item) => item.id === brushId) || ANORMAL_BRUSH_FALLBACK[0];
      const presetGroups = Object.entries(ANORMAL_THEME_LABELS).map(([theme, label]) => ({
        theme, label, items: anormalCatalog.filter((item) => item.theme === theme),
      })).filter((group) => group.items.length > 0);
      const autoDirection = engine === 'anormal'
        ? fxNormalizeAngle((Number(currentPreset?.baseAngle) || 0) * Math.PI / 180)
        : engine === 'trajectory'
          ? 0
        : style === 'flame'
          ? -Math.PI / 2
          : fxAutoHeading(points, frameStep, analysis.width, analysis.height, pixelBlock);
      const manualDirection = direction !== null;
      const currentDirection = manualDirection ? direction : fxNormalizeAngle(autoDirection);
      const currentPoint = points[frameStep] || points[0];
      const blocked = savingPoints || addingFx || exportingFx || deletingFx || busy || running || exporting;
      useEffect(() => {
        if (engine !== 'anormal' || !presetId || !anormalRuntime) {
          setPresetFrames(null);
          setPresetLoading(false);
          setPresetError(null);
          return undefined;
        }
        const key = `${presetId}|${String(color).toLowerCase()}`;
        const cached = presetCacheRef.current.get(key);
        if (cached) {
          setPresetFrames(cached);
          setPresetLoading(false);
          setPresetError(null);
          return undefined;
        }
        let active = true;
        setPresetLoading(true);
        setPresetError(null);
        const timer = setTimeout(() => {
          try {
            const rendered = anormalRuntime.renderPresetFrames(presetId, color, anormalRuntime.ANORMAL_FRAME_COUNT);
            const entry = { ...rendered, frames: rendered.frames.map(fxFrameToCanvas) };
            presetCacheRef.current.set(key, entry);
            if (presetCacheRef.current.size > 12) {
              presetCacheRef.current.delete(presetCacheRef.current.keys().next().value);
            }
            if (active) {
              setPresetFrames(entry);
              setPresetLoading(false);
            }
          } catch (error) {
            if (active) {
              setPresetFrames(null);
              setPresetLoading(false);
              setPresetError(String(error?.message || error));
            }
          }
        }, 30);
        return () => { active = false; clearTimeout(timer); };
      }, [engine, presetId, color, anormalRuntime]);
      useEffect(() => {
        if (engine !== 'trajectory' || !anormalRuntime) {
          setBrushFrames(null);
          setBrushLoading(false);
          setBrushError(null);
          return undefined;
        }
        const key = JSON.stringify({
          brushId,
          color: String(color).toLowerCase(),
          width: Number(width),
          intensity: Number(intensity),
          widthPx: analysis.width,
          heightPx: analysis.height,
          points: points.map((point) => [Math.round(point.x * 100000) / 100000, Math.round(point.y * 100000) / 100000]),
        });
        const cached = brushCacheRef.current.get(key);
        if (cached) {
          setBrushFrames(cached);
          setBrushLoading(false);
          setBrushError(null);
          return undefined;
        }
        let active = true;
        setBrushLoading(true);
        setBrushError(null);
        const timer = setTimeout(() => {
          try {
            const rendered = anormalRuntime.renderBrushFrames({
              points,
              brushId,
              color,
              widthPeak: fxBrushWidthPeak(width),
              width: analysis.width,
              height: analysis.height,
              glow: fxBrushGlow(intensity),
              strength: Number(intensity) || 1,
            });
            const entry = { ...rendered, frames: rendered.frames.map(fxFrameToCanvas) };
            brushCacheRef.current.set(key, entry);
            if (brushCacheRef.current.size > 10) {
              brushCacheRef.current.delete(brushCacheRef.current.keys().next().value);
            }
            if (active) {
              setBrushFrames(entry);
              setBrushLoading(false);
            }
          } catch (error) {
            if (active) {
              setBrushFrames(null);
              setBrushLoading(false);
              setBrushError(String(error?.message || error));
            }
          }
        }, 24);
        return () => { active = false; clearTimeout(timer); };
      }, [engine, anormalRuntime, brushId, color, width, intensity, points, analysis.width, analysis.height]);
      const brushFrameIndex = engine === 'trajectory' && brushFrames?.frames?.length
        ? Math.min(brushFrames.frames.length - 1,
          Math.floor((previewing ? fxClamp(canvasPhaseTime / Math.max(0.05, actionDuration), 0, 1) : 1) * brushFrames.frames.length))
        : 0;
      useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        paintEffectPreview(ctx, canvas.width, canvas.height, points, {
          style, color, width: Number(width) || 1, intensity: Number(intensity) || 1,
          pixelSize: pixelBlock, fps, actionTime: canvasActionTime,
          phaseTime: canvasPhaseTime, envelope: canvasEnvelope, intro: canvasIntro, outro: canvasOutro,
          engine, presetFrames: presetFrames?.frames,
          presetAnchor: currentPreset?.anchor, presetBaseAngle: currentPreset?.baseAngle,
          presetDuration: presetFrames?.durationSec, brushFrames: brushFrames?.frames,
          brushFrameIndex, direction, showPath: !previewing,
        });
      }, [points, style, engine, color, width, intensity, pixelBlock, fps, canvasActionTime, canvasPhaseTime, canvasEnvelope, canvasIntro, canvasOutro, previewing, direction, presetFrames, currentPreset, brushFrames, brushFrameIndex]);
      if (!selectedState) return null;
      const stateFirstFrame = analysis.frames[selectedState.start];
      if (!stateFirstFrame) return null;
      const displayFrame = analysis.frames[Math.min(selectedState.end, selectedState.start + firstFrame + displayStep)] || stateFirstFrame;
      const pointerPoint = (event) => {
        const rect = stageRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0.5, y: 0.5 };
        return {
          x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
        };
      };
      const savePoints = async (nextPoints, options = {}) => {
        if (!selectedState || savingRef.current) return null;
        savingRef.current = true;
        setSavingPoints(true);
        try {
          const payload = {
            stateId: selectedState.id,
            firstFrame: options.firstFrame ?? firstFrame,
            lastFrame: options.lastFrame ?? lastFrame,
            points: nextPoints,
            element, style, color,
            width: Number(options.width ?? width), intensity: Number(options.intensity ?? intensity),
            pixelSize: Number(pixelSize),
            lifetime: Number(lifetime), delay: Number(delay), fadeIn: Number(fadeIn), fadeOut: Number(fadeOut), loop: Boolean(loop),
            direction: options.direction !== undefined ? options.direction : direction,
            engine, presetId: presetId || null, brushId: options.brushId ?? brushId,
          };
          const hasEffect = Boolean(trackedEffect?.id);
          const data = await api(hasEffect
            ? `/projects/${project.id}/effects/${trackedEffect.id}`
            : `/projects/${project.id}/effects/manual`, jsonReq(hasEffect ? 'PATCH' : 'POST', payload));
          if (data?.project) onProjectChange(data.project);
          const effect = data.effect;
          setElement(effect.element);
          setStyle(effect.style);
          setColor(effect.color);
          setWidth(Number(effect.width) || 1);
          setIntensity(Number(effect.intensity) || 1);
          setPixelSize(Math.round(Number(effect.pixelSize) || 4));
          setLifetime(Number(effect.lifetime) || lifetime);
          setDelay(Number(effect.delay) || 0);
          setFadeIn(Number(effect.fadeIn) || 0);
          setFadeOut(Number(effect.fadeOut) || 0);
          setLoop(effect.loop === true);
          const effectDirection = fxDirectionValue(effect.direction);
          committedDirectionRef.current = effectDirection;
          setDirection(effectDirection);
          setEngine(['anormal', 'trajectory'].includes(effect.engine) ? effect.engine : 'native');
          setPresetId(effect.presetId || null);
          setBrushId(effect.brushId || 'crescent_blade');
          const effectFirst = fxClamp(Math.round(Number(effect.firstFrame ?? payload.firstFrame) || 0), 0, Math.max(0, stateFrameCount - 1));
          const effectLast = fxClamp(Math.round(Number(effect.lastFrame ?? payload.lastFrame)), effectFirst, Math.max(effectFirst, stateFrameCount - 1));
          setFirstFrame(effectFirst);
          setLastFrame(effectLast);
          setPoints(effect.points || nextPoints);
          setStats(effect.stats || null);
          setTrackedEffect(effect);
          if (!options.silent) setNotice({ kind: 'success', text: options.successText || T('手动轨迹已保存。') });
          return effect;
        } catch (error) {
          setNotice({ kind: 'error', text: T(trackedEffect?.id ? '轨迹保存失败：{n0}' : '特效创建失败：{n0}', { n0: error.message }) });
          return null;
        } finally {
          savingRef.current = false;
          setSavingPoints(false);
        }
      };
      const commitDirection = async (nextDirection, options = {}) => {
        if (!selectedState || savingRef.current) return null;
        let normalized = null;
        if (nextDirection !== null && nextDirection !== undefined) {
          const angle = Number(nextDirection);
          if (!Number.isFinite(angle)) return null;
          normalized = fxNormalizeAngle(angle);
        }
        const settled = committedDirectionRef.current;
        const unchanged = normalized === null
          ? settled === null
          : settled !== null && Math.abs(normalized - settled) < 0.000001;
        if (unchanged) {
          setDirection(normalized);
          return trackedEffect || null;
        }
        const previous = options.previous !== undefined ? options.previous : direction;
        setPlaying(false);
        setPreviewDone(false);
        setPlayTime(frameStep / fps);
        setDirection(normalized);
        const saved = await savePoints(points, { silent: true, direction: normalized });
        if (!saved) {
          committedDirectionRef.current = previous;
          setDirection(previous);
          setNotice({ kind: 'error', text: T('方向保存失败，已恢复原方向。') });
          return null;
        }
        setNotice({ kind: 'success', text: options.successText || T('方向已保存。') });
        return saved;
      };
      const handleRangeChange = async (field, value) => {
        if (!selectedState || blocked || savingRef.current) return;
        setStrokeUndo(null);
        const parsed = Math.round(Number(value));
        if (!Number.isFinite(parsed)) return;
        let nextFirst = firstFrame;
        let nextLast = lastFrame;
        if (field === 'first') {
          nextFirst = fxClamp(parsed, 0, Math.max(0, stateFrameCount - 1));
          if (nextFirst > nextLast) nextLast = nextFirst;
        } else {
          nextLast = fxClamp(parsed, 0, Math.max(0, stateFrameCount - 1));
          if (nextLast < nextFirst) nextFirst = nextLast;
        }
        if (nextFirst === firstFrame && nextLast === lastFrame) return;
        const oldRange = { first: firstFrame, last: lastFrame, points, frameStep, playTime, playing, visited: new Set(visitedRef.current) };
        const nextPoints = fxResizePoints(points, selectedState.start, nextFirst, nextLast, fps);
        setPlaying(false);
        setPlayTime(0);
        setFirstFrame(nextFirst);
        setLastFrame(nextLast);
        setPoints(nextPoints);
        setFrameStep(fxClamp(frameStep, 0, Math.max(0, nextPoints.length - 1)));
        visitedRef.current = new Set(nextPoints.map((point) => point.frame - selectedState.start));
        const saved = await savePoints(nextPoints, { silent: true, firstFrame: nextFirst, lastFrame: nextLast });
        if (!saved) {
          setFirstFrame(oldRange.first);
          setLastFrame(oldRange.last);
          setPoints(oldRange.points);
          setFrameStep(oldRange.frameStep);
          setPlayTime(oldRange.playTime);
          setPlaying(oldRange.playing);
          visitedRef.current = oldRange.visited;
          return;
        }
        setNotice({ kind: 'success', text: T('特效范围已更新；淡入淡出保持不变。') });
      };
      const handleSwitchEffect = async (effect) => {
        if (!effect || effect.id === trackedEffect?.id || blocked || savingRef.current) return;
        if (trackedEffect?.id) {
          const saved = await savePoints(points, { silent: true });
          if (!saved) return;
        }
        applyEffect(effect);
        setNotice(null);
      };
      const handleAddEffect = async () => {
        if (!selectedState || blocked || addingRef.current) return;
        addingRef.current = true;
        setAddingFx(true);
        try {
          if (!trackedEffect?.id) {
            await savePoints(points, { successText: T('已新建特效并切换过去。') });
            return;
          }
          const savedCurrent = await savePoints(points, { silent: true });
          if (!savedCurrent) return;
          const duration = Math.round(Math.max(0.05, (selectedState.end - selectedState.start) / fps) * 100) / 100;
          const data = await api(`/projects/${project.id}/effects/manual`, jsonReq('POST', {
            stateId: selectedState.id,
            firstFrame: 0,
            lastFrame: Math.max(0, stateFrameCount - 1),
            points: fxDraftRangePoints(selectedState, 0, Math.max(0, stateFrameCount - 1), fps),
            element: T('特效'),
            style: 'flame',
            color: FX_STYLE_META.flame.color,
            width: 1,
            intensity: 1,
            pixelSize: 4,
            lifetime: duration,
            delay: 0,
            fadeIn: Math.min(0.15, duration * 0.25),
            fadeOut: Math.min(0.25, duration * 0.35),
            loop: false,
            direction: null,
            engine: 'native',
            presetId: null,
            brushId: 'crescent_blade',
          }));
          if (data?.project) onProjectChange(data.project);
          if (!data?.effect) throw new Error('missing effect');
          applyEffect(data.effect);
          setNotice({ kind: 'success', text: T('已新建特效并切换过去。') });
        } catch (error) {
          setNotice({ kind: 'error', text: T('特效创建失败：{n0}', { n0: error.message }) });
        } finally {
          addingRef.current = false;
          setAddingFx(false);
        }
      };
      const onPointerDown = (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (blocked || !points.length) return;
        setStrokeUndo(null);
        event.preventDefault();
        const point = pointerPoint(event);
        const index = playing ? playIndex : frameStep;
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer capture is optional */ }
        setPlaying(false);
        setNotice(null);
        setFrameStep(index);
        setPlayTime(index / fps);
        visitedRef.current.add(index);
        const next = points.map((item, itemIndex) => (itemIndex === index ? { ...item, x: point.x, y: point.y, confidence: 1 } : item));
        dragRef.current = { index, prevPoints: points, latest: next };
        setPoints(next);
      };
      const onPointerMove = (event) => {
        const drag = dragRef.current;
        if (!drag) return;
        const point = pointerPoint(event);
        const next = drag.latest.map((item, itemIndex) => (itemIndex === drag.index ? { ...item, x: point.x, y: point.y, confidence: 1 } : item));
        drag.latest = next;
        setPoints(next);
      };
      const finishPointer = async (event) => {
        const drag = dragRef.current;
        if (!drag) return;
        dragRef.current = null;
        try { event.currentTarget.releasePointerCapture?.(event.pointerId); } catch { /* already released */ }
        if (event.type === 'pointercancel') {
          setPoints(drag.prevPoints);
          return;
        }
        setPoints(drag.latest);
        const saved = await savePoints(drag.latest, { successText: T('第 {n0} 帧位置已保存。', { n0: selectedState.start + firstFrame + drag.index + 1 }) });
        if (!saved) setPoints(drag.prevPoints);
      };
      const directionFromPointer = (event) => {
        const rect = stageRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0 || !currentPoint) return currentDirection;
        const centerX = rect.left + currentPoint.x * rect.width;
        const centerY = rect.top + currentPoint.y * rect.height;
        let angle = Math.atan2(event.clientY - centerY, event.clientX - centerX);
        if (event.shiftKey) {
          const snap = Math.PI / 12;
          angle = Math.round(angle / snap) * snap;
        }
        return fxNormalizeAngle(angle);
      };
      const onDirectionDown = (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (blocked || savingRef.current || !currentPoint) return;
        event.preventDefault();
        event.stopPropagation();
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer capture is optional */ }
        setPlaying(false);
        setPreviewDone(false);
        setNotice(null);
        const startAngle = fxNormalizeAngle(currentDirection);
        directionDragRef.current = {
          previous: direction,
          startAngle,
          latest: startAngle,
          moved: false,
        };
      };
      const onDirectionMove = (event) => {
        const drag = directionDragRef.current;
        if (!drag) return;
        event.preventDefault();
        event.stopPropagation();
        const next = directionFromPointer(event);
        if (!drag.moved) {
          const delta = Math.abs(next - drag.startAngle);
          if (Math.min(delta, Math.PI * 2 - delta) < 0.012) return;
          drag.moved = true;
        }
        drag.latest = next;
        setDirection(next);
      };
      const finishDirection = (event) => {
        const drag = directionDragRef.current;
        if (!drag) return;
        directionDragRef.current = null;
        event.preventDefault();
        event.stopPropagation();
        try { event.currentTarget.releasePointerCapture?.(event.pointerId); } catch { /* already released */ }
        if (event.type === 'pointercancel' || !drag.moved) {
          setDirection(drag.previous);
          return;
        }
        setDirection(drag.latest);
        void commitDirection(drag.latest, {
          previous: drag.previous,
          successText: T('方向已保存。'),
        });
      };
      const handleAutoDirection = (event) => {
        if (blocked || savingRef.current) return;
        const useAuto = event.target.checked;
        if (useAuto) {
          if (direction !== null) {
            void commitDirection(null, { previous: direction, successText: T('已切换为自动方向。') });
          }
        } else {
          if (direction === null) {
            void commitDirection(fxNormalizeAngle(autoDirection), {
              previous: null,
              successText: T('已切换为手动方向，拖动箭头或输入角度调整。'),
            });
          }
        }
      };
      const toggleDrawingMode = () => {
        if (blocked || savingRef.current) return;
        setPlaying(false);
        setPreviewDone(false);
        setNotice(null);
        strokeDragRef.current = null;
        setStrokeDraft(null);
        setDrawingMode((active) => !active);
      };
      const beginStroke = (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (blocked || savingRef.current || !points.length) return;
        event.preventDefault();
        event.stopPropagation();
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer capture is optional */ }
        const point = pointerPoint(event);
        setPlaying(false);
        setPreviewDone(false);
        setNotice(null);
        strokeDragRef.current = {
          raw: [point],
          previous: {
            points,
            frameStep,
            playTime,
            visited: new Set(visitedRef.current),
          },
        };
        setStrokeDraft([point]);
      };
      const moveStroke = (event) => {
        const drag = strokeDragRef.current;
        if (!drag) return;
        event.preventDefault();
        event.stopPropagation();
        const point = pointerPoint(event);
        const last = drag.raw[drag.raw.length - 1];
        const rect = stageRef.current?.getBoundingClientRect();
        const pixelDistance = Math.hypot((point.x - last.x) * (rect?.width || 1), (point.y - last.y) * (rect?.height || 1));
        if (pixelDistance < 2.5) return;
        drag.raw.push(point);
        setStrokeDraft(drag.raw.slice());
      };
      const finishStroke = async (event) => {
        const drag = strokeDragRef.current;
        if (!drag) return;
        strokeDragRef.current = null;
        event.preventDefault();
        event.stopPropagation();
        try { event.currentTarget.releasePointerCapture?.(event.pointerId); } catch { /* already released */ }
        if (event.type === 'pointercancel') {
          setStrokeDraft(null);
          return;
        }
        const raw = drag.raw;
        const rect = stageRef.current?.getBoundingClientRect();
        let drawnPixels = 0;
        for (let index = 1; index < raw.length; index += 1) {
          drawnPixels += Math.hypot((raw[index].x - raw[index - 1].x) * (rect?.width || 1),
            (raw[index].y - raw[index - 1].y) * (rect?.height || 1));
        }
        setStrokeDraft(null);
        if (raw.length < 2 || drawnPixels < 10) {
          setNotice({ kind: 'info', text: T('线条太短，请在画面上拖动绘制更长的一笔。') });
          return;
        }
        const nextPoints = fxPointsFromStroke(raw, selectedState, firstFrame, lastFrame, fps, analysis.width, analysis.height);
        const previous = drag.previous;
        setPoints(nextPoints);
        setFrameStep(0);
        setPlayTime(0);
        visitedRef.current = new Set(nextPoints.map((point) => point.frame - selectedState.start));
        const saved = await savePoints(nextPoints, { silent: true });
        if (!saved) {
          setPoints(previous.points);
          setFrameStep(previous.frameStep);
          setPlayTime(previous.playTime);
          visitedRef.current = previous.visited;
          return;
        }
        setStrokeUndo(previous);
        setNotice({ kind: 'success', text: T('已按笔迹生成 {n0} 个轨迹点。', { n0: nextPoints.length }) });
      };
      const undoStroke = async () => {
        if (!strokeUndo || blocked || savingRef.current) return;
        const previous = strokeUndo;
        const current = {
          points,
          frameStep,
          playTime,
          visited: new Set(visitedRef.current),
        };
        setPoints(previous.points);
        setFrameStep(previous.frameStep);
        setPlayTime(previous.playTime);
        visitedRef.current = new Set(previous.visited);
        const saved = await savePoints(previous.points, { silent: true });
        if (!saved) {
          setPoints(current.points);
          setFrameStep(current.frameStep);
          setPlayTime(current.playTime);
          visitedRef.current = current.visited;
          return;
        }
        setStrokeUndo(null);
        setNotice({ kind: 'success', text: T('已撤销画线生成。') });
      };
      const goToFrame = async (target, copyCurrent) => {
        if (blocked || target < 0 || target >= points.length || target === frameStep) return;
        setPlaying(false);
        let nextPoints = points;
        let changed = false;
        if (copyCurrent && !visitedRef.current.has(target)) {
          setStrokeUndo(null);
          const source = points[frameStep] || points[0];
          nextPoints = points.map((item, index) => (index === target ? { ...item, x: source.x, y: source.y, confidence: 1 } : item));
          setPoints(nextPoints);
          changed = true;
        }
        visitedRef.current.add(target);
        setFrameStep(target);
        setPlayTime(target / fps);
        if (changed || !trackedEffect) {
          const saved = await savePoints(nextPoints, { silent: true });
          if (!saved) setPoints(points);
        }
      };
      const jumpToFrame = (value) => {
        if (blocked || !points.length) return;
        const target = Math.max(0, Math.min(points.length - 1, Number(value) || 0));
        setPlaying(false);
        visitedRef.current.add(target);
        setFrameStep(target);
        setPlayTime(target / fps);
      };
      const togglePlayback = () => {
        if (blocked) return;
        if (playing) {
          setPlaying(false);
          setPreviewDone(false);
          return;
        }
        setNotice(null);
        setPreviewDone(false);
        setPlayTime(0);
        setPlaying(true);
      };
      const wakeEditingPreview = (event) => {
        const target = event?.target;
        if (target && typeof target.closest === 'function' && target.closest('[data-fx-play]')) return;
        if (previewDone) setPreviewDone(false);
      };
      const handleStyle = (event) => {
        const next = event.target.value;
        const previousMeta = FX_STYLE_META[style];
        const nextMeta = FX_STYLE_META[next];
        if (!nextMeta) return;
        setStyle(next);
        if (!previousMeta || String(color).toLowerCase() === previousMeta.color.toLowerCase()) setColor(nextMeta.color);
      };
      const handleEngine = (event) => {
        const requested = event.target.value;
        const next = ['anormal', 'trajectory'].includes(requested) ? requested : 'native';
        if (next === engine) return;
        if (next === 'anormal') {
          const fallback = anormalCatalog[0] || { id: 'fireball_comet', defaultColor: '#ff7a2f', name: '烈焰彗星火球' };
          const preset = currentPreset || anormalCatalog.find((item) => item.id === presetId) || fallback;
          if (!presetId || presetId !== preset.id) setPresetId(preset.id);
          const nativeMeta = FX_STYLE_META[style];
          if (!nativeMeta || String(color).toLowerCase() === nativeMeta.color.toLowerCase()) setColor(preset.defaultColor);
        }
        setDrawingMode(next === 'trajectory');
        setStrokeDraft(null);
        strokeDragRef.current = null;
        setEngine(next);
      };
      const handleBrush = async (event) => {
        const next = anormalBrushes.find((item) => item.id === event.target.value)
          || ANORMAL_BRUSH_FALLBACK.find((item) => item.id === event.target.value);
        if (!next || next.id === brushId || blocked) return;
        const previous = brushId;
        setBrushId(next.id);
        setPlaying(false);
        setPreviewDone(false);
        const saved = await savePoints(points, { silent: true, brushId: next.id });
        if (!saved) setBrushId(previous);
      };
      const commitBrushLook = async (field, value) => {
        if (!selectedState || blocked) return;
        const numeric = Number(value);
        const previous = Number(trackedEffect?.[field] ?? (field === 'width' ? width : intensity));
        if (!Number.isFinite(numeric) || Math.abs(numeric - previous) < 0.000001) return;
        const saved = await savePoints(points, { silent: true, [field]: numeric });
        if (!saved) {
          if (field === 'width') setWidth(previous);
          else setIntensity(previous);
        }
      };
      const handlePreset = (event) => {
        const next = anormalCatalog.find((item) => item.id === event.target.value);
        if (!next) return;
        const previousDefault = currentPreset?.defaultColor || FX_STYLE_META[style]?.color || '';
        if (!currentPreset || String(color).toLowerCase() === String(previousDefault).toLowerCase()) setColor(next.defaultColor);
        setPresetId(next.id);
      };
      const handleExport = async () => {
        if (blocked || exportingFx) return;
        setExportingFx(true);
        setNotice(null);
        try {
          const effect = await savePoints(points, { silent: true });
          if (!effect) return;
          const data = await api(`/projects/${project.id}/effects/export`, jsonReq('POST', {
            effectId: effect.id, element: effect.element, style: effect.style, color: effect.color,
            width: Number(effect.width), intensity: Number(effect.intensity), pixelSize: Number(effect.pixelSize),
            lifetime: Number(effect.lifetime), delay: Number(effect.delay), fadeIn: Number(effect.fadeIn), fadeOut: Number(effect.fadeOut),
            loop: Boolean(effect.loop), firstFrame: effect.firstFrame ?? firstFrame, lastFrame: effect.lastFrame ?? lastFrame,
          }));
          if (data?.project) onProjectChange(data.project);
          setTrackedEffect(data.effect);
          setNotice({ kind: 'success', text: T('特效脚本包已生成，可下载 ZIP。') });
        } catch (error) {
          setNotice({ kind: 'error', text: T('导出特效失败：{n0}', { n0: error.message }) });
        } finally {
          setExportingFx(false);
        }
      };
      const handleDelete = async () => {
        if (!trackedEffect || blocked) return;
        setDeletingFx(true);
        setNotice(null);
        try {
          const data = await api(`/projects/${project.id}/effects/${trackedEffect.id}`, { method: 'DELETE' });
          if (data?.project) onProjectChange(data.project);
          const remaining = (data?.project?.effects || []).find((item) => item.stateId === selectedState.id
            && item.start === selectedState.start && item.end === selectedState.end);
          if (remaining) applyEffect(remaining);
          else resetDraft();
          setNotice({ kind: 'info', text: T('已删除该特效。') });
        } catch (error) {
          setNotice({ kind: 'error', text: T('删除特效失败：{n0}', { n0: error.message }) });
        } finally {
          setDeletingFx(false);
        }
      };
      const exportInfo = trackedEffect?.export || null;
      return h('section', {
        className: 'vss-card vss-fx-card',
        onPointerDownCapture: wakeEditingPreview,
        onKeyDownCapture: wakeEditingPreview,
      },
        h('div', { className: 'vss-card-head' },
          h('div', null,
            h('h2', { className: 'vss-card-title' }, h(Icon, { name: 'sparkles', size: 15 }), T('动作特效')),
            h('p', { className: 'vss-hint', style: { marginTop: 3 } }, T('每个动作可添加多个特效，逐帧拖动标记定位；首尾帧只限定轨迹，淡入淡出独立控制。')),
          ),
          h('div', { className: 'vss-timeline-meta' },
            h('span', { className: 'vss-badge vss-badge--brand' }, displayStateName(selectedState)),
            trackedEffect && h('span', { className: 'vss-badge vss-badge--ok' }, h(Icon, { name: 'check', size: 11 }), T('已保存')),
          ),
        ),
        h('div', { className: 'vss-fx-tabs', role: 'tablist', 'aria-label': T('动作特效列表') },
          stateEffects.map((effect, index) => {
            const active = trackedEffect?.id === effect.id;
            const effectFirst = fxClamp(Math.round(Number(effect.firstFrame) || 0), 0, Math.max(0, stateFrameCount - 1));
            const effectLast = fxClamp(Math.round(Number(effect.lastFrame ?? stateFrameCount - 1)), effectFirst, Math.max(effectFirst, stateFrameCount - 1));
            return h('button', {
              key: effect.id, type: 'button', role: 'tab', className: 'vss-fx-tab',
              'data-testid': 'vss-fx-tab', 'data-active': active ? 'true' : 'false', 'aria-selected': active,
              title: T('切换到此特效'), disabled: blocked,
              onClick: () => { void handleSwitchEffect(effect); },
            },
              h('span', { className: 'vss-fx-tab-dot', style: { background: effect.color || FX_STYLE_META[effect.style]?.color || FX_STYLE_META.flame.color } }),
              h('span', { className: 'vss-fx-tab-name' }, effect.element || T('特效')),
              h('span', { className: 'vss-fx-tab-range' }, T('第 {n0}–{n1} 帧', { n0: effectFirst + 1, n1: effectLast + 1 })),
            );
          }),
          h('button', {
            type: 'button', className: 'vss-btn vss-btn--sm vss-fx-add', 'data-testid': 'vss-fx-add',
            onClick: () => { void handleAddEffect(); }, disabled: blocked,
          },
            addingFx ? h('span', { className: 'vss-spinner', style: { width: 10, height: 10, borderWidth: 1.5 } }) : h('span', { 'aria-hidden': 'true' }, '+'),
            T(addingFx ? '新建中…' : '新建特效')),
        ),
        notice && h(Notice, { notice, onDismiss: () => setNotice(null) }),
        h('div', { className: 'vss-fx-layout' },
          h('div', { className: 'vss-fx-visual' },
            h('div', {
              ref: stageRef, className: `vss-fx-stage${drawingMode ? ' vss-fx-stage--drawing' : ''}`, tabIndex: 0, role: 'group',
              'aria-label': T('手动逐帧编排画布'), 'data-testid': 'vss-fx-stage',
              style: { aspectRatio: `${analysis.width} / ${analysis.height}`, '--vss-fx-color': color },
              onPointerDown: drawingMode ? beginStroke : onPointerDown,
              onPointerMove: drawingMode ? moveStroke : onPointerMove,
              onPointerUp: drawingMode ? finishStroke : finishPointer,
              onPointerCancel: drawingMode ? finishStroke : finishPointer,
            },
              h('img', {
                className: 'vss-fx-frame', src: mediaUrl(project.id, displayFrame.file, `${analysis.createdAt}-${displayFrame.index}-fx`),
                alt: `${displayStateName(selectedState)} ${T('帧 {n0} / {n1}', { n0: displayFrame.index + 1, n1: analysis.frames.length })}`,
                draggable: false,
              }),
              h('canvas', {
                ref: canvasRef, className: 'vss-fx-canvas', width: analysis.width, height: analysis.height,
                'aria-hidden': 'true',
              }),
              !playing && currentPoint && h('div', {
                className: 'vss-fx-point-handle',
                'data-testid': 'vss-fx-point-handle',
                style: { left: `${currentPoint.x * 100}%`, top: `${currentPoint.y * 100}%` },
                title: T('拖动标记设置当前帧位置'),
              }),
              !playing && !drawingMode && engine !== 'trajectory' && currentPoint && h('div', {
                className: 'vss-fx-direction',
                style: {
                  left: `${currentPoint.x * 100}%`, top: `${currentPoint.y * 100}%`,
                  transform: `rotate(${currentDirection}rad)`,
                },
              },
                h('span', { className: 'vss-fx-direction-line', 'aria-hidden': 'true' }),
                h('button', {
                  type: 'button', className: 'vss-fx-direction-handle', 'data-testid': 'vss-fx-direction-handle',
                  'aria-label': T('拖动旋转特效方向（按住 Shift 吸附 15°）'),
                  title: T('拖动旋转特效方向（按住 Shift 吸附 15°）'), disabled: blocked,
                  onPointerDown: onDirectionDown, onPointerMove: onDirectionMove,
                  onPointerUp: finishDirection, onPointerCancel: finishDirection,
                }, h('span', { 'aria-hidden': 'true' })),
              ),
              drawingMode && strokeDraft && strokeDraft.length > 1 && h('svg', {
                className: 'vss-fx-stroke', viewBox: '0 0 1 1', preserveAspectRatio: 'none', 'aria-hidden': 'true',
              },
                h('polyline', {
                  className: 'vss-fx-stroke-shadow', fill: 'none', vectorEffect: 'non-scaling-stroke',
                  points: strokeDraft.map((point) => `${point.x},${point.y}`).join(' '),
                }),
                h('polyline', {
                  className: 'vss-fx-stroke-line', fill: 'none', vectorEffect: 'non-scaling-stroke',
                  points: strokeDraft.map((point) => `${point.x},${point.y}`).join(' '),
                }),
              ),
              h('span', { className: 'vss-fx-stage-pill' },
                previewDone
                  ? `${displayStateName(selectedState)} · ${T('预览结束')}`
                  : playing
                    ? `${displayStateName(selectedState)} · ${T('播放特效预览')}`
                    : `${displayStateName(selectedState)} · ${T('帧 {n0} / {n1}', { n0: firstFrame + frameStep + 1, n1: stateFrameCount })}`),
            ),
            h('div', { className: 'vss-fx-stage-foot' },
              h('div', { className: 'vss-timeline-meta' },
                h('button', {
                  type: 'button', className: 'vss-btn vss-btn--sm', 'data-fx-play': 'true',
                  onClick: togglePlayback, disabled: blocked,
                  'aria-label': T(playing ? '暂停' : previewDone ? '重播' : '播放'),
                }, h(Icon, { name: playing ? 'pause' : 'play', size: 12 }), T(playing ? '暂停' : previewDone ? '重播' : '播放')),
                h('button', {
                  type: 'button', className: 'vss-btn vss-btn--sm', onClick: () => { void goToFrame(frameStep - 1, false); },
                  disabled: blocked || playing || frameStep <= 0,
                }, h(Icon, { name: 'left', size: 12 }), T('上一帧')),
                h('button', {
                  type: 'button', className: 'vss-btn vss-btn--sm vss-fx-next', 'data-testid': 'vss-fx-next',
                  onClick: () => { void goToFrame(frameStep + 1, true); },
                  disabled: blocked || playing || frameStep >= points.length - 1,
                }, T('下一帧'), h(Icon, { name: 'right', size: 12 })),
                points.length > 1 && h('input', {
                  type: 'range', className: 'vss-range', style: { width: 110 }, min: 0, max: points.length - 1, step: 1, value: displayStep,
                  disabled: blocked || playing, 'aria-label': T('预览帧'), onChange: (event) => jumpToFrame(event.target.value),
                }),
              ),
              !playing && h('span', { className: 'vss-hint' },
                T(previewDone ? '预览结束，点击画面或修改参数继续编辑'
                  : drawingMode ? '按住并拖动鼠标或触控笔，在画面上画线生成轨迹'
                    : '暂停后拖动圆点，逐帧设置位置')),
            ),
          h('div', { className: 'vss-fx-spatial-controls' },
            h('div', { className: 'vss-fx-draw-tools' },
              h('button', {
                type: 'button', className: `vss-btn vss-btn--sm vss-fx-draw-toggle${drawingMode ? ' vss-btn--primary' : ''}`,
                'data-testid': 'vss-fx-draw-toggle', 'data-active': drawingMode ? 'true' : 'false',
                'aria-pressed': drawingMode, disabled: blocked, onClick: toggleDrawingMode,
              }, h(Icon, { name: 'pen', size: 13 }), T(drawingMode ? '退出画线' : '画线生成轨迹')),
              strokeUndo && h('button', {
                type: 'button', className: 'vss-btn vss-btn--sm vss-btn--quiet', 'data-testid': 'vss-fx-stroke-undo',
                disabled: blocked, onClick: () => { void undoStroke(); },
              }, h(Icon, { name: 'undo', size: 13 }), T('撤销画线')),
              h('span', { className: 'vss-hint vss-fx-draw-hint' },
                T(drawingMode
                  ? '在画面上按住并画线，松开后自动平滑并分配到首尾帧；画线会替换当前轨迹，可随时撤销。'
                  : '也可以直接在画面上画一笔，自动生成整条逐帧轨迹。')),
            ),
            h('div', { className: 'vss-grid2' },
              h('label', { className: 'vss-field' },
                h('span', { className: 'vss-field-label' }, T('首帧')),
                h('select', {
                  className: 'vss-select', value: firstFrame + 1, disabled: blocked, 'data-testid': 'vss-fx-range-start',
                  'aria-label': T('特效首帧'), onChange: (event) => { void handleRangeChange('first', Number(event.target.value) - 1); },
                }, Array.from({ length: stateFrameCount }, (_, index) => h('option', { key: index, value: index + 1 }, T('第 {n0} 帧', { n0: index + 1 })))),
              ),
              h('label', { className: 'vss-field' },
                h('span', { className: 'vss-field-label' }, T('尾帧')),
                h('select', {
                  className: 'vss-select', value: lastFrame + 1, disabled: blocked, 'data-testid': 'vss-fx-range-end',
                  'aria-label': T('特效尾帧'), onChange: (event) => { void handleRangeChange('last', Number(event.target.value) - 1); },
                }, Array.from({ length: stateFrameCount }, (_, index) => h('option', { key: index, value: index + 1 }, T('第 {n0} 帧', { n0: index + 1 })))),
              ),
            ),
            h('p', { className: 'vss-hint vss-fx-range-hint' },
              T('首尾帧只限定轨迹采样范围；淡入淡出由生命周期独立控制，超过尾帧时会停在最后位置继续播放并淡出。')),
            engine !== 'trajectory' && h('div', { className: 'vss-fx-direction-row' },
              h('label', { className: 'vss-check vss-fx-auto-direction' },
                h('input', {
                  type: 'checkbox', checked: !manualDirection, disabled: blocked,
                  'data-testid': 'vss-fx-direction-auto', onChange: handleAutoDirection,
                }),
                T('自动方向'),
              ),
              h('div', { className: 'vss-fx-direction-number' },
                h(FxNumberInput, {
                  label: T('方向（度）'), value: Math.round((currentDirection * 180) / Math.PI) % 360,
                  min: 0, max: 359, step: 1, disabled: blocked,
                  onChange: (value) => {
                    setDirection(fxNormalizeAngle((value * Math.PI) / 180));
                    setPreviewDone(false);
                  },
                  onCommit: (value) => {
                    void commitDirection((value * Math.PI) / 180, {
                      previous: committedDirectionRef.current,
                      successText: T('方向已保存。'),
                    });
                  },
                }),
              ),
            ),
            engine !== 'trajectory' && h('p', { className: 'vss-hint vss-fx-direction-hint' },
              engine === 'anormal'
                ? T('0° 向右、顺时针增大。自动方向保持 Anormal 预设的原始朝向；拖动箭头或输入角度后会整张旋转并保存为手动方向，按住 Shift 吸附 15°。')
                : T('0° 向右、顺时针增大。自动方向由轨迹推算（火焰默认向上）；拖动画面上的箭头可旋转方向，按住 Shift 吸附 15°。取消自动或拖动箭头后会保存为手动方向。')),
          ),
          ),
          h('div', { className: 'vss-fx-controls' },
            h('div', { className: 'vss-fx-control-col vss-fx-control-col--looks' },
            h('label', { className: 'vss-field' },
              h('span', { className: 'vss-field-label' }, T('元素名称')),
              h('input', {
                className: 'vss-input', value: element, maxLength: 32, list: 'vss-fx-element-options', disabled: blocked,
                placeholder: T('拳头'), onChange: (event) => setElement(event.target.value),
              }),
            ),
            h('div', { className: 'vss-grid2' },
              h('label', { className: 'vss-field' },
                h('span', { className: 'vss-field-label' }, T('渲染引擎')),
                h('select', {
                  className: 'vss-select', value: engine, disabled: blocked, 'data-testid': 'vss-fx-engine',
                  onChange: handleEngine,
                },
                  h('option', { value: 'native' }, T('原生像素引擎')),
                  h('option', { value: 'anormal' }, 'Anormal VFX'),
                  h('option', { value: 'trajectory' }, T('Anormal 轨迹笔触')),
                ),
              ),
              h('div', { className: 'vss-field' },
                h('span', { className: 'vss-field-label' }, T('主色')),
                h('div', { className: 'vss-color-row' },
                  h('input', {
                    type: 'color', className: 'vss-color-input', value: color, disabled: blocked,
                    'aria-label': T('主色'), onChange: (event) => setColor(event.target.value),
                  }),
                  h('span', { className: 'vss-color-code' }, String(color).toUpperCase()),
                ),
              ),
            ),
            engine === 'native' ? h('label', { className: 'vss-field' },
              h('span', { className: 'vss-field-label' }, T('特效风格')),
              h('select', { className: 'vss-select', value: style, disabled: blocked, onChange: handleStyle },
                FX_STYLE_ORDER.map((key) => h('option', { key, value: key }, T(FX_STYLE_META[key].label)))),
            ) : engine === 'anormal' ? h('div', { className: 'vss-anormal-preset' },
              h('label', { className: 'vss-field' },
                h('span', { className: 'vss-field-label' }, T('Anormal VFX 预设')),
                h('select', {
                  className: 'vss-select', value: presetId || '', disabled: blocked || anormalCatalog.length === 0,
                  'data-testid': 'vss-fx-anormal-preset', onChange: handlePreset,
                },
                  anormalCatalog.length === 0 && h('option', { value: presetId || '' },
                    T(anormalLoadError ? '预设加载失败' : '正在加载预设…')),
                  presetGroups.map((group) => h('optgroup', {
                    key: group.theme, label: `${T(group.label)} · ${group.items.length}`,
                  }, group.items.map((item) => h('option', { key: item.id, value: item.id }, `${T(item.name)} · ${T(ANORMAL_PHASE_LABELS[item.phase] || item.phase)}`)))),
                ),
              ),
              currentPreset && h('p', { className: 'vss-hint vss-fx-preset-hint' },
                `${T(currentPreset.name)} · ${T(ANORMAL_THEME_LABELS[currentPreset.theme] || currentPreset.theme)} / ${T(ANORMAL_PHASE_LABELS[currentPreset.phase] || currentPreset.phase)} · ${currentPreset.summary}`),
              anormalLoadError && h('p', { className: 'vss-hint vss-fx-preset-error' },
                T('Anormal VFX 预设加载失败：{n0}', { n0: anormalLoadError })),
              presetError && h('p', { className: 'vss-hint vss-fx-preset-error' },
                T('Anormal VFX 预设渲染失败：{n0}', { n0: presetError })),
              presetLoading && h('p', { className: 'vss-hint vss-fx-preset-hint' }, T('正在准备预设帧…')),
              h('p', { className: 'vss-hint vss-fx-preset-hint' },
                T('Anormal 预设自带造型与内部动画；像素块大小控制整体缩放，主色、方向、生命周期和逐帧轨迹仍可调整。')),
            ) : h('div', { className: 'vss-anormal-preset vss-brush-preset' },
              h('label', { className: 'vss-field' },
                h('span', { className: 'vss-field-label' }, T('笔触类型')),
                h('select', {
                  className: 'vss-select', value: brushId, disabled: blocked || anormalBrushes.length === 0,
                  'data-testid': 'vss-fx-brush', onChange: handleBrush,
                }, (anormalBrushes.length ? anormalBrushes : ANORMAL_BRUSH_FALLBACK).map((item) => h('option', { key: item.id, value: item.id }, T(item.name)))),
              ),
              currentBrush && h('p', { className: 'vss-hint vss-fx-preset-hint' },
                `${T(currentBrush.name)} · ${T(currentBrush.description)}`),
              brushLoading && h('p', { className: 'vss-hint vss-fx-preset-hint' }, T('正在沿轨迹生成笔触…')),
              brushError && h('p', { className: 'vss-hint vss-fx-preset-error' },
                T('轨迹笔触渲染失败：{n0}', { n0: brushError })),
              brushFrames && !brushFrames.valid && h('p', { className: 'vss-hint vss-fx-brush-empty' },
                T('当前轨迹过短：点击“画线生成轨迹”，在画面上画一笔。')),
              h('p', { className: 'vss-hint vss-fx-preset-hint' },
                T('五种笔触各有独立的骨架、刃口、飞白与切面；主色作为基调，冷白电芯、金白焰心、墨色与冰青晶面会按类型变化。')),
            ),
            engine !== 'anormal' && h('div', { className: 'vss-grid2' },
              h('label', { className: 'vss-field' },
                h('span', { className: 'vss-field-label' },
                  engine === 'trajectory' ? T('笔触宽度') : T('拖尾宽度'),
                  h('span', { className: 'vss-field-value' }, `${Number(width).toFixed(2)}×`)),
                h('input', {
                  type: 'range', className: 'vss-range', min: 0.4, max: 3, step: 0.05, value: width, disabled: blocked,
                  onChange: (event) => setWidth(Number(event.target.value)),
                  onPointerUp: (event) => { void commitBrushLook('width', event.currentTarget.value); },
                  onKeyUp: (event) => { void commitBrushLook('width', event.currentTarget.value); },
                }),
              ),
              h('label', { className: 'vss-field' },
                h('span', { className: 'vss-field-label' },
                  T('特效强度'),
                  h('span', { className: 'vss-field-value' }, `${Number(intensity).toFixed(2)}×`)),
                h('input', {
                  type: 'range', className: 'vss-range', min: 0.2, max: 2, step: 0.05, value: intensity, disabled: blocked,
                  onChange: (event) => setIntensity(Number(event.target.value)),
                  onPointerUp: (event) => { void commitBrushLook('intensity', event.currentTarget.value); },
                  onKeyUp: (event) => { void commitBrushLook('intensity', event.currentTarget.value); },
                }),
              ),
            ),
            h('div', { className: 'vss-grid2' },
              engine !== 'trajectory' && h('label', { className: 'vss-field' },
                h('span', { className: 'vss-field-label' },
                  engine === 'anormal' ? T('像素大小（缩放）') : T('像素块大小'),
                  h('span', { className: 'vss-field-value' }, `${Math.round(Number(pixelSize) || 4)} px`)),
                h('input', {
                  type: 'range', className: 'vss-range', min: 1, max: 16, step: 1, value: pixelSize, disabled: blocked,
                  onChange: (event) => setPixelSize(Number(event.target.value)),
                }),
              ),
              h('label', { className: 'vss-check vss-fx-loop' },
                h('input', { type: 'checkbox', checked: loop, disabled: blocked, onChange: (event) => setLoop(event.target.checked) }),
                T('循环播放'),
              ),
            ),
            ),
            h('div', { className: 'vss-fx-control-col vss-fx-control-col--lifecycle' },
            h('div', { className: 'vss-section-title' }, T('生命周期')),
            h('div', { className: 'vss-grid2' },
              h(FxNumberInput, { label: T('存留时间（秒）'), value: lifetime, min: 0.05, max: 30, step: 0.05, disabled: blocked, onChange: setLifetime }),
              h(FxNumberInput, { label: T('延迟（秒）'), value: delay, min: 0, max: 10, step: 0.05, disabled: blocked, onChange: setDelay }),
              h(FxNumberInput, { label: T('淡入（秒）'), value: fadeIn, min: 0, max: 10, step: 0.05, disabled: blocked, onChange: setFadeIn }),
              h(FxNumberInput, { label: T('淡出（秒）'), value: fadeOut, min: 0, max: 10, step: 0.05, disabled: blocked, onChange: setFadeOut }),
            ),
            h('p', { className: 'vss-hint vss-fx-lifecycle-hint' },
              T('淡入 / 淡出同时控制成形、透明度与像素消散；设为 0 会立即出现或消失。')),
            h('div', { className: 'vss-fx-actions' },
              h('button', {
                type: 'button', className: 'vss-btn vss-btn--primary', 'data-testid': 'vss-fx-export',
                onClick: handleExport, disabled: blocked || exportingFx || points.length === 0,
              }, exportingFx ? h('span', { className: 'vss-spinner', style: { width: 11, height: 11, borderWidth: 1.5 } }) : h(Icon, { name: 'download', size: 14 }),
              T(exportingFx ? '打包中…' : '导出特效脚本包 ZIP')),
              trackedEffect && h('button', {
                type: 'button', className: 'vss-btn vss-btn--sm vss-btn--quiet', onClick: handleDelete, disabled: blocked,
              }, T(deletingFx ? '删除中…' : '删除特效')),
            ),
            points.length > 0 && h('div', { className: 'vss-fx-stats' },
              h('span', null, T('第 {n0}–{n1} 帧', { n0: firstFrame + 1, n1: lastFrame + 1 })),
              h('span', null, h('strong', null, `${points.length}`), ` ${T('帧')}`),
              h('span', null, T('手动逐帧')),
              h('span', null, `${T('生命周期')} `, h('strong', null, `${Number(lifetime).toFixed(2)}s`)),
              h('span', null, `${Math.round(Number(pixelSize) || 4)} px`),
            ),
            exportInfo && h('div', { className: 'vss-fx-export' },
              h('div', { className: 'vss-fx-export-meta' },
                h('strong', null, T('特效脚本包已生成')),
                h('span', null, `${T('Godot 4 + Unity C# + 轨迹 JSON')} · ${formatBytes(exportInfo.zipBytes || 0)}`),
              ),
              h('a', {
                className: 'vss-btn vss-btn--primary vss-btn--sm',
                href: `${API_BASE}/projects/${project.id}/effects/${trackedEffect.id}/download`,
                download: exportInfo.filename || undefined,
              }, h(Icon, { name: 'download', size: 13 }), T('下载特效脚本包')),
            ),
            h('p', { className: 'vss-hint' },
              engine === 'anormal'
                ? T('Anormal VFX 预设帧已烘焙进导出包：Godot/Unity 播放脚本会跟随轨迹、缩放、旋转并按生命周期淡入淡出；逐像素消散在导出脚本中以透明度淡出近似。')
                : engine === 'trajectory'
                  ? T('轨迹笔触会沿画线方向从起点生长到终点，再按生命周期淡出；导出包包含烘焙的笔触帧图集与 Godot/Unity 播放脚本。')
                  : T('分层像素特效：火焰与热烟、月牙刀光与火星、分叉雷链、星爆冲击、旋风气流和星核能量；淡入时从目标点成形，淡出时像素消散，生命周期与尾帧独立。')),
            h('datalist', { id: 'vss-fx-element-options' }, FX_ELEMENT_PRESETS.map((name) => h('option', { key: name, value: T(name) }))),
            ),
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
      return h('section', { className: 'vss-card vss-export-card' },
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

      const resetExtractionSettings = () => {
        const current = projectRef.current;
        if (!current || busy || exporting || current.status?.state === 'running') return;
        const defaults = { ...DEFAULT_CONFIG, ...(health?.defaults || {}) };
        setDraft((previous) => resetExtractionDraft(previous, current.source, defaults));
        setNotice({ kind: 'info', text: T('已恢复默认提取设置，点击“应用设置并重新提取”后生效。') });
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
            health, limits, busy, running, exporting, onAnalyze: analyzeCurrent, onReset: resetExtractionSettings,
          }),
          analysis && h(ExportPanel, {
            project, analysis, exportConfig, setExportConfig, exporting, onExport: handleExport,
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
          analysis && h('div', { className: 'vss-workspace-full' },
            h(EffectsPanel, {
              project, analysis, selectedState, busy, running, exporting,
              onProjectChange: (nextProject) => { if (nextProject?.id === activeIdRef.current) setProject(nextProject); },
            })),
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
