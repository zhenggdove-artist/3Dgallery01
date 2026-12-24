Original prompt: Debug the exported 3D gallery. Fix artwork asset/placement confusion, invisible smoke, too-fast look controls, mobile forward movement, and performance without reducing visual quality.

## 2026-11-20: `main` 1af6712 follow-up — movement, city load, SUPPORT

- Packet capture reproduced a local reverse step after delayed initial WebSocket
  connection: client walked before any authority existed, and the first pose
  was rejected as `Spawn position rejected`. The first ACK now gates physics;
  server validation limits are unchanged. Explicit WRITE/immobilization ACKs
  no longer use ordinary move replay. Normal straight walking did not reproduce
  the reported recurring rollback in the baseline, so this is not proof that
  every production trigger has been identified.
- Repeatable Chrome profile: 24 lots hit over five attack waves, with the same
  scene and network snapshots isolated from the synthetic visual bursts. p95
  frame time 66.7 → 17.0 ms; render submission 39.4 → 5.4 ms; sampled draw calls
  1244 → 137; longest task 281 ms → no tasks ≥50 ms; shader compile calls during
  the waves 4 → 0. Reported bufferSubData bytes over the window 48.6 → 13.8 MB
  (different frame counts); numbers are a local Chrome observation, not a floor
  for all devices. Smoke, windows, signs, scars and collision remain present.
- City stores per-lot collapse state in a fixed-size GPU table; flying masonry
  is packed/instanced. The Worker uses cached reads, shared snapshots with
  per-lot patches, and equipped-only movement stats. Local real Worker smoke:
  four clients, twelve confirmed building hits, ACK p95 16 ms idle and combat,
  no movement rejection. `tests/critical-perf-{browser,room}.mjs` reproduce the
  network and rendering checks; artifacts under `output/critical-perf/`.
- SUPPORT uses the fixed NT$30 wing-canvas SKU and hosted ECPay POST with
  checkout mode/gateway matching. New Win98/Y2K UI does not render the hidden
  scene beneath the opaque modal. Live payment remains disabled until approved
  merchant secrets and the explicit production switch are configured; never
  place those secrets in Git or the browser.

## 2026-11-14 controls / equipment release

- Fixed hit tint restoration at the shared-material seam. Reproduction restored
  0xff182d instead of 0x123456; Map-based capture now restores once per material,
  including equipped models, without tinting shared health-bar materials.
- Gun VFX resolve an explicit local mouth socket through the held model world
  transform. A is attack/charge; separate AIM retains touch shoulder/scope modes.
- Independent pointer ownership for stick/charge; jump on pointerdown. Removed
  gameplay selection/callouts and context menus while retaining text-input selection.
- Ordinary jump uses original LoopOnce/clamp and holds jump pose through descent;
  original fall animation is reserved for high falls (>=40), excluding wing flight.
- Added pink overhead bars for remote players and active monster; numeric wallet
  uses raised floating Golden Girdle styling. No new render loop for these features.
- EQUIP uses the left/right slot arrangement and on-demand full-body
  render-target portrait, sharing the game renderer; no extra persistent WebGL context.
- GM inventory includes all catalog IDs on creation and subsequent verified login.
- Chat defaults to 68px near the bottom; + toggles expansion and header drags height.
- Removed INTERACT button, removed vitals backdrop blur, added entry clothing color.
- Tests: 39 unit tests; actual CDP three-finger move/charge/jump, independent releases,
  chat drag/toggle, muzzle transform, original jump flags, GM inventory, portrait,
  desktop/mobile scope/shop/editor regression; 48 VFX lifecycles with zero remaining.
  Standard game skill client ran; gameplay and portrait screenshots inspected.
- Earlier 12-item follow-up is NOT fully resolved by this release: artwork mirroring/
  overexposure, Chinese GM editor, custom discs/per-art stairs, ground coin flights,
  original WRITE cinematic/hover messages and lightweight audio remain outstanding.
  Do not describe this release as completing that older list.

## 2026-11-13 sketch / Nangan correction (in progress)

- Current request: exact original raised title + percentage, sketch HUD, original combat/plant visuals, grounded Nangan monsters except foreman, complete preload before entry.
- Reproduced old bug: player 20m above enemy lost 48 HP. New authoritative original island shockwave warning/active geometry passes height, jump and one-hit regressions. 24 tests pass.
- Source identifies foreman as 章萬安; six other Nangan base actors preloaded before entry, original height 1.575, root-motion filtering and animations. Original spell artwork, damage DOM pool, critical/headshot rules, offhand IK, insects and indexed plant growth reused.
- Cold local Chrome baseline 8505ms; after parallel artwork/model loading and suppressing hidden render loop 7887ms including six new models. Instrumented assets 752ms, ultimate preparation 2803ms, scene shader compile 937ms. Not a production/network speed claim.
- Verification: 25 unit tests pass, desktop/touch HUD + charge + six actor models pass, original red warning circle and grounded actor screenshots inspected. Existing camera/editor, all 23 weapon families, media/draft, mobile and four-character stress pass. Synthetic adventure test now isolates its fixture from incoming world snapshots. API six-seat/atomic pickup/save identity passes when run without overlapping browser seats.
- Lossless delivery: 11 artworks reduced from 25,303,106 to 15,111,224 bytes; every visible RGBA pixel and alpha checked byte-for-byte, originals untouched. Existing alpha-cleaned asset_0015 delivery remains unchanged; unused generated replacement removed. Latest cold-context local loading 5369ms; complete-before-entry maintained, no lazy admission. Hardware/GPU cache and network affect results.
- Latest 4-character stress sample: frame mean 16.65ms / p95 17ms, logic 1.04ms, submission 1.39ms; not a universal zero-lag promise.
- Released implementation 59c48dd to main and codex/temple-rebuild. Pages job 43307244067 completed successfully. Worker efcbc657-f3ac-46d8-a6f2-4d039bb728bd healthy. Actual production Chrome verified original font hash, new sketch HUD (screenshot inspected), Win98 entry, GM server authentication, movement, 13 artworks, websocket and Shift+Y; no JavaScript errors. Tests do not establish universal zero lag or pixel-perfect equivalence of every existing equipment panel.

## 2026-11-12 release verification (supersedes checkpoint below)

- Exact Golden Girdle binary verified against owner's original source. 49 source modules and four fonts tracked with SHA256 manifest; original repository/backend untouched.
- Added original garden/fishing visuals, catch/release aquariums, loot illustrations, persistent image/drawing/audio/video media, original equipment fusion and status effects, hand-held exotic weapons, token guardians, pooled ultimate effects.
- Corrected duplicate fusion consumption, fused shields, weapon-specific charge duration, stationary wing steering, gun shoulder/scope/automatic fire and hand IK. Shift+Y form step mismatch fixed; published temple-layout.json now loads on startup.
- 22 rule/contract tests pass. Real Chrome tests pass for GM eight-handle scale/XYZ rotation/server save, gun camera and controls, media roundtrip, all 23 weapon families, four gear categories, mobile entry. API test passes four fighters/two spectators, atomic coin claim, save-code identity and spectator promotion.
- Normal gameplay AMD hardware sample: 16.72 ms mean frame / 16.9 ms p95. Synthetic four-character rapid ultimate spam: 32.13 ms mean / 50.2 ms p95; do not describe this as guaranteed zero lag. Original visuals retained with capped pools.
- Standard skill client was run twice; its forced SwiftShader screenshot timed out. Actual hardware Chrome screenshots and tests passed instead. Screenshots from hardware Chrome and control checks inspected.
- Worker deployed: version 3a91db88-287b-4918-a8ed-1810cd8f1973. GM Secret updated securely. Pages release 3b9df55 succeeded (run 43252161208). Actual production Chrome verified exact font SHA, Win98 entrance, server GM auth, websocket, 13 artworks and editor; screenshots inspected, zero JS errors.
- Final regression found hidden entrance input retaining keyboard focus; entrance now blurs it and players start at ground height. Live test asserts movement distance after login. Original FX thin planes now render in a single double-sided pass; latest four-character stress sample 18.32 ms mean / 33.3 ms p95, logic 2.01 ms, submission 11.09 ms. No geometry/particle detail removed.
- Standard skill client also completed using the same script with Chrome hardware launch substituted for forced SwiftShader (dedicated hardware capture). This captured loading; gameplay is covered separately by the full Chrome suites.

## 2026-11-12 earlier interface correction checkpoint

- Golden Girdle.otf was missing in an earlier audit copy; fallback Saint caused the wrong title. Restored the font and verified SHA256 46e61e171acb970eabd7cc9918c349b851c25d448563e4613b229f1b34ffa523 matches the expected file.
- Added reproducible vendor script / source hashes, original held weapon functions, melee poses, projectile and ultimate effects, equipment models/icons, original movement constants, Win98 Notepad entry, server-validated GM authentication and 8-handle artwork editor with persistence/export.
- Browser regression passed: actual font load, two entry fields, drag orbit, original rig, Q charge, 4 proportional corners / 4 nonuniform midpoints, XYZ rotation, authoritative save. Inspected entry and GM scale screenshots.
- Hardware AMD sample: mean frame 16.93 ms; logic .75 ms, render submission 3.32 ms. Not a guarantee for every machine or full multiplayer combat stress.
- Fixed missing guardian assets and black instance materials. Connected original equipment bonuses, shield recharge, wing flap and garden/fishing server adapters. Existing 13 tests and syntax checks pass. Added 4 further contract tests; their latest npm process was still running at this checkpoint.
- REMAINING: finish original gardening / fishing world visuals and full interaction tests; special token guardian ultimate currently uses generic ultimate fallback; compare remaining scene/build props with original; mobile layout and multi-player FX stress; verify new tests and standard client; deploy updated GM secret and Worker, commit/push Pages, verify live. No claim that all original items/features are complete. Public site remains previous release.
- Active local servers: static :8000 and Wrangler :8788. Browser regression testing used local screenshots and console checks. Secrets stay in ignored .dev.vars; never commit/log them.

## 2026-06-04 current `index.html` correction

- User explicitly requested that the primary file is `index.html`; no other HTML entry should be treated as the target for this round.
- Re-read the actual exported state and asset images. The white rectangular artwork shown in the user's Image #2 is `project-01` / `assets/asset_0005.png`, not `1-processed` / `asset_0014.png`.
- The requested replacement artwork in the user's Image #3 is `S__82264084-processed` / `assets/asset_0007.png`, not `2-processed` / `asset_0011.png`.
- Directly updated the embedded `EXPORTED_STATE` in `index.html`:
  - removed `project-01` / `asset_0005.png`;
  - placed `S__82264084-processed` / `asset_0007.png` at the old white artwork position `(-17.612000002384185, 3, -3.9325752019256663)` with rotation `{x:0, y:90, z:0}`;
  - kept total artwork count at 12 and kept the replacement artwork's own size/material.
- Updated the runtime correction guards so future stale state removes only `project-01` / `asset_0005.png` and uses only `S__82264084-processed` / `asset_0007.png` as the replacement.
- Mobile camera/control changes in `index.html`:
  - mobile default camera distance is `15.5`;
  - mobile FOV is `66`;
  - mobile camera follow now copies directly to the target camera position instead of lagging behind the player;
  - mobile shoulder offset is `0`, with a lifted aim target so the actor stays in the lower-middle screen area;
  - touch look now passes `dx` directly into `applyCameraLookDelta`, so rightward swipe turns the view right;
  - pinch handlers are bound on both `canvas` and `document`;
  - obstruction fade now uses cached world bounding boxes instead of expensive geometry raycasts.
- Verification:
  - module syntax check passed for `index.html`;
  - mobile debug state reports `cameraDistance=15.5`, `cameraFov=66`, `hasWrongWhiteArtwork=false`;
  - debug state reports exactly one target artwork: `assets/asset_0007.png` at `(-17.612000002384185, 3, -3.9325752019256663)`;
  - look test: `dx=150` changes yaw from `0` to `-0.51`, matching rightward view movement;
  - pinch out test changes camera distance from `15.5` to `7.5405`; pinch in returns it to `15.5`;
  - forward mobile movement after 1.2s keeps `playerScreen.ndcX` effectively `0` and `effectiveMove.forward=1`.

## 2026-06-04

