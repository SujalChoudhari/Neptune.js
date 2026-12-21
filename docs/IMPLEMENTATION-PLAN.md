# Neptune release-one implementation plan

Updated November 19, 2026. This is the active task queue, grouped by engine subsystem. [LOCKED-SCOPE.md](LOCKED-SCOPE.md) owns feature boundaries; this plan decomposes S01-S17 without adding scope. [ROADMAP.md](ROADMAP.md) preserves historical delivery evidence. README describes current capability, not completion of this queue.

## Picking and completing a task

Every row starts **Open / needs verification**. Existing code must be inspected and reused; Open does not mean absent. A task may be marked Verified only with current behavioral evidence for its entire acceptance condition. Partial implementation stays open with its remaining work recorded.

Before editing, add a task record under the claim log with: task ID, status (Claimed/Blocked/Verified), owner/date, exact file ownership, prerequisite IDs, shared API/schema decisions, implementation checklist, checks and evidence, remaining limitations. Claim only one bounded task or explicitly named compatible batch. Check other claims before modifying shared files. New claims expire only through an explicit handoff, not an assumption that another agent stopped.

1. Read AGENTS.md, README, this plan, locked scope, git status and recent commits. Preserve unrelated user edits.
2. Confirm prerequisite contracts and identify existing implementations/tests. Shared contract changes must be resolved before dependent agents proceed.
3. Implement runtime behavior, validation, lifecycle/disposal and persistence as applicable. Retain public imports and serialized names/IDs unless a tested migration is included.
4. Add focused behavioral regressions, including relevant edge cases below. These examples are not exhaustive. Source-string assertions do not establish functional acceptance.
5. Run focused checks, then the integrated npm test baseline for implementation changes. Editor: build/lint plus real browser interactions. Native: locked cargo checks/relevant tests plus actual filesystem smoke when needed. Docs: docs and docs-contract checks; keep unrelated generated output out of commits.
6. Record evidence and limitations, update current status truthfully, inspect diff --check/status, and hand off. No publishing or push without session authorization.

Runtime code belongs in src; Triton authoring/native code stays separate. Game content belongs in project data/scripts. Keep the compact raised/inset editor style. No third collision or health subsystem. Public browser imports currently initialize the Application; headless tests need appropriate mocks.

## Dependencies and ownership

Directory names below identify primary ownership, not permission to edit every file in a directory. Each claim must name exact files and its focused tests. Shared registry/export/schema files require coordination. New module names or relocations require a contract decision, not a speculative reorganization.

CORE contracts precede consumers. Physics/spatial queries and assets precede world/navigation integration. World/facts/combat contracts feed abilities, simulation, AI and story. WebGL2 rendering precedes GPU lighting/effects. Persistence is developed alongside each state-owning system. Editor controls follow stable schemas; diagnostics and tests accompany all stages. Final proof and packaging require the integrated systems.

Do not assume rows in one subsystem are independent. In particular CORE, PHYS broadphase, WORLD/NAV, RENDER/FX, COMBAT/ABILITY and SAVE consumers share contracts. Independent file ownership alone does not resolve API dependencies.

## 1. Core engine (S01)

Primary ownership: src/core, src/components, src/scripts. Prerequisites: none for contract definition; consumers must use agreed contracts.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| CORE-01 | Lifecycle, activation, parenting, destruction | Correct start/update/disposal; removed objects leave runtime registries | Destroy during update; disabled parent; active reparent; double destroy |
| CORE-02 | Fixed ticks, pause/time scale, seeded randomness | Documented timing; controlled seed/tick scenarios reproduce outcomes | Long frame; zero delta; suspended tab; pause mid-attack |
| CORE-03 | Typed events, authoritative facts, ordered rules | Shared state and predictable ordering; subscriptions clean up | Self-removing listener; recursive event; duplicates; conflicting rules |
| CORE-04 | JS/TS project module build/loading/reload and API compatibility | Browser/editor/export loading and disposal; stable public imports and serialized IDs | Missing module; failed reload; stale async callback; same script name in different projects |

## 2. Input (S01/S13)

Primary ownership: src/input. Prerequisites: CORE-01/02 and agreed input-context contract.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| INPUT-01 | Actions and gameplay/menu/editor contexts | Configured devices work; active context owns capture | Typing moves player; quick tap; focus loss |
| INPUT-02 | Remapping, device changes, saved bindings | Valid settings persist; conflict policy documented | Disconnect; duplicate binding; corrupt settings; held key during remap |
| INPUT-03 | Pointer/touch coordinate conversion and compatibility | Correct coordinates across camera, viewport and display scaling | High DPI; zoom/pan; resize; canceled touch |

## 3. Nereid physics (S02)

Primary ownership: src/nereid and existing collider adapters. Prerequisites: CORE-01/02; agree world-unit/height and query contracts.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| PHYS-01 | Nereid/BoxCollider reconciliation | One supported top-down path; documented legacy compatibility | Mixed colliders; disabled body; scaled parent |
| PHYS-02 | Solid resolution, masks, triggers, contacts | Correct movement and enter/stay/exit semantics | Corners; overlapping spawn; removal in callback; asymmetric masks |
| PHYS-03 | Fast projectiles, knockback, hazards, elevation | No tunneling within documented speed/timestep bounds; consistent traversal | Thin wall; long step; knockback into wall; overlapping different heights |
| PHYS-04 | Spatial broadphase and nearby queries | Correct updates and result ordering; measured improvement without behavior changes | Negative cells; boundary; huge collider; teleport; unload |

## 4. Thalassa world (S03)

Primary ownership: src/thalassa and world/scene schemas. Prerequisites: CORE contracts, PHYS query/height contracts; coordinate persistence with SAVE.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| WORLD-01 | Semantic tiles/layers/elevation/zones | Validated visual, traversal, material and interaction metadata | Unknown tile; missing layer; invalid elevation; override conflict |
| WORLD-02 | Chunk ownership, async loading/prefetch/unload | No duplicates or stale loads into another scene; bounded normal traversal stalls | Rapid crossing; slow request; canceled load; unload during spawn |
| WORLD-03 | Portals, entries, persistent chunk changes | Valid destinations; modified terrain/objects survive unload/reload | Missing destination; blocked spawn; portal loop; destroyed object respawn |

## 5. Thalassa navigation (S04)

Primary ownership: existing navigation modules in src/thalassa. Prerequisites: PHYS query contracts, WORLD-01/02 for cross-chunk integration.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| NAV-01 | Weighted paths, height/traversal rules, chunk links | Routes obey costs and permissions | Unreachable goal; same start/goal; illegal diagonal; unloaded goal |
| NAV-02 | Dynamic obstacles, invalidation, local avoidance | Defined reactions to changed routes and congestion | Closing door; narrow doorway; actor swap |
| NAV-03 | Request budgets, cancellation, scheduling | Bounded frame work; stale requests discarded | Request burst; destroyed requester; moving goal |

## 6. Rendering and camera (S05)

Primary ownership: src/rendering and existing camera/render integration. Prerequisites: CORE and ASSET contracts; explicit WebGL2 compatibility corpus before migration.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| RENDER-01 | WebGL2 sprites/tiles/shapes/supported text | Existing supported scenes render correctly; clear unsupported-hardware diagnostic | Alpha edges; missing texture; context loss; resize |
| RENDER-02 | Atlas batching, visible culling, GPU disposal | Correct order; less offscreen work; resource cleanup | Atlas edge; negative scale; large partial sprite; repeated loads |
| RENDER-03 | Depth/Y/elevation ordering and occlusion | Predictable character/terrain/foreground overlap | Equal depth; nested transforms; bridge; roof |
| RENDER-04 | Camera follow/bounds/transitions/resolution | Stable camera across sizes and scene changes | Small world; teleport; interrupted transition; high DPI |

## 7. Lighting and effects (S06)

Primary ownership: renderer/effect modules; name exact files before claim. Prerequisites: RENDER contracts and CORE lifecycle.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| FX-01 | Ambient/point lights, tint/emissive, 2D shadow occluders | Consistent data-authored results within measured limits | Light in occluder; overlapping lights; zero radius; moving occluder |
| FX-02 | Bounded particles, rain/fog, day/night presentation | Event-driven effects dispose on scene/chunk changes | Destroy mid-burst; extreme spawn count; pause/resume |
| FX-03 | Quality tiers, bloom, color grading | Disable/reduce cost without breaking gameplay visibility | Live quality switch; resize targets; all effects off |

## 8. Assets and Titan animation (S07)

Primary ownership: resource-loading modules, src/titan and import metadata. Prerequisites: CORE lifecycle/schema contracts; editor import UI belongs to EDIT.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| ASSET-01 | PNG/JPEG/WebP import/reimport, stable refs, dependencies, rooted paths | Reimport/export preserve refs; errors identify source; licenses/original sources tracked | Rename; malformed image; case-sensitive host; project switch mid-load |
| ASSET-02 | Slicing, regions, pivots, pixels-per-unit | Metadata agrees between preview and runtime | Partial sheet row; bad region; offset pivot; changed dimensions |
| ANIM-01 | Directional clips/transitions/playback/events | Walk/attack/hit/death with documented loop/interruption semantics | Skipped frame; zero duration; interrupted attack; duplicate loop event |

## 9. Proteus sound/music (S13)

Primary ownership: src/proteus, src/audio. Prerequisites: CORE lifecycle, asset loading; coordinate preferences with SAVE.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| AUDIO-01 | Master/music/SFX/UI buses, saved volumes | Correct composed gain; preferences separate from progress | Muted parent; invalid volume; settings before unlock |
| AUDIO-02 | Concurrency, existing pooling, loading/disposal | Defined limits; no orphan audio after transitions | Hit burst; decode failure; stop before load finishes |
| AUDIO-03 | Music loops/fades/crossfades/ownership | One intended music state across menus/combat/scenes | Rapid switches; interrupted fade; pause; autoplay restriction |

## 10. Larissa combat/RPG (S08)

