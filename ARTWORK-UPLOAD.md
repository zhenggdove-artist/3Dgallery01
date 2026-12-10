# GGTemple artwork publishing

GM login → Shift+Y → UPLOAD ARTWORK → VALIDATE & PUBLISH.
Select the artwork, adjust its SURFACE controls, then SAVE DEFAULT.
Publishing stores the file and layout in GGTemple's persistent service. The
GitHub Pages client loads that shared library on entry; no GitHub token is
exposed in the browser.

Supported inputs:
- PNG / JPEG / WebP; alpha is retained. Still images exceeding 4096 px or the encoded upload allowance are fitted automatically, preserving aspect ratio and alpha. Already compliant inputs follow the existing byte-preserving path. Oversized still inputs use a bounded 8 MP prepared raster; unsafe, animated and multi-image sources are not flattened.
- MP4 / WebM / MOV / M4V / MKV / AVI / MPEG and other recognized video inputs. Already compatible MP4/WebM within the output allowance retain the original preparation path. Otherwise a one-shot single-thread local FFmpeg WASM Worker converts to H.264/AAC MP4 with Fast Start, automatically fits any over-budget video below the player 8 MiB (8,388,608 byte) or GM 32 MiB allowance with up to four bitrate/resolution attempts and revalidates the whole duration, audio, byte structure and browser decoding. No source bytes are sent to the converter CDN. Conversion only: 128 MB selected input, 4K / 8 MP source, 15 minutes, adaptive maximum edge 480–1920 px and up to 30 fps, five-minute timeout. The pinned @ffmpeg/core 0.12.10 CDN payload is loaded only on conversion; unsupported/corrupt inputs, low-memory devices, inaccessible CDN and unfit long clips may still fail safely. Originals are not modified.
- GLB / glTF / FBX. Select external textures and BIN files together with the
  model. Missing dependencies are rejected before publishing. Models are
  converted to self-contained GLB; textures are capped at 2048 px.

Limits: 128 MB selected still-image input (64 megapixel decode limit), 128 MB video / 64 MB other selected input, 8 MB player / 32 MB GM prepared file, 500,000 triangles and 200
mesh objects per model, 4K video, 64 uploaded artworks, 256 MB total library.
Unsupported codecs, malformed files and models requiring unavailable glTF
extensions produce an error rather than a knowingly broken gallery entry.
Keep source originals; conversion is for web delivery.

PNG thickness follows the alpha silhouette (128-sample contour). Thickness,
brightness, contrast, saturation, black point and color tint are saved with
the layout. Model thickness is controlled with XYZ scale, not image extrusion.

Regression commands:
    npm test
    node tests/fidelity-browser.mjs
    node tests/artwork-formats-browser.mjs
    node tests/artwork-upload-browser.mjs
    node tests/vitals-browser.mjs

Browser tests use local static :8000 and Worker :8788. Upload tests create
test artworks only in that local database, never the production gallery.

Player and GM upload operations show a temporary stage indicator from validation through saved-file verification. Video encoding shows the current attempt's measured progress when available; unknown-duration stages remain indeterminate. The indicator is removed on success or failure, and no upload timers or renderer loops are added.

V343: mobile/iPadOS video conversions use a disposable native WebCodecs worker (pinned Mediabunny 1.66.0; browser selects its supported native hardware/software implementation, never FFmpeg WASM on mobile), 2 MiB source cache and fixed maximum output write budget. No mobile fallback to FFmpeg WASM when a native codec is unsupported. Desktop retains the existing FFmpeg compatibility route. All converted output still passes strict byte validation and first-frame decode. Opt-in diagnostics record only numeric source size, stage, progress, output size, and upload receipt; no names, IDs or source bytes.

R483 retains upload stage boundaries and latest progress in the existing bounded local diagnostic journal. Native codec configuration uses no-preference rather than forcing a hardware accelerator unavailable on some browsers.

V344 R484: preserve compatible AAC/AVC packets when possible, adapt video configuration, use pinned small AAC-only encoder on native AAC encoder rejection. Never silently drop audio or fall back to full FFmpeg video WASM on mobile. Actual codec rejection reasons logged numerically. Integrated capture channel capacity repair and pending local export.

R485: R484 actual browser tests failed during initialization because CDN .cjs could not be loaded by importScripts. Restore the previously tested +esm core, share its namespace with the lazy AAC classic extension; keep the worker classic so the extension can be imported without duplicate registry. No codec or game behavior changes. Full actual browser verification required.

R486: one fixed output buffer reused across attempts; packet-rate probe cached; worker termination owned by one finally. Add native over-8 MiB H.264/AAC MOV preparation, malformed-file recovery, actual progress, full native first-frame validation and complete FFmpeg decode of the produced output. The test fixture generated locally is 10,380,670 bytes with 6s H.264/AAC; CI results and physical mobile performance remain to be verified. No game, playback or cap changes.