- Added cache-busting for local `assets/` and `models/` in exported viewer mode so GitHub Pages/mobile browsers do not reuse stale artwork, wall texture, or actor files.
- Split mobile joystick state from keyboard state; movement now uses a composed input vector.
- Reduced look sensitivity for mouse and touch.
- Made atmosphere visible through shader fog while reducing particle count.
- Tightened the loading gate so expected assets must be loaded before input is released.
- Verified with Playwright/CDP:
  - mobile joystick forward sets `effectiveMove.forward=1` and moves player z from `5.8` to `4.67`;
  - mobile touch look changes yaw from `0` to `0.238`;
  - desktop W moves player z from `5.8` to `2.91`;
  - desktop left-drag changes yaw from `0` to `0.408`;
  - actor FBX is loaded and proxy actor is hidden;
  - `2-processed` maps to `assets/asset_0011.png`, `1-processed` maps to `assets/asset_0014.png`.

TODO:
- None.

## 2026-06-04 handoff update after forced-entry fix

Latest user complaint:
- The user still saw the wrong white/tall artwork in the scene and reported that mobile camera distance, horizontal look direction, and player centering were still wrong.
- The user was not asking about browser cache; do not answer by blaming cache.

Root cause found:
- The deployed project has more than one reachable HTML entry.
- Previous fixes were mostly in `index.html`.
- The tracked file `光照烘焙_輸出純遊玩模式_手機優化修正版.html` is also served by GitHub Pages and did not contain the latest artwork/mobile-control fixes.
- That large Chinese HTML has `EXPORTED_STATE = null` and loads scene state from IndexedDB key `state.v12.referenceArchitectureReliefGapPerformanceFixed`, so old local scene data can still contain `1-processed` / `asset_0014.png`.
- `galleryOUTPUT.html` exists locally but is ignored by Git and is not the pushed GitHub Pages source.

Latest commit pushed:
- `4e48524 Fix mobile gallery controls and forced artwork swap`
- Pushed to `origin/main`.

Files changed in latest commit:
- `index.html`
- `光照烘焙_輸出純遊玩模式_手機優化修正版.html`

What was implemented:
- Added `applyRequiredArtworkCorrections(state)` to both HTML entries.
- The correction runs after state load, not only in exported viewer mode.
- It removes any artwork matching:
  - title `1-processed`
  - `assets/asset_0014.png`
  - `assets/1-processed.png`
- It finds replacement artwork matching:
  - title `2-processed`
  - `assets/asset_0011.png`
  - `assets/2-processed.png`
- If both exist, it copies the removed artwork's placement fields onto the replacement:
  - `wall`, `offset`, `y`, `gap`, `position`, `rotation`, `manualRotation`, `snapToWall`
- Verified target placement is `position: {x:-8.14, y:3, z:-4.46}` and `rotation.y:-361.706...`.
- Mobile default camera distance is now `12`, including the non-exported Chinese entry.
- Mobile shoulder offset is `0`, camera height offset is `.82`, and follow lerp is faster on touch devices.
- Mobile obstruction fade was added to the Chinese entry as a temporary material clone on blocking room/reference/custom-wall meshes only.
- Mobile input in the Chinese entry was upgraded:
  - separate `mobileMoveKeys` from keyboard `keys`;
  - joystick touch/pointer handling no longer interferes with camera look;
  - single-finger look uses `applyTouchCameraLookDelta(dx, dy)` so horizontal direction matches the user request;
  - pinch zoom uses `zoomCameraByScale(d / pinchDistance)`;
  - joystick reset also listens on document/window touch end/cancel/blur.
- Added `window.__galleryDebugState()` and `window.render_game_to_text()` to the Chinese entry for future browser-state debugging.

Verification performed locally:
- Started local server at `http://127.0.0.1:8097/`, then stopped it.
- JS syntax check passed for:
  - `index.html`
  - `光照烘焙_輸出純遊玩模式_手機優化修正版.html`
- Browser/CDP checks with mobile emulation:
  - `index.html`: `removedCount: 0`, replacement `2-processed` at `(-8.14, 3, -4.46)`, `cameraDistance: 12`, actor FBX loaded.
  - Chinese entry with manually injected old IndexedDB state: `removedCount: 0`, replacement `2-processed` at `(-8.14, 3, -4.46)`, `cameraDistance: 12`, `yawDelta: +0.306` after rightward touch drag.
  - Chinese entry joystick test: pushing up set `effectiveMove.forward = 1`, `mobileMoveKeys.w = true`, and moved player `z` from `5.8` to `5.400832`.

Known notes for the next AI:
- Do not edit `galleryOUTPUT.html` expecting it to deploy; it is ignored and over 100 MB.
- If the user reports the same wrong artwork again, inspect which URL they opened first. The Chinese HTML and `index.html` both now include forced correction, but GitHub Pages propagation may take a short time after push.
- Be careful with `rg` on `index.html`; it contains a huge inline exported state and can flood the terminal.
- The latest fix deliberately does not reduce visual quality: no texture downscaling, no wall relief removal, no lighting downgrade.
- There are many existing Chrome processes on the machine; if Playwright becomes slow, use a fresh browser context and avoid waiting on heavy full asset loading unless the check needs it.

Current TODO:
- None known after commit `4e48524`.

## 2026-06-04 revert and mobile-control fix

- Reverted commit `1e79ce8` because it changed the visual feel of the gallery and made parts of the architecture look transparent.
- Kept the visual path narrow: no water transparency rewrite, no reference architecture relief removal, no player depth override.
- Found the mobile control failure was mostly performance/gating, not inverted joystick math:
  - DPR=1 mobile test: joystick up sets `effectiveMove.forward=1` and moves player from `z=5.8` to `z=-1.05`;
  - touch drag left/up changes yaw by `+0.272` and pitch by `+0.168`, matching left/up look.
- Added mobile-only runtime loading for `models/model_0004.mobile.glb`; desktop still loads the original `models/model_0004.glb`.
- Added player physics substeps so slow mobile frames no longer discard elapsed movement time.
- Added a retry path to the loading gate when `DefaultLoadingManager.onLoad` does not fire immediately.
- Capped only the mobile screen-FX render target to reduce DPR=3 post-processing pressure while keeping scene materials and geometry behavior intact.
- Verified:
  - mobile DPR=3 loads `models/model_0004.mobile.glb`, reaches `23/23`, has no console errors, and joystick movement works;
  - desktop loads `models/model_0004.glb`, actor FBX is loaded, proxy actor is hidden, and left-drag changes yaw from `0` to `0.442`.

## 2026-06-04 artwork swap and mobile camera/control fix

- Added an exported-viewer runtime correction that removes `assets/asset_0014.png` (`1-processed`) from `STATE.artworks` and moves `assets/asset_0011.png` (`2-processed`) to the removed artwork's position/rotation `(-8.14, 3, -4.46)` / `y=-361.706...`, while preserving the stone artwork's own size/material.
- Fixed a loading-gate edge case: if a late large asset updates `itemsLoaded` after `managerIdle=true`, `onProgress` now re-runs `maybeReleaseGalleryLoadingGate()`.
- Mobile camera changes are deliberately limited to exported touch devices:
  - default mobile camera distance is now `9.2` instead of `4.35`;
  - shoulder offset is `0` on mobile so the actor stays horizontally centered;
  - mobile camera follow lerp is faster to keep the actor from drifting away from center;
  - camera-obstructing room/reference/custom-wall meshes are temporarily faded using cloned per-mesh materials only on mobile, then restored.
- Mobile input changes:
  - touch horizontal look uses a mobile-only inverted yaw path, leaving desktop mouse look unchanged;
  - pinch zoom now uses distance ratio (`zoomCameraByScale`) and cancels active single-finger look while pinching;
  - joystick reset is also bound at `window` level for `touchend`/`touchcancel`/`blur` to avoid stuck movement.
- Verified with Playwright/CDP:
  - mobile DPR=1 loading releases with `cameraDistance=9.2`, `asset_0014.png` absent, and `asset_0011.png` at the requested position;
  - left swipe changes yaw from `0` to `-0.272`;
  - pinch out changes camera distance from `9.2` to `5.75`;
  - joystick forward sets `effectiveMove.forward=1` and moves the player; after touch end, `effectiveMove` returns to `0`;
  - player screen center after movement is effectively centered (`ndcX ~= 0`);
  - desktop route still loads original `models/model_0004.glb`, releases the loading gate, and does not include `asset_0014.png`.

TODO:
- None.

## 2026-06-05 documentation catch-up and audio/loading update

Current user request:
- Read the project Markdown, supplement missing records for user-edited content, change the loading page to English, hide every resource name/file name/path from loading, show only percentage plus `Loading asset X of Y.`, add water-movement and water-impact sounds, then push to GitHub Pages.

Unrecorded project state found after the last handoff notes:
- `index.html` is still the GitHub Pages entry point. `README.txt` confirms Pages root must contain `index.html`, `state.min.json`, `asset_manifest_full.json`, `assets/`, and `models/`.
- Several commits after `132e26c` changed `index.html` without updating this Markdown. Current runtime includes expanded mobile controls: joystick movement plus `T` take, `K` attack, and `J` jump buttons.
- Current runtime includes ARPG-style artwork interaction: `startTakeArtwork()`, `throwHeldArtwork()`, and `attackArtwork()` let the player pick up artwork, hold it in front of the camera, throw it, or kick it; thrown/kicked artworks use physics and can float on water.
- Current runtime includes water-body gameplay and editing support: water bodies have container/material settings, water-level/wave/caustic/motion-distortion/splash values, player wading/swimming state, ripples, foam rings, splash particles, and water container collision.
- Current runtime includes screen FX and lighting/shadow corrections that were not recorded before: `applyRequiredLightingAndShadowCorrections()` keeps smoke/dreamcore FX, disables flat ambient/hemisphere fill, disables stale baked light data, and tags `lightingDebugMarker = 20260605_disable_flat_environment_light_restore_smoke_fx_realtime_shadows`.
- Current runtime includes shadow-cache/light-bake controls that preserve current light/shadow shape in play mode while stopping shadow-map recalculation, plus forced shadow-map refresh before baking.
- Current mobile viewer state uses `models/model_0004.mobile.glb`, `VIEWER_MOBILE_CAMERA_DISTANCE = 7.2`, `MOBILE_VIEWER_START_POSE = {x:-1.6, y:0, z:1.95, yaw:0, pitchDeg:-10}`, and camera obstruction fade for blocking architecture/walls.
- Asset binaries `assets/22.png`, `assets/asset_0015.png`, and `assets/stone13.png` were updated after the previous notes.
- New sound files already existed in `sound/` for water walking, player water landing, and item water drop.

Changes made in this round:
- Loading gate visible text is now English-only and limited to:
  - percentage, e.g. `37%`;
  - `Loading asset X of Y.`
- Loading no longer displays resource names, file names, paths, current URLs, or failure file labels. The old detail/item UI is hidden or overwritten by the asset count line.
- Added a small runtime audio manager:
  - unlocks/prepares audio from first pointer, touch, or keyboard input;
  - cache-busts local sound URLs with the existing `ASSET_CACHE_VERSION`;
  - stops the looping walk sound when the viewer is not ready or the window blurs.
- Added sound triggers:
  - water walking loop plays while the player is moving inside water and not head-submerged;
  - player water-landing sound plays once when falling crosses the water surface;
  - artwork water-drop sound plays once when thrown/kicked artwork first touches water.

Verification so far:
- Extracted `index.html` module script, removed import lines, and parsed it with Node `new Function(...)`: passed.
- Loading DOM check at `http://127.0.0.1:8098/index.html?debugInput`: visible text was exactly two lines (`0%` and `Loading asset 0 of 1.`), with no `assets/`, `models/`, `sound/`, file extensions, or `ESC` hint.
- Static Playwright screenshot saved to `output/loading-static-check.png` and visually inspected: only percentage, progress bar, and `Loading asset 0 of 1.` are visible.
- Local HTTP checks for all three sound files returned `200`.

Current TODO:
- None after this change is pushed to `origin/main` for GitHub Pages.

## 2026-06-05 water jump, movement, throw, and splash tuning

Current user request:
- Add the player jump-out-of-water sound from `sound/`.
- Fade the water-walking loop when movement stops instead of cutting it off.
- Reduce desktop player movement speed to 75% of the current effective speed.
- Double the thrown artwork/item launch speed.
- Make player water exit, player water landing, and item water-drop splash reactions 3-5x larger.
- Push the finished change to GitHub Pages.