Primary ownership: src/larissa. Prerequisites: CORE timing/events, PHYS, INPUT; SAVE integration in parallel.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| COMBAT-01 | Authoritative health/stats/damage/resistance | Combatant/Stats use one health source and explicit rules | Simultaneous lethal hits; healing dead actor; invalid damage |
| COMBAT-02 | Melee/ranged/dodge/phases/cooldowns/hit-once/stagger/combos | Data-driven timing/cancel/invulnerability rules | Multi-frame overlap; death during startup; dodge ends in hazard |
| RPG-01 | Inventory/equipment/consumables/loot/currency | Valid transfers/stat changes without duplication | Full inventory; last item; incompatible equipment; reload during pickup |
| RPG-02 | XP/levels/statuses/death/retry | Defined stacking/progression and persistent state | Multiple levels; expiry while paused; death with buff; repeated retry |

## 11. Ability runtime (S09)

Primary ownership: existing combat/ability modules; agree exact files. Prerequisites: COMBAT, PHYS and CORE rule contracts.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| ABILITY-01 | Validate fixed targeting/filter/sequence/condition/effect nodes | Useful source/node diagnostics for invalid definitions | Missing node; unknown effect; cycle; wrong target type |
| ABILITY-02 | Budgeted timing/execution/cancellation/presentation | Three proof abilities use data, not encounter-specific engine code | Dead caster; missing target; scene change during delay; budget exceeded |

## 12. Environmental simulation (S10)

Primary ownership: bounded runtime simulation modules and material data contracts; no new general physics framework. Prerequisites: WORLD, CORE rules, SAVE contract.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| SIM-01 | Material properties and wet/burning/charred rules | Properties drive traversal/interactions/events; conductivity/viscosity are queryable, not global solvers | Missing material; conflicting states; repeated ignition; disabled override |
| SIM-02 | Local cell fire and simplified water/extinguishing | Seeded fixtures and explicit update limits | Chunk boundary; enclosed water; removed source; simultaneous ignite/extinguish |
| SIM-03 | Distant updates and persistence | Documented reduced simulation and saved state | Long absence; save mid-update; boundary reload; catch-up budget |

## 13. NPC/enemy AI (S11)

Primary ownership: existing AI modules and project archetypes. Prerequisites: CORE facts, PHYS queries, NAV, WORLD.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| AI-01 | Archetypes/perception/knowledge/bounded memory | Actors act on available observations, not omniscient state | Danger behind wall; forgotten observation; missing target; memory limit |
| AI-02 | Utility scoring/actions/decision traces | Explain decisions and clean up interrupted actions | Equal scores; no action; target switch; repeated failure |
| AI-03 | Schedules/activity/needs/goals/factions/relationships | Authored routines/danger reactions persist with bounded ambient work | Missed appointment; occupied point; midnight; faction change |

## 14. Galatea story (S12)

Primary ownership: src/galatea and existing quest/world-rule modules. Prerequisites: CORE facts/events, SAVE; AI/world integration through contracts.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| STORY-01 | Dialogue/quest graphs, conditions/branches | Shared facts; invalid references/unsupported cycles diagnosed | Missing node; contradictory conditions; absent speaker |
| STORY-02 | Persistent consequences/one-time rewards | World event changes branch; reload cannot repeat reward | Duplicate event; save at completion; full inventory |
| STORY-03 | Move/dialogue/camera/animation/wait/event cutscene steps | Finish/cancel restores camera/input ownership | Destroyed actor; scene interruption; paused wait; failed move |

## 15. Game UI runtime (S13)

Primary ownership: src/ui and game-flow integration in project scripts. Prerequisites: INPUT, CORE, ASSET, SAVE; one primary HTML/DOM authoring path with legacy API compatibility.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| GUI-01 | Layout/widgets/themes/shared preview schema | Text/images/buttons/bars/lists/fields wrap/scale consistently | Long text; empty list; missing image; small viewport |
| GUI-02 | Focus/navigation/capture/accessibility basics | Keyboard/controller navigation; menus capture gameplay actions correctly | Removed focused control; duplicate modal; disconnect |
| GUI-03 | Title/New/Continue/pause/settings/HUD/inventory/equipment/quests/dialogue/death/victory/credits | Complete ordinary-input proof-project flows | No save; death with menu; double New; return to title |

## 16. Persistence/recovery (S14)

Primary ownership: src/core save/storage/loader and native persistence adapter; exact file coordination required. Prerequisites: CORE schemas; each state owner supplies a contract.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| SAVE-01 | Versioned schemas/references/migrations | Supported old data loads; incompatible data gives useful errors | Future version; duplicate ID; dangling ref; partial migration |
| SAVE-02 | Player/world/NPC/chunk snapshots/slots/checkpoints | Continue restores required state without changing authoring | Combat save; unloaded changes; multiple slots; different project IDs |
| SAVE-03 | Safe writes/failure reporting/recovery | Previous valid data or documented recovery survives failure | Disk full; denied permission; truncated file; concurrent save |

## 17. Triton authoring (S15)

Primary ownership: triton/src and relevant native commands. Requires editor UI work. Prerequisites: runtime/schema contracts for each tool; preserve the existing shell/style.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| EDIT-01 | Scene tools/nested transforms/selection/undo-redo | Geometry and reversible transactions agree | Rotated/scaled parent; canceled drag; undo deletion; zoom/DPI |
| EDIT-02 | Hierarchy/multi-edit/typed searchable Inspector/resources/script settings | Valid edits serialize and reopen; mixed selections handled | Mixed components; invalid value; missing script; duplicate IDs |
| EDIT-03 | Semantic/elevation painting/prefabs/overrides | River/tavern workflows produce editable data with provenance, enable/disable and overrides | Undo paint; missing base; override conflict; reimport |
| EDIT-04 | Animation/audio/effect controls and UI preview | Authors configure supported features; preview agrees with runtime | Missing asset; preview restart; invalid event; blocked audio |
| EDIT-05 | Ability/AI/story/simulation workspaces | Proof behaviors authored without engine changes | Bad graph; broken reference; disabled rule; undo/save/reopen |
| EDIT-06 | Hot reload/extensions/Play-Stop isolation | Gameplay cannot overwrite authoring; failures dispose safely | Script exception; stop during load; removed extension; project switch |

## 18. Diagnostics/performance/testing (S16)

Primary ownership: runtime diagnostics, tests and benchmark scripts; name exact files. Starts with CORE and continues throughout delivery.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| QA-01 | Errors/source links/inspection/event-rule-AI traces | Creator locates invalid data and explains decisions | Exported error; unloaded source; bounded trace overflow |
| QA-02 | Controlled replay and behavioral corpus | Seed/tick outcomes reproduce; nondeterministic boundaries documented | Different render rate; async loads; replay version mismatch |
| PERF-01 | Workload and frame/resource measurements | Recorded hardware/quality/percentiles/stalls/memory/resource counts | Cold load; border crossing; busy combat; long session; repeated Play/Stop |
| PERF-02 | Profile-led optimization/regression limits | Equivalent behavior with comparable before/after evidence | Dense collision; offscreen map; route burst; effect overload |

Performance targets: 1280x720 at 60 FPS on a recorded reference desktop/laptop; 30 FPS on one recorded mid-range Android Chrome profile at reduced quality. Define workload, warm-up, duration and frame-time criteria before assessing pass/fail. Record missed targets honestly. Occupied-cell correctness tests are not FPS benchmarks. Do not add pools/caches without measured need.

## 19. Delivery/docs/templates (S17)

Primary ownership: build/export scripts, native packaging, docs and templates. Prerequisites: exported runtime compatibility and relevant state contracts.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| SHIP-01 | Standalone browser export and module build | Clean static host needs no editor/repository | Subdirectory host; spaces; missing resource; case-sensitive host |
| SHIP-02 | Packaged Windows editor/root-safe file operations | No compiler needed; paths stay within allowed project roots | Traversal; symlink escape; read-only project; Unicode path |
| SHIP-03 | Default sample/templates/API/schema/migration/creator docs | Normal entries open current sample; clean setup follows docs | Stale startup scene; missing dependency; unsupported save |

## 20. Emberfall proof (S01-S17 integration)

Primary ownership: examples/emberfall project content/scripts, not engine internals. Prerequisites: integrated supported runtime and creator workflows; compose continuously rather than wait until the end.

| ID | Work | Acceptance | Example edge cases |
| --- | --- | --- | --- |
| DEMO-01 | Village/dungeon, 10-20 NPCs, 3 enemy archetypes, 3 abilities, phased boss/ending | Complete loop with coherent licensed/original art, animation, sound/UI | Death in each area; alternate branch; revisit after boss |
| DEMO-02 | Fire -> NPC perception/reaction -> quest consequence | Authored cross-system interaction survives reload | Absent NPC; early extinguish; repeated event; unloaded chunk |
| DEMO-03 | Independent creator/release verification | Fresh creator builds second village without engine edits; packaged editor/export work independently | Fresh profile; no dev tools; documentation-only workflow |

## Scope coverage and stop condition

S01: CORE/INPUT; S02: PHYS; S03: WORLD; S04: NAV/PHYS-04; S05: RENDER; S06: FX; S07: ASSET/ANIM; S08: COMBAT/RPG; S09: ABILITY; S10: SIM; S11: AI; S12: STORY; S13: INPUT/AUDIO/GUI; S14: SAVE; S15: EDIT; S16: QA/PERF; S17: SHIP. DEMO verifies integration and all locked end-to-end gates, including river painting, tavern template and second-village authoring.

No 3D, alternate isometric/rotating world mode, WebGPU, multiplayer, global fluid/electrical/structural solver, GOAP/behavior-tree alternative, runtime LLM requirement, arbitrary visual programming/shader graph, marketplace, shell rewrite or content padding. Stop when this queue and locked acceptance gates are verified. New capability requires explicit user scope approval with what is removed/delayed.

## Claim log

