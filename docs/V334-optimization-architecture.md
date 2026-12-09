# V334 unified optimization architecture

Source: user-provided 15-page 遊戲優化的底層真相 (pp. 4, 7–13); V319 safety baseline and V332/333 measured regressions.

## Non-negotiable
- Preserve original visual pixels, authored geometry, input/gameplay, native serial lane, GPU retirement and source-release fences, 384/192/96 MiB budget settings and context recovery. Never equate a fence with physical memory release.
- Camera visibility answers whether pixels may be drawn; position-based working set answers whether a resource should remain resident; only allocation admission may approve native allocations. Never use a yaw change as an eviction reason by itself.
- One synchronous culling classification, no stale time cache; revalidate on asynchronous boundaries. No speculative operation may evict a resident. Optional mip storage must not veto mandatory full storage. No shader approximation, unsupported NPOT path, quality reduction, global render-gate bypass, extra GPU context or extra worker pool.

## V334 bounded implementation
- Start from deployed V332 (V333 is not merged and its Chromium exact-tail test returned GL 1281; both NPOT routes failed). Do not stack V333 tail retirement or byte-cache policy.
- Combine sphere and conservative oriented-box culling; preserve sphere-only clipping and original special cases. Verify 240 poses and one-sphere test.
- Exact DOD layout for city tile data: two original Float32 UVs plus one non-normalized Uint8 flag, generated directly. No geometry/triangle/fragment math changes; mobile WebGL2 stable-pixel path only. Distinct shader cache key; verify bit equality and real framebuffer parity.
- Regional candidate estimates required original only; existing makeRoom is the authoritative native admission and optional mip decision.

## Next priority, not shipped
- Measure actual V319/V332/V334 matched scene and 360-degree camera route; record full scene and native texture ownership, actual resource lifecycle, upload/eviction counts, p95 and iOS termination evidence. Current external estimate is a lower bound, not device memory.
- Remove redundant baseline resource ownership via exact immutable sharing/packing and source lifecycle. A stable regional set must fit without raising budget. If full original set exceeds verified memory, no culling/scheduler trick guarantees zero stalls with unchanged pixels. Evaluate exact tiled native storage only as isolated research until all NPOT/anisotropic framebuffer and memory tests pass.
- Never merge experimental pathways into the current one just because a microbenchmark passes; require the matched NPOT regression, existing exact-tail parity, gameplay and physical device tests. Target no repeated uploads for a fixed-position rotation when resident set fits, no crash, unchanged original quality.
