# GGTEMPLE 測試模式與遠端診斷讀取手冊（跨對話固定入口）

更新：2026-12-10。適用所有後續閃退、卡頓、作品上傳及實機測試工作。先讀取本文件與當前 main 的 AGENTS.md，再執行診斷；不可把舊對話摘要當成實測數據。

## 1. 架構與入口

- Repo: zhenggdove-artist/3Dgallery01
- 正式遊戲：https://zhenggdove-artist.github.io/3Dgallery01/
- 診斷本機模式：正式網址加 ?iphoneDiag=1；不會自動遠端回傳。
- 加密遠端模式：?iphoneDiag=1&diagCapture=1，原有私人連結 fragment 帶 dw（32-byte 寫入憑證）與 dk（32-byte AES-GCM 金鑰）。沿用使用者原有專用連結，不重新產生或替換憑證。
- 入口程式：index.html 的 iphone-crash-diagnostics script；本機讀取頁 iphone-diagnostics.html；伺服器 cloudflare/iphone-capture.js；舊的分享 API cloudflare/iphone-diagnostic.js 不等同加密 capture。
- 正式 Cloudflare Worker：https://temple-arena.zhenggdove-artist.workers.dev
- 診斷只記錄數值與階段，不記錄作品名稱、檔案內容、帳號或 token；正常遊戲沒有診斷傳輸。
- 日誌在瀏覽器本機先同步保存，遠端有回執才移除 pending。遠端保留 48 小時，分頁每 600 批，單 channel 2400 批、全域 6000 批。每批不是一筆事件。

## 2. 新對話第一件事：實際讀取資料

取得 GitHub connector（functions.exec），讀取當前 main 的本文件及 .github/workflows/iphone-capture-read.yml。先檢查最新版本、測試時間（台北時間轉 UTC）、目前測試是否使用正式或 preview。

優先路徑：在有網路權限的執行環境 GET 正式 Worker /health、/api/iphone-capture/{channel}?offset=0。channel 使用既有 reader workflow 的 CHANNEL（寫入憑證的 SHA-256，不是解密金鑰）。依 nextOffset 翻頁，必要時 600、1200、1800。不得用舊診斷回應冒充新測試。

若容器 DNS/網路失敗，直接採用已驗證 GitHub Actions read-only 路徑，不反覆嘗試相同失敗工具：

1. 專用 branch diagnostic-reader，工作流 .github/workflows/iphone-capture-read.yml。已在此 branch 設定 push paths 觸發，不需要 workflow_dispatch 權限。此 branch 不合併到 main、不部署遊戲、不執行 synthetic POST。
2. 讀取該 branch 目前 SHA、tree SHA 和 workflow 檔案。僅在 workflow 檔案追加無語意變化的註解（例如 # read request 2026-12-10T...）；保留 branches: [main, diagnostic-reader]、path trigger 和 synthetic round-trip 的 if 排除條件。
3. GitHub connector 以 create_tree、create_commit、update_ref 原子推送 diagnostic-reader（expected_sha 防競態）。禁止改 main、preview 或任意生產資料以觸發讀取。
4. fetch_commit_workflow_runs({repo_full_name:"zhenggdove-artist/3Dgallery01",commit_sha:<新 SHA>,event:"push"}) → 找 Encrypted iPhone diagnostic reader → fetch_workflow_run_jobs({repo_full_name,run_id}) → fetch_workflow_job_logs({repo_full_name,job_id})。
5. workflow log 中擷取 CAPTURE_HEALTH_HTTP、CAPTURE_READ_HTTP、CAPTURE_COUNT、CAPTURE_TOTAL、NEXT_OFFSET、CAPTURE_BATCH JSON。以 JSON 欄位 updated 判定最新批次時間，不輸出全部密文給使用者。
6. 若要讀較舊頁面，僅在 diagnostic-reader 的 workflow 將 OFFSET 預設值改成返回的 nextOffset（0/600/1200/1800），再推送；完成後恢復 0。每次保存精確 run ID、job ID、HTTP、總數、最新 updated、測試版本與是否解密成功。