### CORE-01 · Run cleanup when removing an individual component
- **Task ID/status:** CORE-01 / Bounded regression verified; full task remains open.
- **Owner/date:** Naina / December 1, 2026 IST.
- **Exact files:** `src/core/entity.js`, `tests/core-lifecycle-destruction.test.mjs`, this claim log.
- **Prerequisites and contract:** Preserve existing Entity/Component API and data. Explicit removal invokes the same optional `onDestroy` hook as entity teardown, before component destruction.
- **Checklist:** Reproduce skipped cleanup, share the existing cleanup behavior, verify removal does not affect other components or call cleanup twice, run integrated tests.
- **Evidence:** The new regression failed before the cleanup fix. Afterward, all 27 focused lifecycle, inactive-runtime and scene-transition tests passed. An Emberfall browser smoke confirmed that the hook runs before detachment and exactly once. The full npm test runner (406 legacy, 70 first and 410 final Node tests, plus the save-rejection harness) and docs-contract checks passed.
- **Remaining:** Full CORE-01 acceptance is outside this increment.


### EDIT-06 · Reject invalid pause requests
- **Task ID/status:** EDIT-06 / Bounded regression verified; full task remains open.
- **Owner/date:** Naina / November 30, 2026.
- **Exact files:** `triton/src/lib/runtimeControlBridge.mjs`, `triton/tests/runtime-playback.test.js`, this claim log.
- **Prerequisites and contract:** Existing CORE-01/02 playback control; keep the existing boolean `paused` command, with no schema or editor API expansion.
- **Checklist:** Reproduce unwanted pause/resume, reject invalid commands without state change, and verify existing Play/Pause/Stop tests.
- **Evidence:** New regression failed before the fix and passed afterward; all eight playback tests pass. Triton build and lint pass.
- **Remaining:** Full editor reload/project isolation and native Windows acceptance are separate checks.

### Batch: SIM-03, STORY-02, STORY-03, COMBAT-01, COMBAT-02
- **Task IDs:** SIM-03, STORY-02, STORY-03, COMBAT-01, COMBAT-02
- **Status:** Verified
- **Owner/Date:** Antigravity / Nov 24, 2026
- **Exact File Ownership:**
  - `SIM-03`: `src/sim/cellSimulation.js`, `tests/simulation-distant-updates.test.mjs`
  - `STORY-02/03`: `src/galatea/storyGraph.js`, `src/galatea/cutscene.js`, `tests/story-cutscene-rewards.test.mjs`
  - `COMBAT-01/02`: `src/larissa/combat.js`, `tests/combat-authoritative-phases.test.mjs`
  - Integration: `src/neptune.js`, `scripts/test.js`
- **Prerequisite IDs:** SIM-01/02, STORY-01, COMBAT-01, CORE-01/02/03
- **Shared API/Schema Decisions:**
  - `SIM-03`: `CellGridSimulation.stepDistant()` executes coarse-strided updates with a configurable `catchUpBudget` ceiling, bounding execution on long player absences and serializing full grid state.
  - `STORY-02`: `QuestGraph` enforces deduplicated one-time reward claims via `#claimedRewards` set, preventing double rewards across repeated stage completions or save/reload cycles.
  - `STORY-03`: `Cutscene` adds declarative step runners for actor movement, camera pan, dialogue display, wait timers, and typed event emissions, with safe recovery if actors are destroyed mid-cutscene and clean state restoration on `cancel()`.
  - `COMBAT-01`: `Combatant` enforces authoritative health rules: healing dead actors is rejected, simultaneous lethal hits cleanly notify death once without underflow, and damage resistances reduce incoming damage.
  - `COMBAT-02`: `CombatSystem.dodge()` provides invulnerability frames and mobility impulses. Attacks transition through `startup -> active -> recovery -> cooldown` with strict hit-once semantics per target per swing and combo window chaining.
- **Implementation Checklist:**
  - [x] Implement distant updates and serialization in `src/sim/cellSimulation.js`
  - [x] Implement one-time reward deduplication in `src/galatea/storyGraph.js`
  - [x] Implement declarative cutscene steps and cancel in `src/galatea/cutscene.js`
  - [x] Implement dead healing rejection, dodge, and combos in `src/larissa/combat.js`
  - [x] Add test suites to `scripts/test.js`
  - [x] Pass all focused regression tests (9/9 tests)
- **Checks and Evidence:**
  - Focused suite: `node --test tests/simulation-distant-updates.test.mjs tests/story-cutscene-rewards.test.mjs tests/combat-authoritative-phases.test.mjs` passed 9/9 tests in 0.31s.
- **Remaining Limitations:** Visual cutscene timeline scrubbers and ability node authoring in Triton UI remain scheduled for S15 authoring phases.

### Batch: WORLD-02, WORLD-03, NAV-02, NAV-03
- **Task IDs:** WORLD-02, WORLD-03, NAV-02, NAV-03
- **Status:** Verified
- **Owner/Date:** Antigravity / Nov 24, 2026
- **Exact File Ownership:**
  - `WORLD-02/03`: `src/thalassa/chunkManager.js`, `src/thalassa/portal.js`, `tests/world-chunks-portals.test.mjs`
  - `NAV-02`: `src/thalassa/navigationGrid.js`, `tests/navigation-scaling-avoidance.test.mjs`
  - `NAV-03`: `src/thalassa/pathfindingScheduler.js`
  - Integration: `src/thalassa/index.js`, `src/neptune.js`, `scripts/test.js`
- **Prerequisite IDs:** WORLD-01, NAV-01, CORE-01/02
- **Shared API/Schema Decisions:**
  - `WORLD-02/03`: `ChunkManager` streams chunks by radius, manages prefetch and unload boundaries, cancels pending loads on rapid movement via `AbortController`, and serializes persistent chunk modifications (e.g. broken doors, looted chests) that survive unloads/reloads. `PortalRegistry` and `Portal` provide cross-chunk/scene doorways with key unlocking, target existence validation, and loop detection.
  - `NAV-02`: `NavigationGrid` handles dynamic obstacle insertions/removals with automatic route invalidation and `onRouteInvalidated` listeners. `computeLocalAvoidance` calculates predictive lateral deflection vectors to avoid deadlock when agents pass each other in narrow corridors.
  - `NAV-03`: `PathfindingScheduler` processes path queries in priority order, bounding frame duration (`maxDurationMs`) and request counts (`maxRequestsPerTick`), and automatically drops requests from destroyed requesters.
- **Implementation Checklist:**
  - [x] Implement chunk streaming and persistence in `src/thalassa/chunkManager.js`
  - [x] Implement portal resolution and locking in `src/thalassa/portal.js`
  - [x] Implement local avoidance in `src/thalassa/navigationGrid.js`
  - [x] Implement budgeted async scheduling in `src/thalassa/pathfindingScheduler.js`
  - [x] Re-export in `src/thalassa/index.js` and `src/neptune.js`
  - [x] Add test suites to `scripts/test.js`
  - [x] Pass all focused regression tests (7/7 tests)
- **Checks and Evidence:**
  - Focused suite: `node --test tests/world-chunks-portals.test.mjs tests/navigation-scaling-avoidance.test.mjs` passed 7/7 tests in 0.23s.
- **Remaining Limitations:** Visual chunk boundary gizmos in Triton editor UI remain scheduled for S15 authoring phases.

### Batch: PHYS-01, INPUT-01, INPUT-02, INPUT-03
- **Task IDs:** PHYS-01, INPUT-01, INPUT-02, INPUT-03
- **Status:** Verified
- **Owner/Date:** Antigravity / Nov 24, 2026
- **Exact File Ownership:**
  - `PHYS-01`: `src/components/boxCollider.js`, `src/nereid/body.js`, `src/nereid/topDownController.js`, `tests/physics-reconciliation.test.mjs`
  - `INPUT-01/02`: `src/input/actions.js`, `tests/input-actions-remapping.test.mjs`
  - `INPUT-03`: `src/input/coordinates.js`, `src/input/touchinput.js`
  - Integration: `src/neptune.js`, `scripts/test.js`
- **Prerequisite IDs:** CORE-01/02
- **Shared API/Schema Decisions:**
  - `PHYS-01`: Reconciles `BoxCollider` with Nereid `Collider` through `boxColliderToCollider` and `collidersForEntity`, factoring in hierarchical parent world scaling (`scaleX * scaleY`), mixed colliders (solid + trigger/hurtbox simultaneously), and disabled body/collider flags.
  - `INPUT-01/02`: `InputActions` introduces push/pop context stack, typing focus guards that silence gameplay/menu inputs when text fields are active, multi-device support (keyboard, mouse, gamepad), conflict resolution policies (`replace`, `reject`, `allow`), and versioned JSON binding schema serialization/restoration.
  - `INPUT-03`: `InputCoordinates` converts between screen CSS pixels, letterboxed/high-DPI canvas pixels, and camera-zoomed world space coordinates. `TouchInput` handles `touchcancel` events to avoid stuck touches.
- **Implementation Checklist:**
  - [x] Implement BoxCollider role/layer/scale support in `src/components/boxCollider.js` and `src/nereid/topDownController.js`
  - [x] Implement context stack, remapping, and typing guards in `src/input/actions.js`
  - [x] Implement coordinate conversion in `src/input/coordinates.js` and touch cancellation in `src/input/touchinput.js`
  - [x] Re-export in `src/neptune.js`
  - [x] Add test suites to `scripts/test.js`
  - [x] Pass all focused regression tests (9/9 tests)
- **Checks and Evidence:**
  - Focused suite: `node --test tests/physics-reconciliation.test.mjs tests/input-actions-remapping.test.mjs` passed 9/9 tests in 0.20s.
- **Remaining Limitations:** Keybinding customization settings UI in Triton editor remains scheduled for GUI/EDIT phases.

### Batch: CORE-01, CORE-02, CORE-04
- **Task IDs:** CORE-01, CORE-02, CORE-04
- **Status:** Verified
- **Owner/Date:** Antigravity / Nov 24, 2026
- **Exact File Ownership:**
  - `CORE-01`: `src/core/destroyQueue.js`, `src/core/entity.js`, `tests/core-lifecycle-destruction.test.mjs`
  - `CORE-02`: `src/core/seededRandom.js`, `src/core/fixedStepper.js`, `tests/core-timing-random.test.mjs`
  - `CORE-04`: `src/scripts/projectBehaviour.js`, `tests/core-project-modules.test.mjs`
  - Integration: `src/neptune.js`, `scripts/test.js`
