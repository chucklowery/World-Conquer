# World-Conquer Roadmap: a browser RTS on the VanillaTD engine

**Status:** Authoritative as of 2026-11-24 (revision 2). Supersedes
`docs/browser/ROADMAP.md` (P0–P4) and `docs/rts-milestones/` (R00–R20),
which are kept as historical records. Decision records:
[ADR-0003](browser/DECISIONS.md#adr-0003-the-vanillatd-engine-is-the-rts-content-is-an-original-data-pack)
(engine is the RTS) and
[ADR-0004](browser/DECISIONS.md#adr-0004-player-facing-gates-and-milestone-reorder-after-m3)
(player-facing gates and the post-M3 reorder).

Revision 2 keeps M0–M3 and their evidence as they were, and replaces the
milestones after M3. Old numbers used in session logs map as shown in
"Renumbering" at the end.

## Goal

A complete, legally distributable real-time strategy game that runs in a
desktop browser: harvest, build, power, produce, fight an AI opponent, save,
and play another person, all on **original art, rules, maps and missions**.

"Done" means a stranger with only a link chooses to play a second match.
Every milestone after M3 is judged against that, not only against what CI can
observe.

## Core principle

> **The VanillaTD engine is the simulation. The browser port is a platform
> layer. The product is an original data pack.**

`tiberiandawn/` already implements a complete RTS: harvesting and credits
(`HouseClass`, tiberium overlays), construction and power (`BuildingClass`),
production queues and the sidebar (`FactoryClass`, `SidebarClass`), shroud
and radar, AI teams and triggers (`TeamTypeClass`, `TriggerClass`),
scenario/campaign loading, save/load, and deterministic lockstep multiplayer
(`EventClass`, `queue.cpp`). We do not rebuild these systems. Work falls into
four tracks:

| Track | Owns | Does **not** own |
| --- | --- | --- |
| **Platform** | Emscripten build, cooperative main loop, input, display scaling, loading and caching, filesystem/OPFS, audio backend, network transport | Gameplay rules |
| **Data** | Original SHP/PAL/MIX/AUD assets, rules/scenario INI, maps, missions, faction identity | Engine code changes, unless a data format requires them |
| **Design** | Faction asymmetry, balance targets, AI difficulty, map and mission design, playtests | Code; it is delivered as data and written targets |
| **Engine fixes** | Minimal, upstream-friendly C++ fixes needed by the other tracks, guarded so native builds keep working | Parallel simulations or a JavaScript authority |

**Rule:** a feature that already exists in the engine is delivered by
*configuring or feeding the engine*, not by reimplementing it.

## Current state (2026-12-03)

- **Done:** M0 to M4 with evidence; the M5 CI and budget gates; M6's six
  items, with its CI gate evidenced on `vanilla`; 8 of 9 HD items. A full
  skirmish runs on 100% original data with final M5 art, HD sprites and
  sound, in Chromium, Firefox and WebKit, against a computer player that
  builds, harvests, attacks and wins on three original maps. Skirmish
  saves, browser-safe input, tab pause and a settings panel work. After the
  owner's session (PR #85) the roster has 14 objects, including the comms
  centre and both walls, and a Settings switch opens the full tech tree for
  testing. The play site is published to GitHub Pages from `vanilla` after
  each green run.
- **Measured** (live site at `6d1f793`): first visit 8.60 MB (budget
  15 MB), time to menu 5.1-5.6 s (budget 8 s), repeat visit 0 MB, engine
  memory at the menu 66-79 MB; the soak's match held its heap flat
  (0.0% growth over 18.5 minutes).
- **Open:** no outside playtest yet, so the M5 and M6 player gates and the
  HD sign-off are open. The computer player still turtles (guard towers
  are half its base) and can fail to finish an idle opponent within 45
  minutes: the latest `vanilla` run ended in 10-14 minutes, but the same
  game code timed out on Long Valley a day earlier. ADR-0008's per-faction
  ownership must be re-applied after the roster switch PR #85 added. Both
  are scheduled in M7a, which has not started.
- **Order of work:** [`docs/milestones/M6-M7-next-steps.md`](milestones/M6-M7-next-steps.md).

## How milestones work

### Gates

Each milestone has one **exit gate** with up to three parts. It is complete
only when every part it lists is met and recorded.

| Part | What it proves | How it is recorded |
| --- | --- | --- |
| **CI gate** | Behaviour is automated and repeatable | A passing job on `vanilla`, linked in an `Evidence:` line |
| **Budget gate** | Size, speed and memory targets hold | The budget job's numbers in the `Evidence:` line |
| **Player gate** | A person can actually play and understand it | A playtest entry in `docs/browser/PLAYTESTS.md` (protocol below), linked in the `Evidence:` line |

A CI gate that passes while the player gate fails means the milestone is
**not** done.

### Playtest protocol (player gates)

A playtest uses the **published** site, at least three people who have not
worked on the project, and no help beyond the in-game text. For each tester,
record: browser and OS, time to first match, whether they finished the match,
what they could not identify or work out, and one quote. A gate's wording
says what share must succeed. `PLAYTESTS.md` is created by the first
milestone that needs it (M5).

### Sizing

Milestones are sized in **agent sessions** (one branch, one PR, roughly 6–8
hours of work, as in `docs/milestones/AGENT_GUIDE.md`), not in calendar weeks.
M1 to M3 took about one session per planned week. A milestone over 6 sessions
must be split into named sessions in `docs/milestones/` before it starts.

### Definition of done (every PR)

- Native CI (Linux, Windows, MinGW) stays green; engine changes are
  guarded by `__EMSCRIPTEN__` or a named macro. macOS CI is paused
  (2026-12-01, manual dispatch only; `macos.yml`) because hosted runners
  were often unavailable.
- No EA data, trademarks or franchise terms (`test-boot-pack.js` enforces
  this for strings).
- Generated binaries are built in CI, never committed; `PROVENANCE.json`
  covers every new asset.
- Zero required or unclassified asset misses (`check-stock-scenario.js`).
- Docs updated in the same PR; one `Evidence:` line per completed gate.

## Milestones

### M0: Reset and consolidation — done

- [x] Adopt ADR-0003 and this roadmap; mark the earlier roadmaps as superseded.
- [x] The launcher's first panel is the stock engine; the tactical demos
      are grouped under "Legacy demos (frozen)".
- [x] Make the R20 WASM soak and the ASan/UBSan foundation leg run only on
      manual dispatch.
- [x] Add a stock-engine headless smoke test and make it the primary
      browser check.
- [x] Update `BROWSER_PORT.md` and `browser/engine/README.md` to match.
- [x] Close the open R20 gate issues (#48, #50) as superseded.

**Exit gate:** one roadmap, no contradictory status documents, and a green
minimal CI on `vanilla`.

### M1: Stock engine runs in the browser — done

Agent instructions: [`docs/milestones/M1-engine-in-browser.md`](milestones/M1-engine-in-browser.md).

- [x] Mount data into MEMFS before `main()`, with case-insensitive lookup.
- [x] Display scaling to the canvas, focus handling and pointer behaviour
      sufficient for the menu gate.
- [x] Measure frame time, WASM size and memory; record the baselines.
- [x] A generated, original boot pack and a `stock-engine` CI job that boots
      the unmodified engine to its main menu.
- Moved: the modal-loop audit moves to M6 (it is about saves, dialogs and
  options screens). Edge-scrolling verification is covered by M2's gate.
- Dropped: the owner-only check with external game data. M2 and M3 proved
  the full path on original data, so it no longer isolates anything.

**Exit gate:** in Chromium on CI, the unmodified engine loads the original
boot pack, reaches and renders its main menu with its own renderer, responds
to mouse and keyboard, and never stalls the page for more than 1 s.

Evidence: 2026-11-22 · `f43de4d5433f7fc6c768b45424540addde92070c` · [stock-engine CI run](https://github.com/chucklowery/World-Conquer/actions/runs/45077613546) · headless Chromium (Playwright 1.56.1) · menu reached on original boot pack in 832/855/862 ms at 480/1100/1600 px; three background clicks per width reach the engine at the matching game position (within 3%); keyboard changes the menu selection; no pointer-lock request; zero page errors, fatals and boot/menu misses; max post-startup stall 0 ms; frame p95 16.7 ms; 60 s heap steady at 17,235,968 bytes.

### M2: Minimum original data pack — done

Agent instructions: [`docs/milestones/M2-original-data-pack.md`](milestones/M2-original-data-pack.md).

- [x] Define the minimum slice from the wireframe catalog.
- [x] CI builds every required MIX archive from source.
- [x] Original rules and scenario INI; the R04 map pipeline emits scenario
      INI and map data.
- [x] A missing-asset detector that fails CI on required or unclassified
      misses.
- [x] Map the R05 Aster/Forge art onto engine slots.

**Exit gate:** the unmodified engine plays a full skirmish start (base,
harvester, production) on **100% original data**, with zero missing-asset
lookups, built entirely by CI.

Evidence: 2026-11-23 · `58d86a51e71f42b199e8a1333211990d3099a4a3` · [stock-scenario CI run](https://github.com/chucklowery/World-Conquer/actions/runs/45167410607) · headless Chromium (Playwright 1.56.1) · Skirmish match on 100% original data (pack built in CI: 66,994,806 bytes, 2,031,885 gzip): MCV deployed; placed power plant, refinery, barracks and vehicle factory; harvest +25 credits; produced rifle infantry and a light vehicle; box-select move, force-fire, keyboard and edge scrolling; ran 2 more minutes; zero required or unclassified misses (149 optional probes, each documented); no stall over the 1 s limit (0 ms in three local runs); frame p95 16.7 ms; heap flat at 99,876,864 bytes; match start in about 2 s.

### M3: First playable skirmish and cleanup — done

Session notes: [`docs/browser/M3_SESSION_LOG.md`](browser/M3_SESSION_LOG.md).

- [x] Two factions (Aster and Forge) as engine houses with distinct rosters
      and authored original names.
- [x] The engine AI builds, harvests and attacks on the original data
      (`ai-match` CI job).
- [x] Three original skirmish maps (Foundry Test Range, Crossroads, Long
      Valley); end-of-match score screen; restart.
- [x] Publish to GitHub Pages from `vanilla`
      ([run 45262345913](https://github.com/chucklowery/World-Conquer/actions/runs/45262345913)).
- [x] A scripted Chromium acceptance test (`stock-scenario`).
- [x] **Automated win.** A test drives the human side to destroy the
      computer's base on at least one map and sees the win screen and restart.
      Done with a CI-only test hook (`browser/engine/test_hooks.cpp`, off
      unless the test passes `--browser-test-hooks`) and the `win-match` job;
      design and the failed runs that shaped it are in the M3 session log.
- [x] **Remove the legacy demos.** Delete `rts_world.h`,
      `production_orders.h`, `rts_weapon_system.h`, `rts_live_match.h`, the
      Courier sources and their JS (`tactical-hud.js`,
      `simulation-bridge.js`, `rts-camera.js`, `rts-input-ui.js`,
      `vertical-slice.js`, `mission-pack.js`, and any other script only the
      legacy panel loads) with their tests. Remove `rts-foundation.yml`,
      `validate-rts-roadmap.yml`, `publish-tactical-alpha.yml`, the
      `validate-roadmap.js` step in `browser-engine.yml` and the legacy
      launcher panel. Keep any
      C++ test that checks *engine* behaviour by moving it under `tests/`.
      `package-play.js` then ships only engine files.
- [x] **Docs housekeeping.** Rewrite `docs/browser/BACKLOG.md` as an index
      of this roadmap; fix the title and status in `BROWSER_PORT.md`; mark
      `docs/rts-milestones/` as archived in its README only (no validator).

**Exit gate (CI):** on `vanilla`, `ai-match` covers both a loss and a win,
per-PR CI runs only the native matrix, the WASM build and the stock-engine
jobs, and the published site contains no legacy demo files. (Met on the
branch; on `vanilla` once it is merged and published.)

Progress: 2026-11-23 · `8ccae03ee5039cc87e698bc2101dc3bdf9245b09` · [CI run](https://github.com/chucklowery/World-Conquer/actions/runs/45222236369) · headless Chromium (Playwright 1.56.1) · on all three maps the computer player built 9-11 structures, made 131-224 harvest deliveries and 9-13 kills, and destroyed the idle player's base; the score screen drew and the game restarted from the skirmish dialog; zero required or unclassified misses.

Progress: 2026-11-23 · `977d4f6e5d2344b51f6edea421d24c629f901d8b` · [publish run](https://github.com/chucklowery/World-Conquer/actions/runs/45262345913) · headless Chromium · the packaged play site started a skirmish and deployed the base through its play view, then deployed to GitHub Pages.

Progress: 2026-11-25 · `86d4cfc56478c7a194377fd60a3cfe48d3f5aca6` · [CI run](https://github.com/chucklowery/World-Conquer/actions/runs/45514602700) · headless Chromium (Playwright 1.56.1) · legacy demos removed: WASM build, engine diagnostics, `stock-engine`, strict `stock-scenario` and `ai-match` on all three maps passed; the `wasm-vanillatd` job now takes about 3.5 minutes.

Progress: 2026-11-25 · `55b3042f8f2b80d39decacc711883664289b78b6` · [CI run](https://github.com/chucklowery/World-Conquer/actions/runs/45562526792) · headless Chromium (Playwright 1.56.1) · automated win: the hook left the computer one power plant; the player's 6 starting units, box-selected with real input, destroyed it 112 s later (kill credited to the player); `match-end result=won`, score screen drawn, new match started. Every job in the run passed, including `ai-match` (losses) on all three maps.

Evidence: 2026-11-26 · `c9ec628d10660a7bc1ee8940eb769ebd241e7199` · [vanilla CI run](https://github.com/chucklowery/World-Conquer/actions/runs/45725682642), [publish run](https://github.com/chucklowery/World-Conquer/actions/runs/45728265932) (attempt 2; attempt 1 failed in `deploy-pages` with a GitHub artifact-metadata error), [site measurement](https://github.com/chucklowery/World-Conquer/actions/runs/45728790265) · headless Chromium (Playwright 1.56.1) · on `vanilla`: `ai-match` lost to the computer on all three maps and `win-match` won; per-PR CI runs only the native matrix, the WASM build and the stock-engine jobs; the published site (34 files, down from 41) has no legacy demo files.

### M4: Load, budgets and browser reach — done

Every visitor pays for load time before seeing anything, so this comes before
art and features. Track: Platform.

- [x] **Measure first.** `browser/engine/check-site-budget.js` and
      `site-budget.yml` measure the **live** site after each publish: every
      file as served (bytes and encoding), and a Chromium visit at 20 Mbps
      / 40 ms timing Play to the engine's menu, then a repeat visit with the
      same disk cache. It fails on a missed budget (see "Budgets in CI").
- [x] **Shrink the transfer.** The measurement changed the order. Pages
      already gzips every file, including `.MIX` archives (the pack is 2.3 MB
      as served), so precompressing archives is not needed. The engine is
      the cost: `vanillatd.wasm` is 6.8 MB of the 9.2 MB first visit because
      CI builds it as Debug with `-sASSERTIONS=1`. In this order: an
      optimised release build of the published engine (`-O2`/`-Os`, no
      assertions, CI tests run against the same build); then lazy loading of
      data not needed for the menu if time to menu is still over budget.
      Do not change engine file formats.
      Done with the release build alone (`72b8af6`): the engine went from
      6.78 MB to 3.91 MB sent (18.19 MB to 11.68 MB raw) and every load
      budget is met, so lazy loading is not needed now.
- [ ] **Cache it.** Repeat visits already download 0 B (the HTTP cache holds
      the engine; the pack loader's Cache Storage holds the pack), so this is
      now only about a new deploy re-downloading unchanged files.
      A versioned service worker caches the engine and pack by
      SHA-256 from `site.json`, so a second visit loads from cache and a new
      deploy replaces only changed files.
- [x] **Loading screen.** A progress bar in the browser shell (outside the
      canvas) with a clear error message on failure (`b692f75`): a moving
      bar while the engine downloads and compiles, then files loaded of
      total while the pack loads. It counts files, not bytes.
- [x] **Browser reach.** Run `stock-engine` and `stock-scenario` in Playwright
      Firefox and WebKit as well as Chromium. The required `browser-reach`
      job does this on the Release build; both browsers reached the menu and
      played the strict skirmish first time
      ([run 45744231306](https://github.com/chucklowery/World-Conquer/actions/runs/45744231306)),
      with nothing to fix. WebKit on Linux is Safari's engine, not macOS or
      iOS Safari, which stay untested.
- [x] **Unsupported-browser message.** A browser without WebAssembly, Web
      Crypto (needs a secure page) or `fetch` shows a message naming what is
      missing, with Play disabled, instead of a blank canvas (`b692f75`;
      `check-runtime.js` tests it with WebAssembly removed).
- [x] **Budgets in CI** (fail the job when exceeded). The four load budgets
      are enforced by `site-budget.yml` after every publish (it fails and
      names each budget missed); it passed strictly on the Release build
      ([run 45748629132](https://github.com/chucklowery/World-Conquer/actions/runs/45748629132)).
      Frame time, heap growth and stall are checked per match by
      `stock-scenario` (stall over 1 s fails) and get their 10-minute soak in
      M6.

| Budget | Target | Current |
| --- | --- | --- |
| First-visit transfer (engine and pack) | ≤ 15 MB | 6.27 / 6.28 / 6.27 MB (76.2 MB raw; WASM 3.91 MB) |
| Repeat-visit transfer | ≤ 100 KB | 0 B in all three |
| Time to menu, 20 Mbps, first visit | ≤ 8 s | 4.7 / 5.4 / 5.0 s |
| Time to menu, repeat visit | ≤ 2 s | 0.8 / 1.6 / 1.4 s |
| Match frame time p95 | ≤ 20 ms | 16.7 ms |
| Heap growth over a 10-minute match | ≤ 5% | within 5% (M6 `soak` on `vanilla`, run 46725960661) |
| Longest main-thread stall after start | ≤ 250 ms | 0 ms |

Current values for the first four rows, Chromium / Firefox / WebKit: live
site at `b692f75`, 2026-11-26, through the throttling proxy,
[site-budget run 45757910056](https://github.com/chucklowery/World-Conquer/actions/runs/45757910056).
On a repeat visit the engine is ready after 0.1-0.2 s in all three; the rest
is loading the cached pack, which the loader stopped re-hashing in a later
commit. Chromium alone, with DevTools throttling: 6.28 MB, 0 B, 4.7 s,
0.8 s ([run 45743304446](https://github.com/chucklowery/World-Conquer/actions/runs/45743304446)).
The Debug build before it measured 9.16 MB, 0 B, 8.0 s and 2.8 s
([run 45728790265](https://github.com/chucklowery/World-Conquer/actions/runs/45728790265)).

**Exit gate (CI and budget):** the budget job passes on `vanilla` in
Chromium, Firefox and WebKit, and a repeat visit to the published site
starts from cache.

*Regression, 2026-11-28:* after the HD sheets (first visit 8.74 MB), the
strict budget run failed on Firefox's first-visit time to the menu, 8.7 s
against 8.0 s ([run 46177269070](https://github.com/chucklowery/World-Conquer/actions/runs/46177269070);
Chromium 6.8 s, WebKit 7.5 s). The pack loader fetched, hashed and cached
its files one after another, leaving the link idle during each hash and
Cache Storage write of the ~78 MB unpacked. It now fetches six at a time,
largest first, verifying and caching each as it arrives, and fetches
identical files (TEMPERAT.MIX and TEMPICNH.MIX) once. Measured on the
built pack in Chromium through the same 20 Mbps / 40 ms pacing: pack load
on a first visit 3.3-4.3 s before, 2.2 s after; repeat visit 0.2 s both.
The live-site run after the merge is the evidence for Firefox.

Evidence: 2026-11-26 · `b692f750f9893f72dae1da7762b527b26b0bc7ac` · [browser CI](https://github.com/chucklowery/World-Conquer/actions/runs/45750338236), [site budget](https://github.com/chucklowery/World-Conquer/actions/runs/45757910056) · Playwright 1.56.1 Chromium, Firefox, WebKit · strict budget run on the live site passed in all three browsers: first visit 6.27-6.28 MB and 4.7-5.4 s to the menu, repeat visit 0 B (all from cache) and 0.8-1.6 s; browser CI green including `browser-reach` (Firefox and WebKit play the strict skirmish), the unsupported-browser check, `ai-match` on three maps and `win-match`. The optional service worker ("Cache it") stays open.

### M5: Readable vertical slice (4–6 sessions) — CI gate implemented; player gate open

The goal is a game a stranger can read at a glance. It covers the existing
minimum roster only; more content waits for M7. Tracks: Data and Design. The
UI track (UI-B to UI-E) is delivered inside this milestone. Decisions:
[ADR-0005](browser/DECISIONS.md).

- [x] **Minimum roster in skirmish.** The browser build (`WC_MINIMUM_ROSTER`,
      `browser/engine/roster.cpp`) lets both sides build exactly the roster;
      native builds keep the stock rules. Since PR #83 the roster also has
      the Crystal Cart, a refinery shuttle ([ADR-0010](browser/DECISIONS.md#adr-0010-the-crystal-cart-a-refinery-shuttle-in-the-browser-build),
      `WC_CRYSTAL_CART`): eleven objects. After the owner's playtest
      (2026-12-02) it also has the comms centre (radar), the sandbag wall
      and the concrete wall, with final art: fourteen objects. A Settings
      switch, off by default, opens the full stock tech tree with
      placeholder art for testing ([ADR-0005 addendum](browser/DECISIONS.md#addendum-2026-12-02-comms-centre-and-walls-full-tech-tree-switch)).
- [x] **One real theater.** Every temperate template is painted from the
      engine's own land mask (`tools/content/art/terrain.js`, table extracted
      from `cdata.cpp`): grass, animated water, sand, shaded rock, dirt and
      roads. The three maps use rock ridges for chokepoints, ponds, rough
      ground and roads (`tools/content/scenario.js` terrain features).
- [x] **Final art for the minimum roster.** Six structures, the four units,
      the mobile base vehicle, build-ups, damaged frames, cameos, the crystal
      overlay, trees, building aprons, craters, projectiles, explosions and
      fire (`tools/content/art/`), generated from models in the engine's
      exact frame layouts; house colour through the remap band. *The
      per-slot entries in the wireframe catalog are not ticked yet.*
      Readability pass: no model reaches past its frame (the guard tower,
      refinery, factory, tank, harvester and base vehicle were cut off);
      build-ups show open shells under scaffolding; damaged frames always
      burn, scorch and set fires; harvester and base vehicle redrawn to
      read apart; larger rifleman; house colour as trim; cameos framed
      alike with a name strip (`test-art.js` checks all of these).
      Third pass: fires are layered flames with smoke (a single glow
      shade drew as a white dot); damaged parts scorch to the dark end of
      their own colour and only a third char black; barracks are two
      arched huts, the factory has a glazed sawtooth roof, refinery silos
      are open vats of crystal, the yard's tower crane turns a full circle
      (its jib vanished for half the turn), the harvester's load heaps
      above the rim; building cameos face south without the pad, as on the
      map, over a blueprint grid, with the object's shadow on the plate.
      Fourth pass: build-ups deck over their open bays frame by frame;
      the yard's crane is hazard yellow; the rifle squad cameo shows three
      riflemen; structure cameos carry a net power badge (bdata.cpp POWER
      minus DRAIN, green supply, amber drain); empty build slots are
      hatched; explosions have a flash ring, a smooth fireball and grey
      smoke puffs (no per-pixel speckle at 2x), flames shade yellow to
      red, and shells and missiles leave tracers.
      Fifth pass (checked in a mock scene at game scale): cameos fit the
      building beside or below the power badge, never under it; the
      harvester carries house colour on its hopper sides and cab roof; the
      yard's roof is a pair of hatches in a hazard frame with building
      stock on the pad; the refinery heaps crystal on its unloading pad
      and lights its vats while siphoning; the damaged factory door no
      longer leaves a black bar across the opening.
      Sixth pass: the mobile base vehicle's deck panel carries house
      colour; the harvester's scoop frames throw crystal chips and dust,
      different at each stage; READY and HOLD are solid teal and amber
      tags with dark letters, checked against where sidebar.cpp draws them
      over the cameo.
      Seventh pass: the radar housing, which stays shut in a skirmish (no
      radar building in the roster) and fills the top of the sidebar,
      carries a radar-scope emblem and a RADAR OFFLINE plaque that split
      with the shutters; the scout car has a house-coloured hood.
      Harvester redesign: a combine harvester (original design, no
      manufacturer's styling) lifted onto six independent wheels, each on
      a trailing arm with a shock absorber: a wide header with a turning
      reel and house-coloured side plates, feeder house, raised glass cab
      with a house-coloured roof, open grain tank heaped with crystal and
      a folded unloading auger, engine bay; its cameo faces the viewer.
- [x] **Command interface.** Sidebar plates, buttons with pictograms,
      power gauge and drain marker, build clock, READY/HOLD tags, scroll
      arrows, tabs, radar housing and placement grid (`art/ui.js`); all 178
      cursor frames of the engine's cursor table (`art/cursors.js`, UI-D);
      title screen, dialog decorations and dialog texture (UI-E). Readable
      proportional fonts and restyled dialog boxes; UI-F (owner-approved):
      the skirmish setup dialog uses the mock-up layout with headed
      sections and EASY / NORMAL / HARD buttons (ADR-0005 addenda).
- [x] **Sound.** The engine's OpenAL backend on Emscripten's Web Audio
      OpenAL; synthesised effects and spoken unit replies and COMMS lines
      (flite) in `SOUNDS.MIX` and `SPEECH.MIX` (`tools/content/sound.js`).
      Audio starts on the first click; mute and volume persist.
- [x] **Onboarding text.** The play view has the goal, the controls and what
      each roster object is for; in-engine tooltips use the authored names.
- [ ] **Playtest log.** [`docs/browser/PLAYTESTS.md`](browser/PLAYTESTS.md)
      is created with the protocol and the M5 form; the session itself needs
      three outside testers (owner).

**Exit gate (CI):** no wireframe slot is drawn during the default skirmish
(the audit fails on any `wireframe` provenance in a scripted match), sound
plays in Chromium after the first click, and the M4 budgets still pass.
*Implemented:* the engine logs each file's first draw (`[asset-draw]`) and
every match job fails on a wireframe draw; the default skirmish job fails
unless an audio context is running and buffers were played.
Evidence (CI and budget parts): browser CI run 45861069057 on `vanilla` at
d7a698e, all nine jobs green (skirmish with sound, win test, three AI matches,
Firefox and WebKit skirmishes) with no wireframe drawn; Linux, Windows and
MinGW green. Strict budget run 45865249108 on the published site: first
visit 7.52-7.53 MB (M4: 6.27 MB), time to menu 5.5 / 6.1 / 6.2 s
(Chromium / Firefox / WebKit; M4: 4.7-5.4 s), repeat visit 0 B and
0.6-1.5 s. The player part is open.

**Exit gate (player):** at least 3 of 3 testers start a match unaided, at
least 2 of 3 finish a match against the AI, and every tester can name what
each of the 14 roster objects is for (10 before the Crystal Cart, 11 before
the comms centre and walls).

### HD: High-resolution sprites (4–6 sessions; after the M5 CI gate)

Track: Platform and Data. The owner chose an HD sprite layer over the
640x400 engine ([ADR-0006](browser/DECISIONS.md)): the game logic, input and
1x art stay as they are; the browser presents at 2x and repaints sprites
from HD sheets (`NAME.HD2`) where the page still shows what their blit left.

- [x] **Prototype: medium tank.** `WC_HD` capture in `CC_Draw_Shape`,
      compose in the SDL2 presenter (`common/hdlayer.cpp`), 2x window and
      cursor, `MTNK.HD2` with detail that only resolves at 2x
      (`tools/content/art/hd.js`). Compose rules unit-tested
      (`tests/test-hd-layer.cpp`); the strict skirmish passes with HD on.
- [x] **Roster units and buildings at 2x:** all four units, the base
      vehicle, rifle infantry (every animation), the six structures with
      their build-ups, factory door and damaged frames (18 sheets, 3.8 MB raw,
      0.2 MB gzipped). Models carry fine detail (roof seams, vents, windows,
      ladders, hazard stripes, track links, crystal load) that only HD
      sheets and cameos draw; the 1x sprites are unchanged.
- [x] **Effects and terrain objects at 2x:** every explosion, hit, flash,
      fire, smoke and projectile file, the crystal overlay, trees, building
      aprons, craters and scorch marks (105 sheets in all, 0.64 MB
      gzipped); the 1x files are unchanged.
- [x] **Terrain templates at 2x:** grass, roads, rock, shore and water
      icons are captured where cell.cpp stamps them and painted at 2x by the
      same painters (0.28 MB gzipped); water keeps its colour cycling.
- [x] **Shroud edges:** `SHADOW.SHP` is real art (frames 0-11 fade from
      the explored sides into the shroud, ordered-dithered) at 1x and 2x.
      Only ShadowTrans colours 16 and 15 darken in practice; 14 and 13 draw
      as plain grey, so the art does not use them.
- [x] **CI evidence:** every match job fails if a file with an HD sheet in
      the pack was drawn but never drawn from that sheet
      (`[hd-draw]`, `hdMissing` in the scenario audit).
- [x] **Cameos and sidebar:** build cameos at 2x (`NAMEICNH.HD2`),
      recorded in the sidebar window; the build clock is recorded from its
      1x frame and darkens the HD cameo. Overlapping recorded sprites chain,
      so a unit's transparent pixels show the HD tile under it (no 1x/2x
      seam). The M5 graphics follow-up adds native 2x production clocks
      and READY/HOLD tags, finer cameo bevels and blueprint lines, and HD
      model details on the power plant, guard tower and battle tank.
- [ ] **Budgets:** first visit inside the M4 budget with all sheets;
      frame time with complete tactical redraws measured in all three
      browsers.
- [x] **Setting:** HD on/off in the play view (`[Video] HDScale`), in the
      M6 Settings panel.

**Exit gate:** every roster object is drawn from its HD sheet in the
default skirmish in Chromium, Firefox and WebKit, the strict skirmish and
budget jobs pass, and the owner signs off a side-by-side capture.

### M6: Persistence, controls and settings (2–4 sessions; parallel with M5) — CI gate evidenced; player gate open

Track: Platform. It can run alongside M5 because it touches different files.
Decisions: [ADR-0007](browser/DECISIONS.md#adr-0007-skirmish-saves-through-the-engines-own-save-and-load)
(saves) and [ADR-0009](browser/DECISIONS.md#adr-0009-m6-input-tab-handling-and-order-scheme-in-the-browser-build)
(input, tab handling, order scheme, settings).

- [x] **Saves.** The engine's own save/load, enabled in skirmish
      ([ADR-0007](browser/DECISIONS.md#adr-0007-skirmish-saves-through-the-engines-own-save-and-load)),
      persisted to IndexedDB (IDBFS, already mounted on `/game/user`), with
      export and import of save files. Saves carry the engine and data
      identity, so a save from another build gives a clear message, not a
      crash. Done: `save-match` saves through the options menu, reloads the
      page, loads from the main menu and finds the same credits and
      structures, still a skirmish, with the computer building again; a
      page reporting another build refuses the save. Fixed on the way: a
      freeze in the music search after loading from the main menu.
- [x] **Modal-loop audit** (moved from M1): every dialog, options screen and
      save/load path yields to the browser; no stall over 250 ms. Done:
      `input-match` opens options, controls, video, audio, save, load,
      resign and quit with real clicks; each stalled 0 ms locally. The
      audio dialog's buttons and every slider's end buttons had no art;
      they are drawn now.
- [x] **Browser input conflicts.** No browser shortcut fires during play:
      context menu, Ctrl+number group keys, Alt, F-keys, Backspace, wheel
      zoom. Groups work with both Ctrl and an alternative if a browser
      reserves a key. Done in the page (ADR-0009): 33 shortcut keys,
      Ctrl+wheel and the mouse back/forward buttons are checked in
      `input-match`; Ctrl+Shift+number also creates a group; leaving during
      a match asks first.
- [x] **Order scheme option.** An option for right-click orders and
      left-click select, alongside the engine's original scheme, behind an
      engine setting (an engine change, justified case by case per ADR-0003).
      Done: `[Options] RightClickOrders`, off by default (ADR-0009);
      `settings-match` moves and deploys the MCV with right clicks.
- [x] **Settings.** Key remapping, scroll speed, UI scale, fullscreen,
      volume; stored with the saves. Done: the play view's Settings panel
      writes `conquer.ini` in the same IndexedDB folder as the saves (order
      scheme, scroll speed, HD sprites, 13 key bindings) and keeps the game
      size in the browser; full screen and volume were already in the play
      view. `settings-match` checks they survive a reload and the engine
      reads them.
- [x] **Tab handling.** The game pauses when the tab is hidden in
      single-player and resumes cleanly; no backlog of frames runs on return.
      Done: the frame does not advance while hidden and sound is suspended
      (`input-match`). Fixed on the way: returning to the tab left the game
      out of focus, so the sidebar and dialogs stopped drawing.

**Exit gate (CI):** a test saves mid-match, reloads the page, loads the save
and sees the same credits and structures; a 10-minute soak passes the M4 heap
budget; a scripted run of each blocked browser shortcut leaves the page in
place.

Progress: 2026-12-01 · `ef697b5` (branch `claude/vibrant-archimedes-hjyfo8`) · [browser CI](https://github.com/chucklowery/World-Conquer/actions/runs/46601298953), [Linux](https://github.com/chucklowery/World-Conquer/actions/runs/46604026683) (at `3420070`, a formatting-only fix), [Windows](https://github.com/chucklowery/World-Conquer/actions/runs/46601323024), [MinGW](https://github.com/chucklowery/World-Conquer/actions/runs/46601326217) · headless Chromium (Playwright 1.56.1) · all 13 browser jobs green, including the new ones: `save-match` (save through the options menu, reload, load from the main menu: same slot, credits and structures, still a skirmish, the computer builds again; a page reporting another build refuses the save), `input-match` (33 shortcut keys, Ctrl+wheel and mouse back/forward prevented; the frame holds while the tab is hidden and the sidebar draws after; options, controls, video, audio, save, load, resign and quit dialogs within the 250 ms stall budget; the leave prompt keeps the page), `settings-match` (right-click orders, scroll speed, a key binding and the game size survive a reload and the engine reads them; the MCV deploys by right click) and `soak` (19 minutes on Long Valley; heap growth within 5%). Local soak with the same engine: 17.8 minutes of match, 0% heap growth (120,061,952 bytes throughout), longest stall 0 ms. The `Evidence:` line follows the first green run on `vanilla`.

Evidence (CI): 2026-12-01 · `f6edad5e4659d07b68b43040a24171bf6be18219` · [browser CI](https://github.com/chucklowery/World-Conquer/actions/runs/46725960661) (attempt 2; attempt 1 failed only `ai-match (map row 0)`, outside this gate), [Linux](https://github.com/chucklowery/World-Conquer/actions/runs/46725960613), [Windows](https://github.com/chucklowery/World-Conquer/actions/runs/46725960651), [MinGW](https://github.com/chucklowery/World-Conquer/actions/runs/46725960749), [publish](https://github.com/chucklowery/World-Conquer/actions/runs/46780100362), [site budget](https://github.com/chucklowery/World-Conquer/actions/runs/46780805840) · headless Chromium (Playwright 1.56.1); budget in Chromium, Firefox and WebKit · on `vanilla`: `save-match` saved mid-match, reloaded the page, loaded the save and found the same credits and structures; `soak` ran a 10-minute match on Long Valley within the 5% heap budget; `input-match` showed each blocked browser shortcut left the page in place; `settings-match` passed; the M4 budgets pass on the published site (first visit 8.51 MB, time to menu 5.2 / 4.8 / 5.0 s, repeat visit 0 MB and 0.5 / 0.7 / 1.1 s). The player part waits for the next playtest.

**Exit gate (player):** testers in the M5 or M7 playtest report no lost input
and no accidental page navigation.

### S1: Multiplayer spike (1–2 sessions; any time after M3)

A time-boxed experiment to remove the largest unknown before M8 is planned.
Track: Platform. Its outcome is a written report, not a feature.

- [ ] Carry the engine's `EventClass` lockstep stream between two browser tabs
      over a WebSocket through a minimal local relay.
- [ ] Measure: whether the engine's session code can be fed by a new
      transport without touching gameplay; behaviour when one tab is
      hidden (browsers throttle timers); latency tolerance; CRC agreement
      over 10 minutes.
- [ ] Write `docs/browser/S1_MULTIPLAYER_SPIKE.md`: what worked, each
      blocker, and a revised M8 scope and session count.

**Exit gate:** two tabs finish a skirmish against each other without
desync, **or** the report names each blocker and how M8 must change.

### M7: Game design and content depth (ongoing, after M5)

Tracks: Design and Data. All tuning is data (INI and scenarios), so it
iterates quickly. The engine compiles unit, weapon and faction values in,
so [ADR-0008](browser/DECISIONS.md#adr-0008-balance-values-come-from-rulesini-per-type-overrides)
makes them overridable from `RULES.INI`, including which faction builds
each type; session M7a implements it first.

Order (owner, 2026-12-02): **M7a starts before the M5 playtest.** It is
infrastructure (the ADR-0008 reader, validator and baseline `RULES.INI`
read from the pack only) and does not depend on testers' answers. Its scope
adds the AI fix (the computer turtles behind guard towers and sometimes
cannot finish an idle opponent in 45 minutes; `[AI]` values in
`RULES.INI`), the Crystal Cart in the baseline, and evidence that the
difficulty levels differ. The playtest then sets the order of M7b to M7f.
See [`docs/milestones/M6-M7-next-steps.md`](milestones/M6-M7-next-steps.md),
which proposes running M7a as two sessions: M7a1 (rules infrastructure) and
M7a2 (the AI, the soak and difficulty).

Progress: 2026-12-03 · branch `claude/sweet-wright-fzl4tt` · local (Emscripten 3.1.68, headless Chromium, Playwright) · M7a1: the ADR-0008 reader (`browser/engine/type_rules.cpp`), validator (`tools/content/rules.js`) and baseline `game/content/rules/RULES.INI` (15 roster types, roster weapons and warheads, stock `[AI]` and difficulty values) are in the pack; owners re-applied after every roster switch (ADR-0008 addendum 2026-12-03). Locally the fixture save flow read back `[BRIK] Cost=123` and `[SBAG] Owner=BadGuy` and only Forge's build list had sandbags, at match start and after the load. CI evidence follows the branch's first run. Details: [`M7_SESSION_LOG.md`](browser/M7_SESSION_LOG.md).

Progress: 2026-12-03 · branch `claude/sweet-wright-fzl4tt` · [browser CI 47043053023](https://github.com/chucklowery/World-Conquer/actions/runs/47043053023) (M7a1 jobs incl. `rules-fixture`; stock `[AI]` baseline), [47048951365](https://github.com/chucklowery/World-Conquer/actions/runs/47048951365) (tuned matrix), [47051676563](https://github.com/chucklowery/World-Conquer/actions/runs/47051676563) (hold fire, difficulty) · headless Chromium (Playwright 1.56.1) · M7a2: stock `[AI]` ended 13 of 15 seeded matches within 30 minutes (6.3–35.8); with `AttackInterval=1`, `AttackDelay=2`, `DefenseRatio=.25` 15 of 15 (5.8–13.8, median 9.8) and guard towers fell from half the computer's base to a quarter. Easy, normal and hard computers took 8.4, 9.9 and 12.4 minutes on average. The soak holds the computer's fire. Linux and MinGW green; Windows blocked by libsdl.org downloads. Gate left: three green `vanilla` runs after merge.

- [ ] **Faction identity.** A one-page design note per faction (strengths,
      weaknesses, signature units) in `docs/browser/R05_ORIGINAL_FACTIONS.md`;
      the rosters and INI match it.
- [ ] **Roster expansion.** Support units, an anti-armour and an
      anti-infantry option per faction, followed by aircraft and scripted
      water units. The [M7 mobile roster and implementation plan](browser/M7_MOBILE_ROSTER.md)
      tracks all 48 mobile types (47 from the V4 reference plus the Crystal Cart) and their rollout dependencies.
- [ ] **AI difficulty.** Easy, normal and hard computer players through
      existing engine settings, offered in the skirmish dialog.
- [ ] **Balance harness.** An AI-versus-AI CI job (both sides computer) runs
      each faction pairing on each map several times and records win rates,
      match length and the units built.
- [ ] **Maps.** Five skirmish maps with distinct layouts (open, chokepoint,
      island or river crossing, expansions), all on the real theater.
- [ ] **Campaign.** Three missions per faction is the target, three in total
      is the minimum, built with the engine's triggers and team types. Each
      introduces one mechanic and has a briefing.
- [ ] **Accessibility.** Colour-blind-safe house remaps, captions for COMMS
      cues, readable UI scale.

**Exit gate (CI and budget):** in the balance job, no faction pairing wins
more than 60% of matches on any map over at least 10 matches; campaign
missions 1–3 can be completed by a scripted run; budgets still pass.

**Exit gate (player):** at least 2 of 3 testers complete mission 1 unaided,
and at least 2 of 3 say they would play another skirmish.

### M8: Multiplayer (scope set by S1; 4–6 sessions expected)

The engine is already deterministic lockstep; the transport, lobby and
failure handling are new.

- [ ] Replace the IPX/TCP session layer with a WebSocket relay (WebRTC
      optional later) carrying the existing `EventClass` stream, as S1
      recommends.
- [ ] A minimal lobby (create or join by code), faction and colour choice.
- [ ] A desync detector comparing CRCs, which ends the match with a report
      the players can download.
- [ ] Reconnect within a grace period, or forfeit.
- [ ] Get the hosting choice and its monthly cost approved by the owner
      before deployment.

**Exit gate (CI):** two headless browsers on separate network contexts finish
a match through the deployed relay with matching CRCs.

**Exit gate (player):** two people on different networks finish a match
without desync.

### M9: Release hardening

- [ ] Branch protection on `vanilla` with required checks (the former
      FND-008): native matrix, WASM build, stock-engine jobs, budgets.
- [ ] Error reporting that sends only crash text and versions, opt-in, with
      no personal data.
- [ ] Versioned deploys with a one-step rollback to the previous site.
- [ ] Licence and attribution audit: GPL source offer, EA additional terms,
      no EA media or trademarks, provenance for every asset, credits screen.
- [ ] A short public page: how to play, known limitations, how to report a
      bug.

**Exit gate:** a tagged 1.0 release deployed from a protected branch, with
a passing release checklist recorded in the release notes.

## Critical path

```
M0 ─► M1 ─► M2 ─► M3 ─► M4 ─┬─► M5 ─► M7 ─┐
                            └─► M6 ───────┼─► M8 ─► M9
                  M3 ─► S1 ───────────────┘
```

M4 comes first after M3 because it affects every visit. M5 (Data and
Design) and M6 (Platform) run in parallel. S1 can run at any time after M3,
and must finish before M8 is planned in detail. M7 continues after the 1.0
release.

## Risks

| Risk | Effect | Mitigation | Milestone |
| --- | --- | --- | --- |
| Pages does not compress `.MIX` files | First visit downloads about 96 MB | Precompressed archives and lazy loading | M4 |
| Firefox or Safari fails with Asyncify or audio | The link works only in Chromium | Cross-browser CI; a clear unsupported message | M4 |
| Final art breaks a frame or palette contract | Missing or garbled sprites | Per-slot audit and `minFrames` checks in CI | M5 |
| Engine design limits block a faction idea | Design changes or engine edits | Design notes checked against engine type tables before art | M7 |
| Lockstep stalls when a tab is hidden | Multiplayer freezes or desyncs | S1 measures it early | S1, M8 |
| Relay hosting cost or abuse | Ongoing cost | Owner approval; join-by-code only; rate limits | M8 |
| Asyncify cost grows with content | Frame or size budgets fail | Remove Asyncify only if a budget fails (ADR-0002) | M4–M7 |

## Disposition of prior work

| Prior work | Disposition |
| --- | --- |
| WASM build, Asyncify loop, asset importer, native CI matrix | **Keep**: the platform foundation |
| R04 map pipeline, R05 art, SHP/PAL/MIX encoders, wireframe catalog | **Keep**: the core of the data pack |
| R01 camera/selection/input UX | **Port** the ideas as engine-side input options (M6) |
| R20 soak harness and metrics | **Removed** with the demos it measured (M3); the M4 budget job and M6 soak are written for the stock engine |
| `rts_world.h`, `production_orders.h`, `rts_weapon_system.h`, Courier, v3 snapshot bridge, JS tactical HUD, legacy workflows | **Removed** in M3 (2026-11-24); kept in git history |
| R06–R17, R19 prompts | **Superseded**: covered by engine features configured through M4–M9 |

## Evidence

One line per completed gate in this file, immediately under the milestone:

`Evidence: <date> · <commit SHA> · <CI run link> · <browser/version> · <what was observed>`

Player gates add `· playtest: <PLAYTESTS.md anchor>`. Partial progress uses
`Progress:` with the same fields. Keep longer notes in session logs and PR
descriptions, not in this roadmap.

## Non-goals (until after M9)

Mobile or touch-first controls, accounts and cloud saves, matchmaking and
ranking, a map editor UI, a JavaScript or React re-implementation of the game
UI, and bundling or downloading any EA game data.

## Renumbering (revision 1 → revision 2)

Session logs and code comments written before 2026-11-24 use the old
numbers.

| Old (rev 1) | Item | New (rev 2) |
| --- | --- | --- |
| M4 | Performance and size budgets, Asyncify evaluation | **M4** |
| M4 | Audio | **M5** |
| M4 | Saves, settings | **M6** |
| M5 | Final art replacement | **M5** (minimum roster), **M7** (expanded roster) |
| M5 | Rosters, balance, maps, campaign, accessibility | **M7** |
| M6 | Multiplayer | **S1** (spike), **M8** |
| M7 | Release hardening, branch protection (FND-008) | **M9** |