已驗證的讀取範例：branch commit f1056fe440947b1b1572e9e75fcb1d33ae21e82e；Actions run 48525875573、job 149080323686；2026-12-10 18:31 台北，HTTP 200、600 批、總數 2400，最新 updated 2026-12-09 23:15:23.790 台北。這是舊資料，不是 V342 最新測試。

## 3. 解密契約

每一批 row 包含 run、first、last、iv（base64）、data（base64，密文接 16-byte GCM tag）、updated。AES-256-GCM，AAD UTF-8 字串 channel + ":" + run + ":" + first + ":" + last。以原私人診斷連結的 dk 解密。明文 JSON 為 {version,mode,started,dropped,events:[[seq,[elapsedMs,stage,hidden,...numericValues]],...] }。按 run/seq 合併，重複 seq 去重，標記序列缺口；絕不能把缺失的尾端推斷成某個確定事件。

Node 參考：crypto.createDecipheriv("aes-256-gcm",Buffer.from(dk,"hex"),Buffer.from(row.iv,"base64")); setAAD(Buffer.from(channel+":"+row.run+":"+row.first+":"+row.last)); setAuthTag(cipher.subarray(-16)); Buffer.concat([dec.update(cipher.subarray(0,-16)),dec.final()])。認證失敗不解析明文。

dw/dk **不得**寫入 repository、AGENTS.md、workflow、Actions log、URL query 或公開檔案。只有原始私人連結/使用者控制的安全金鑰儲存可提供 dk。跨對話先利用有權限的既有安全來源；若未提供金鑰，不能以 channel hash 推回 dk，也不能聲稱解密成功。不得降低加密保護來便利讀取。

## 4. 資料未送達／金鑰缺失的復原

- 先確認最新 updated 是否涵蓋本次測試。HTTP 200 只證明可讀取，不證明最新資料已送達。
- V342 既有伺服器滿 2400 批時 POST 回 507，直到 TTL 淘汰；這次已實際查明是飽和導致舊資料停止更新，不是 AES 解密錯誤。診斷修復 PR #229（V342 R482）新增同 channel 最舊批次輪替，維持全域 cap 與他人隔離。部署狀態須重新查核，不假定已上線。
- 先保存手機本機資料，不清除 Safari 網站資料、不要求重新安裝。相同裝置、相同瀏覽器、相同正式網站 origin 開啟 https://zhenggdove-artist.github.io/3Dgallery01/iphone-diagnostics.html 。現有頁可複製本機歷史；R482 若已部署則可下載含 pending 的 JSON，不需要解密金鑰。若有原始診斷連結，重新開啟可嘗試補送尚未回執事件。
- 本機 key：temple-iphone-diag-v1、temple-iphone-diag-history-v2（最多十次、每次 64 事件）、temple-capture-pending-v1: 前綴（最多 1024 pending 事件/次）。本機 export 排除寫入憑證、channel tag、run ID 和金鑰。若遠端不可用，這是確實可用的備援；不要求重新測試才能讀取已保留本機資料。
- 若安全來源沒有 dk，或者手機資料無法直接由工具讀取，明確告知阻礙與現有復原路徑；不可編造測試數據。

## 5. 分析與修復順序

先依版本與 started 篩選指定測試，再定位最後成功階段、最後 heartbeat、WebGL context lost、JS error、visibility/pagehide、資源計數、進度、檔案上傳 receipt；統計事件數、時間差與缺口。資源計數不是實測 VRAM/OS memory。程序終止與 JS exception 不可混為一談。V342 尚無轉檔詳細 breadcrumb，V343 候選增 art-upload-*；此候選未完成實機驗證，不能預先假定修好。

優先恢復可讀診斷 → 根因分析 → 最小修改 → 回歸/實機測試 → 精確 commit 部署核對。每次留下數據來源、版本、SHA、實際測量、推測、未驗證項目和回溯點。未取得實機資料時，不把 CI 通過視為裝置穩定性證據。