- **Prerequisite IDs:** none
- **Shared API/Schema Decisions:**
  - `CORE-01`: `DestroyQueue` uses draining loop with re-entrant safe execution, processing entities and components added during destruction callbacks and deduplicating additions via `Set`. `Entity` validates against additions of children or components after destruction, safe idempotent double destroy, and notifies `onDestroy()` callbacks cleanly.
  - `CORE-02`: `SeededRandom` provides deterministic Mulberry32 PRNG with float, integer, boolean, choice, shuffle, and state snapshot/restore methods. `FixedStepper` integrates `timeScale` (slow-motion, fast-forward), `pause()` / `resume()` for mid-attack freeze frames, and long frame delta dropping to prevent spiral of death.
  - `CORE-04`: `ProjectBehaviour` introduces load generation counter to cancel stale async module loads on reload, reload cleanup of prior instances via `destroy()` and `onDispose()`, path validation preventing directory traversal, and isolated error reporting.
- **Implementation Checklist:**
  - [x] Implement re-entrant safe `src/core/destroyQueue.js` and `src/core/entity.js` checks
  - [x] Implement `src/core/seededRandom.js` and `src/core/fixedStepper.js` time scale / pause
  - [x] Implement `src/scripts/projectBehaviour.js` reload and cancellation
  - [x] Re-export in `src/neptune.js`
  - [x] Add test suites to `scripts/test.js`
  - [x] Pass all focused regression tests (16/16 tests)
- **Checks and Evidence:**
  - Focused suite: `node --test tests/core-lifecycle-destruction.test.mjs tests/core-timing-random.test.mjs tests/core-project-modules.test.mjs` passed 16/16 tests in 0.33s.
- **Remaining Limitations:** Project TS module compilation pipeline in Triton editor UI remains scheduled for EDIT phases.

### Batch: PHYS-04, WORLD-01, AUDIO-01
- **Task IDs:** PHYS-04, WORLD-01, AUDIO-01
- **Status:** Verified
- **Owner/Date:** Codex / Nov 19, 2026
- **Exact File Ownership:**
  - `PHYS-04`: `src/nereid/spatialHashGrid.js`, `tests/physics-spatial-grid.test.mjs`
  - `WORLD-01`: `src/thalassa/worldMetadata.js`, `tests/world-metadata-schema.test.mjs`
  - `AUDIO-01`: `src/audio/audioBuses.js`, `tests/audio-buses-volume.test.mjs`
  - Integration: `src/nereid/index.js`, `src/thalassa/index.js`, `src/proteus/index.js`, `src/neptune.js`, `scripts/test.js`
- **Prerequisite IDs:** PHYS-01/02/03, WORLD-01, SIM-01
- **Shared API/Schema Decisions:**
  - `PHYS-04`: `SpatialHashGrid` partitions 2D space into uniform buckets (`cellSize`), handling negative coordinates seamlessly without index or modulo bugs (`Math.floor`). Optimizes movements within the same cell without bucket re-insertions, supports oversized colliders spanning multiple cells safely within `maxCellSpan` caps, provides circular radius and AABB queries, and generates deduplicated potential collision pairs.
  - `WORLD-01`: `WorldMetadataRegistry` defines multi-layer schemas (`visual`, `collision`, `elevation`, `zones`, `materials`) with strict diagnostics for unknown tiles, missing layers, and invalid elevations. Resolves override conflicts deterministically where higher zIndex and explicit collision layers take precedence over visual layers. Binds tiles to `SIM-01` materials (`wood`, `stone`, `water`, `grass`, `iron`, `dirt`) and provides 3D elevation interval zone queries.
  - `AUDIO-01`: `AudioBusSystem` provides a hierarchical bus tree (root `master` -> `music`, `sfx`, `ui`) with recursive composed gain calculation, volume clamping (`0.0 .. 1.0`), and ancestor mute propagation ("muted parent" immediately zeros descendant effective volumes). Persists user audio preferences independently from story/save progress, supporting preference adjustments before audio unlock or scene loading.
- **Implementation Checklist:**
  - [x] Implement `src/nereid/spatialHashGrid.js` and `tests/physics-spatial-grid.test.mjs`
  - [x] Implement `src/thalassa/worldMetadata.js` and `tests/world-metadata-schema.test.mjs`
  - [x] Implement `src/audio/audioBuses.js` and `tests/audio-buses-volume.test.mjs`
  - [x] Re-export modules in `src/nereid/index.js`, `src/thalassa/index.js`, `src/proteus/index.js`, and `src/neptune.js`
  - [x] Register test suites in `scripts/test.js`
  - [x] Pass focused regression tests (19/19 tests)
  - [x] Pass integrated 9-suite regression suite (83/83 tests)
  - [x] Pass `npm run test:docs-contract`
- **Checks and Evidence:**
  - Focused suite: `node --test tests/physics-spatial-grid.test.mjs tests/world-metadata-schema.test.mjs tests/audio-buses-volume.test.mjs` passed 19/19 tests in 0.44s.
  - 9-suite regression: `node --test tests/ai-utility-actions.test.mjs tests/ai-schedules-factions.test.mjs tests/rpg-inventory-loot.test.mjs tests/rpg-progression-status.test.mjs tests/physics-collision-masks.test.mjs tests/physics-swept-knockback.test.mjs tests/physics-spatial-grid.test.mjs tests/world-metadata-schema.test.mjs tests/audio-buses-volume.test.mjs` passed 83/83 tests in 1.32s.
  - Docs contract: `npm run test:docs-contract` passed cleanly without JSDoc syntax errors.
- **Remaining Limitations:** Visual spatial partitioning debugger and audio mixer UI in Triton remain scheduled for S15 authoring phases.

### Batch: RPG-02, PHYS-02, PHYS-03
- **Task IDs:** RPG-02, PHYS-02, PHYS-03
- **Status:** Verified
- **Owner/Date:** Codex / Nov 19, 2026
- **Exact File Ownership:**
  - `RPG-02`: `src/larissa/progressionSystem.js`, `tests/rpg-progression-status.test.mjs`
  - `PHYS-02`: `src/nereid/collisionLayers.js`, `tests/physics-collision-masks.test.mjs`
  - `PHYS-03`: `src/nereid/sweptCollision.js`, `tests/physics-swept-knockback.test.mjs`
  - Integration: `src/larissa/index.js`, `src/nereid/index.js`, `src/neptune.js`, `scripts/test.js`
- **Prerequisite IDs:** RPG-01, PHYS-01, COMBAT-01/02
- **Shared API/Schema Decisions:**
  - `RPG-02`: `LevelProgression` handles experience curves, multiple level gains in a single grant, and per-level stat scaling. `StatusEffectManager` implements versatile stacking rules (`replace`, `duration_stack`, `intensity_stack`, `independent`), periodic tick callbacks (DoT/HoT), paused state preservation preventing duration decay during pauses, and tag/category cleansing. `DeathRetryManager` snapshots checkpoints, handles death experience penalties, cleanses temporary buffs on death, and supports repeated retries without state corruption.
  - `PHYS-02`: `CollisionLayers` establishes standard 32-bit bitmasks with symmetric and asymmetric detection. `ContactSolver` calculates AABB penetration depths, separation normals, corner collision sliding, and resolves overlapping spawns out of geometry. `TriggerLifecycleSystem` manages enter, stay, and exit events across steps with asymmetric mask support and safe defensive iteration during in-callback collider removal.
  - `PHYS-03`: `SweptAABB` executes continuous Minkowski swept box raycasts, preventing fast projectile tunneling through thin walls and across long timesteps. `KnockbackMotor` simulates directional impulse with decay and stops cleanly at wall surfaces without geometry clipping. `ElevationFilter` enforces vertical height interval overlap checks, allowing high projectiles and jumping actors to avoid ground hazards. `HazardSystem` ticks periodic hazard zone damage to overlapping targets that share elevation intervals.
- **Implementation Checklist:**
  - [x] Implement `src/larissa/progressionSystem.js` and `tests/rpg-progression-status.test.mjs`
  - [x] Implement `src/nereid/collisionLayers.js` and `tests/physics-collision-masks.test.mjs`
  - [x] Implement `src/nereid/sweptCollision.js` and `tests/physics-swept-knockback.test.mjs`
  - [x] Re-export modules in `src/larissa/index.js`, `src/nereid/index.js`, and `src/neptune.js`
  - [x] Register test suites in `scripts/test.js`
  - [x] Pass focused regression tests (24/24 tests)
  - [x] Pass `npm run test:docs-contract`
- **Checks and Evidence:**
  - Focused suite: `node --test tests/rpg-progression-status.test.mjs tests/physics-collision-masks.test.mjs tests/physics-swept-knockback.test.mjs` passed 24/24 tests in 0.51s.
  - Docs contract: `npm run test:docs-contract` passed cleanly without JSDoc syntax errors.
- **Remaining Limitations:** Visual 3D elevation gizmos and particle presentation remain scheduled for S15 authoring phases.

### Batch: AI-02, AI-03, RPG-01
- **Task IDs:** AI-02, AI-03, RPG-01
- **Status:** Verified
- **Owner/Date:** Codex / Nov 19, 2026
- **Exact File Ownership:**
  - `AI-02`: `src/larissa/utilityAI.js`, `tests/ai-utility-actions.test.mjs`
  - `AI-03`: `src/larissa/npcSchedules.js`, `tests/ai-schedules-factions.test.mjs`
  - `RPG-01`: `src/larissa/itemSystem.js`, `tests/rpg-inventory-loot.test.mjs`
  - Integration: `src/larissa/index.js`, `src/neptune.js`, `scripts/test.js`
