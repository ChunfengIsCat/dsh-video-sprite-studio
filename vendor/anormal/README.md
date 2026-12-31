# Anormal VFX Pix vendored subset

- Upstream: https://github.com/AlanUncommon/anormal-vfx-pix
- Pinned commit: `38acb6056766a6908638479db9aadd0ec67fac58`
- License: MIT (see `LICENSE`); upstream third-party notices are preserved in `NOTICE.md`.
- Vendored: the rendering-core modules needed by reference cards and trajectory strokes (including `custom-shape.js`, `ribbon.js`, `bezier.js` and `timeline.js`), the palette generator, the five preset-stroke textures, all 60 reference-card draw modules, and generated metadata in `catalog.js` / `cards.js`. The adapter in `runtime.js` exposes both the 60-card renderer and the curve-to-brush renderer.
- Not vendored: the Anormal node workbench UI, AI generation, audio DSP, SlashFX, Electron host, Minecraft 3D exporters and project templates.

Except for the small extension below, the files under `core/`, `assets/palettes/` and `cards/` are unmodified upstream sources. The generated `catalog.js` pins a small per-card base orientation for directional presets and extracts the upstream anchor, duration and default palette color.

`core/custom-shape.js` adds optional per-curve `widthProfile` presets (`diamond`, `kite`, `shard`, `flame-tip`, `branch`, `branch-tip`) so brush adapters can request hard-cut crystal diamonds and chopped-root triangular kites, root-heavy flame tips or tapered lightning branches. Crystal profiles normalize the generic head-growth factor to keep sharp shoulders; the other profiles are left unchanged. When `widthProfile` is absent, the original smooth silhouette is used unchanged. All five brush-specific materials, auxiliary highlight/facet textures, layered flame halo and post-raster ink flying-white mask live in `runtime.js`; the original texture modules and reference cards remain untouched.