相關檔案：docs/recovery/V342-capture-capacity-20261210.md（診斷修復分支）；docs/recovery/V342-before-native-video-20261210.md（V343 候選分支）；tests/iphone-capture.test.js、tests/iphone-capture-client.test.js、tests/iphone-crash-diag.test.js。

## V415 (2026-12-18)
- 本機讀取頁新增 renderHealth，僅輸出已存的數值白名單、獨立版本時間與最多 8 筆摘要。可能來自較早遊戲，須與 sessions.started、版本和時間核對。沒有紀錄時為 null。
- 診斷模式進場 15 秒後的 play-raf-gap 記錄 ≥250 ms 幀間隔，每兩秒至多一次。數值依序為間隔毫秒、GPU 待處理、contextLost、作品載入數、貼圖、幾何體、場景回收佇列、資源池候選、距上次維護毫秒、Chat 輸入中。背景切回亦可能造成間隔。
- 加密心跳的同步探針共用一次本機及一次待送寫入，序號、上限、回執和加密格式不變。一般事件仍同步保存。

## V433 (2026-12-20)
- 本機 renderHealth 白名單新增 contextLosses、contextRestores、renderFaults、gpuFenceFailures。欄位缺少時代表沒有樣本，不能當作零。讀取時請核對版本及 sessionStartedAt。忙碌時完整樣本仍可能來自較早工作階段。
- mobile-gpu-stall 和 desktop-gpu-stall 的兩個數字代表待完成幀數、最早等待時間（毫秒）。暫時塞車保留原本的繪圖環境，由瀏覽器送出的 main-context-lost 與 main-context-restored 另行記錄。紀錄中斷本身無法證實記憶體耗盡。

## V444 monster drawing foreground
- `paper-editor-open` records outstanding main GPU frames; `paper-editor-close` delimits the editor session. The world stays connected, controller/authoritative snapshots still advance; the obscured WebGL submission lane and artwork media are held until close. Limited presentation cleanup runs while the editor is open. Do not interpret the intentional gap in world submissions during this modal as GPU failure.
- `paper-pointer-delay` and `paper-color-delay` record only input dispatch latency in ms (80–10000 ms) in diagnostic mode, rate-limited through the existing rare marker; no stroke positions, colour or art data are logged.

## V445 continuous monster brush
- Completed strokes enter the same ordered compositor queue as in-progress strokes; a new stroke is accepted immediately without waiting for bitmap snapshots, outline fill or composite on pointerup. `paper-raster-delay` records elapsed raster drain time in milliseconds (>=50ms), not artwork content; compare with `paper-pointer-delay` on the same session.

## V447 scene-pressure recovery
- `scene-pressure-retired` records remaining queue size after bounded
  reclamation at a freshly observed render boundary, only under pressure.
- `art-model-gpu-retired` counts geometry and texture handles of an
  independently parsed, cold custom artwork. Source pixels and animation
  remain; next in-range render restores the identical resources.
- The video subset in `external-resource-breakdown` includes native
  video RGBA DataTextures as well as standard VideoTextures.

## V474 recovery lane
- `main-loss-resources` is emitted only after a real main-canvas context-lost event. Numeric fields are the renderer's then-current texture count, geometry count, outstanding fence count captured before reset, and program count; Three may already have cleared some counters. These are not VRAM or proof of an OS-level cause.
- `gpu-recovery-step-failed` codes 1=geometry probe reset, 2=artwork invalidation on loss, 3=auxiliary suspension, 4=artwork invalidation on native restore, 5=3D paint restoration. No exception text, artwork IDs, or user data are transmitted.
- An observed full GPU queue stall now also defers competing auxiliary GPU work; a restored main context continues bounded maintenance until the first confirmed world draw. A stall is still separate from context loss, and no forced context reset occurs.