- **Prerequisite IDs:** AI-01, CORE-03, COMBAT-01/02
- **Shared API/Schema Decisions:**
  - `AI-02`: `UtilityAI` evaluates data-driven actions with composite response curves (`linear`, `quadratic`, `exponential`, `logistic`, `threshold`). Employs deterministic tie-breaking (by explicit action priority, then lexicographical ID), structured decision trace logging with ring buffer limits, and active action interruption cleanup callbacks (`onInterrupt`, `onExit`).
  - `AI-03`: `ScheduleSystem` drives 24-hour routine slots with seamless midnight wraparound (`22:00 -> 06:00`), fallback when authored waypoints are occupied, and danger reaction interruptions with priority resume and missed appointment reconciliation. `FactionRegistry` manages symmetric and asymmetric reputation standings (`ally`, `friendly`, `neutral`, `hostile`, `nemesis`) and serializes with `VersionedSaveEngine`.
  - `RPG-01`: `ItemRegistry` provides typed definitions for weapons, armor, accessories, consumables, and quest items with modifiers and usage hooks. `Inventory` provides slot-bounded item storage with maxStack bounds and overflow prevention. `EquipmentSystem` validates designated gear slots, applies stat modifiers to `Stats` or `Combatant`, and rejects incompatible equipment. `LootTable` executes weighted deterministic rolls with min/max quantity bounds.
- **Implementation Checklist:**
  - [x] Implement `src/larissa/utilityAI.js` and `tests/ai-utility-actions.test.mjs`
  - [x] Implement `src/larissa/npcSchedules.js` and `tests/ai-schedules-factions.test.mjs`
  - [x] Implement `src/larissa/itemSystem.js` and `tests/rpg-inventory-loot.test.mjs`
  - [x] Re-export modules in `src/larissa/index.js` and `src/neptune.js`
  - [x] Register test suites in `scripts/test.js`
  - [x] Pass focused regression tests (40/40 tests)
  - [x] Pass `npm run test:docs-contract`
- **Checks and Evidence:**
  - Focused suite: `node --test tests/ai-utility-actions.test.mjs tests/ai-schedules-factions.test.mjs tests/rpg-inventory-loot.test.mjs` passed 40/40 tests in 0.56s.
  - Docs contract: `npm run test:docs-contract` passed cleanly without JSDoc syntax errors.
- **Remaining Limitations:** Visual inspection UI in Triton for NPC schedules and utility curves remains scheduled for S15.

### Batch: AI-01, NAV-01, SAVE-01
- **Task IDs:** AI-01, NAV-01, SAVE-01
- **Status:** Verified
- **Owner/Date:** Codex / Nov 19, 2026
- **Exact File Ownership:**
  - `AI-01`: `src/larissa/perceptionMemory.js`, `tests/ai-perception-memory.test.mjs`
  - `NAV-01`: `src/thalassa/navigationGrid.js`, `tests/navigation-grid.test.mjs`
  - `SAVE-01`: `src/core/versionedSave.js`, `tests/versioned-save.test.mjs`
  - Integration: `src/neptune.js`, `src/larissa/index.js`, `src/thalassa/index.js`, `scripts/test.js`
- **Prerequisite IDs:** CORE-01/02/03, PHYS-01, SIM-01
- **Shared API/Schema Decisions:**
  - `AI-01`: `PerceptionSystem` computes vision range, FOV cones, line-of-sight raycasts against obstacles (blocking vision behind walls), and hearing radii. `BoundedMemory` manages observations with confidence decay and capacity limits. `NPCKnowledge` provides archetypes (`sentinel`, `patrol`, `civilian`, `boss`) and save/load snapshots.
  - `NAV-01`: `NavigationGrid` computes optimal A* paths respecting SIM-01 material traversal costs, elevation climb limits (`maxClimbHeight`), diagonal corner-cutting prevention past walls, and chunk links/portals. Gracefully handles unreachable and same start/goal edge cases.
  - `SAVE-01`: `VersionedSaveEngine` executes sequential schema migration chains (v1 -> v2 -> v3) with atomic rollback on failure, detects future schema versions with actionable errors, validates entity/component references (detecting duplicate IDs and dangling parent references), and diagnoses/recovers corrupt JSON saves.
- **Implementation Checklist:**
  - [x] Implement `src/larissa/perceptionMemory.js` and `tests/ai-perception-memory.test.mjs`
  - [x] Implement `src/thalassa/navigationGrid.js` and `tests/navigation-grid.test.mjs`
  - [x] Implement `src/core/versionedSave.js` and `tests/versioned-save.test.mjs`
  - [x] Re-export modules in `src/larissa/index.js`, `src/thalassa/index.js`, and `src/neptune.js`
  - [x] Integrate into `scripts/test.js` and run regression suite (48/48 tests passing)
  - [x] Pass full integrated baseline `npm test` (275/275 tests passing)
  - [x] Pass `npm run test:docs-contract`
  - [x] Pass `npm run lint:editor` and `npm run build:editor`
- **Checks and Evidence:**
  - Focused suite: `node --test tests/ai-perception-memory.test.mjs tests/navigation-grid.test.mjs tests/versioned-save.test.mjs` passed 48/48 tests in 0.43s.
  - 9-batch suite: all 9 new test suites passed (122/122 tests in 1.3s).
  - Integrated suite: `npm test` exited 0 with all 275 tests passing.
  - Docs contract: `npm run test:docs-contract` passed with 0 errors.
  - Editor build: `npm run build:editor` built cleanly in 4.90s.
  - Editor lint: `npm run lint:editor` passed with 0 warnings/errors.
- **Remaining Limitations:** Visual pathfinding overlay in Triton and AI inspection panel remain part of S15.

### Batch: STORY-01, SIM-02, ABILITY-02
- **Task IDs:** STORY-01, SIM-02, ABILITY-02
- **Status:** Verified
- **Owner/Date:** Codex / Nov 19, 2026
- **Exact File Ownership:**
  - `STORY-01`: `src/galatea/storyGraph.js`, `tests/story-graph.test.mjs`
  - `SIM-02`: `src/sim/cellSimulation.js`, `tests/cell-simulation.test.mjs`
  - `ABILITY-02`: `src/larissa/abilityExecutor.js`, `tests/ability-executor.test.mjs`
  - Integration: `src/neptune.js`, `src/galatea/index.js`, `src/sim/index.js`, `src/larissa/index.js`, `scripts/test.js`
- **Prerequisite IDs:** CORE-03, ABILITY-01, SIM-01
- **Shared API/Schema Decisions:**
  - `STORY-01`: `StoryGraph` and `QuestGraph` evaluate typed conditions against `WorldFacts` (from CORE-03), resolve dialogue choices and quest objectives, prevent duplicate one-time rewards with deduplication records, diagnose missing nodes/cycles via DFS, and serialize/restore complete progression state.
  - `SIM-02`: `CellGridSimulation` implements a bounded 2D cell grid using `MaterialRegistry` & `MaterialInteraction` (SIM-01). Simulates local fire spread to adjacent flammable cells (`wood`, `grass`), water flow extinguishing fire with precedence over ignition, update budget limits (`maxCellUpdatesPerTick`), safe boundary handling, and emits typed events (`sim:ignited`, `sim:extinguished`, `sim:charred`) via `TypedEventBus`.
  - `ABILITY-02`: `AbilityExecutor` executes validated ability definitions (`ABILITY-01`) against `Combatant` / `Stats` targets, enforcing casting delay, cooldowns, execution budgets (`maxOperationsPerTick`), projectile/area effect dispatch, presentation cues, and cancellation if caster dies mid-cast.
- **Implementation Checklist:**
  - [x] Implement `src/galatea/storyGraph.js` and `tests/story-graph.test.mjs`
  - [x] Implement `src/sim/cellSimulation.js` and `tests/cell-simulation.test.mjs`
  - [x] Implement `src/larissa/abilityExecutor.js` and `tests/ability-executor.test.mjs`
  - [x] Re-export modules in `src/galatea/index.js`, `src/sim/index.js`, `src/larissa/index.js`, and `src/neptune.js`
  - [x] Integrate into `scripts/test.js` and run regression suite (36/36 tests passing)
  - [x] Pass `npm run test:docs-contract`
- **Checks and Evidence:**
  - Focused suite: `node --test tests/story-graph.test.mjs tests/cell-simulation.test.mjs tests/ability-executor.test.mjs` passed 36/36 tests in 2.0s.
  - Docs contract: `npm run test:docs-contract` passed cleanly without JSDoc syntax errors.
- **Remaining Limitations:** Visual graph authoring in Triton remains part of S15.
- **Task IDs:** CORE-03, ABILITY-01, SIM-01
- **Status:** Verified
- **Owner/Date:** Codex / Nov 19, 2026
- **Exact File Ownership:**
  - `CORE-03`: `src/core/worldFacts.js`, `tests/core-facts-rules.test.mjs`
  - `ABILITY-01`: `src/larissa/abilityValidator.js`, `tests/ability-validation.test.mjs`
  - `SIM-01`: `src/sim/materialRegistry.js`, `src/sim/index.js`, `tests/material-simulation.test.mjs`
  - Integration: `src/neptune.js`, `src/core/application.js`, `src/larissa/index.js`, `scripts/test.js`
- **Prerequisite IDs:** CORE-01/02
- **Shared API/Schema Decisions:**
  - `CORE-03`: `WorldFacts` stores key-value facts with provenance (`{ source, timestamp }`), snapshot/restore, and pattern/global `onChange` listeners. `TypedEventBus` dispatches prioritized listeners with self-removing listener safety, bounded recursion (`maxRecursionDepth: 32`), and duplicate guards. `RuleEngine` connects facts and events to evaluate ordered rules with `stopPropagation` and decision trace logging.
  - `ABILITY-01`: Fixed node vocabulary (`target`, `filter`, `sequence`, `condition`, `projectile`, `area_effect`, `damage`, `heal`, `status`, `knockback`, `timed_action`, `presentation`). `AbilityValidator.validate(def)` reports structured diagnostics (`code`, `path`, `nodeId`) and uses 3-color DFS cycle detection. `assertValid()` throws `AbilityValidationError`.
  - `SIM-01`: `MaterialRegistry` stores queryable properties (`flammability`, `conductivity`, `viscosity`, `traversalCost`, `isSolid`, `burnDuration`) for built-in materials (`wood`, `stone`, `water`, `grass`, `iron`, `cloth`, `dirt`) with fallback on missing materials. `MaterialInteraction` computes deterministic state transitions (`dry`, `wet`, `burning`, `charred`, `extinguished`) with extinguishing taking precedence in conflicting interactions.