Changes made:
- Added `playerWaterExit` to runtime sound assets and preload/unlock handling.
- Water-walking audio now keeps its loop but fades out over `WATER_WALK_FADE_MS` when movement stops, then pauses/resets after the fade.
- Desktop effective player speed scale changed from `0.8` to `0.6`; touch devices keep the previous `0.8` scale.
- `ARPG_INTERACTION.throwSpeed` changed from `8.8` to `17.6`; kick speed is unchanged.
- Added `WATER_IMPACT_RESPONSE_SCALE = 4` and applied it only to jump-out-of-water, player water landing, and artwork/item water-drop splash trigger strengths.

Verification so far:
- Extracted `index.html` module script, removed import lines, and parsed it with Node `new Function(...)`: passed.
- `git diff --check`: passed.
- Local HTTP `HEAD` checks for all four runtime sound files returned `200`, including the new jump-out-of-water sound.
- Static Playwright screenshot with JavaScript disabled saved to `output/water-tuning-static-loading.png` and visually inspected: loading still shows only `0%` plus `Loading asset 0 of 1.`.
- Static JS checks passed for the new sound path, desktop/touch speed scales, doubled throw speed, water-walk fade call, and scaled splash trigger points.
- The required `develop-web-game` Playwright client was attempted with a short space-key payload, but this project still timed out under headless SwiftShader before completing the run; no committed code was changed to work around that test limitation.

Current TODO:
- None after this change is pushed to `origin/main`.

## 2026-08-30 continuation after web ChatGPT changes

Current user request:
- Inspect and preserve the latest corrections made through web ChatGPT, then continue improving the artwork water-impact effect and severe gallery lag.
- Keep the gallery 50% darker, retain visible gray dust, and make the water surface respond with a deep impact-center depression plus large waves/ripples.

Continuity check:
- Confirmed the latest web-edited repository state was clean at commit `4a59aa1` (`A`) before making this continuation.
- Continued directly from that commit without resetting, reverting, or replacing the web changes.

Final splash refinement:
- Kept the fixed pooled GPU architecture and the same three draw calls per active impact: one point cloud, one torn crown sheet, and one shader ripple plane.
- Refined the point shader into vertically stretched main droplets and softer round mist, with stronger water/specular highlights after the 50% gallery dimming overlay.
- Refined the crown shader with lacy breakup, torn top edges, foam at the base, and a highlighted rim.
- Increased ripple-edge contrast and shifted the impact tint toward pale water rather than gray.
- Corrected reverse-edge `smoothstep` expressions so the shader result is defined and portable across WebGL drivers.
- Added no geometry, per-particle meshes, runtime allocations, or extra draw calls for these visual changes.

Performance and visual verification:
- Confirmed the dominant lag source from the web-edited build: exported viewer startup disabled its baked shadow-cache runtime and forced six shadow-casting lights to refresh every frame. The hardware probe fell from about `51.01 ms` average work (`171.10 ms` p95) to about `5.76 ms` (`7.40 ms` p95) when those shadow maps were refreshed once and frozen.
- Preserved the web fix that uses the one-time shadow refresh/cache path, restores frustum culling for architecture/artwork meshes, lowers water-grid density, omits the redundant exported-viewer caustic overlay, and caches the mobile actor safety traversal/material setup.
- Hardware-accelerated desktop at `1440x900`: steady CPU-side frame work `7.48 ms`; eight rapid impacts recycle into three active slots and nine splash draw calls at `7.53 ms`, with 860 droplets per impact and zero legacy particle Meshes.
- Hardware-accelerated mobile at `390x844`: steady `55.3 FPS`, `4.50 ms` frame work, and `5.80 ms` p95; stress remained `55.7 FPS`, `4.29 ms`, two active slots, six splash draw calls, 560 droplets per impact, and zero legacy particle Meshes.
- Final mobile reload after removing measurement-only controls ran at `58.1 FPS`, `4.34 ms` frame work, and `5.30 ms` p95 with one active detailed impact.
- Visually inspected desktop and mobile rise/crown/ripple stages: darkened architecture, visible gray dust, raised splash plume, crown sheet/mist, and concentric impact deformation were all present.
- No new WebGL or shader errors were logged. Existing project warnings remain for textures without image data and FBX vertices with more than four skinning weights.
- The required headless `develop-web-game` client was attempted with the standard action payload; the full scene again stalled under SwiftShader and was stopped after a bounded wait. Hardware-browser regression testing completed successfully instead.
- Removed the temporary shadow-cache/reference-visibility measurement buttons and actions. Query-gated splash stage/stress controls and performance telemetry remain available for future regression testing and are invisible in normal gallery use.

Current TODO:
- None.

## 2026-08-29 brightness, dust, physical water response, and deep performance diagnosis

Current user request:
- Reduce the overall gallery brightness by 50%.
- Restore visible gray dust motes.
- Make thrown artwork deform the water surface: a deep impact-center depression, large ripples, and waves instead of only a detached splash.
- Deep-debug severe gallery lag and make desktop/mobile operation substantially smoother.

Diagnosis loop:
- Added query-gated frame telemetry for FPS, frame interval, CPU-side frame work, p95 work, draw calls, triangles, points, geometries, textures, and pixel ratio. It is inactive during normal gallery use.
- Next: capture desktop/mobile baseline before changing rendering behavior, rank falsifiable performance hypotheses, then change one variable at a time.

## 2026-08-29 detailed artwork water-impact rebuild

Current user request:
- Replace the crude artwork/item water splash with a highly detailed but computationally lean effect that does not make the 3D gallery stutter.

Implementation direction:
- Diagnosed the main performance risk: the previous artwork impact path created as many as 860 separate Three.js Mesh objects and materials for one impact.
- Replaced that heavy artwork-only path with a fixed-size pooled GPU effect. Ballistic droplet positions are evaluated in a vertex shader, so hundreds of droplets render in one draw call instead of hundreds of draw calls.
- The visual is layered into a deterministic central jet, crown droplets, outer mist, an animated torn crown sheet, and five shader-drawn foam/ripple rings.
- Desktop uses a three-slot pool capped at 900 droplets per impact; touch devices use a two-slot pool capped at 560. Repeated impacts recycle the oldest slot and allocate no new scene objects.

## 2026-08-29 natural artwork water-impact correction

Current user request:
- Remove the unnatural white-line inverted cone shown when artwork is thrown into water.
- Rebuild the response around recognizable game-water physics while keeping the gallery smooth.

Root cause:
- The inverted cone was literal geometry, not a random WebGL artifact: `CylinderGeometry(.86,.18,1,36,1,true)` made a continuous sheet whose top was almost five times wider than its base.
- The crown fragment shader covered that frustum with high-contrast strands, so the translucent surface read as a white wire cone.
- Impact strength counted most of the artwork's large horizontal throw velocity as vertical displacement energy, exaggerating splash height and water-surface deformation.

Changes:
- Replaced the continuous frustum with ten disconnected, tapered splash-sheet lobes in one shared `BufferGeometry` and one draw call. The lobes rise, flare slightly, fall, and fade without forming a closed cone.
- Kept the effect at three draw calls per active impact: one GPU point cloud, one broken splash sheet, and one ripple plane.
- Added per-droplet annular origins so crown droplets emerge from the displaced-water rim instead of every particle radiating from one mathematical point.
- Reduced the GPU particle pool from 900/560 to 360 desktop / 220 touch and reduced the pool density on touch devices. No per-droplet Mesh or Material is created.
- Reworked ripple rendering from five simultaneous graphic rings to a primary wavefront plus two weaker delayed trailing waves.
- Added footprint-aware impact response. Surface depression and splash radius now use the artwork's world-space waterline footprint; vertical velocity controls most splash energy, while horizontal velocity only biases the spray direction and adds a small wake contribution.
- Added `uImpactRadius` to the water-surface shader, reducing the previous oversized fixed-radius bowl and tying the cavity/rim to displaced area.

Verification:
- `index.html` module syntax check passes.
- `git diff --check` passes.
- Static reference checks confirm the old `CylinderGeometry(.86,.18,...)` and every crown reference are removed.
- The local WebGL visual test path remains query-gated through `debugInput` / `debugWaterSplash`; external browser acquisition was unavailable in the current restricted runtime, so deployment preview still requires the connected browser or GitHub-hosted branch.
- Kept the existing water-surface displacement/caustic response and item water-drop audio.
- Added debug telemetry for active pooled impacts, legacy Mesh particle count, per-impact droplet count, and draw-call count.

Current TODO:
- Completed syntax check and `git diff --check` successfully.
- Ran the required `develop-web-game` client; as in previous project notes, the full scene stalled in headless SwiftShader after loading the large WebGL assets, so the run was stopped after a bounded wait.
- Used the hardware-accelerated in-app browser against the same local `index.html` and visually inspected frozen rise, crown, and ripple phases. The first pass looked like oversized glass spheres; retuned sprite perspective, sizes, opacity, height, and outward spread, then reloaded and inspected all phases again.
- Final desktop stress telemetry after eight rapid impacts: three pooled active slots, nine draw calls, 860 droplets per impact, zero legacy particle Meshes, and zero console errors.
- Final mobile-width stress telemetry: two pooled active slots, six draw calls, 560 droplets per impact, zero legacy particle Meshes, and zero console errors.
- Forced-lifetime cleanup test ended with zero active splash slots and zero splash draw calls, confirming reuse/cleanup.
- None remaining.

## 2026-06-05 artwork water impact splash upgrade

Current user request:
- Artwork/item water impact splash is still too small, too sparse, and not detailed/realistic enough.
- Splash particle count must be at least 10 times the current amount.
- Splash height must be higher.
- Item water impact must create water ripples like player water movement, with more/larger ripple layers.
- Push the result to GitHub Pages.

Diagnosis:
- `WATER_IMPACT_RESPONSE_SCALE = 4` increased impact strength, but `spawnWaterSplash()` still clamped particle count to a maximum of 86 because it used `clamp(splash,0,1)`.
- The global water particle pool limit was 560, so even if more particles were requested they would be trimmed away.
- Item impact already touched `uRippleCenter` and `uMotionCenter`, but `uRippleStrength` and `uMotionStrength` were capped too low for a heavy dropped artwork impact, and only one foam ring was spawned.

Changes made:
- Added artwork-impact-only constants:
  - `ARTWORK_WATER_IMPACT_PARTICLE_MULTIPLIER = 10`
  - `ARTWORK_WATER_IMPACT_PARTICLE_LIMIT = 1800`
  - height, outward, ring-layer, and ring-scale multipliers.
- `spawnWaterSplash()` now accepts options for particle multiplier, pool limit, height multiplier, outward multiplier, particle lifetime, and multi-layer foam rings.
- Artwork water impacts now spawn 5 expanding foam/ripple rings plus 3 delayed aftershock ripple rings.
- Artwork water impacts now raise shader ripple cap to `4.8` and motion/wake cap to `5.2`, so the water surface and caustic/motion reaction are much larger.
- Droplets now include vertical plume particles, crown-splash particles, and smaller mist particles for a denser, more detailed impact.
- Player water movement still uses the old/default splash path; only artwork/item impact receives the heavy settings.

Verification so far:
- Extracted `index.html` module script, removed import lines, and parsed it with Node `new Function(...)`: passed.
- `git diff --check`: passed.
- Static math check confirmed the old capped count was 86 and the new artwork-impact count is 860, exactly 10x.
- Static math check confirmed the high plume upward velocity ceiling is substantially higher than the previous path.
- Local HTTP `HEAD` for `index.html` returned `200`.
- Static Playwright screenshot with JavaScript disabled saved to `output/artwork-water-impact-static-loading.png` and visually inspected: loading still shows only `0%` plus `Loading asset 0 of 1.`.
- The required `develop-web-game` Playwright client was attempted with the standard short action payload, but the large WebGL page still timed out under headless SwiftShader; residual headless processes were cleaned up.

Current TODO:
- None after this change is pushed to `origin/main`.

## 2026-06-05 restore to 06e4e46, smoke off, mobile audio gate, and held model rotation

Current user request:
- Restore the project to commit `06e4e46` on `main` first.
- Turn off the smoke effect.
- Fix mobile audio so background music is loaded and playing before entering the site, instead of only starting after jump/move input.
- Fix 3D model artwork flipping upside down when picked up with `T`.
- Push the result to GitHub Pages.

Restore:
- Local `main` was reset hard to `06e4e46` as requested before applying fixes.
- The remote had one newer commit (`95f8260`) after `06e4e46`, so the final push for this round needs to overwrite remote `main` with the restored-base fix commit.

