# 视频序列帧工作室（Video Sprite Studio）

一个带左侧栏入口的 DSH 插件：拖入视频 → 本机提取角色 → 识别动作关键帧 → 按游戏状态拆分与微调 → 导出按状态分包的透明序列帧动画。

![视频序列帧工作室：角色预览与抽帧参数](assets/screenshots/workbench.png)

![游戏状态编排与状态预览](assets/screenshots/states.png)

## 功能

- **左侧栏入口**：在 DSH 左侧栏新增「序列帧工作室」图标，点击打开全屏工作台。
- **拖入视频**：支持 MP4、M4V、MOV、WebM、MKV、AVI（单个视频默认上限 512 MB、时长上限 300 秒，可通过环境变量调整）。也可以点击「导入视频」选择文件；工作台内随时可以拖入新视频。
- **角色提取（本地抠像）**：
  - **智能抠像**：自动判断纯色/绿幕背景、静态背景或主体识别。
  - **纯色 / 绿幕**：按背景色与颜色容差抠像，支持自动边缘羽化与去绿/蓝溢色。
  - **静态背景**：对固定镜头视频做时间中值背景建模与差分，适合角色在固定背景前运动的素材。
  - **主体识别**：使用 OpenCV GrabCut 的本地半自动分割，适合没有绿幕的实拍或渲染视频。
  - **原片保留**：不抠像，直接按原画面拆分；可用于后续在游戏引擎或图像工具中自行处理。
  - 可调：采样帧率（0.5–24 fps）、最大帧数（最多 200）、画面长边（96–1024 px）、片段起止时间、颜色容差、边缘羽化、去溢色、清除细小噪点。
- **动作关键帧**：逐帧计算轮廓差分与几何变化，结合动作峰值与加速度选出稀疏关键帧；可在时间线上点击 ◆ 手动标记或取消任何关键帧。支持「关键帧灵敏度」一键重新识别。
- **游戏状态拆分**：自动给出「待机 / 移动 / 攻击 / 技能」等候选分段；所有状态都可以：
  - 重命名、选择类型（待机 / 移动 / 攻击 / 受击 / 技能 / 动作）与颜色；
  - 调整每个状态的帧率（1–60 fps）与是否循环；
  - 在当前帧拆分、与上项/下项合并、删除（并入相邻状态）。
  - 编排操作支持一步「撤销上一步」；删除按钮明确标注为「删除并合并」。
  - 右侧实时预览当前状态的序列帧动画，预览范围跟随导出范围（关键帧或全部采样帧）。
  - 「单次」状态（如攻击）预览到最后一帧自动停止，再次播放从头开始。
- **按状态导出**：
  - 每个状态输出独立透明 PNG 图集、Aseprite 风格帧 JSON、单帧 PNG 目录；
  - 根目录 `atlas.json` 汇总来源、采样参数、裁剪框、锚点、帧时间与每个状态的图集信息；
  - 附带 `README.txt` 说明如何对齐与播放；
  - 一键打包为 ZIP 下载（同时可单独下载 `atlas.json` 与每张图集查看）。
  - 导出选项：仅关键帧 / 全部采样帧；按状态紧贴裁剪 / 全局统一裁剪 / 保持采样画布；透明边距；每行列数。
  - 导出期间会锁定本项目的编辑、提取、删除与项目切换，避免导出期间改动造成数据不一致。

## 安装与启用