- **Implementation Checklist:**
  - [x] Implement `src/core/worldFacts.js` and test suite `tests/core-facts-rules.test.mjs`
  - [x] Implement `src/larissa/abilityValidator.js` and test suite `tests/ability-validation.test.mjs`
  - [x] Implement `src/sim/materialRegistry.js` and test suite `tests/material-simulation.test.mjs`
  - [x] Wire exports into `src/neptune.js`, `src/core/application.js`, `src/larissa/index.js`, and `src/sim/index.js`
  - [x] Add tests to `scripts/test.js`
  - [x] Pass focused regression tests (38/38 tests)
  - [x] Pass integrated `npm test` runner with zero regressions
  - [x] Pass `npm run test:docs-contract`
  - [x] Pass `npm run lint:editor` and `npm run build:editor`
- **Checks and Evidence:**
  - Focused suite: `node --test tests/core-facts-rules.test.mjs tests/ability-validation.test.mjs tests/material-simulation.test.mjs` passed 38/38 tests in 0.78s.
  - Integrated suite: `npm test` exited 0 with all batches passing.
  - Docs contract: `npm run test:docs-contract` exited 0.
  - Editor build: `npm run build:editor` (`tsc -b && vite build`) built in 6.55s.
  - Editor lint: `npm run lint:editor` exited 0.
- **Remaining Limitations:** Visual editor nodes in Triton authoring workspace for abilities (EDIT-05) and tilemap material painting UI (EDIT-03) remain scheduled for S15 authoring phases. Runtime schemas and validators are complete.

### CORE-04 follow-up: author TypeScript and play the compiled module
- **Status:** Claimed (bounded increment implemented and verified; full CORE-04 remains open)
- **Owner/Date:** Naina / December 2, 2026
- **Exact File Ownership:** `package.json`, `scripts/build-project-module.mjs`, `scripts/test.js`, `src/scripts/projectBehaviour.js`, `tests/core-project-modules.test.mjs`, `tests/build-project-module.test.mjs`, `triton/tests/editor-extensions-browser.test.js`, `docs/tutorials/editor-api.md`, this claim record.
- **Prerequisites:** Existing project-relative JavaScript module contract, frozen engine API, and Triton Game View's resource bridge.
- **Shared API/Schema Decisions:** Compile on demand outside the runtime; scenes still reference generated project-relative JavaScript. No schema, public import, or native interface changes.
- **Implementation Checklist:** Add a project-local TypeScript bundling command, preserve last good output on compile failure, and verify compiled lifecycle through Play/Stop. Check cleanup hooks when an existing module throws during disposal.
- **Checks and Evidence:** Six focused Node tests, Triton browser Play/Stop with compiled TypeScript and local imports, full npm test (406 legacy, 70 test batch, 412 test batch plus rejected-save harness, including ordinary-input Emberfall ending/reload), documentation generation and six docs-contract checks, Triton frontend build and lint. Browser used stubbed filesystem commands; not native Windows or standalone export evidence.
- **Remaining Limitations:** Editor-triggered builds/imports, export integration, and native Windows verification.

### CORE-04 maintenance: reject bundles that omit the behaviour entry point
- **Status:** Claimed (bounded validation fix verified; full CORE-04 remains open)
- **Owner/Date:** Naina / December 2, 2026
- **Exact File Ownership:** `scripts/build-project-module.mjs`, `tests/build-project-module.test.mjs`, `docs/tutorials/editor-api.md`, this claim record.
- **Prerequisites:** CORE-04 TypeScript build and the existing runtime `create(context)` contract.
- **Shared API/Schema Decisions:** No scene schema or runtime interface changes. A build with no named `create` export fails before replacing any previous output.
- **Implementation Checklist:** Reproduce a compiling module that lacks `create`; reject it using the build metadata, preserve last good output, and rerun editor playback.
- **Checks and Evidence:** Regression failed before the fix because the invalid bundle replaced the previous file. Seven focused checks, integrated npm test (including browser Triton Play/Stop and ordinary-input Emberfall expedition), documentation generation and six docs-contract checks passed.
- **Remaining Limitations:** Runtime still checks whether `create` is callable; automatic editor builds, standalone export and native Windows remain separate.

### SHIP-01 follow-up: standalone Emberfall browser output
- **Status:** Claimed (bounded sample export verified; generic project export remains open)
- **Owner/Date:** Naina / December 3, 2026
- **Exact File Ownership:** `package.json`, `scripts/export-emberfall.mjs`, `scripts/test.js`, `examples/emberfall/adventure.js`, `examples/emberfall/README.md`, `tests/emberfall-export-browser.test.js`, `tests/emberfall-adventure-browser.test.js`, this claim record.
- **Prerequisites:** Existing Emberfall browser entry points, runtime asset and ProjectBehaviour paths, and esbuild from the root toolchain.
- **Shared API/Schema Decisions:** Keep both public HTML routes and their project-relative assets. Serve the output as plain static files without Triton or a checkout. No project schema or editor contract changes.
- **Implementation Checklist:** Bundle both browser entry points, copy the required runtime files without replacing existing output directories, test on a nested static origin and surface a missing-project/scene HTTP error to the player.
- **Checks and Evidence:** Browser test serves the output only, under a nested URL containing a space. Adventure practice supports ordinary input, save and Continue; the default expedition and Classic Ruins start, and project scripts and art load from the output. A missing scene now reports its path and status, and retry works; a second export does not replace an existing folder. Full npm test (406 legacy, 70 and 415 Node checks plus the rejected-save harness), docs generation and six docs-contract checks passed.
- **Remaining Limitations:** General project and compiled TypeScript export, export UI, native Windows packaging and clean-machine verification.

### INPUT-02 maintenance: preserve controls when a saved remap is invalid
- **Status:** Claimed (bounded fix verified; broader INPUT-02 remains open)
- **Owner/Date:** Naina / December 3, 2026
- **Exact File Ownership:** `src/input/actions.js`, `tests/input-actions-remapping.test.mjs`, this claim record.
- **Prerequisites:** Existing InputActions context and version 1 persistence contracts.
- **Shared API/Schema Decisions:** Keep schema and successful merge/replacement semantics. Validate the entire saved binding set before changing active mappings.
- **Implementation Checklist:** Reproduce a later invalid binding destroying configured controls; check both merge modes, reject malformed context containers, and verify valid restore still works.
- **Checks and Evidence:** Two failing-first regressions and all seven input-action checks passed. Chromium keyboard smoke verified the original movement key still works after a failed restore in both merge and replacement modes. Integrated npm test, docs generation and six docs-contract checks passed. No open repository issues were returned; no issue changes made.
- **Remaining Limitations:** Controller disconnect/capture and their live-device proof are outside this change.

### SHIP-01 follow-up: export a stand-alone authored project
- **Status:** Claimed (CLI increment verified; full release gate remains open)
- **Owner/Date:** Naina / December 4, 2026
- **Exact File Ownership:** `package.json`, `scripts/export-project.mjs`, `scripts/project-browser-entry.js`, `scripts/test.js`, `src/core/application.js`, `tests/project-export-browser.test.js`, `README.md`, this claim record.
- **Prerequisites:** CORE-04 produces self-contained project-relative JS; S17 defines clean static-host proof.
- **Shared API/Schema Decisions:** Keep the saved manifest and relative scene/asset paths. Default browser launch uses the existing application, scene and module APIs and does not change the Emberfall entry.
- **Implementation Checklist:** Provide a CLI for saved project manifests, package supported files only, exercise an independently hosted project with compiled TS. Reproduce and fix the wrong startup error for an HTTP scene failure.
- **Checks and Evidence:** Failing-first Chromium check showed a JSON error for an HTTP 404; the previous active scene is now preserved and the failure names the file and status. Fresh browser export fixture under a nested URL with spaces verified real keyboard movement from a compiled TypeScript module with a relative import, a local sprite, missing-scene retry on the same page, exact-case main scene, and no overwrite. The generic CLI also started the actual Emberfall Ruins project from an isolated host. Integrated npm test (406 legacy, 70 and 419 Node checks plus the rejected-save harness), full Emberfall expedition with ordinary controls/reload, docs generation and six docs-contract checks passed.
- **Remaining Limitations:** Editor-triggered export, non-standard file layouts and Windows package/clean-machine verification.
- **Next:** Plan and verify a Triton-triggered export that does not depend on system Node in the packaged editor; keep native evidence separate from browser proof.

### AUDIO-01 maintenance: retain registered mixer buses
- **Status:** Claimed (bounded fix verified; full S13 remains open).
- **Owner/Date:** Naina / December 4, 2026 IST.
- **Exact File Ownership:** `src/audio/audioBuses.js`, `tests/audio-buses-volume.test.mjs`, this claim record.
- **Prerequisites:** Existing AUDIO-01 hierarchy and separate audio preferences (S13).
- **Shared API/Schema Decisions:** A repeated registration returns the existing bus, as documented; use the same trimmed name for registration, lookup and parents. Preferences retain their shape and still accept keys previously saved with whitespace.
- **Implementation Checklist:** Reproduce registration disconnecting descendants from master mute; preserve identity, gain and saved preference keys; exercise actual browser module loading and settings reload.
- **Checks and Evidence:** Two failing-first regressions and all eight focused tests passed. Chromium loaded the actual mixer module, checked composed gain and master mute, reloaded persisted preferences, then recovered the original gain on unmute. Integrated npm test passed (406 legacy, 70 and 421 Node checks plus the rejected-save harness), including the full ordinary-input Emberfall expedition with reload. Triton browser checks used temporary npm dependencies, not a frozen Yarn install. Docs generation and six contract checks passed.
- **Remaining Limitations:** Mixer state was verified, not audible playback, native Windows, or full S13 acceptance.
- **Next nightly:** Standalone export from Triton remains separate; this pass does not touch export, editor or packaging files.