Diagnosis:
- Smoke/fog was not coming from editor state alone; `applyRequiredLightingAndShadowCorrections()` explicitly restored `state.atmosphere.enabled=true` every run.
- Background music was created as an `Audio` node but was not part of the loading gate readiness model. On mobile, browsers generally require a user gesture for audible playback, so the fix keeps the loading gate up until the background music is loaded and playback has started from the first touch/pointer/key gesture.
- Held artwork rotation was shared for images and 3D models. `updateHeldArtwork()` changed `rotation.y` and `rotation.z` every frame, which destroys the 3D model's preserved orientation when picked up.

Changes made:
- Runtime correction now disables atmosphere/smoke with `enabled:false`, `intensity:0`, `opacity:0`, and `layers:0`, while keeping the existing dreamcore screen filter and realtime shadow corrections.
- Background music now has loading/playback tracking:
  - `loadeddata`/`canplay`/`canplaythrough` mark the audio asset loaded;
  - `playing` marks background music started;
  - loading progress includes one audio item;
  - gallery release waits for both background audio loaded and background audio started;
  - first loading-screen touch/pointer/key unlocks audio and starts background music before the site is released.
- If the first unlock attempt cannot start music yet, later gestures retry instead of being ignored.
- Held 3D model artwork keeps its existing rotation while being carried; only non-model/image artwork gets the floating spin.
- Added audio flags to `window.__galleryDebugState()` for non-UI verification.

Verification so far:
- Extracted `index.html` module script, removed import lines, and parsed it with Node `new Function(...)`: passed.
- Static JS checks passed for smoke disabled, audio loading gate fields, release waiting on runtime audio, background music load/play tracking, retryable unlock behavior, and model-only rotation guard.
- Local HTTP `HEAD` checks for all five runtime sound files returned `200`.
- Static Playwright screenshot with JavaScript disabled saved to `output/fix-audio-smoke-static-loading.png` and visually inspected: loading still shows only `0%` plus `Loading asset 0 of 1.`.
- The required `develop-web-game` Playwright client was attempted with a `space` unlock payload, but this large WebGL page still timed out under headless SwiftShader; residual headless processes were cleaned up.

Current TODO:
- None after this restored-base fix is pushed to `origin/main`.

## 2026-06-05 water-walk audio debug and background music

Current user request:
- Debug the broken player walking-in-water sound. It was continuing to play automatically instead of following user movement.
- Add looping background music from `sound/backgroundmusic.MP3`.

Diagnosis:
- Reproduced the audio state-machine bug with a small Node harness: repeated `updateWaterWalkSound(false)` calls created a new fade timer every frame.
- Root cause: the previous fade guard allowed inactive-but-currently-fading water-walk audio to call `fadeOutRuntimeSound('waterWalk')` again, clearing and restarting the fade before it could finish.

Changes made:
- `updateWaterWalkSound(false)` now starts fade-out only on the active-to-inactive transition; later inactive frames return immediately and let the existing fade complete.
- Added `backgroundMusic` to `SOUND_ASSET`, preloads it as a looping runtime audio node, skips muted one-shot priming for that node, and starts it after audio unlock.
- Background music uses `BACKGROUND_MUSIC_VOLUME = .28` and does not participate in `stopRuntimeSounds()`, which remains scoped to the water-walk loop.

Verification so far:
- Bug harness before the fix produced `intervalsStarted=13`; fixed harness produced `intervalsStarted=1`.
- Extracted `index.html` module script, removed import lines, and parsed it with Node `new Function(...)`: passed.
- Local HTTP `HEAD` checks for all five runtime sound files returned `200`, including `backgroundmusic.MP3`.
- Static JS checks passed for background-music asset wiring, loop-node creation, skip-priming behavior, start-after-unlock behavior, and the fixed water-walk fade guard.
- Static Playwright screenshot with JavaScript disabled saved to `output/audio-debug-static-loading.png` and visually inspected: loading still shows only `0%` plus `Loading asset 0 of 1.`.
- The required `develop-web-game` Playwright client was attempted again with a two-frame no-input payload, but this large WebGL page still timed out under headless SwiftShader; no committed code was changed to work around that test limitation.

Current TODO:
- None after this change is pushed to `origin/main`.

## 2026-06-05 camera look debug and dreamcore filter off

Current user request:
- Debug the camera being stuck in a tiny up/down range and unable to rotate freely.
- Turn off the dreamcore filter.
- Push the result to GitHub Pages.

Diagnosis:
- The base camera input was still updating yaw and pitch, and `camPitch` was already allowed to move between `-88` and `88` degrees.
- The exported mobile viewer camera branch ignored most of that pitch. It clamped the actual `lookAt` vertical offset to only `-24` to `14` degrees and kept the camera position at a fixed height, so touch look felt locked to a narrow vertical range.
- Dreamcore was still forced on at startup by `applyRequiredLightingAndShadowCorrections()`, and the initial body class also included `fx-enabled fx-dreamcore`.

Changes made:
- Removed the initial `fx-enabled fx-dreamcore` body classes.
- Runtime correction now keeps smoke/fog off and forces `screenFx` to `enabled:false` with `preset:'none'`.
- Added mobile camera pitch limits of `-72` to `72` degrees.
- Updated the mobile viewer camera branch so pitch affects both camera height/distance and the look target, instead of using the old narrow `-24` to `14` degree clamp.

Verification so far:
- Extracted `index.html` module script, removed import lines, and parsed it with Node `new Function(...)`: passed.
- `git diff --check`: passed.
- Static checks passed for dreamcore startup classes being inactive, runtime screen filter being disabled, and the old narrow mobile pitch clamp being removed.
- Local HTTP `HEAD` for `index.html` returned `200`.
- Static Playwright screenshot with JavaScript disabled saved to `output/camera-filter-static-loading.png` and visually inspected: loading still shows only `0%` plus `Loading asset 0 of 1.`.
- Mobile camera math harness confirmed applied pitch clamps to `-72` and `72` degrees, with camera position and look target both responding to pitch.
- The required `develop-web-game` Playwright client was attempted with the standard short action payload, but the large WebGL page still timed out under headless SwiftShader; residual headless processes were cleaned up.

Current TODO:
- None after this change is pushed to `origin/main`.

## 2026-08-30 merge-conflict resolution before push

Diagnosis:
- Local `main` at `d4d4181` and remote `origin/main` at `dc6afce` had diverged by one commit each.
- GitHub Desktop had already started a merge; `index.html` contained three unresolved conflict regions while `progress.md` merged normally.
- The remote commit replaced the old cone/crown splash with a directional multi-lobe water sheet using per-particle origins and Fresnel shading. Blindly choosing the local conflict side would have left that sheet fragment referencing an undeclared `uTime` uniform.

Resolution:
- Preserved the remote sheet geometry, directional motion, Fresnel fragment shader, per-particle `aOrigin`, and natural water tint.
- Preserved the local portable droplet `smoothstep` expressions, brighter droplet/ripple highlights, and removal of temporary performance-probe controls.
- Renamed the staged debug phase to `SPLASH SHEET` without restoring the removed shadow/reference measurement buttons.

Verification:
- Conflict-marker scan, module syntax check, and `git diff --check` passed.
- Hardware WebGL browser loaded all 24 assets and compiled the merged shaders with zero console errors.
- Eight-impact stress state reported three pooled effects, nine splash draw calls, 214 particles for the latest impact, zero legacy particle Meshes, `3.50 ms` average CPU frame work, and `4.40 ms` p95.
- The required headless game client was attempted but again stalled under SwiftShader; it was stopped after a bounded wait. Hardware-browser visual/state/error verification passed.

Current TODO:
- None after the merge commit is pushed to `origin/main`.

## 2026-08-30 size-driven water, flooded backrooms, and performance pass

Current user request:
- Reduce artwork throw distance to one third.
- Scale splash height, water depression, ripple depth, and wave travel from each thrown artwork's world-space width/height/depth, using `20 x 20 x 2` as the large reference.
- Shrink airborne dust to one fifth while increasing its count thirty times.
- Add a switchable flooded-office/backrooms gallery with placed artwork and lighting.
- Deep-debug lag, verify desktop/mobile behavior, and push the result.

Root causes and changes:
- Throw speed was still the previous `17.6`; it is now exactly `17.6 / 3 = 5.866666...`.
- The prior water response clamped artwork radius near `1.25-1.6`, erasing most size differences. The new pure impact profile uses world-space footprint, volume, width, height, depth, vertical speed, and horizontal wake direction. It drives shader cavity radius/depth, wave travel, pooled sheet height/spread, and ring radius with bounded caps.
- Water now receives `uImpactDepth` and `uImpactWaveDistance`; the impact center makes a real negative displacement bowl, while the rim and trailing waves propagate outward according to the computed dimensions.
- Dust count is `21,000` touch / `36,000` desktop, particle diameter is one fifth of the old value, and all dust still renders as one `THREE.Points` draw call. The theoretical fragment coverage changes by only about `30 * 0.2^2 = 1.2x`.
- Added a `B`/button-switchable flooded backrooms office with low drop ceiling, procedural yellow-brown wall/ceiling textures, maze collision walls, shared geometry, instanced fluorescent fixtures, no-shadow local lights, murky water tint, per-scene artwork/player transforms, and preserved artwork interaction.
- Added a two-draw-call low-poly LOD for the heavy 3D artwork in the backrooms and at distance in the sewer. The original detailed model appears again at close inspection. Exported mode now uses the existing optimized GLB on desktop as well as touch devices.
- Exported reference architecture keeps material bump relief but skips its redundant high-tessellation relief shell. This reduced visible sewer geometry from roughly 3.05 million to about 0.18 million triangles at the tested start view without removing the textured bump appearance.
- Fixed a loading deadlock: scene entry no longer waits for background music autoplay to start. It waits only for the audio file to be ready; playback retries on the normal first-input unlock path. Production `/` now exits the 100% loading gate automatically.

Verification:
- Module syntax check and `git diff --check` pass.
- Required `develop-web-game` client was attempted and stopped after a bounded wait because the full page again stalled under headless SwiftShader; hardware WebGL testing completed instead.
- Production URL without debug parameters automatically left the loading gate, showed the scene button, switched to `場景：淹水後室｜B`, switched back, and logged zero browser errors.
- Dimension calibration at the same velocity:
  - `2 x 2 x 0.5`: radius `1.067`, depression `0.462`, wave distance `3.132`.
  - `20 x 20 x 2`: radius `8.036`, depression `1.313`, wave distance `18`.
- Desktop tuning telemetry: throw speed `5.866666...`, dust `36,000`; touch telemetry: dust `21,000`.
- Stable flooded-backrooms desktop sample: about `52 FPS`, `38` draw calls, `43,740` visible triangles, `5.46 ms` average frame work, `2.90 ms` p95. The in-app browser throttled background/mobile RAF intervals, so mobile validation uses frame-work cost plus geometry/draw-call counts rather than its reported RAF FPS.
- Touch-size backrooms sample: `30` base draw calls, `22,060` visible triangles, `21,000` dust points.
- Stress test preserves the fixed pool: desktop `3` active slots / `9` splash draw calls; touch `2` slots / `6` splash draw calls; both report `0` legacy per-droplet Meshes and zero console errors.

Current TODO:
- None after the final commit is pushed to `origin/main`.

## 2026-08-31 real artwork restoration, physical water lifetime, and aged backrooms

Current user request:
- Fix 3D artwork that had been replaced by a coarse mesh.
- Further shorten artwork throw distance; enlarge and refine size-driven splashes; keep water waves alive long enough to feel physical.
- Preserve every artwork's exact sewer dimensions in the backrooms and raise the office instead of shrinking art.
- Replace the crude backrooms wallpaper with aged detail, moldy wallpaper/drop-ceiling edges, and curled hanging wallpaper while keeping the page smooth.

