import { createStudio } from './lib/studio.js';

export const name = 'dsh-video-sprite-studio';
export const inject = ['webServer'];

/**
 * Host half: serves the project API, extracted media and export downloads on
 * the already-running DSH web server. The browser half renders the sidebar
 * entry and workbench.
 */
export function apply(ctx, config = {}) {
  const studio = createStudio({
    dataDir: config.dataDir,
    pythonPath: config.pythonPath,
    ffmpegPath: config.ffmpegPath,
    ffprobePath: config.ffprobePath,
    maxUploadMb: config.maxUploadMb,
    maxFrames: config.maxFrames,
    maxEdge: config.maxEdge,
    maxDurationSec: config.maxDurationSec,
  });
  ctx.effect(() => {
    const webServer = ctx.get('webServer');
    if (!webServer) return undefined;
    return webServer.register({
      kind: 'prefix',
      path: '/video-sprite-studio',
      auth: 'required',
      handler: (req, res, peer) => studio.handle(req, res, peer),
    });
  }, 'video-sprite-studio: http routes');
  ctx.effect(() => () => studio.dispose(), 'video-sprite-studio: jobs');
}