### SHIP-01 follow-up: build Triton's reusable standalone launcher kit
- **Status:** Claimed (production launcher kit verified; native export remains open).
- **Owner/Date:** Naina / December 5, 2026 IST.
- **Exact File Ownership:** `scripts/project-export-launcher.mjs`, `scripts/project-export-launcher.d.mts`, `scripts/export-project.mjs`, `scripts/project-browser-entry.js`, `triton/vite.config.ts`, `triton/tests/game-runtime-bundle.test.js`, `tests/project-export-browser.test.js`, `README.md`, this claim record.
- **Prerequisites:** SHIP-01 generic CLI and Vite production Game View build.
- **Shared API/Schema Decisions:** Emit a standalone launcher kit from the production editor build, reusing the CLI launcher, preserving project/resource paths and carrying the checked-in LICENSE unchanged. No Tauri command, schema or editor UI change in this increment.
- **Checklist:** Verify byte parity with the CLI and boot the built kit from an isolated static host. Reproduce ambiguous invalid-manifest errors; name the file and verify same-page retry.
- **Checks and Evidence:** The malformed-manifest message failed first in Chromium. The new error names project.npt, and the same page recovers after restoring the manifest and scene. The production Triton build emitted index.html, game.js and the unchanged LICENSE byte-for-byte equal to the CLI output; Chromium started a fixture from those files on an isolated host under a URL with spaces. The separate TypeScript fixture also exercised a local module, sprite and keyboard movement. Targeted checks and the Triton build passed again with frozen Yarn dependencies. Full npm test passed (406 legacy, 70 and 421 Node checks plus the rejected-save harness) with temporary npm frontend dependencies, including the ordinary-input Emberfall expedition and reload. Editor lint, docs generation and six docs-contract checks passed.
- **Remaining Limitations:** Native copy command, visible export control, Inspector-to-export proof and clean Windows install remain separate. Use the generated kit for the scoped native copy path next.

### AUDIO-02 maintenance: stop superseded effect voices
- **Status:** Verified for effect replacement; full AUDIO-02 remains open.
- **Owner/Date:** Naina / December 5, 2026 IST.
- **Exact File Ownership:** `src/proteus/audioMixer.js`, `tests/audio-mixer-replacement.test.mjs`, `scripts/test.js`, this claim record.
- **Prerequisites:** Existing Proteus SoundPool and AUDIO-01 gain routes.
- **Shared API/Schema Decisions:** Keep addSound replacement semantics and per-effect voice limits. Construct and validate the replacement before stopping the old pool; preserve the current effect if validation fails. No schema or editor changes.
- **Checklist:** Reproduce the old voices continuing after re-registration, exercise failed registration and verify that replacement playback remains bounded.
- **Checks and Evidence:** The replacement regression failed before the fix. Ten focused audio tests passed, including invalid registration preserving active playback. Chromium 158 played two real WAV voices, kept both playing after invalid registration, and verified that a valid replacement paused and reset both old voices and played with the new one-voice limit. Integrated npm test passed (406 legacy, 70 and 423 Node checks plus the rejected-save harness), including the full Emberfall expedition and reload. Docs generation and six contract checks passed. No open GitHub issues were returned.
- **Remaining Limitations:** Scene-wide ownership and disposal, missing-resource diagnostics, and music transitions are separate.
- **Next nightly:** Resume SHIP-01 native Triton export from the shared launcher kit. This audio change does not touch packaging or export.

### SHIP-01 follow-up: preflight the saved Main Scene before browser export
- **Status:** Verified for CLI Main Scene preflight; full SHIP-01 remains open.
- **Owner/Date:** Naina / December 6, 2026 IST.
- **Exact File Ownership:** `scripts/export-project.mjs`, `tests/project-export-browser.test.js`, `README.md`, this claim record.
- **Prerequisites:** SHIP-01 generic browser export and CORE-04 compiled project modules.
- **Shared API/Schema Decisions:** Preserve all copied bits and layout. Reuse runtime scene and module path validation; check configured ProjectBehaviour modules in the Main Scene against the exact-case export file set without importing scripts or constructing runtime objects.
- **Checklist:** Reproduce the current false success with a missing compiled module; improve invalid manifest diagnostics; prove preflight leaves no destination and the corrected project still runs from an isolated static host.
- **Checks and Evidence:** Before the fix, the CLI wrote an export even though the main scene named an uncompiled module. The CLI now rejects that, a wrong-case module on a nested layer entity, an incompatible scene version, and malformed manifest JSON without creating the destination. The corrected fixture played from a static subdirectory in Chromium with a sprite, compiled local module and keyboard movement; the standalone Emberfall Ruins project also started. Full npm test passed (406 legacy, 70 and 423 Node checks plus the rejected-save harness), including the ordinary-input expedition with reload. Docs generation and six contract checks passed.
- **Remaining Limitations:** Native Triton export, transitive references and other scenes remain separate.
- **Next:** Carry compatible preflight into the native copy path once a Rust/Tauri-capable environment is available. Prove an Inspector edit through save, reopen, editor export and isolated browser play. A clean Windows install is still a separate gate.

### WORLD-02: Coalesce overlapping same-scene chunk loads
- **Status:** Verified for in-flight deduplication and cancellation; full WORLD-02 integration remains open.
- **Owner/Date:** Naina / December 6, 2026 IST.
- **Exact File Ownership:** `src/thalassa/chunkManager.js`, `tests/world-chunks-portals.test.mjs`, this claim record.
- **Prerequisites and contract:** WORLD-02, CORE-01. Same chunk and scene share an in-flight load; a newer request for a different scene replaces pending work at that coordinate. Completion only clears the pending record it owns. Loader, persistence, and public signatures are unchanged.
- **Checks and Evidence:** Two regressions failed before the fix: overlapping position updates spawned duplicate entities, and a canceled request finishing late caused a redundant reload after re-entry. Seven focused world tests passed after the fix, including same-coordinate scene replacement, unload cleanup, portal validation and persistent changes.
- **Remaining Limitations:** Already-loaded cross-scene ownership, real prefetch, and live cross-chunk play/save/reload acceptance remain separate.
- **Overnight handoff:** If native export cannot be verified, prioritize EDIT-03 authoring over smaller export fixes. One bounded creator-facing slice is reusable tavern placement from a template with a local override that survives save/reopen. Check the current editor and data contracts before claiming it; browser command stubs do not prove native persistence.

### EDIT-03: Built-in tavern starter template
- **Status:** Verified for the built-in independent-copy starter in Triton’s browser editor; full EDIT-03 remains open.
- **Owner/Date:** Naina / December 7, 2026 IST.
- **Exact files:** `triton/src/lib/tavernTemplate.ts`, `triton/src/lib/editorGameRunner.ts`, `triton/src/context/GameContext.tsx`, `triton/src/components/panels/HierarchyPanel.tsx`, `triton/src/components/panels/hierarchy/HierarchyToolbar.tsx`, `triton/tests/editor-runtime-crud.test.js`, `triton/tests/inspector-browser-smoke.test.js`, `docs/tutorials/editor-api.md`, this record.
- **Prerequisites and contract:** EDIT-01/02 scene branch transaction, existing components; stamp independent scene entities without a runtime dependency on templates.
- **Acceptance:** Creator places Tavern using the hierarchy menu, undoes/redoes, edits one instance independently, saves/reopens and sees the edited scene in Game View. Reproduce and fix duplicate default spawn identity.
- **Evidence:** With two placements, the browser editor removed and restored the whole branch with Undo/Redo, renamed one copy, saved through the stubbed native command, reopened, and loaded the saved arrival component in Game View. The canonical test reproduces and fixes copies of default spawn markers inheriting the original arrival ID. New branch selection now reads the already-updated authored cache, so its Inspector can open without a second click.
- **Remaining:** Native Windows save/reopen, linked asset reimport/override propagation, runtime door connections and NPC schedule integration are not covered by this increment. Verify nested arrival placement before treating the tavern as a functional destination.
- **Next substantive slice:** Connect the tavern arrival/exit to a second scene and verify ordinary traversal with the relocated tavern, without custom gameplay code for this wiring.

### WORLD-02: Cancel an explicitly unloaded chunk while it is loading
- **Claim (2026-12-07 afternoon):** Verify that explicit unload cancels only the requested coordinate, without disturbing a subsequent request or attaching the old spawn.
- **Exact File Ownership:** `src/thalassa/chunkManager.js`, `tests/world-chunks-portals.test.mjs`, this claim record.
- **Regression:** Before the fix, explicit unload returned false while a request was in flight. The request could still attach its entities after the caller tried to unload it.
- **Focused proof:** Explicit unload now aborts that request. A late result cannot attach its spawn or disturb a replacement request; another coordinate still finishes normally. Eight chunk/portal tests passed.
- **Night handoff:** The new tavern's nested marker still needs a translated-parent regression and round-trip door traversal after save/reopen. No tavern or scene transition code changed in this pass.

### EDIT-03 / WORLD-03: Walk-through links for the tavern starter
- **Scope:** S03/S15, December 8, 2026 IST. New tavern exits include an editable Enter trigger. An existing Nereid TopDownController using automatic scene colliders activates a linked door on entry without a per-door script; Interact remains explicit and existing authored scenes are not migrated.
- **Files:** `src/components/sceneTransition.js`, `src/components/transform.js`, `src/nereid/topDownController.js`, `triton/src/lib/tavernTemplate.ts`, `tests/scene-transition.test.js`, `triton/tests/inspector-browser-smoke.test.js`, `tests/emberfall-expedition-browser.test.js`, `docs/tutorials/editor-api.md` and this record.
- **Regressions and evidence:** The nested-marker test failed when a child offset was treated as a scene coordinate, then passed with parent position, rotation and scale applied. Walking through a nested trigger and returning preserves the actor and original scene instance; Triton resolves destination paths from the project root. The Chromium editor smoke reopens the relocated tavern after saving its Inspector links through native-command stubs, then uses ordinary arrow keys to go to the annex and return to the correct scene position and facing.
- **Remaining:** Native Windows, exported multi-map authoring, destination-marker picker/validation, editable linked overrides and schedules remain open. Next, make valid destination IDs discoverable in the Inspector and diagnose missing links before Play.