Diagnosis and implementation so far:
- Confirmed the coarse model was not an asset-load failure: `createBackroomsArtworkLodProxy()` deliberately hid the real GLB in the backrooms and beyond 3.25 units. Removed the proxy, its scene/load hooks, and its per-frame LOD scan; the real optimized GLB is now the only model render path.
- Removed both backrooms artwork scale formulas. Backrooms snapshots now copy the sewer `size.w/h/d` values exactly. Wall art is placed from its unchanged height, and backrooms height is derived from the tallest artwork with a 9.2-unit minimum.
- Throw speed changed from `17.6/3` to `17.6/6`, about 2.93 horizontal units per second.
- Expanded the dimension-driven impact range to a 14-unit cavity/rim radius and 28-unit wave travel, with displaced volume contributing directly to radius and depth.
- Physical water impact lifetime is now 10.5 seconds with a slower propagating, damped wave packet. The pooled foam ring lasts 5.4 seconds, the crown sheet 1.18 seconds, and droplets can live up to 2.8 seconds before the bounded size multiplier.
- Detailed splash stays fixed-pool/three-draw-call: 540 desktop or 320 touch points per slot, 32 narrow curved crown tongues with 10 vertical rows and procedural perforation, smaller droplet sprites, and no per-droplet meshes.
- Rebuilt the backrooms with 512px aged procedural wallpaper/ceiling maps, an instanced metal T-grid, one instanced mold-decal batch, and one instanced curved hanging-wallpaper batch. This adds only three grouped draw calls.
- Moved the flooded-office entry pose onto the front-wall display side and reduced only its default third-person camera distance to 3.8 so the camera cannot sit behind the maze wall. The first view now frames a full-size artwork and the aged wallpaper.

Verification:
- Module syntax check and `git diff --check` pass.
- Static regression assertions pass for no artwork proxy symbols, exact copied artwork sizes, dynamic room height, shortened throw speed, extended wave/ring lifetimes, refined crown geometry, and instanced aging details.
- The required `develop-web-game` client was attempted with the standard action payload. As in prior project notes, headless SwiftShader stalled while loading the 38 MB optimized GLB, so it was stopped after a bounded 50-second wait. No visual downgrade was added for the test environment.
- Hardware-WebGL inspection confirmed the full `SinTower` GLB renders in the sewer; no cylinder/base proxy remains.
- Physical calibration at velocity `(3,-6,1.4)` now reports:
  - `2 x 2 x 0.5`: radius `1.786`, depression `0.685`, wave distance `5.624`.
  - `20 x 20 x 2`: radius `13.384`, depression `2.328`, wave distance `28`.
- Visually inspected the detailed splash at 0.28 seconds, the layered response at 0.82 seconds, and the propagated wave at 4.2 seconds. The final narrow/perforated sheet removed the wide polygon-column appearance from the first pass.
- Representative large-artwork impact uses 309 GPU points on the tested touch path, 3 splash draw calls, and 0 legacy per-droplet meshes; sampled work was `3.16 ms` average / `3.70 ms` p95.
- Eight-impact stress test stayed bounded at 3 pooled active slots / 9 splash draw calls / 0 legacy meshes, with `3.17 ms` average / `3.80 ms` p95. Forced cleanup returned to 0 active slots / 0 splash draw calls.
- Final flooded-backrooms entry sample: `60.1 FPS`, 36 draw calls, `1.58 ms` average work, `2.10 ms` p95. The first view shows a full-size artwork; aged wallpaper, mold, hanging wallpaper, and T-grid remain batched.

Current TODO:
- None. Changes are intentionally left uncommitted/unpushed because this request did not ask for a push.

## 2026-08-31 continuous backrooms office and five-second water response

Latest request and evidence:
- Reviewed the supplied 15.38-second reference video as contact sheets. Its readable sequence is a compact annular crown, atomized droplets/foam, then a broad outward surface response rather than isolated vertical ribbons.
- The supplied backrooms screenshot matches two code-level causes: the wallpaper texture baked mold into both tile edges and repeated vertically 3.5 times; the detailed splash geometry explicitly generated 32 independent tall lobes.

Implemented so far:
- Wallpaper now repeats horizontally but is clamped to one floor-to-ceiling vertical sheet. Baked top/bottom aging therefore appears only at real wall edges, while the instanced mold and hanging wallpaper details remain.
- Replaced 32 isolated splash lobes with one continuous 56-segment, six-row low annular crown. It keeps the existing fixed GPU pool and three draw calls per active impact.
- Surface and foam-ring shaders now share an adjustable five-second duration and damping curve. The physical center cavity collapses first, while the wavefront travels outward and settles smoothly at the configured duration.
- Added persistent water-impact tuning for splash height, crown height, spread, particle density, ripple duration/distance, center depression, and damping.
- Added a separate draggable `waterImpactPanel`; in the exported viewer Shift+C opens the water-only tuning mode, Escape closes it, and preview/reset are available without entering gameplay input.
- Split fluorescent tubes into one stable instanced batch and two broken instanced batches. Only the two broken materials and linked point lights flicker, keeping the runtime update allocation-free and adding two draw calls.
- Scene switching retains the strict sewer-group visibility mask already present in current HEAD; debug telemetry now reports whether every sewer architecture/light group is hidden in the backrooms.

Verification so far:
- Module syntax check and `git diff --check` pass.
- The required standard web-game client was attempted before visual edits; as previously documented for this project, headless SwiftShader stalled during the large model load and was stopped after a bounded 30-second attempt.

Current TODO:
- None. Hardware WebGL verification is complete; changes remain uncommitted/unpushed because this request did not ask for a push.

Final verification:
- Continuous wallpaper renders without the three repeated horizontal mold bands. The higher walls remain single meshes; mold decals and curled wallpaper stay separately instanced at real top/bottom edges.
- Backrooms telemetry reports `sewerGroupsHidden=true`; the room, custom-wall, floor-tile, reference-architecture, and sewer light-rig groups are all hidden while the flooded office is active.
- The two broken-light batches changed from powers `[0.918,0.025]` to `[0.766,0.745]` in a 420 ms sample, confirming independent continuous flicker; stable tubes remain unaffected.
- Shift+C opens the separate 326 px water physics window. All eight controls, preview, reset, close, live values, and exported-viewer persistence work.
- At 4.2 seconds the outward wave remains active with 309 GPU droplets in the representative model response. Cleanup after the configured five-second response returns the splash pool to zero.
- Eight-impact stress remains capped at three desktop pool slots / nine splash draw calls / zero legacy per-droplet meshes. Cleanup returns to zero active slots.
- With the denser single-draw-call water grid and full 676k-triangle artwork visible, sampled frame work is `3.69 ms` average / `5.40 ms` p95; draw calls remain 73 in the sewer sample. The in-app browser throttles RAF to roughly 18–20 FPS in the background, so performance acceptance uses measured frame-work time rather than that throttled interval.
- Module syntax, static regression assertions, and `git diff --check` pass. No application JavaScript or WebGL shader errors were logged; the browser harness itself emitted intermittent generic Chromium `UnknownError` messages during two selector deadline overruns.

## 2026-09-01 office-plan, scene-isolation, and splash-height diagnosis

Latest request:
- Make the water splash-height control visibly effective.
- Remove the strange semi-transparent box in the sewer and stop sewer columns appearing in the office after a left click.
- Rebuild the flooded office from the supplied management/reception/pantry/toilet/corridor/department floor plan, add damaged office furniture, carry artwork lighting into it, and retain flickering fluorescent lights plus dust without lag.

Confirmed root causes and first fix chunk:
- Pointer-lock acquisition clears editor selection; that calls `applyObjectVisibilityLocks()`, which previously forced `referenceArchitectureGroup.visible` from saved state without respecting the active gallery scene. Centralized the scene visibility mask and made editor/object refresh plus baked-light restoration scene-aware.
- Mobile camera obstruction used world-axis-aligned boxes around rotated architecture. Those oversized boxes caused false blockers and exposed the faded mesh as the screenshot's large translucent cube. Candidate checks now transform the camera segment into each mesh's local box (an oriented-box test) and true blockers fade nearly invisibly instead of becoming ghost boxes.
- Splash height affected droplet launch velocity but not the dominant crown sheet and was heavily flattened by a clamp. It now produces a nonlinear response relative to the default, drives both droplets and crown height, exposes a wider 0.2-2.5 range, and reports effective height telemetry.
- Module syntax and `git diff --check` pass after this chunk.
- The required standard web-game client was attempted against the pre-fix build; as in prior rounds it stalled for 50 seconds in headless SwiftShader while loading the large GLB and was stopped. Hardware-WebGL verification remains required after the office rebuild.

Completed implementation:
- Replaced the generic maze with the supplied plan's topology: north management/reception/pantry/toilet rooms, a continuous middle corridor, and south meeting/sales/accounting/production-storage rooms. Door openings include overhead lintels rather than full-height gaps.
- Added damaged/scuffed management, reception, meeting, sales, accounting, production, pantry, and toilet furniture. Desks, chair parts, monitors, cabinets, papers, porcelain, open drawers, missing legs, and debris are packed into seven static `InstancedMesh` batches; collision uses render-free oriented proxies.
- Moved the full-size model into the larger production/storage room and retained every artwork's exact sewer `w/h/d`. Backrooms height still derives from the tallest artwork.
- Migrated the authored sewer artwork lighting by assigning each office artwork its nearest original light, rotating the original light offset into the artwork's office orientation, and preserving color/type/intensity behavior without shadows. Twelve migrated artwork-light records exist; only the nearest six desktop / three touch lights are active and culling updates at 220 ms intervals.
- Retained thirteen instanced fluorescent fixtures in room/corridor positions, split across one stable and two independently flickering tube batches. Dust remains a single 36,000-point desktop / 21,000-point touch draw call.

Final verification:
- Hardware WebGL sewer screenshot no longer contains the large translucent box.
- Backrooms switch reports `sceneIsolation=backrooms-only`, `sewerGroupsHidden=true`, and `artLights=6/12`. Reproducing the exact left-click/Pointer-Lock sequence twice preserved those values; sewer columns never reappeared.
- The production/storage entry visibly shows flooded desks, damaged chairs, monitors, papers, the corridor doorway, and moving water. Furniture stays at seven draw calls.
- Splash-height UI measured at identical particle count: setting `0.20` produced `heightGain=0.54`, `sheetHeight=0.17`; setting `2.50` produced `heightGain=7.36`, `sheetHeight=2.86`. Default reset returned to `0.72`, confirming the slider now affects both droplets and crown.
- Stable office hardware sample after warm-up: `1.73 ms` average CPU work, `2.50 ms` p95, 78 draw calls, 36,000 dust points. The browser-reported RAF FPS is background-throttled and is not used as the acceptance signal.
- Repeated preview stress remains bounded at three pooled impacts / nine splash draw calls / zero legacy particle meshes; sampled work was `3.37 ms` with `7.90 ms` p95 and 84 total draw calls.
- Broken fluorescent powers changed from `[0.735,0.025]` to `[0.025,0.84]`, confirming independent flicker. No application/WebGL errors were logged.
- Module syntax, static regression assertions, and `git diff --check` pass. The required standard client was attempted again after the rebuild and hit the same bounded SwiftShader/large-GLB stall; hardware WebGL supplied the interaction, visual, and performance evidence.

Current TODO:
- None. Changes remain uncommitted/unpushed because this request did not ask for a push.

## 2026-09-03 online 100% loading-gate deadlock

Latest continuation:
- Preserve the web-edited lighting commit `bd3f480`, finish the interrupted work, and make the deployed gallery actually become interactive instead of remaining behind a 100% loading overlay.

Root cause and implementation:
- The deployed `57cd64c` page reproducibly reached `24 / 24`, rendered the sewer behind the overlay, but kept `gallery-loading` on the body. The gate exposed `aria-busy=false`, proving `galleryLoading.errors` was non-empty.
- `maybeReleaseGalleryLoadingGate()` returned forever whenever any loader error existed. LoadingManager already treats failed requests as terminal, so one optional/fallback asset made a fully rendered scene unusable.
- Release eligibility is now a pure decision used at the real call site. Completed scenes release with `ready-with-warnings`; active manager/core assets still block. Failed model requests are terminal (not pending forever), while delayed optional background audio stops blocking after 12 seconds and may still start later.
- The released canvas records warning URLs and audio timeout state. A debug-only `simulateLoadWarning` fixture exercises the actual `THREE.DefaultLoadingManager.onError` path, not only a shallow helper.
- The unpushed `bd3f480` lighting work was retained: sewer lights are cloned from immutable blueprints, the occupied office room alone activates its exact authored fixtures, and returning to the sewer restores the original rig.

Verification:
- Pre-fix regression failed exactly as expected: a complete 24/24 state with one warning returned `asset-error` and did not release.
- Post-fix pure regression passes: completed-with-warning releases, while manager-active/core-pending remains blocked.
- Real integration fixture returns `warningCount=1`, records `assets/__debug_optional_missing__.bin`, removes `gallery-loading`, hides the gate, and leaves the sewer interactive with no console/WebGL errors.
- Lighting round-trip regression passes all checks (`originalsStillPresent`, `officeExact`, `sewerExact`, `sewerRigVisible`); office clone count is 12 from 11 authored source lights.
- Hardware WebGL office sample: 40.6 FPS reported by the browser, 2.12 ms average CPU work, 3.20 ms p95, 50 draw calls, and only the three lights in the occupied room active. The required standard client was retried for 50 seconds and encountered the known SwiftShader/38 MB GLB stall.