## V475 paper drawing entry
- `paper-entry-attempt` records mode (0=GM, 1=monster scroll, 2=BOSS scroll). `paper-module-failed` records alternate URL sequence (0=normal release URL), then error class (1=TypeError, 2=SyntaxError, 3=other). `paper-module-ready` records the accepted sequence. A transient module-fetch failure gets a bounded alternate URL in the same release; the rest of the module graph keeps its original version pin.
- `paper-editor-open` now marks foreground suspension before Canvas2D allocation, not successful initialization; pair with `paper-editor-ready` (mode) for a completed open.
- `paper-entry-failed` records mode, stage (1=module load, 2=editor initialization), and error class (4=unavailable Canvas2D resources; other codes match module error classes); `paper-close-failed` records exceptional draft/compositor cleanup. These numeric events contain no drawing or identity data. An absent marker is not proof of an import failure.

## V475 native stability
- `city-rubble-packing` appends lossless CPU archive savings in bytes. Its
  existing packed byte total remains cumulative logical raw storage, not
  measured VRAM. `artwork-gpu-budget` pressureBytes is likewise cumulative
  retired bytes, not the currently resident amount.
- `video-first-frame-interrupted` identifies an actual invalidated native
  generation before texture installation; a video invalidated after first
  pixel extraction follows the existing bounded gallery retry instead of
  installing zero-sized geometry. Native-resolution valid pixels unchanged.
- Signature warmup retains the same original effect samples/reserves, with
  two-instance bounded GPU completion groups; other optional native stages
  wait for a real restore before submission rather than repeatedly failing.

## V479 Preview entry
- The isolated Preview does not gate authentication on the complete custom exhibition archive. Mobile/desktop Preview use the existing bounded native installation queue after room entry with nearest-first ordering and original media. Formal low-peak prefetch policy is not modified by this candidate.
- `entry-build-stage` is a numeric initial-scene milestone: 1=arena, 2=grass, 3=city, 11–18=city construction stages. The Preview yields between original allocations while entry remains disabled; scene geometry, materials, gameplay and collision remain identical. These are start markers, not an estimate of native GPU memory.
- 2026-12-23: actual V478 Preview manifest had 59 exhibition records; mobile-emulated Chromium crossed the early arena stage with a ~5s main-thread gap, then continued. No fresh physical-phone diagnostic receipt was provided with the reported 6% stall; do not claim physical iPhone verification.

## V480 Preview sign portrait recovery
- Ely's real iPhone screenshot at 23:22 Taiwan confirms V479 b943e723 at 8%, explicitly "Loading sign portraits". Preview and formal returned byte-identical original 140170-byte WebP (SHA-256 9f58a2c82848b264cdfedfe869766fd17459f9985f540793724306fa0bded2f8); the original image-event promise had no deadline.
- V480 bakes the exact 10 cleaned RGBA crops using the existing Canvas2D authoring pipeline before canvas premultiplication; the embedded lossless deflate is decoded synchronously with the existing fflate vendor code, and normal/muted canvases retain the original pixel dimensions and colour/alpha arithmetic. No image request, native image decode or unbounded image event on login. Canvas2D failure resolves to the already-existing occupation fallback instead of preventing entry.
- `entry-sign-portraits-baked` records successful count and decoded bytes (10, 1067180). Chromium differential compared all 20 canvases pixel-identically, and mock iPhone live Preview asset test with the old WebP request blocked crossed 8% to 10% with zero requests for the old image. Actual physical iPhone retest is pending; no formal deployment requested.