### EDIT-03 / WORLD-03: Pick and validate a door's destination marker
- **Status:** Claimed December 11, 2026 IST by Nish. Full S03/S15 remain open.
- **Files:** `triton/src/components/panels/inspector/components/{GenericComponentSection,DestinationMarkerField}.tsx`, `triton/src/lib/sceneTransitionAuthoring.{mjs,d.mts}`, `triton/tests/{scene-transition-authoring,inspector-browser-smoke,persistence-bridge}.test.js`, `scripts/test.js`, `docs/tutorials/editor-api.md`, and this record.
- **Contract:** Discover saved destination scene markers, including object layers and nested active entities. Flag self-targets, which the runtime rejects. Keep the existing serialized ID, allow blank, and diagnose unavailable or ambiguous links without silently rewriting them.
- **Acceptance:** Pick the annex entry in the Inspector and walk the saved round trip after reload. Verify broken destination IDs can be inspected and repaired, and a slow read cannot surface markers from the previous scene.
- **Focused evidence:** The same Chromium authoring check failed against the previous Inspector at the missing selector, then passed on this increment. It picked the annex marker, showed broken links and an unreadable scene, kept the saved ID across scene changes, ignored a late read, and used normal arrow keys for a round trip after save/reopen through stubbed native commands. The authored marker reader also covers inactive trees, duplicate IDs, unsupported layers, and entries without a Transform.
- **Remaining:** Native Windows persistence and a standalone multi-map export remain unverified. Next, exercise an authored multi-map project from browser export and preflight reachable destination links.

### SHIP-01 / WORLD-03: Preflight reachable door links for browser export
- **Claim:** December 12, 2026 IST, Nish. S03/S17. CLI and shared authored-scene inspection, not native packaging.
- **Files:** `scripts/export-project.mjs`, `src/core/sceneObjectData.js`, `triton/src/lib/sceneTransitionAuthoring.mjs`, `tests/project-export-browser.test.js`, `README.md` and this record.
- **Contract:** Follow saved door links from Main Scene, one read per reachable scene, preserving legal return cycles. Report missing scenes, invalid or ambiguous entries, and blocked project modules before creating the output directory.
- **Acceptance:** Export a scene and its nested annex under a URL subdirectory, then walk both directions using regular input on a host containing no editor or repository files. Separately reject invalid reachable links and missing destination behaviour scripts.
- **Focused proof:** The previous CLI accepted a missing annex and a reachable missing behaviour script. The new browser test rejects those and invalid entry/identity cases, then exports a cyclic pair with a nested arrival marker, moves both ways by arrow key from a static subdirectory, and confirms that no request leaves the exported game. A separate test exercises the 256-scene ceiling. Draft scenes outside the reachable graph are still copied but not checked.
- **Remaining:** Native Windows export UI, references created at runtime by scripts, and independent second-village authoring remain open. Next, bring this shared preflight into the editor's export flow without changing browser runtime semantics.

### SHIP-01 / QA-01: Check browser export from Triton
- **Claim:** December 13, 2026 IST, Nish. From the editor, preflight saved Main Scene and its reachable door links before CLI export. No native packaging or new copy operation.
- **Ownership:** Shared export preflight and CLI adapter, Triton toolbar/dialog, existing export and browser editor regressions, and creator docs.
- **Acceptance:** A saved broken downstream link identifies its source in the editor; after a saved correction, the two-way graph passes without changing any project files. CLI and editor use the same validation rules.
- **Focused proof:** The CLI previously wrote an export for a linked scene containing a malformed component the runtime could not construct. It now names that file and object before writing. Chromium used real Triton controls with stubbed native commands: the saved tavern was playable in both directions, a wrong-case saved return link blocked the toolbar check, and the corrected graph passed after two scene reads and no writes. A separate CLI fixture played the exported pair on an isolated static host.
- **Remaining:** The editor check does not create a build or certify native filesystem/export behavior. The CLI still owns export output and copy-time filesystem checks; native packaging and the independent creator gate remain open.

### SHIP-01 / QA-01: Preflight saved tilemap files in reachable scenes
- **Claim:** December 14, 2026 IST, Nish. Shared CLI and Triton checks against the export inventory; no runtime or native changes.
- **Contract:** Check explicit project-local tilemap layers under `maps/` in each reachable saved scene. Resolve the same string/object target the runtime uses and preserve exact filename case in the inventory. Name the saved scene, layer and reference when no copied file matches. Do not check unrelated draft scenes or claim to validate map contents, nested tilesets, remote references or script-created assets.
- **Acceptance:** An incorrectly cased map referenced by an annex fails before CLI output or editor writes. After the path is fixed, the standalone export loads tile data and supports ordinary-input travel both ways on a static subdirectory host.

### Active increment: SHIP-01 / QA-01 saved tileset preflight

Scope: Check exact-case project-local `assets/` tileset image references in saved
`maps/` tilemaps belonging to reachable scenes. Like the browser loader, resolve
these references relative to the exported game, not relative to the map file.
Read each map at most once per check, limit the number of maps and the size of
each JSON payload, and name the scene, layer, map and image when a reference
fails. No asset decoding, external URL checks, or inspection of runtime-created
maps. Keep the editor check read-only using its existing selected-project reader.

Files: shared export preflight and its CLI/editor adapters, runtime tilemap
loading, and the existing standalone-export and Triton inspector regressions.
Verify both failure before output and corrected loading at an isolated static URL.

### SHIP-01 / QA-01: Preflight local sprite images

- **Increment:** CLI and Triton check saved Sprite references under `assets/`
  against the exact-case export inventory in Main and reachable scenes.
  A wrong-case path on a nested entity names the scene and entity before output.
- **Related fix:** Construct sprites with the normalized resource target so an
  object-form texture reference loads the image rather than requesting
  `[object Object]`. Keep the serialized path and legacy aliases unchanged.
- **Acceptance:** Repair the authored path, then load the image after traversing
  to the annex in an isolated static export. The Triton toolbar checks the same
  saved scene without writing it. External images, runtime-created references,
  native Windows and the independent creator gate remain outside this check.

### SHIP-01 / QA-01: Report multiple saved asset issues together

- CLI and Triton collect missing local tilemap and image references in reachable scenes.
  The report names each scene and layer or entity, shows up to 20 diagnostic
  lines, and counts any omitted issues. Broken scene links or malformed saved
  data still stop traversal before export.
- A saved Sprite cannot pass preflight by pointing to an existing non-image
  asset. Repair the authored references and verify export from a case-sensitive
  static subdirectory and a read-only Triton toolbar check. This does not decode
  image contents, validate external assets, or close native Windows gates.

### GUI-01 / GUI-02: Authored progress bars and capture focus

- **Claimed:** Dec 18, 2026 IST, Nish. Ownership: authoredUi.js and its declaration, Application's existing authored UI mount, HTML UI guide, authored UI/editor serialization/export browser tests.
- Use a version-1 named progress element with finite bounds and the shared Scene View/Game renderer. Keep live values separate from saved scene data. Gameplay capture toggles must not remove an enabled game button from the keyboard tab order.
- **Evidence target:** Scene data survives save/reopen, preview shares layout, and a normal keypress changes the named native bar in a standalone export without rewriting the scene. After capture toggles, Tab and Enter still activate game buttons.
- **Limits:** JSON authoring only in this increment, no editor widget controls, gamepad work, native Windows evidence, or full GUI-01/02 acceptance.

### GUI-01: Named authored lists and bounded label wrapping

- **Claimed:** Dec 19, 2026 IST, Nish. Own authored UI renderer/type declaration, the UI guide, shared preview and static export smoke, and scene serialization regression. Build on version 1 progress/capture without changing shared input or Triton editing.
- Add a named, static text list, including empty lists, shared by preview and runtime. Check whether unbroken labels can overflow their authored bounds and correct the renderer if reproduced.
- Verify save/serialize, narrow preview layout, and the standalone CLI export. No dynamic list API, list interaction, visual authoring controls, controller, or native Windows.

### GUI-01 / GUI-02: Opt-in HUD width fitting and current capture state

- **Claimed:** Dec 20, 2026 IST, Nish. Own the authored UI renderer/type declaration, the HTML UI guide, and authored UI and standalone export browser regressions. Keep version 1 and fixed-width behavior for older scenes. No editor state changes.
- Allow a widget to opt into shrinking to available horizontal space without moving its anchor. Verify left, right and offset-center layout on resize and in actual export. Check and fix whether the public capture handle reports its current state after toggling.
- **Focused evidence:** At 320 px, the previously clipped left-anchored list now fits in 308 px. Right and offset-center widgets keep their anchors; resizing restores the saved maximum, while legacy widths are untouched. The export Play path preserves the authored width and flag on serialization. Capture reports the current setting after changes rather than the initial value.
- **Limits:** JSON authoring and horizontal size only. No editor widget controls, responsive height, controller, native Windows or independent creator acceptance.

### EDIT-01: Undo and redo attaching a saved tilemap layer

- **Status:** Claimed December 21, 2026 IST by Nish. Requires the existing map-attachment and scene edit-history contracts; no serialized schema change.
- **Ownership:** `triton/src/context/GameContext.tsx`, `triton/src/lib/editorGameRunner.ts`, `triton/src/components/panels/TilemapPanel.tsx`, `triton/tests/inspector-browser-smoke.test.js`, and this claim.
- **Checklist:** Attach one saved map through shared scene history, undo only the new layer, redo with its original identity, and prevent attachment during Play. Verify via normal editor controls and save/reopen with browser native-command stubs. External map bytes and map paint history stay separate.
- **Evidence:** Unchanged Chromium editor attached the map without enabling Undo and separately exposed attachment during Play. The updated editor saved the layer, undid it after saving, redid and saved the same ID and source, then undid and saved without the layer. Attachment was disabled during Play and enabled after Stop. Browser file commands were stubbed; native Windows, map-paint history, and the independent creator gate remain open.

### December 21 closure snapshot

- **Claimed:** Nish, December 21, 2026 IST. Integrate the verified editor/export/runtime work with the published beginner tutorials and standalone Emberfall, without restarting the roadmap. Reuse both branches' test behavior; preserve versioned data and the existing public URLs.
- **Closure-specific files:** `README.md`, this plan, `docs/tutorials/editor-api.md`, `static/tutorials/07-Beyond.md`, and `tests/emberfall-expedition-browser.test.js`.
- **Gates:** Integrated suite, editor build and lint, generated docs contracts, and an ordinary-input ending and reload from the isolated deployment output. Keep current Windows packaging, measured performance, and independent second-village acceptance open.