Current TODO:
- Completed and pushed as `420f4ae`. GitHub Pages deployment run 52 succeeded.
- Public warning-path integration passed: the intentional missing optional asset is recorded, the gate is hidden, `gallery-loading` is removed, and the scene stays interactive.
- Public lighting round-trip passed exactly; the office reports `backrooms-only`, the sewer groups are hidden there, three nearby artwork lights are active, and the translucent-occluder audit remains empty.
- Online steady sample: 50 draw calls, 3.09 ms average CPU work, 5.30 ms p95. The lower reported FPS belongs to the throttled embedded test tab rather than a saturated main loop.

## 2026-09-02 translucent-plane root fix and merged series rooms

Latest request:
- Permanently remove the repeatedly reported sewer translucent rectangle.
- Keep sewer-neighboring artwork series together in the same office room, clear furniture from artwork sightlines, and transplant the authored artwork lighting.
- Merge pairs of cramped office partitions and add more tipped/submerged computers with distinct code/RGB failures and differently broken glass without adding lag.

Root cause and implementation:
- A runtime mesh audit identified both offenders exactly: `參考圖｜右側水底亮斑` (11 x 7.1, opacity 0.44) and `參考圖｜遠端拱門透光` (4.4 x 4.7, opacity 0.44). Both fake-light cards were removed, and the legacy `glassGlow` material is now pixel-inert (`opacity=0`, `colorWrite=false`). The audit remains available in debug mode as `data-transparent-occluder-audit`.
- PNG artwork backs no longer draw a rectangular placeholder before their alpha silhouette is available.
- Complete-link clustering at the original sewer positions produces five stable series. The groups are assigned to four enlarged office rooms, retain exact source dimensions, and expose series/room IDs in performance telemetry.
- Seven former office compartments are reduced to four rooms by keeping one north and one south divider. Art walls reserve a 3 m furniture-free strip; cabinets moved to service/interior walls, and the model series uses a separate east wall so its related images are not hidden behind the model.
- Artwork point/spot fixtures retain the sewer source color, intensity, distance, cone, penumbra and decay. Runtime prioritizes all lights in the occupied room, then nearest off-room lights, under an 8 desktop / 4 touch non-shadow budget.
- Eleven low, tipped/submerged computer arrangements reuse static instanced batches. Four 256 x 144 non-mipmapped canvases animate at 7 Hz: green terminal halt, RGB sync loss, blue fatal exception, and magenta/cyan memory corruption. Each variant has a distinct crack impact and missing-glass corner.

Verification:
- Runtime audit returns `[]`: no large visible non-water translucent mesh remains.
- Telemetry reports four merged rooms and five series: `[2,1,22,03]`, `[01,P1090144]`, `[完整]`, `[S__82264084,S__79716365]`, and `[7,ABCA...,SinTower]`; every member of each series shares one room ID.
- Fixed audit view shows the model and related east-wall images with a clear sightline; visible RGB and blue-crash submerged monitors have different cracked-glass patterns.
- Clean hardware-WebGL page: 11 furniture draw calls, 67 total draw calls, about 1.9-2.0 ms average CPU work, 32-36 browser-reported FPS, and no application/WebGL errors. The standard SwiftShader client was attempted for 50 seconds and hit the known 38 MB GLB stall.
- Floating artwork rethrow regression passed (`picked=true`, `thrown=true`, fresh physics body present). Module syntax and `git diff --check` pass.

Current TODO:
- None after this verified update is committed and pushed to `main`.

## 2026-09-01 textured office, world-space wallpaper, and repeatable throws

Latest request:
- Give office desks, computers, and every visible furniture material readable texture/detail/dirt; animate monitor screens with flickering crash-code visuals.
- Fix missing/stretched wallpaper motifs and distribute mold/dirt/peeled wallpaper naturally.
- Remove the oversized furniture blocking artwork and the remaining translucent sewer cuboid.
- Let artwork floating after a water impact be picked up and thrown again without adding lag.

Root causes and implementation:
- Wallpaper reused a fixed `repeat(6,1)` on differently scaled wall boxes. Every wall now receives cloned, world-dimension UVs while sharing one 512 px seamless wallpaper texture. Thirty real wall records drive deterministic randomized aging instead of fixed outer-wall coordinates.
- Only wood/metal previously had maps. Wood, rusted metal, fabric, aged paper, stained porcelain, plastic, keyboard, and grime now use shared procedural textures. Keyboards, mice, towers, vents, cables, papers, drawers, broken chair parts, scratches, stains, and cup rings remain grouped into nine static furniture batches.
- All monitors share one 256x144 emissive crash-screen canvas, updated at 9 Hz. The screen panel was moved from behind the monitor shell to its visible front face.
- Removed the two 1.95-unit reception monoliths and the 8.7-unit-wide pantry block. Reception now uses a normal damaged desk; the low pantry counter sits on the east wall outside artwork sightlines.
- Camera blockers now use `opacity=0`, `colorWrite=false`, and `depthWrite=false`, so a necessary third-person obstruction fade cannot appear as a translucent cuboid.
- `findInteractableArtwork()` now permits floating or settled physics bodies while still rejecting airborne art. Taking the item atomically removes its physics body; throwing it creates a fresh one.
- Adjusted only the office player entry pose so the third-person camera does not spawn inside the preserved full-size 3D artwork.

Verification:
- Module syntax, all static regression assertions, and `git diff --check` pass.
- The required standard web-game client was attempted for 50 seconds and hit the project's documented SwiftShader/38 MB GLB stall; hardware WebGL supplied the final interaction and visual tests.
- Clean sewer screenshot shows no translucent box. Clean office screenshots show continuous wallpaper motifs, visible crash-code monitors, textured/scuffed furniture, and no blocking monolithic counter.
- Debug interaction regression passed the complete floating -> pick up -> throw -> new physics body sequence.
- Office telemetry reports 30 world-UV wall records, 43 mold instances, 9 hanging wallpaper instances, 9 furniture draw calls, and one shared screen texture whose update count advances continuously. Broken-light powers changed independently during sampling.
- Stable warm sample before the interaction stress was `1.95 ms` average CPU work / `2.60 ms` p95. The clean rethrow sample stayed at `4.69 ms` average / `7.50 ms` p95 with 70 draw calls, below a 16.67 ms 60 Hz frame budget. No application or WebGL errors were logged in the clean final tab.

Current TODO:
- None. Changes remain uncommitted/unpushed because this request did not ask for a push.

## 2026-11-11 Temple multiplayer rebuild

Request:
- Replace Gallery with Temple, a real six-seat online Three.js art arena with server-authoritative gameplay while preserving all 13 Gallery artworks.
- Add server-authoritative PvP/PvE, artwork throwing, platform coins, random ground weapons/equipment, persistent economy, building, fishing, chat, message plants, fusion, save codes and GM access.
- Add Shift+Y editing, save/export the edit result for GitHub Pages, optimize performance, deploy an isolated Cloudflare backend and publish to the Gallery repository.

Implemented:
- Created the `codex/gallery-pre-temple-20261111` backup reference and developed on `codex/temple-rebuild`; existing production services and data were not modified.
- Replaced the single-file Gallery runtime with modular Three.js arena, controller, UI, network and shared authoritative rules. Vendored Three.js/GLTF/Draco dependencies for CDN-independent Pages loading.
- Preserved 12 image works and the true SinTower model. Generated non-destructive Temple LOD derivatives for the 599k-triangle SinTower and the player, monster and coin GLBs.
- Implemented four fighter + two spectator seating, WebSocket state interpolation, spectator free flight/follow switching, role changes, unique profile keys and reconnect cleanup.
- Implemented atomic platform coins, balanced prices, server-spawned ground coin/material/weapon/armor drops, item resale, duplicate material catalysts, equipment, fusion receipts, XP/levels, timed monster loot and 20% PvP death drops.
- Implemented artwork pickup/throw/30-second recovery, server-side hits, GM immunity, persistent/randomized buildings, transparent placement/rotation/validation, synchronized low-cost debris, fishing, chat, text plants and reply branches.
- Implemented four-character save codes with secure random generation, unique database index, enumeration throttling and one active session per saved identity. GM verification uses only `TEMPLE_ADMIN_KEY`.
- Added Shift+Y layout editor with local persistence and downloadable Pages-ready JSON.
- Kept rendering bounded with instanced coins, drops, structures, dust and plants, pooled artwork lights, model LODs and touch-device quality reductions.

Verification:
- Static syntax checks and `git diff --check` pass.
- 13/13 shared-rule tests pass, including atomic pickup, prices, fusion idempotency, death drops, GM immunity, safe build zones, material fusion, synchronized destruction, plant replies and monster safe-zone behavior.
- Local and production API smoke tests pass: seats are fighter 0–3 and spectator 4–5, player seven is rejected, spectator mutations are rejected, one contested coin returns 200/400, save identity/data restore, and a spectator fills a released fighter seat.
- Browser integration passes: all 13 artworks load, Worker WebSocket connects, no stale player remains, Shift+Y saves, build preview rotates/cancels, all 13 platform coins exist, and no browser/WebGL errors occur.
- Near-gameplay renderer sample is 27 draw calls / about 171k triangles. The standard SwiftShader client also completed and captured the entry scene; its software-rendered FPS is not representative of hardware WebGL.
- Deployed isolated Worker `temple-arena` at `https://temple-arena.zhenggdove-artist.workers.dev`; health reports SQLite Durable Object and WebSocket. Production six-client smoke passed. `TEMPLE_ADMIN_KEY` was uploaded as a Cloudflare secret without entering public files.

Release result:
- Committed Temple as `1f30bcb`, pushed `codex/temple-rebuild`, and fast-forwarded `main`. The original Gallery remains available on `codex/gallery-pre-temple-20261111`.
- GitHub Pages run `43030603241` completed successfully for that commit.
- Public `https://zhenggdove-artist.github.io/3Dgallery01/` browser verification passed: 13 artworks, 13 platform coins, production WSS, Shift+Y save and build-preview interaction all worked with no HTTP/module/WebGL errors. The public gameplay sample rendered 26 draw calls / about 154k triangles.
## 2026-11-13 fidelity correction — implementation checkpoint

Current request: shop/fusion, cat-gun shoulder/scope controls,
smooth traversal and natural platform falls, exterior-only monsters with safe
art viewing, healing hearts, empty-slot auto equip, charged FX heights, broken
equipment previews, and names below avatars. Earlier requested scene cleanup,
disc routes, coin collection animation, English UI and separate CHAT/WRITE are
included. Do not call this an exact complete port until visual/browser tests pass.

Implemented locally: server-side art sanctuary and enemy relocation, hearts,
auto pickup/equip, three requested enemy motions, disc ground height gates,
camera smoothing, cat attack-button mode cycling, pooled ultimate orientation
parity, model-rendered weapon/head previews, shop categories, drag fusion,
scene archive migration, GGTEMPLE, original VHS shader and coin spin-rise.
Subsequently verified: desktop/mobile controls, empty thumbnails fixed, GM
help/follow and editor persistence. Still not claimed as full original parity:
original lift/write/fall cinematic, exact shop/fusion layout and full visual audit.
Initial test run: 24/27 pass; remaining fixtures assumed removed preset pond,
no heart drops, and a monster remaining inside the newly protected art area.

## 2026-11-13 additional seven requests — release candidate

- Hit reaction: authoritative 100 ms attack lock, local input stun and recoil,
  250 ms red material flash restored correctly. Browser checks confirm recoil,
  blocked jump and recovered material; rules check the exact 100 ms boundary.
- Windows 98 loading window titled GGTemple with percentage; no lazy admission.
- GM validated PNG/JPEG/WebP, MP4/WebM, GLB/glTF/FBX upload with bounded storage,
  self-contained model conversion, persistent custom artwork records and byte-range
  video streaming. Tested PNG/GLB upload → edit → save → reload; glTF/FBX conversion,
  real VP9 decode, uploaded video seeking, missing BIN and corrupt GLB rejection.
- Alpha-contour image thickness plus brightness/contrast/saturation/black-point/
  tint controls, persisted in artwork layouts.