## V489 bounded pressure recovery (2026-12-24)
- V488 real iPhone session 06:31:05–06:32:00 Taipei (1,431 authenticated events, no reported dropped events): entered at +23.549s; final heartbeat +55.448s. No final contextlost/pagehide. Geometry count 1,038 before join to 2,266; textures 64 to 280. The scene allocation estimate reached 624,729,401 bytes (~596 MiB) excluding managed original textures, exceeding the existing 384 MiB peak envelope. These are estimates, not measured OS memory or an OOM verdict. 755 generated city rubble pieces, 413 queued lots, 21 pressure texture retirements and a 551ms play RAF gap.
- Historical rubble preparation remains in its original one-piece lane. At pressure it only admits the camera guard; interrupted private partial jobs release their backing and retain their deterministic lot descriptor. Cold settled lot roots are retired through the existing exact-camera maintenance queue; the authoritative collapse state and deterministic seed remain. The same full-resolution sculpture is rebuilt on demand. The existing cumulative packing counts may include rebuilt pieces, so use active chunk/queue counts and the new `city-rubble-seed-parked` marker (active count, descriptor count) to distinguish reclaimed roots.
- Guard-only artwork restores are suppressed under the existing shared scene pressure signal; true visible demand still uses the exact native image. Parked silent offscreen video frames may be losslessly archived in one 256KiB block per existing maintenance operation, after decoder and GPU retirement. No new timer, visible frame cap, decoder resolution change or loss of native pixels; a visible return cancels incomplete archive work and normal pixel updates replace the exact archive. `video-frame-archived` reports actual saved bytes and dimensions.
- New regression fixtures compare exact reconstructed geometry/matrices and actual WebGL framebuffer pixels. They do not certify a physical iPhone no longer crashes; compare the next consented device session's complete timeline and active memory counts.

## V490 gameplay pressure priority (2026-12-24)
- Real V489 iPhone session 07:53:17 Taipei, 2,926 authenticated events, 0 reported drops, entered +60.035s and continued for 236.372s. 26 attack-input markers and 55 play RAF gaps >=250ms. Actual main-context-lost at +271.538s (attack marker +271.525s), 189 textures/2,131 geometries/616 programs, longest recorded RAF gap 5,677ms. Native context restored +271.739s and first resumed draw +274.499s. Scene allocation estimate peaked at 614,713,050 bytes (~586 MiB), not measured device memory. Twelve artwork gates completed for a total of 4,735ms; one ~1.2s. 54 seed-park markers, 99 pressure-retirement markers, 28 image evictions and four exact video frame archives. The 32-slot retirement queue repeatedly stayed full. The scene route/camera/visible draw counts were different across sessions and cannot establish a controlled speed ratio.
- Same initial 32s after entry: V488 06:31 sample had one 551ms RAF gap and abrupt end; V488 07:01 sample no recorded 250ms RAF gaps before abrupt end; V489 recorded 945ms and 2,372ms gaps despite fewer prepared rubble pieces (504 vs 721–755). V489 materially prolonged the session but did not eliminate context loss. V489 postmerge Chromium timing comparison against historical V305 also failed twice; no GL loss/crash in that software-render test. Do not confuse the historical benchmark with a direct V488 device control.
- Fix: recent/moderately cold rubble only loses GL allocations, not private CPU root; seed parking requires >20s outside wider guard and >60m. A brief visibility exit pauses one partial job without allocating/rebuilding; sustained absence discards it, live collapse can preempt immediately. On measured pressure the first local attack submission or an observed GPU stall defers only historical preparation, not live collapse/ejection or skill effects. The local attack priority ends at first successful world submit or after 1s, no new timer.
- Under pressure, existing 32-slot queue admits actual model/texture/scratch reclamation ahead of rubble backlog. Video deflate only in ample existing idle time, not the pressure boundary or timed-out maintenance, never during the initial attack submission; native last-frame pixels preserved. Added numeric-only rare `attack-first-submit-ms` (input-to-submit and input-to-visual creation), `city-rubble-work-ms` (CPU step ms, live flag, step index) and partial resume/abandon markers; no identifiers or content recorded. Physical iPhone retest required for speed and context stability.

