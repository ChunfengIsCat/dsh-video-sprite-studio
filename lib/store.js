import { mkdir, readFile, writeFile, rename, rm, readdir } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { StudioError } from './errors.js';

export const PROJECT_ID_RE = /^prj_[a-f0-9]{12}$/;

export function newProjectId() {
  return `prj_${randomBytes(6).toString('hex')}`;
}

export function newExportId() {
  return `exp_${Date.now().toString(36)}_${randomBytes(3).toString('hex')}`;
}

export function normalizeInterruptedStatus(project) {
  if (project?.status?.state === 'running') {
    return {
      ...project,
      status: {
        state: 'error',
        stage: 'interrupted',
        progress: 0,
        message: '上次处理已中断',
        error: '上次处理被中断，请重新提取角色。',
      },
    };
  }
  return project;
}

export function createStore({ dataDir }) {
  const root = resolve(dataDir);
  const projectsRoot = resolve(root, 'projects');
  const incomingRoot = resolve(root, 'incoming');
  const queues = new Map();

  async function ensure() {
    await mkdir(projectsRoot, { recursive: true });
    await mkdir(incomingRoot, { recursive: true });
  }

  function projectDir(id) {
    if (!PROJECT_ID_RE.test(String(id))) throw new StudioError('not-found', '项目不存在或已被删除。', 404);
    const dir = resolve(projectsRoot, id);
    if (!dir.startsWith(`${projectsRoot}${sep}`)) throw new StudioError('invalid-id', '项目路径无效。', 400);
    return dir;
  }

  async function writeProjectFile(project) {
    const dir = projectDir(project.id);
    const target = join(dir, 'project.json');
    const temp = `${target}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`;
    await writeFile(temp, JSON.stringify(project), 'utf8');
    await rename(temp, target);
  }

  async function createProject(project) {
    await ensure();
    const dir = projectDir(project.id);
    await mkdir(dir, { recursive: true });
    await writeProjectFile(project);
    return project;
  }

  async function readProject(id) {
    const dir = projectDir(id);
    let text;
    try {
      text = await readFile(join(dir, 'project.json'), 'utf8');
    } catch (error) {
      if (error && error.code === 'ENOENT') throw new StudioError('not-found', '项目不存在或已被删除。', 404);
      throw error;
    }
    let project;
    try {
      project = JSON.parse(text);
    } catch {
      throw new StudioError('corrupt-project', '项目数据损坏，无法读取。可以新建项目重新导入视频。', 500);
    }
    if (!project || project.id !== id) throw new StudioError('corrupt-project', '项目数据与目录不一致，无法读取。', 500);
    return normalizeInterruptedStatus(project);
  }

  /** Serializes all writes for one project; atomic rename keeps reads consistent. */
  function mutateProject(id, mutator) {
    projectDir(id);
    const previous = queues.get(id) || Promise.resolve();
    const run = previous.catch(() => undefined).then(async () => {
      const project = await readProject(id);
      const result = await mutator(project);
      const next = result && typeof result === 'object' ? result : project;
      next.updatedAt = new Date().toISOString();
      await writeProjectFile(next);
      return next;
    });
    const tail = run.catch(() => undefined);
    queues.set(id, tail);
    return run.finally(() => {
      if (queues.get(id) === tail) queues.delete(id);
    });
  }

  async function listProjects() {
    await ensure();
    let entries;
    try {
      entries = await readdir(projectsRoot, { withFileTypes: true });
    } catch {
      return [];
    }
    const projects = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || !PROJECT_ID_RE.test(entry.name)) continue;
      try {
        const project = await readProject(entry.name);
        const frames = project.analysis?.frames || [];
        const keyframeCount = frames.filter((frame) => frame.keyframe === true).length;
        projects.push({
          id: project.id,
          name: project.name,
          createdAt: project.createdAt,
          updatedAt: project.updatedAt,
          status: project.status,
          source: {
            originalName: project.source?.originalName,
            duration: project.source?.duration,
            width: project.source?.width,
            height: project.source?.height,
            fps: project.source?.fps,
          },
          frameCount: frames.length,
          stateCount: project.analysis?.states?.length || 0,
          keyframeCount,
          thumbnail: frames.length > 0 ? frames[0].thumb : null,
          export: project.export
            ? { id: project.export.id, createdAt: project.export.createdAt, zipBytes: project.export.zipBytes }
            : null,
        });
      } catch {
        // A broken or concurrently deleted project must not break the whole list.
      }
    }
    projects.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    return projects;
  }

  async function deleteProject(id) {
    const dir = projectDir(id);
    await rm(dir, { recursive: true, force: true });
  }

  /** Removes only derived extraction artifacts created by this plugin. */
  async function clearDerived(id) {
    const dir = projectDir(id);
    for (const name of ['frames', 'thumbs', 'analysis']) {
      await rm(join(dir, name), { recursive: true, force: true });
    }
  }

  return {
    root,
    projectsRoot,
    incomingRoot,
    ensure,
    projectDir,
    createProject,
    readProject,
    mutateProject,
    listProjects,
    deleteProject,
    clearDerived,
    writeProjectFile,
  };
}
