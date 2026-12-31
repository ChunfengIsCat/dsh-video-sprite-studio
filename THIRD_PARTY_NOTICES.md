# Third-party notices

The native six-style layered pixel-effect vocabulary in this plugin was independently implemented after studying two MIT-licensed open-source libraries. No runtime code, presets, sprite sheets, demo characters, or other art files from those repositories are bundled for the native styles. Separately, the optional Anormal VFX preset mode bundles a clearly delimited MIT-licensed subset under `vendor/anormal/`, with its own upstream notice.

## pixelfx

- Source: <https://github.com/patch-gg/pixelfx>
- Reference areas: crescent slash structure (main blade, echo, dotted remnant, tip glint, sparks), forked lightning anatomy (halo/body/white core, midpoint-displaced trunk, recursive forks), impact anatomy (white diamond, asymmetric cross flare, shock ring, hot chips and sparks), flame body/tongues/embers, and wind-orb spiral arms.
- The upstream project notes that several of these recipes adapt Sprite Fusion's open-source pixel-art VFX (<https://www.spritefusion.com/pixel-art-vfx>), Copyright (c) 2026 Hugo Duprez, MIT License.

```text
MIT License

Copyright (c) 2026 Patch
Copyright (c) 2026 Hugo Duprez

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Jeff FX

- Source: <https://github.com/jeffstudio-dev/Jeff-FX-forge>
- Showcase: <https://jeffstudio-dev.github.io/Jeff-FX-forge/>
- Reference areas: an effect as a stack of independently switchable/recolorable layers; whirlwind disc made of rotating spiral arms; lightning lunge's bundled head arcs / jagged forks / orb and glints; staging of core, afterimage, glint and secondary sparks.
- The upstream project also credits pixelfx, Sprite Fusion pixel-art VFX, and Hollow Crown among its technique references.

```text
MIT License

Copyright (c) 2026 Jeff Studio

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Sprite Fusion pixel-art VFX

- Source: <https://www.spritefusion.com/pixel-art-vfx>
- Copyright (c) 2026 Hugo Duprez, MIT License (included above through the pixelfx notice).
- Reference areas: slash, impact, lightning, fire and explosion pixel recipes used as visual references by the pixelfx and Jeff FX projects from which this plugin's implementations were independently derived.

## Anormal VFX Pix

- Source: <https://github.com/AlanUncommon/anormal-vfx-pix>
- Vendored commit: `38acb6056766a6908638479db9aadd0ec67fac58`
- Vendored location: `vendor/anormal/` (license and upstream notices are kept alongside the code).
- Included code: the five core rendering modules used by reference cards, the palette generator, all 60 reference-card draw modules, generated metadata adapters (`catalog.js`, `cards.js`, `runtime.js`), and a small local width-profile extension in `core/custom-shape.js`; local modifications are documented in `vendor/anormal/README.md`.
- Not included: the Anormal node workbench UI, AI generation channels, audio DSP, SlashFX/WASM studio, Electron host, Minecraft 3D exporters and project templates.
- Copyright (c) 2026 anormalmath, MIT License. The complete license text is in `vendor/anormal/LICENSE`.
- Upstream `NOTICE.md` is copied verbatim to `vendor/anormal/NOTICE.md`; it records the project's pixelfx / Sprite Fusion attribution and its other open-source acknowledgements.