## V491 native upload peak and desktop lane (2026-12-24)
- Latest V490 physical mobile session 08:23:09 Taipei, 1,564 authenticated events, no reported drops, entered +50.117s, last +87.632s. Six first-attack submission measures 27/10/34/28/17/25ms (visual creation 0–11ms); one recorded 969ms RAF gap. Abrupt log end just after `image-native-upload-start` 2804×3739; no matching upload-submitted, contextlost or pagehide. Last successful heartbeat 280 textures/2,133 geometries/616 programs. Native admission logged 623,604,652 external estimated bytes (~595MiB), 101,498,828 managed resident bytes, 41,936,624 decode and 55,907,320 GL chain reserves. Four managed handles retired but the emergency resident cap had not charged simultaneous decode staging. GPU/OS termination is strongly implicated, not an OS crash verdict. This upload was an existing LOD-backed optional near promotion (same original dimensions recorded during proxy install). Never mistake 10–34ms skill presentation for a proven cause of the abrupt exit.
- Separate real 08:20:47 V490 capture used non-Apple exact-native gallery route (peak=-1/unbounded, no external accounting). It entered +79.811s and ran at least 52.015s with 9 RAF gaps >=250ms (max 2,481ms), 17 GPU-backpressure markers, 21 historical city CPU work markers, 42 gallery loads remaining near end, 275 textures and 2,245 geometries. The device identifier is intentionally absent; this is consistent with user-reported desktop but not a hardware model confirmation. Desktop can have greater framebuffer pixels/driver overhead; exact desktop buffer was not logged in V490. No controlled cross-device FPS ratio.
- V491 corrects native peak admission: existing optional LOD full promotion counts simultaneous native decode plus GL storage under emergency cap and cannot use mandatory retention floor. If already severely above envelope (external >= normal budget + emergency working set) a large single optional promotion is held on its preexisting proxy until resource relief, with bounded retry; original Blob, size, sampler, artist data retained, no new proxy/quality setting or mandatory visible original refusal. A queued near promotion also loses its native allocation priority if the artwork is no longer actually in view before upload. Targeted test reproduces the exact 623,604,652 / 55,907,320 / 41,936,624 case without allocating or evicting neighbours, then admits unchanged original when resource headroom returns. This condition can temporarily extend the existing proxy's visible time; do not claim full native quality was already drawn during a deferred upload.
- Non-Apple now uses the same scene allocation estimates and pressure handling (desktop 768MiB envelope, unchanged 192MiB original-map resident cap; coarse pointer 384/96MiB). These are protective estimates, not memory detection. For static JPEG with hash-validated baked dimensions, desktop retains original encoded Blob + exact rectangle with no eager pixels; visible restore decodes original using the unchanged native TextureLoader and exact dimensions, never displays the mobile proxy. Unsupported metadata/non-JPEG retain old path. A not-yet-started far background gallery job yields only on actual GPU backlog/first cast, live/near installations and authoritative events continue. Historical building preparation can pause on observed GPU backlog independently of OS route. `renderer-route` now emits Apple flag, coarse pointer, actual framebuffer width/height, WebGL2 flag. Physical mobile AND desktop retests required.

## V492 camera-turn regression (2026-12-24)
- Two fresh authenticated V491 sessions: desktop route at 09:17:09 Taiwan (2400×1098, non-Apple/non-coarse, 2,230 events, entered +51.455s; observed 177.234s), mobile at 09:20:17 (468×785, Apple/coarse, 2,596 events, entered +45.948s; observed 178.610s). Neither logged context loss. Desktop: 46 GPU-backpressure markers, 12 whole-world original-art readiness gates, max 1,858ms; 6 recorded RAF gaps >=250ms. Mobile: 60 RAF gaps >=250ms (max 7,489ms), 32 attack first-submit markers (max 1,311ms); 50 historical rubble work markers (max 384ms), 28 abandoned partial ruins, 71 pressure retirement marks. Final gallery pending count zero; long stalls persisted after the last logged admission (+150.460s). V490 mobile first 37.515s after entry recorded 1 RAF gap and ended abruptly on a large upload; matched first 37.515s of V491 mobile recorded 5. Desktop V490 had 9 gaps >=250ms in 52.590s, max 2,481ms. These are observed sessions, not controlled benchmark ratios. V491 desktop exact gallery admission started sharing strict mobile-style pressure behavior; scene estimate was ~1.28GB, not device VRAM. The data implicates several separate CPU/GPU costs, not the original upload alone.
- Keep V491 native decode/GPU staging safety. Historical deterministic ruin geometry and its byte-verified lossless archive now use one CPU-only module worker; one outstanding piece, no second GPU context, transfer typed arrays, attach through the existing frame lane; live combat/collapse and fallback retain original behavior. Both paths use the extracted original factory. Cancellation/timeout/room reset drops stale work. Same geometry, materials, transforms, collision and native image pixels. A just-woken moderately cold rubble GPU handle gets a short 12s reverse-turn protection; deep long-cold seed retirement and regular 30s cold still apply. Non-Apple non-coarse desktop can prewarm immediate guard only inside existing resident fallback including staging, with no evictions and disabled while busy; Apple/coarse retains strict pressure policy. No change to original image quality, frame rate caps, attack effects or authority.
- Diagnostic probe adds 'play-stage-cost' (three triples: stage index, peak ms, mean ms; 0 grass, 1 city, 2 residency, 3 render submit, 4 world sync, 5 HUD/minimap, 6 controller/actors, 7 arena update, 8 remaining logic, 9 GPU poll, 10 maintenance, 11 portrait). Noncritical numeric scene progress markers batch to existing two-second heartbeat only in remote diagnostic mode; critical native allocation start, crash, skill input and lifecycle remain synchronously saved. 'city-rubble-worker-ms' is CPU worker wall time and saved archive bytes, not game main-thread frame time. Retest the same mobile/desktop routes on actual devices before claiming elimination of stalls.