- Floating avatar traced to bind-pose bounds: animated skinned feet were ~0.5
  units too high. One-time animated-pose correction gives minY 0.000034 on ground.
- HUD 3D rotating coin + numeric balance and rotating pink liquid-level heart.
  Fixed a negative-bound GLSL syntax error; full/half-health screenshots inspected.
- 34 rules tests pass. Desktop/mobile regression, 23 weapon families, 27 equipment
  samples, media, draft and 4-character stress pass. Latest hardware sample:
  mean frame 16.65 ms / p95 17 ms, logic 0.85 ms, submission 1.78 ms.
  This is not a universal no-lag guarantee.
- Standard game skill client completed; loading and gameplay screenshots inspected.
- Upload constraints and operation documented in ARTWORK-UPLOAD.md. No external
  source or backend modified. Local test library is not part of the release.

## 2026-11-13 user follow-up: all weapon effects → 00GameDevs

- Replaced original attack/signature/ultimate/odd/fusion VFX entry points with
  18 MIT downloads verified against catalog SHA-256; identical runtime factored
  once, source presets and licenses retained. All weapon IDs have both normal
  and charged mappings. Charge and blade trails also use this library.
- Preserved poses, aiming, physics, damage and cooldowns; server reports visual
  impact positions without changing hit tests. Fixed early stop before library
  startup completed. Pool bounded at 24 active entries and 2 idle per ID.
- 36 unit tests pass; 48 normal/charged mapping lifecycle cases finish with
  zero active entries, and 20 replay cycles create zero new instances. Six
  representative families captured and inspected; no console/shader errors.
- Corrected old stress harness: network roster sync was removing synthetic
  actors. Disconnect it before four-character test. New honest sample:
  mean frame 18.67 ms, p95 33.3 ms; logic 3.06 ms, render submission 13.92 ms.
  Earlier four-character claims are not valid evidence of four simultaneous
  actors. No universal zero-lag claim. Repeated weapon trails now reuse one entry.
- ESC now closes a panel even when its textarea is focused. Render counters
  now include both world and VHS passes instead of only the final fullscreen quad.

## 2026-11-20 user follow-up: movement, real building hits and EQUIP

- Recorded controller and visible Hips motion simultaneously: the unmodified
  GLB walk loop jumped backward four times over 5.2 s, with no authority
  corrections. Walk/run retain their original pose and cyclic motion; the
  per-loop translation drift is removed. Post-fix trace has no backwards steps.
- Kept the EQUIP canvas, neutral bind-pose rig and unchanged equipment resident.
  Paper-doll wings use the real sails without emitters and face the camera.
  Inventory image encoding and portrait program compilation now yield.
- Real Ember casts through the room API produced 39 hits across 12 lots.
  Room protocol 2 sends compact attack receipts, per-field private profile
  changes and batches structure events; old clients retain protocol 1/full
  replies. GPU-impact fire and smoke use two fixed-size batches without
  per-frame particle uploads. Damage, colliders, particles per emitter and
  staged collapse are retained.
- Browser reproduction: `node tests/live-hotpaths-browser.mjs` against local
  Wrangler and static site only; `RUN_LABEL=before` replays the prior front end.
  Reports, CPU profiles and screenshots are under `output/live-hotpaths/`.
  Local tests do not characterize production geographic latency or mobile GPU
  variance; keep the network and rendering measurements separate.

## 2026-11-26 V85 equivalence-only skill performance

- Cold Worker attacks synchronously solved sign mounts for all 504 city lots,
  even for a short miss. Reject unreachable panels before the exact slab test,
  and rebuild each needed lot from the unchanged solver's selected mount
  indexes. Retain the full solver as a fallback and verify the derived table
  against it. `node scripts/generate-city-sign-mounts.mjs` emits that table.
- Cold local Durable Objects: compare both an open-space attack and a first
  attack that damages a building. Check the same ACK, hit part, damage and
  world-patch-before-attack order (`node tests/v085-worker-first-cast.mjs`).
- Exact V85 comparison: all 504 layouts, 4,218 rays, 16 custom houses and the
  ordered combat replay match (`node tests/v085-sign-differential.mjs`).
- Pre-link the existing ice-shatter scene variant during the existing load.
  The deterministic VHS comparison checks the actual visible pixels and draw
  counts of 12 frames: identical, with 10 to 0 in-cast shader compilations.
- `tests/v085-skill-profile.mjs` exercises Q, charged frost and channeled prism
  against local Wrangler. Chrome traces and captures are in `output/v085-skill/`.
  These measurements do not characterize production WAN or every GPU.

## 2026-11-26 r171 live latency follow-up

- Replay of r170 reproduced a 1.33 s combat frame. Real GPU links blocked on
  new cash (1.04 s), monster ice, and a skinned monster taking an elemental
  tint (1.22 s). Pre-link their unchanged programs with the real scene light,
  fog and environment flags, and keep references after the last drop/status
  expires. Do not mutate live materials or change their id/draw order.
- Keep immutable cash and coin geometry resident across world/drop updates.
  `node tests/r171-render-lag-parity.mjs`: 15 identical rendered frames,
  34 to 0 gameplay shader compilations in the targeted fixture; 40 to 2
  distinct geometries across 10 drop updates.
- Keep the exact grass seed, wind, trample, length and per-instance draw order.
  Filter only fully out-of-frustum spatial cells before buffer upload. The
  targeted desktop/mobile test compares 18 exact frames.
  `node tests/r171-grass-parity.mjs` (local Chrome and static host).
- Keep the cancellation retry for an unacknowledged staff start, but do not
  submit redundant stop actions for an acknowledged beam release. Test the
  normal release and the original late-ack race separately.
- Browser profiler distinguishes HTTP first byte, socket delivery, world GPU
  and geometry work. Establish a trusted entry gesture before gameplay so
  first-time OS audio initialization is not misattributed to Q.
- Local SQLite fixture `node tests/r171-room-load.mjs` exercises all four
  fighter seats, 12 spectators, 432 already damaged lots, 12 casts and 64
  building hits. At this host/load the request-to-attack median was 46 ms,
  p95 130 ms. Do not interpret this as production network latency.
- Final Chrome/Worker replay (`RUN_LABEL=r171-release`, `PROFILE_WALK=1`,
  `CHECK_CHANNEL_STOP=1`): zero in-play shader compilations, the same 11
  frost building hits, and one normal channel stop. Frost maximum frame
  1332 to 83 ms and world GPU p95 16.4 to 10.8 ms in the recorded runs.
  All 278 pose packets were acknowledged. HTTP round trips can still vary.

## V362 preview · GGTEMPLE
- Preserve the V361 release and V356 preview ancestry. Distribute meadow tufts by jittered equal-area sectors, preserving counts, flower seeds and artist controls.
- Pack offline facade light in existing tile alpha. Keep original city batches, sign and paint geometry. Reuse existing instancing and Build placement for plain cubes and houses. First pass caught an artwork retry fixture missing kind, now using explicit Stuff whitelist.
- Local syntax and unit tests pass (1563). Mobile meadow at 100% length: 1376 vs 5542 empty one-metre cells out of 24436. WebGL city-2 keeps 14 calls, 80796 triangles and 7 textures. Twelve mixed Stuff units share one instanced box batch. Pending owner visual check on preview and phone profiling. Keep main unchanged.
- V363 R511. Local connected guest selected a house, rotated and cancelled, then moved out and placed a 140 HP cube. Worker replay accepted one build per request for both types. Compact buttons verified at two viewport widths. One ground draw offsets the Stuff batch in the measured scene. At 960x540 the mobile grass view was 7 calls / 206333 triangles in V361, 6 / 204892 in V363, and 7 / 205036 with 12 Stuff records. No phone frame-time claim.

### V364 R512 · Preview only
- Replaced city sign artwork with industry-specific bank, technology, food, trades, service and retail layouts. Reused 372 atlas panels for 1463 references, 3072 x 3328 vs 3840 x 3552. Kept authored lots, paint transforms, attachments and roof lighting.
- Built the district directly into pre-sized typed buffers. A matched compact-mobile Node run used 164592 KiB process peak vs V360 600124 KiB, 584604 vs 679392 triangles. Identical SHA256 of all geometry arrays before/after the allocation change. This is an isolated build comparison, not total Safari memory.
- Stuff houses now use individual structural parts with staged HP damage and collapse in one shared instanced batch. Stuff-only edits keep unrelated geometry. Desktop grouped meadow experiment lost frame time despite fewer triangles, so retained V360 platform selection.
- Preview build freezes the public gallery with original media, LOD and public presentation metadata. No production identity, room data or runtime bindings. Local Worker verified 52 items, 118866354 original bytes and 12 LODs with full hashes, layout checks and video range reads. Optional ?perf=1 shows submitted FPS, skipped GPU frames, recent action response and installed artwork count.
- Browser smoke ran the real local game with 52 custom and 13 built-in works, and controlled street and damage fixtures. Verify on physical iPhone 12 mini before promoting. No device stability claim. Original V360 tree 1616a5c06ed157fc1d486fc12eb7767224cbc17c restored and compared offline, 1218 matching blobs.

### V365 R513 · Seeded homes and digital ruin archive
- BUILD / Stuff accepts 1–9 decimal digits including 0. Empty input picks a number and shows it during placement. Client ghost, server build validation, collision, combat bounds, smoke and live models use the same bounded plan table. Legacy unseeded structures keep their original dimensions.
- Use the existing smoke and fire layers, including a lethal first hit. Leave non-blocking, stackable foundations, frames, fallen slabs and broken walls. All placements and demolition events share the existing room authority. Voluntary removal does not generate a destroyed house.
- Append every destruction to private room SQLite pages within the original mutation transaction. Only ruinCount rides on the normal snapshot. The binary endpoint requires a room session. The GGR1 download has a four-byte header, then ten bytes per destruction in order (little-endian uint32 seed, int16 x and z centimetres, int16 yaw milliradians). No identities. Original records are never removed by rebuilding, visibility merging or resetting city damage.
- Static render batches are frustum-culled. Repeated coincident footing and equivalent layers share geometry, while binary history retains every entry. No simulation ticks for ruins. A local 2077-row SQLite fixture checked every page boundary and incremental read. Browser checks covered 1/2/3 storeys, burning, repeated ruins, live seed entry and ghost. Physical iPhone 12 mini is still unverified.

### V366 R514
- V365 local checks and all 1,567 node tests passed. Miniflare stored 2,077 events as 20,770 payload bytes. Three seeded houses in the controlled WebGL scene used four draws including fire and five with ruins. Physical iPhone memory remains unverified.
- Keep equal-area placement and splayed blades scoped to denseGroundCover (enabled in play). The legacy path retains V207 pixel parity coverage. Use an ordinary starter for the mobile tap receipt test before its independent camera fixture, and version the matched game candidate for V366.

### V367 R515 and V368 R516
- Legacy V207 meadow pixel parity passed after restoring its moss color in the non-dense path. V367 verified all 52 preview assets (118,866,354 bytes) including layouts and video ranges. The isolated Worker validated auth, one-shot destruction and retry deduplication.
- Same-location same-yaw seeded history with 100 to 100,000 events stayed at 59 instanced parts in one batch in a controlled test. 100,000 records export as 1,000,004 bytes including GGR1. Different sites and orientations still have a cost.
- Browser smoke intermittently saw an aborted request for a successful uploaded image. Finish the bounded 206 readback stream at EOF. Retain cancellation on full 200 fallback and keep strict network-error assertions.

### V369 R517
- Player houses use the street ten-tier clock, four roof corner samples, city support heights, pooled plume and splinter effects. No independent falling shell or individual debris simulation. Archive silhouettes remain nonblocking.
- Shared placement checks use the yaw of each footprint against WRITE and active built-in/custom exhibit anchors, including moved and scaled work. Empty stands, streets, buildings and other occupants no longer reserve house sites. A player can walk out of a new house.
- Verified staged collapse in the original batch, occupant exit, placement and archive tests. V368 passed all preview workflows before this follow-up.

### V370 R518
- Post-merge V369 Chromium SwiftShader p95 exceeded the V305 reference in the centre twice. WebKit passed. V369 preview reached 54/54 on a Windows touch emulation, with turn samples 41, 41, 51 and 39 FPS. No physical iPhone result.
- Inner mobile grass alone now uses 8 m spatial tiles. No added renderer, passes, buffers or altered blade count. The same player envelope and projected size threshold select visible detail. Additional small CPU tile records trade for fewer offscreen instances.
- 390 x 844 test camera, 1,139 buffer height, 120 alternating views, default density. Inner grass triangles per view fell from 134,010 to 53,246 in the centre and 151,384 to 57,906 on the outer route. Dirty instance bytes fell from 97,752 to 73,752 and 151,680 to 84,216 respectively. 15 focused tests passed. Real GPU timing varies.

