# Lazy rooms: release boundaries

The production gallery remains room 01 with the existing exact state. Do not
change the Durable Object name or copy world_state to create a playable branch.
Rooms 02–20 are logical IDs, not pre-created objects. Max 25 real admissions per
room; the destination is reserved before moving a player. A specific full
destination is a failure, never an implicit redirect away from friends.

## Data ownership

- **Canonical:** Google identity, guest continuity during existing session,
  save codes, starter grants, profile progression, inventory, wallet, item
  ownership, market/payment orders, GM permissions, account social archives,
  global exhibit metadata and assets. No second data store acting as an owner.
- **Room-local:** positions, combat snapshots and attachments, health/cooldowns
  for transient actors, spawns, chat, structures and ruin archive, local world
  deltas against a read-only exhibit manifest. Share asset URLs, not copies.
- Never periodically overwrite complete profiles from a room. Normalize local
  mutations into typed, validated canonical commands with idempotent receipts
  and account epoch fencing. Account commands reject stale epochs before a write.
  Cross-room market and payment updates never derive their truth from a room copy.
- Do not make poses, socket acknowledgements, AI movement or public asset GETs
  go through the account coordinator. Publish bounded presence summaries on a
  committed membership change or piggybacked heartbeat; query one directory
  on gear-open/user refresh, not every named address.
- Empty rooms must not keep the existing one-second alarm alive because of
  an unexpired 24-hour token. Keep only explicit short admission/reconnect
  leases and deduplicated accepted WebSocket presence. Pause AI/contact
  scheduling when no live fighters remain; persist only outstanding necessary
  operations. Execute collectors/AI only in occupied rooms.

## Handover

1. Authenticate against the existing account/session, not a client-supplied
   profile key. Reserve the requested room before revoking source.
2. Quiesce and durably flush source receipts and guard state; atomically
   fence the old session at canonical owner and activate the new epoch. Deny
   old epoch on delayed writes, close source socket only after commit.
3. Replay a lost switch acknowledgement idempotently. On a full/expired/
   unavailable destination before commit, release tentative slot; source
   remains playable. A committed transfer reconnects destination, not source.
4. Reset network world-revision baseline, actors, new world deltas and
   in-flight callbacks on client. Reuse the downloaded artwork/media, shared
   render resources and account authentication. Discard previous socket events.

## Production gates

- No room capability or selection UI exposed until canonical route separation,
  proper migrations, and end-to-end handover have passed in preview.
- Concurrent 25/26th entry, duplicate sessions and lost reply, full/same room,
  reconnect old socket, logout offline, guest reuse vs fresh guest, guard
  parked/respawned, disabled feature on existing main, preserved existing world.
- Confirm exactly-once currency, reward and item ownership with trade, market,
  refund/payment callback and overlapping room transfers. No copying private
  live profiles into preview. Verify room-local fight/chat/paint isolation.
- Verify idle logical rooms create no DO/database/alarm; active rooms under
  identical per-room pressure, mass join burst, and a hot room while a quiet
  room is monitored. Keep original production router available for rollout
  and rollback without reversing or replaying player transactions.

## Non-deployable integration fixture

`node tests/v441-room-runtime-worker.mjs` starts a synthetic coordinator and
room instances in Miniflare. It checks cross-instance RPC, exact reply-loss
replay, competing last-seat requests, and full room without detaching the
source. Its example wallet deliberately does not implement the existing shop.
The canonical command gate has a bounded, transactional receipt per durable
operation ID; no writes for pose traffic and no cross-room world broadcasts.
Definitive debit receipts are replayed in the new room, but old room authority
is rejected before it can apply another command.

Production cutover must replace session-scoped receipts for durable account
mutations, not replace receipts or add storage for every movement/attack.
Before enabling a room: connect the same canonical account owner for starter
grants, gifts and ownership, define stable IDs from the existing market/payment
business records, and move reward settlement out of the room snapshot (
`TempleRoom.action` currently commits whole-world mutations and session receipts;
the combat tick and `wingNotifyApi` also mutate that persisted state). Preserve
validation and idempotency from the current catalog, shop and payment paths.
Do not route public endpoints to the fixture.

## Canvas entitlement transaction

The extracted `settleVerifiedCanvasOrder` is used by the existing provider
callback after its unchanged validation. The original order ID and account
row, not the room/session, key fulfillment. It rechecks order terms and grants
the wing/monster canvas in the same transaction as the paid receipt. Keep the
original provider callback and its SQLite ledger on the canonical owner after
room cutover; secondary room providers must never fulfill the same checkout.
Tests cover an offline account, both canvas kinds, same-order replay, and
rollback after a failed account save. This does not migrate other economics:
the market, admin gifts, pending combat rewards and Collect still need
cross-room accounting for cutover.

The staged canonical wing market adapter invokes the current game action
rules, with stable receipts and no full profile in the reply. Its SQLite tests
cover a seller and buyer in different rooms, a buyer who switches after
purchase, the seller keeping the original wing, price changes, exactly-once
claims, and atomic rollback. Guard listings and purchases are deliberately
not routed through this wing adapter: an equipped guard may be active in
another room. Before binding these routes to the live Worker, implement the
canonical guard record and notification refresh; avoid globally broadcasting
full world snapshots for market changes.

The staged client network adoption resets old room revisions, socket, moves,
refresh timers and raster requests before adopting a committed server snapshot.
It rejects stale HTTP results and does nothing when a destination is full.
Capability is taken from the authenticated join response (currently absent).
The game scene still needs to consume the room-changed event to remove old
actors and local world deltas while preserving shared exhibit media and the
renderer. No gear control or real switch endpoint is enabled by this module.

The V440 base now feeds the staged guardian handoff. The source can park
only the authenticated departure's own guardians using the existing game
rules, and an accepted destination actor can resume only that profile.
The real game-rule test verifies drawing, XP, learned skill and notice
identity are retained, the defeated guardian keeps its cooldown, and
another player's live guard is not moved. Server checkpoint persistence
between actual room Workers and the canonical guard owner remains the
next integration gate. The test hydrates a scoped synthetic fixture only.