## V493 native queue progress and slow submission breakdown (2026-12-24)
- V492 desktop local capture, 09:59:56 Taipei: final 1,024 queued events included 341 first-frame interruptions with 18 jobs pending within ~1.25s. A deferred static install aborted video even though it could not acquire the lane. The ensuing microtask retry blocked the next frame that could clear pressure. Both arbitration points now require runnable work; no throttle or decoder timeout change.
- The 10:25 desktop run reached all 59 works installed but still had slow stage 3. On the existing opt-in capture heartbeat, play-submit-peak reports the single slowest submission if >=50ms: total ms, setup ms, world draw submission ms, compositor/cleanup ms, afterSubmission ms, pending fences, calls, triangles, geometry count, texture count. All times are CPU wall time, including possible driver waits, not GPU timers or proof of an allocation failure. No extra readbacks, fences, network destinations or persistence cadence. Compare the same route on both devices, particularly after the gallery finishes. Do not infer a mobile result from the desktop capture.

## V494 native loss and recovery pressure (2026-12-24)
- Fresh V493 Apple/coarse 468×785 capture started 10:56:48 Taipei, 2,510 authenticated events, no sequence gaps/drops; entered +46.744s. Last recorded +234.020s, attack input only, no terminal pagehide/context-lost marker; cannot identify final process termination with certainty. First reported real context loss at +159.706s (112.962s after room entry), 143 textures, 1632 geometry objects, 614 shader programs. Context restored +159.874s; first successful world draw +171.644s; 10.981s spent in render itself, 11.954s attack-to-submit. Before loss, 15 successful attack submissions 12–114ms and only one recorded ≥250ms RAF gap after entry; after loss, 16 ≥250ms gaps, repeated render-submission costs of 258–1384ms after the initial recovery. No explicit local death/respawn markers in V493, so cannot prove the exact death timestamp. A separate non-Apple desktop capture lost its context during boot; no claim about PC speed from that session.
- At +104.457s the external estimate was 553,716,897 bytes (not measured device VRAM), and after +120s the managed original working set was only ~7MB. Last large image upload before loss was much earlier: the V490 native artwork upload crash is not the same observed failure here. Recovery restored the old sign atlas to 40,894,464 raw CPU bytes; after four uploads +180–182s the exact JPEG backing remained pinned at 55,637,984 bytes with 4 upload failures, despite no remaining gallery loads. Later submission and geometry counts grew while the world was rebuilt. Memory pressure and rebuilding are implicated, but OS crash cause is not proven. V493's video queue/scratch verification improvements retained.
- Actual Chromium forced context-loss fixture reproduced INVALID_OPERATION (1282, “object does not belong to this context”) on old-generation GPU disposal. New renderer-scoped disposal isolation tracks only known Three r160 native disposal listeners by weak references during its own synchronous calls and detaches them on native context loss; never deletes dead GL handles. Other renderers and user listeners remain. No vendor code changed, normal draw path and native effects unchanged. This directly prevents old callbacks from pinning dead renderer managers and polluting later GL upload certification.
- Preserve exact city sign atlas and boot immutable vertex archives through context restore; decoder backing releases via actual upload callback instead of remaining expanded. Single-owner explicit failed texture upload is revalidated with a clean current-generation upload/fence; retain original encoded/decoded until certified, discard only uncertified GL handle, numeric preexisting vs own GL error markers. No safety cap increase. Historical worker interleaves four unchanged immutable Float32 attributes, one shared buffer with position/index separate: actual fixture allocates 36→18 GL buffers for same six rubble pieces, pixels byte-identical. All accounting deduplicates by buffer owner, not per attribute.
- Mobile native recovery uses bounded compile-only batches of actual visible attached meshes with the real VHS target and scene lights, without a second renderer or cloning; gameplay/network update continues and competing GPU maintenance waits. Prioritize current frustum, cancel stale generation, bound optional preflight to 6s before ordinary rendering resumes. This is a recovery path, not a guarantee against native context loss. Add local-death/local-respawn, recovery-shader-warm-* and gpu-stale-listeners-detached numeric diagnostics.
- Controlled Chromium fixture completed **two** native loss/restore cycles with identical framebuffer pixels, no GL errors, atlas/vertex archive savings preserved. For a 104-piece deterministic sample, interleaved lossless compressed storage was 611,677 bytes versus 535,720 bytes for separate archives (75,957 bytes more, ~0.73 KiB/piece), while actual GL allocations in the six-piece rendered fixture decreased by half; incompressible interleaved data falls back to the original individual archive path. Real device stability still requires retest.