## V371 R519
- Start the single Firebase SDK from the loading screen. A tap can open the account chooser before scene setup. Hand the explicit choice to normal entry once, with guest fallback on cancellation.
- Use negotiated realtime acknowledgements and local visual-only house contact on the existing animation clock. Authoritative events still own structural damage, fire, rewards and collapse.
- Keep original walls, slab and columns visible through tier ten. GGR1 reuses the same matrices, materials and seed/ordinal. Hold the last live pose when the page is late, or wait for the shared street animation when early.
- SAVE and PLACE use event-driven blue busy and confirmed states. A short receipt survives closing the panel.
- Local WebGL staged collapse and mock login tests passed. Browser tests are not a physical iPhone test. Preview and CI must verify the release before merge.

## V372 R520
- Share the actual player-built roof deck between landing, side collision and authoritative placement. Include live structure changes in the ground memo. Ignore nearby houses in the interaction prompt.
- Snap the centre of the new footprint onto the highest roof. Resolve supported bases in build order only on support changes, reuse the existing instanced matrices, and offset fire and collapse effects by elevation.
- Keep old GGR1 rows unchanged. Raised rows reuse unused yaw codes and seed bits for 10 cm heights and 320 headings. The view separates layers by elevation.
- V371 full-gallery mobile emulation was slow on two runs. Change inner mobile cell size from 8 m to 12 m after a 24/8/12/16 sweep. This reduces CPU-side cell checks from 439 to 208 while preserving all 37,500 blades. Retest on the full snapshot.
- Focused tests cover 2,400 rooftop state samples, rendered slab equality across damage tiers, stacking, support changes and archive decoding.

### V373 R521 • Gallery startup, frame cost and player controls
- Compared V360 and V372 using the same 54 preview artworks, Chromium, 812x375 touch viewport, cold storage and six turns after installation. Local game files with live preview media gave 137 s / 43.8 FPS and 142 s / 48.2 FPS respectively. These are workstation observations, not iPhone hardware measurements.
- Overlap bounded cache-only gallery transfers with scene preparation. Keep the entry gate, retries, full image bytes, original GPU warmup, and a single serial thumbnail renderer. At most one thumbnail write overlaps rendering.
- Use finer inner mobile grass cells, existing skinned bounds for avatar culling and logical canvas dimensions for HUD placement. Preserve movement, projection and content settings.
- Set new balances to 1000 and house/block fees to 200/50. Keep seed and starter confirmation in view. Flash coin errors, use A for placement, remove the WRITE shortcut and add a 9x16 portrait checkbox to desktop settings.
- Ran Chromium and WebKit layout/input checks at 1366x768, 812x375 and 375x812, plus focused game rules, cache, diagnostics, grass and preview tests. Real iPhone 12 mini verification remains necessary.


### V374 R522 • Separate structure placement from movement
- Restore desktop WASD while placing houses and blocks; physical A is not a structure confirmation. Keep E, the explicit PLACE button, mobile A, R, and ESC, and preserve artwork and non-house GM placement behavior. GM house placement uses ENTER / E / PLACE. No scene, economy or server changes.
- Add input regression coverage for W/A/S/D, explicit confirmation, repeat suppression and unchanged artwork/GM non-house shortcuts.

### V375 R523 • Google account selection only on the original entry screen
- Remove the loading-screen Google button, status, styling and early selection handoff. Retain silent public config and Firebase SDK warmup, explicit entry click, returning profile restore, new character creation, guest isolation and retry behavior. No gallery loading or gameplay changes.
- Browser test requires both new and returning players to use the original sign-in screen after READY, with no pre-click popup, profile or join.

### V377 R525 • Mobile video decoder lifetime and frame pacing
- Based on main V376. Kept the V374 WASD correction, V375 login flow and V376 house rules. Updated both stale V375 release assertions that had blocked the V376 Worker rollout.
- Mobile decoders detach when out of playback and audio range, retaining their last native frame, original source lease, media element and clock. Wake reuses that element, with muted playback recovery and stale-frame handling. Failed video installation can retry once even without a new room snapshot.
- SET saves a local 30/60 FPS render limit. Default 60. Controls, simulation, network and visual quality stay independent of the render limit.
- Chromium, full 54-work preview fixture, two rounds of all ten videos. Verified every texture advanced on each visit and saw no context loss, render fault or failed artwork. Local Windows Playwright WebKit could not play even a control MP4 blob and gave black canvas reads for HTTP. Added a real MP4 pixel-change check to the existing browser regression. Device-level jetsam data for the reported crash was not available.

### V378 R526 • Player-built house graffiti

- Connect Stuff houses to the original 2D wall brush, owner-only eraser, authenticated paint-building action and wallPaint archive. Use the existing house ID and four wall names, including rotated and stacked houses and older kits.
- Pick the live box faces and project the original wall UVs across recessed windows, shutters and posts. Only painted sides allocate a decal. Reuse its raster and geometry through batch replacement and move its vertices with the existing support and collapse poses.
- Release retired house entries using copy-on-write for the immutable combat snapshot. Keep the compact ruin format and all unrelated artwork intact.
- Local checks passed for 52 focused tests and the isolated Worker HTTP, WebSocket and world readback regression. Chromium WebGL at 812 × 375 rendered two touch strokes plus a mouse stroke on a stacked shopfront with byte-identical PNG replay, then side-wall paint and partial collapse. The isolated scene used local rules without login services. No physical iPhone run.

### V379 R527 • Gallery texture pressure during camera turns

- Check available unpinned handles before evicting neighbours for a full LOD promotion. Recheck every affected owner at disposal. Skip repeated guard-only scene scans for up to 500 ms when a recent refusal and current resident bytes still indicate insufficient room. Visible requests always get a fresh decision.
- On a blocked visible original, check the existing retirement fence once after a shorter yield. Keep the regular backoff on busy GPUs and the original serial retirement, peak budgets and sampling.
- Local Windows Chromium WebGL, 812 × 375 touch viewport at DPR 3, 54 preview works. Three sessions of 32 measured 120-submission routes after warm-up, alternating V378 logic and V379 in the same scene with reversed order in session three. Across 5,760 intervals per variant, mean admission scans per route fell from 29.12 to 18.00 and mean scan time from 245.58 to 168.06 ms. Intervals above 50 ms fell from 637 to 621. P90/P95/P99 went from 69.2/123.0/202.9 to 59.1/121.1/202.3 ms.
- Results vary. Full-turn P99 went from 191.8 to 190.8 ms, oscillation P99 from 207.3 to 212.0 ms. Native original uploads remain expensive. No WebGL loss, failed artwork or render fault observed. No current physical iPhone measurements.

### V380 R529 • Rooftop graffiti and GM ultimate controls

- Give roof decks their own roof surface under the existing wall paint archive and brush. Pick street roof triangles in the same deformed pose, GM decks, older sloped roofs and live player house panels. Reuse owner erasure, reach validation, support changes, collapse and disposal. A painted roof shares a single raster across its pieces. No blank rooftop canvas is created during normal play.
- GM equipment editing shows the existing staff DPS or a linked base DPS estimate for hit-based skills. Derive per-hit power on the server, keep one stored damage override and the existing quality ratios. Repeating skills have an independent contact interval (100–4000 ms). Show the estimated full-charge rate for single casts. Black Cat retains its normal-only rules. No catalog or production overrides changed.
- Local syntax and 317 focused tests passed. Chromium WebGL on a touch viewport painted a stacked rotated roof, replayed a byte-identical screenshot, then painted its side. The actual GM form converted 100 base DPS at 500 ms to 50 per contact and reset successfully. An isolated Worker verified POST, socket updates, fresh world readback and reset. Physical iPhone behavior was not measured.

## V433 R602 · 2026-12-20

- Production V432 local diagnostics ended at 77.578 s. Five recent RAF gaps were 283–866 ms with 1–2 outstanding GPU frames. A separate V427 session recorded real context loss. The end of a log alone does not identify the cause of a browser exit.
- Desktop custom WebGL2 originals now use the existing bounded native queue and original-pixel recovery, with no desktop proxy substitution. Reuse validated static image headers, avoid rejected guard work, free inactive stream decoders, and wait for actual WebGL loss before rebuilding. The numeric health reader now includes recovery and fault counters.
- Local Chromium used the isolated 57-work preview with 13 built-ins. V432 stopped reporting at 51 uploads and the renderer process disappeared. The updated desktop path reached 57 including 10 videos. A follow-up touch-profile run reached 57 with 9 idle video sources detached while 1 played. No physical iOS verification. Final evidence and release hashes are recorded separately.
- Rollback reference for these changes is main bea83d0b5efb3405ab7f018b1dbb1f9fa2a61a41. No migration of player data or exhibition content.

## V434 R603 · 2026-12-20

- Compared pre-market V383, market introduction V384, V386 sync correction, owner-confirmed V338 rollback reference, and stable-source V433. The V384 diff does not change the image loader or render pipeline. Its additional wing catalog sync was narrowed in V386; the date of the market launch is not proof of the present rendering bottleneck. V433 made desktops use the shared native upload scheduler, but ordinary still-image CacheStorage/network response and body waits were running inside that allocation lane. A long transfer could hold an already visible original's restore, which in turn delays the frame-ready gate. Models and videos had explicit encoded transport waits already.
- Move only encoded still-image transport outside the shared decode lease and yield the native lane for it. Visible restores can overtake that transport; another ordinary static download cannot take over and block the lane during it. Ready assets still share their decoded source. No lower-resolution substitute, FPS cap, mobile or desktop draw policy change, feature rollback, or edits to artwork/player data.
- The titleless starter help reuses the existing CSS strip movement with the checked-in raster Zalgo strips. No recurring JavaScript or native text rendering; keep the Win98 tint, arrow behavior, and reduced-motion preference. The isolated browser test verifies moving background sprites during the existing 90-second idle case; it is not a physical iPhone benchmark.
- Refresh the existing 1.35 artwork guard for desktop native images as well. V433 enabled those uploads, but the guard was refreshed only with the mobile retirement radius even though desktop used it. Keep the actual camera frustum and desktop residency distance unchanged. A camera-reversal test verifies that only the current side's guard can request speculative restores.

## V436 R606 · 2026-12-20

- CH/EN is a compact control inside the centred login title bar. The outer top band has its own space, so the moving border never draws over controls. The first-time welcome uses the same Wanted List motion, rounded perimeter and strip-squeeze renderer, with a bounded backing store and cleanup when dismissed; reduced motion and the GM preview use a static render.
- Park live owned guardians on the final accepted fighter socket going offline. The existing durable guard record retains the exact media, ID, XP, stats, HP and market link. Only parked live summons resume once for a returned owner. Manually stowed, defeated and wild drawings do not auto-summon. A fresh anonymous identity still has no prior progress.
- GM has a validated colour picker for positive guardian healing. The configured tint reaches all clients; red damage and full-health clicks are unchanged.

## V493 R768 · 2026-12-24

- V492 desktop local capture ended with 341 identical video interrupt cycles and 18 waiting jobs in ~1.25s. A cold deferred static job could abort a video decoder without ever being runnable. Require actual admission before abort and again after teardown. Same video priority, visible restore path, decoder lifetime and FIFO policy. Bounded regression reached 512 interruptions before a task in V492; zero now.
- Native media Chromium probe: 20 real WebM decodes and 360 queued static callbacks per desktop/touch configuration, no aborts, no remaining jobs. Simulated mobile is not physical iOS. WebGL regression: compare active/cold/rebuilt geometry and parked video frames.
- Lossless per-call verification scratch (<=256 KiB) replaces expanding decoder buffers and redundant payload copies. Same packed bytes, full input comparison, same transfer ownership. Alternating local Node samples (11 after warmup; 48 buffers from 12 real rubble pieces) median packing/verification 25.16 to 14.20ms; isolated measurement, not game FPS.
- Keep existing diagnostics heartbeat, report the slowest render submission's subphases at >=50ms. Retest prolonged camera turns after all works load and first-skill feedback on both devices; captures do not prove OS memory exhaustion or resolve driver time.