- **预构建包（GitHub Release，当前可用）**：下载 [dsh-video-sprite-studio-1.0.0.tgz](https://github.com/ChunfengIsCat/dsh-video-sprite-studio/releases/download/v1.0.0/dsh-video-sprite-studio-1.0.0.tgz)，在 DSH 的 **插件 → 添加插件** 选择本地包；或执行：

  ```sh
  dsh plugin --profile <你的 profile> add https://github.com/ChunfengIsCat/dsh-video-sprite-studio/releases/download/v1.0.0/dsh-video-sprite-studio-1.0.0.tgz
  ```

  DSH Desktop 的 profile 是 `desktop`；桌面端更推荐用插件页面安装。
- **社区插件目录**：已向 `awesome-dsh-plugin` 提交收录；审核合并后会同步到 `dshmarket` 与 DSH Discover，届时可在 **插件 → 发现 / 插件市场** 搜索 `dsh-video-sprite-studio` 安装。
- **npm（尚未发布）**：npm 官方 registry 要求账号启用 2FA（或使用具备绕过 2FA 权限的 granular access token）才能发布，目前尚未上架；上架后可通过 `dsh plugin --profile <你的 profile> add dsh-video-sprite-studio` 或插件页面安装，现在请使用上面的 Release 预构建包。
- **从源码 / 本地开发**：在终端执行 `dsh plugin --profile <profile> add link:<本目录绝对路径>`，或在 DSH 插件页面选择本地目录。

插件声明了 `dsh.bundle.patch`、`dsh.client` 和 `engines.dsh`。通过插件页面安装后无需重启即可通过 Client HMR 加载；如当前页面未出现入口，刷新或重新打开 DSH 即可。

> pnpm 可能暂时忽略刚发布不满 24 小时的版本。如果无法直接解析到 `1.0.0`，请把安装目标写成 `dsh-video-sprite-studio@1.0.0`，或使用上面的 Release 预构建包。

## 环境要求

| 组件 | 用途 | 说明 |
| --- | --- | --- |
| FFmpeg / ffprobe | 读取视频元数据、抽帧 | 需要可在 PATH 中调用，或通过 `VSS_FFMPEG` / `VSS_FFPROBE` 指定完整路径 |
| Python 3.10+ | 抠像、动作特征、图集打包 | 需要 `numpy` 与 `Pillow`；推荐安装 `opencv-python` 以启用主体识别与更干净的形态学清理 |
| DSH | 插件宿主 | 本插件针对 DSH `0.4.0-rc.2` 构建，`engines.dsh` 为 `^0.4.0-rc.2` |

打开面板后左上角的本地环境提示会显示 FFmpeg / Python 是否就绪。若未就绪，界面会给出缺少项和处理建议。插件不下载模型、不需要联网、不上传视频或帧。

## 权限与本地行为

- **文件**：只读取用户拖入 / 选择的视频，并在 `VSS_DATA_DIR`（默认 `~/.dsh/video-sprite-studio`）中保存项目、抽帧、缩略图与导出文件。删除项目时只移除对应项目目录。
- **命令**：通过不带 shell 的参数数组在本机调用 `ffmpeg` / `ffprobe` 与 Python 解释器，用于抽帧、抠像编码、读取图片与打包图集。请在安装前确认这些依赖可信且来源明确。
- **网络**：插件自身不发起任何外部网络请求，不上传视频、帧或项目数据。
- **DSH 路由**：在已有且已认证的 DSH WebServer 上注册同源 prefix 路由 `/video-sprite-studio`（`auth: 'required'`），不新增监听端口。

可选环境变量：

| 变量 | 默认 | 作用 |
| --- | --- | --- |
| `VSS_DATA_DIR` | `$DSH_HOME/video-sprite-studio`（通常是 `~/.dsh/video-sprite-studio`） | 项目、源视频、帧、导出文件保存根目录 |
| `VSS_FFMPEG` / `VSS_FFPROBE` | PATH 中的 `ffmpeg` / `ffprobe` | 指定可执行文件 |
| `VSS_PYTHON` | 自动探测 PATH 中的 `python` / `python3` 与 DSH 运行时 Python | 指定 Python 解释器（需带 numpy、Pillow） |
| `VSS_MAX_UPLOAD_MB` | `512` | 单个源视频上限（MB） |
| `VSS_MAX_FRAMES` | `200` | 单项目最大采样帧数上限 |
| `VSS_MAX_DURATION_SEC` | `300` | 单个视频时长上限（秒） |

## 使用方法

1. 点击左侧栏「序列帧工作室」入口。
2. 将视频拖入虚线区域（或点「选择视频」）。导入成功后会用当前默认设置自动开始提取。
3. 等待进度完成（进度条会显示抽帧 / 角色提取 / 关键帧识别阶段，可随时取消）。
4. 在「角色预览」里切换「原片 / 抠像」检查边缘；左侧可调整抠像模式、容差、羽化以及采样参数，然后点击「应用设置并重新提取」。
5. 在「动作时间线」里点击任意帧查看；点帧右上角的 ◆ 可增删关键帧，并用「全部帧 / 仅关键帧」切换。
6. 在「游戏状态编排」里重命名状态、选择类型、设置帧率与循环；用「定位」跳到状态首帧，在当前帧点击「当前帧拆分」，或用合并/删除调整边界。右侧可播放状态预览。
7. 在「导出序列帧」里选择导出范围和裁剪策略，点击「导出序列帧 ZIP」。完成后可下载 ZIP、`atlas.json`，也可以点击各状态图集预览透明序列帧。

项目名称可在工作台标题行直接修改；项目下拉框可切换历史项目；删除项目会移除该项目的全部本地数据并需要确认。

## 导出结构

```text
<project>.zip
├─ atlas.json
├─ README.txt
└─ sprites/
   ├─ 01_idle/
   │  ├─ 01_idle.png        # 透明序列帧图集（RGBA）
   │  ├─ 01_idle.json       # Aseprite 风格帧矩形、时长、frameTags
   │  └─ frames/            # 逐帧 PNG（同一状态内尺寸一致）
   ├─ 02_move/
   └─ ...
```

`atlas.json` 主要内容：

- `sampling`：采样帧率、抠像使用模式、是否仅关键帧、裁剪模式与边距；
- `sourceCanvas`：抠像采样画布尺寸（所有帧的原始尺寸）；
- `states[]`：状态名称/类型/颜色、`fps`、`loop`、帧数、格子尺寸 `cell`、裁剪框 `crop`、`sheet` 布局、`json` 路径、`frames[]` 中每帧的 `sourceTime` / `sourceFrame` / 矩形 / 时长；
- `pivot`：原始采样画布底边中点映射到裁剪格子的归一化坐标。同一状态内的帧天然对齐；跨状态对齐时使用 `crop.x` / `crop.y` 或 `pivot`。

- 关键帧保留其原始采样时间 `sourceTime`；播放时长由各状态 `fps` 决定（`duration = round(1000 / fps)`），不是原视频的真实间隔速度；可按动画效果自行调整每个状态的帧率。
- 图集超过 8192px 边长或安全像素上限时会拒绝导出并给出提示，此时请降低画面长边、最大帧数或减少导出帧数。

## 准确性、限制与隐私

- **抠像质量取决于素材**：纯色/绿幕、固定机位背景分离效果最好；复杂背景或角色与背景颜色接近时，GrabCut 可能漏抠或留下背景，请用「原片 / 抠像」对照并调整模式、容差或改用引擎/专业工具二次处理。当前版本未集成神经网络人像分割模型。
- **自动状态分类是启发式候选**：依据轮廓运动能量、峰值与周期性把片段标为待机、移动、攻击或技能；它并不知道视频的语义。请将其视为起点，通过重命名、类型选择、拆分与合并得到准确的游戏状态。受击等类型可手动指定。
- **自动关键帧是候选**：建议逐帧检查或手动标记；导出默认只含关键帧，关闭后导出全部采样帧。
- **数据位置**：源视频、抽帧、项目 JSON、导出文件均保存在本机 `VSS_DATA_DIR`（默认 `~/.dsh/video-sprite-studio`）；插件不会上传素材。删除项目会物理删除对应项目目录。
- **资源**：纯 Python/OpenCV 本地处理；默认最大 120 帧、画面长边 512 px。高帧数、高分辨率或 GrabCut 会明显变慢，界面提供进度与取消。

## 安全设计

- HTTP 路由复用 DSH 已认证的 WebServer（`auth: 'required'`），仅同源访问；不新增未认证端口。
- 上传大小在读取流时强制限制；文件名只用作显示，磁盘文件名由插件生成；所有项目、媒体与导出路径都经过白名单和路径穿越校验。
- 调用 FFmpeg / Python 使用参数数组、`shell: false`，不拼接命令行。
- API 输入做白名单/数值范围校验；状态帧范围必须连续覆盖时间线；写入项目 JSON 采用串行队列与原子替换。

## 开发说明

目录结构：

| 路径 | 作用 |
| --- | --- |
| `index.js` | Host 插件入口，向 DSH WebServer 注册前缀路由 |
| `lib/studio.js` | HTTP API、项目生命周期、后台提取任务、导出与文件服务 |
| `lib/store.js` | 项目存储、原子写入、串行队列、列表与清理 |
| `lib/toolchain.js` | FFmpeg / Python 能力探测与子进程封装 |
| `lib/analysis.js` | 运动曲线、关键帧、状态候选分段（纯函数，可单元测试） |
| `lib/settings.js` | 采样与导出参数规范化和边界校验 |
| `lib/zip.js` | 无依赖 ZIP 写入器（store 模式，UTF-8 文件名） |
| `python/pipeline.py` | 本地抠像与逐帧特征（numpy + Pillow，OpenCV 可选） |
| `python/export.py` | 逐状态透明图集、Aseprite JSON、Atlas 与说明打包 |
| `client.js` | Client 插件：侧栏入口、主面板工作台与全部交互 |
| `tests/` | Node 单元测试、合成角色演示视频生成与验证脚本 |

运行测试（普通终端）：

```powershell
node --test tests/analysis.test.mjs tests/settings.test.mjs tests/zip.test.mjs
python -m py_compile python/pipeline.py python/export.py
python tests/test_python_pipeline.py
```

在没有子进程权限的受限沙箱里，可直接运行单个测试文件：`node tests/analysis.test.mjs`、`node tests/settings.test.mjs`、`node tests/zip.test.mjs`。

生成演示素材（绿色背景的小骑士，包含待机 / 行走 / 暂停 / 攻击 / 待机）：

```powershell
python tests/make_fixture.py --frames-dir tests/.fixtures/frames --fps 24 --duration 7.2
```