## V510 HUD and inventory contention (2026-12-25)
- Fresh V508 Apple/coarse 468×785 capture 18:34:50 Taipei, 1,721 authenticated events, no gaps/drops, joined +52.009s, observed 97.827s. Five recorded RAF gaps ≥250ms, maximum 1,209ms immediately after `inventory-before-mount` (BAG). Gallery completed before the largest gap. Fourteen render submissions ≥50ms, max 158ms, stage 5 HUD/minimap max 189ms and arena update max 152ms. External resource estimate reached 537,490,525 bytes (~513 MiB), not measured physical RAM or OS diagnosis. Last heartbeat 151 textures, 1,647 geometry handles, 613 programs; pagehide +149.826s, then another boot, with no actual context-loss marker. Earlier separate V508 boot failed after city palette creation; numeric error category was not recorded. The data cannot prove that the final page transition was OOM.
- Same first ~98s of prior V505 Apple/coarse capture: five RAF gaps ≥250ms; actual WebGL context loss +101.432s (78.092s after room entry), native restoration +101.563s; worst submit 1,898ms including recovery. Different play routes and loading states, not controlled version FPS measurements. V507/V508 construction code changes are gated to build mode; no evidence that either added a new per-frame render lane during ordinary play.
- HUD uses the existing auxiliary renderer's native canvas while it owns the context, avoiding a WebGL→Canvas2D copy on each 30Hz HUD update; a preview borrowing that same context freezes the last HUD frame once, preserving original shaders, sizes, motion and the prior shared renderer. A large BAG uses its existing native IntersectionObserver rather than synchronous layout measurements of every offscreen cell; exact thumbnail sources, item order, scrolling and observer visibility margin unchanged. Small inventory panels keep the existing immediate visible-image path. The Apple startup uses the existing staged city generator, preserving exact geometry while yielding between allocations. No quality, combat or network rate change.
- New numeric breadcrumbs: `entry-asset-stage` (1 character, 2 coin, 3 monster rigs, 4 built-in artworks; phase 0 start, 1 finish); `boot-failed` category (1 RangeError, 2 TypeError, 3 AbortError, 4 OutOfMemoryError, 0 other); `inventory-mount-cost` (panel code, elapsed ms, cell count); `hud-vital-cost` and `hud-minimap-cost` (ms, only ≥50). No artwork or account identifiers. Retest the same phone and PC route; CI is not physical-device verification.
