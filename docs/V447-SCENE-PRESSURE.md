# V447: resource pressure, not quality or gameplay changes

V446 real iPhone capture, 2026-12-20 17:44:58 UTC, 71 authenticated
batches (1464 continuous events); final heartbeat at 143.949 s.
Paper editor open 75.897–110.199 s: rubble construction and geometry
stable. After close geometries grew to 2145 and native/GPU estimate
rose from ~386 MiB external at entry to ~540 MiB at 138.245 s; managed
artwork GPU before final admission ~79 MiB, combined ~619 MiB.
Final speculative 2048x1752 admission projected ~651 MiB; last observed
heartbeat ~5.6 s later. No recorded JS exception or WebGL context loss.
Estimates are not iOS process RSS or a proven OS termination reason.
Artwork external +80 MiB, city +32 MiB, enemy +14 MiB, other +26 MiB.
32 retirement jobs were pending and maintenance was delayed. The old
emergency fallback could still admit positive speculative allocations
even when the external baseline alone exceeded the 384 MiB target.

- Apple production enables strict pressure admission: optional prefetch
  is refused above the external baseline envelope; visible originals,
  exact mip chains and mandatory decode/retirement contract remain.
- Existing retirement queue uses the actual current visibility epoch;
  when pressure is high it can reclaim one freshly checked owner at the
  submission boundary every 250 ms. Stale camera, active/editing owner
  or normal pressure are not permitted. Existing idle maintenance stays.
- Pressure-only cold ruin/GPU video/model retirement: no deletion,
  downsampling, or changed geometry, frame data, animation or physics.
  Model only independently parsed custom GLTF outside authored render
  range. Video only outside guard or existing cold criteria. Original
  CPU pixels and geometry retained. No new global cache or loop.
- Optional undamaged-house rubble prebuild is held when pressure is
  high; actual collapsed structures and in-progress jobs still use the
  deterministic original builder. Diagnostic video DataTextures are
  now included in the video-byte subset of the external estimate.
- New tests exercise the 540 MiB observed budget, pressure boundary,
  stale camera, visual owner wake, exact native pixels and model
  geometry/material preservation. Actual post-fix physical iPhone run
  remains necessary, including sustained drawing and battle.

## Drawn-monster skill emission
The original paper rig already updates an authored Head joint each pose.
Single-shot spell presentation now launches from that world-space joint;
continuous emitters resolve the same moving socket via the existing muzzle
callback. No per-monster timer or new scene object. Existing 3D native
enemy mouth beam remains unchanged; paper rigs omit the unrelated 3D
mouth offset. Server collision, damage, footprint, skill durations and
cooldowns are unchanged. Tests validate a real native continuous effect
nozzle, moving/scaled head, distinct monster positions, one-shot orb,
unchanged server event and unchanged player muzzle.
