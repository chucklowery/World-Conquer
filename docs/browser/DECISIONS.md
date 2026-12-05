# Architecture Decisions

## ADR-0001: Browser source-port strategy
**Status:** Proposed on 2026-10-24. Accepted only when merged.

### Context
Vanilla Conquer has a portable C++ engine, native SDL2 backend, null audio backend and a working native CMake target. Its nested synchronous game and menu loops require browser compatibility work.

### Proposed decision
1. Fork Vanilla Conquer rather than the incomplete historical EA source drop.
2. Preserve unit AI, pathfinding, simulation and missions in C++.
3. Compile to WebAssembly with a pinned Emscripten toolchain.
4. Use existing SDL2 renderer/input before attempting an HTML-native renderer.
5. Scope MVP to desktop, single-player Tiberian Dawn; turn off Red Alert, networking and audio.
6. Prove standalone SDL2 WebAssembly build before modifying the game engine.
7. Import legally obtained user assets; do not redistribute original game media.

### Alternatives
- DOS-in-WASM: fastest to emulate existing binary, poor source-port foundation.
- Full TypeScript rewrite: flexible but substantially more risky for fidelity.
- Browser-side serialized game state renderer: unnecessary integration complexity.
- Asyncify or a browser worker: possible bridging mechanisms, but evaluate against a maintainable cooperative loop.

### Consequences
Higher initial port effort in exchange for faithful gameplay and maintainable cross-platform C++ reuse. Native CI regression checks required.

### Unresolved decisions
- Verified SDK version and browser CI matrix.
- Main-loop strategy, pending source investigation.
- First certified game-data release.
- Persistent storage strategy and eventual audio support.

Follow-on ADRs: main-loop architecture; asset import/storage; audio/video.


## ADR-0002: Asyncify as transitional cooperative execution for original loops
**Status:** Proposed for runtime milestone P2b (2026-10-24); verify with headless Chromium and native CI.

### Context
Original VanillaTD main() invokes Main_Game(), which calls Select_Game() and
Main_Menu(); both use nested synchronous loops. Scenario processing calls
Main_Loop() in a for(;;) loop, and dialog/fade paths spin on Call_Back() or
Frame_Limiter(). These loops freeze browser rendering/input if left unchanged.

### Decision
Use Emscripten Asyncify in the browser build ONLY. Its emscripten_sleep(0)
operation suspends the current C++ call stack and resumes it on a future JS
turn, retaining existing gameplay, menu and dialog code. Insert yield points:
- In Call_Back(), covering menus, transitions and dialog maintenance.
- In Frame_Limiter(), covering full gameplay frames and most modal dialogs.
- In portable ms_sleep/us_sleep implementations on Emscripten, replacing
  browser-main-thread-blocking nanosleep with emscripten_sleep.
Native builds take none of these paths and retain their original threading.

Add a separate real-engine test mode \`--browser-cooperative-probe\`: a
synchronous C++ while loop rendering SDL2 frames, where Asyncify suspends and
resumes the loop as browser JS timers and input handlers continue to execute.
CI tests responsive browser heartbeat, animation and input without EA assets.

### Tradeoffs, remaining gaps
Asyncify increases WASM size, CPU cost and memory usage, and cannot make long
single C++ operations interruptible until the next suspension point. Some
code paths that neither call Call_Back, Frame_Limiter nor sleep may still
block. Movie playback and initialization can be asset dependent; they require
further audits and real game-data integration tests. User game media must
never be committed or uploaded. A future explicit state machine may remove
Asyncify once all menu/dialog transitions are modeled.


## ADR-0003: The VanillaTD engine is the RTS; content is an original data pack
**Status:** Accepted on 2026-11-22. Supersedes the R00–R20 parallel-world
direction in `docs/rts-milestones/`. Roadmap: [`docs/ROADMAP.md`](../ROADMAP.md).

### Context
The R-series milestones built a second native simulation in
`browser/engine/` (`rts_world.h` world/houses/HP/lifecycle,
`production_orders.h` A*, `rts_weapon_system.h` combat, and the start of a
harvest economy). It uses VanillaTD only for `InfantryClass::AI()` movement
and `MapClass` terrain, and draws with SDL rectangles instead of the engine
renderer. The remaining R06–R15 milestones would re-create economy,
construction, power, production, fog, AI, campaign, saves and multiplayer.
`tiberiandawn/` already implements all of these. Keeping two simulations in
step is the main source of R20 work (position observation, congestion,
friendly-yield), and gameplay progress has been blocked behind it.

The project cannot ship EA game data. The engine can, however, load any data
in its formats, and the repository already has SHP/PAL/MIX encoders and a
295-slot asset replacement catalog.

### Decision
1. The stock VanillaTD engine is the sole gameplay authority in the browser.
   No parallel world, pathfinder, combat or economy layer is extended further.
2. Shippable content is an **original data pack** (SHP/PAL/MIX assets,
   rules and scenario INI, maps), built from source in CI.
3. Browser work is limited to the platform layer: the loop, input, display,
   filesystem/OPFS, audio and network transport. Engine C++ changes are
   minimal and guarded so native builds keep working.
4. The Courier and R02/R03/R04 live-match modes are frozen as legacy demos.
5. Heavy process gates (performance budgets, branch protection, soak
   sign-off) are applied at release milestones (M4/M7), not before a
   playable loop exists.

### Consequences
- The fastest path to a playable skirmish is M1 (the engine boots in the
  browser) plus M2 (a minimum original data pack); the engine supplies the
  RTS systems.
- The main risk moves to data completeness: exact frame counts, offsets and
  theater sets. A missing-asset detector in CI mitigates it.
- R05 art must be remapped onto engine asset slots instead of `r05.*` keys.
- Multiplayer reduces to a new transport for the existing lockstep
  `EventClass` stream.
- Fidelity to engine behavior constrains game design; deviations need
  targeted engine changes that are justified case by case.


## ADR-0004: Player-facing gates and milestone reorder after M3
**Status:** Accepted on 2026-11-24. Amends the roadmap after M3; ADR-0003
stands. Roadmap: [`docs/ROADMAP.md`](../ROADMAP.md) (revision 2).

### Context
M1 to M3 were evidenced within two days of ADR-0003, which confirms that
direction. Their gates, however, check only what CI can observe. The
published game runs, but it is all grass and wireframes, has no sound, has
been tested only in headless Chromium, and is about 96 MB before
compression. Download size, readability and multiplayer feasibility were
scheduled late (old M4, M5 and M6), although they decide whether anyone plays
or the plan holds. The frozen legacy demos still ship in the public site and
run in per-PR CI.

### Decision
1. Gates have up to three parts: CI, budget and **player** (a recorded
   playtest of the published site by at least three people new to the
   project). A milestone with a player part is not done on CI alone.
2. Reorder after M3: M4 load, budgets and browser reach; M5 readable
   vertical slice (real theater, final art for the minimum roster, UI-B to
   UI-E, sound); M6 persistence and controls (parallel with M5); S1 a
   multiplayer spike any time after M3; M7 game design and content; M8
   multiplayer; M9 release.
3. Remove the legacy demos, their workflows and their scripts in M3 instead
   of keeping them frozen.
4. Size milestones in agent sessions, not calendar weeks.
5. Add a Design track that owns faction identity, balance targets and AI
   difficulty, measured by an AI-versus-AI balance job.

### Consequences
- Budgets move from a release concern to the first post-M3 milestone.
- The UI track is folded into M5 and no longer runs open-ended.
- An engine change for an alternative order scheme is accepted in principle
  (M6), still guarded and justified per ADR-0003.
- Playtests need people outside the project; the owner arranges them.


## ADR-0005: M5 slice: minimum roster, generated art and sound, OpenAL audio
**Status:** Accepted on 2026-11-26. Implements roadmap M5; ADR-0003 stands.

### Context
M5 asks for a game a stranger can read: final art for a minimum roster, a
real temperate theater, the command interface, sound and onboarding text,
with a CI gate that no wireframe is drawn in a scripted match. The stock
rules let the computer build about 30 object types (helipads, repair bays,
advanced power, heavy tanks, grenadiers...), so a skirmish would always show
wireframes; and each side owns only part of the minimum roster.

### Decision
1. **Minimum roster in the browser build.** `WC_MINIMUM_ROSTER` (set only for
   the Emscripten target) makes exactly the roster buildable, by both sides:
   power plant, refinery, barracks, vehicle factory, guard tower, harvester,
   rifle infantry, light vehicle and medium tank; the construction yard comes
   from the mobile base vehicle as before (`browser/engine/roster.cpp`).
   Every other source of units stays inside the roster too: starting units,
   crews leaving a construction yard (no engineer) or an unarmed vehicle
   (riflemen, not civilians), and crates, which are not placed. Native
   builds keep the stock rules.
   M7 widens the roster as content arrives.
2. **Art is generated from code, not drawn by hand.** `tools/content/art/`
   ray-traces small models (boxes, wedges, cylinders, spheres) into
   palette-indexed frames for every facing and animation frame the engine
   indexes; effects, terrain and the command bar are procedural. All of it
   is original and CC0, deterministic, and built in CI. The palette is
   redesigned around named ramps, and each house remap table's targets get
   that house's colour ramp, so house colours are real colours.
3. **Terrain passability is the engine's.** The template table is extracted
   from `cdata.cpp` (`templates.json`, checked for staleness), and each
   template is painted from its own land mask, so what a player sees is
   what units can cross.
4. **Audio uses the engine's OpenAL backend on Emscripten's OpenAL**, which
   runs on Web Audio, instead of a new SDL2 audio backend: the engine
   already has a working OpenAL path, and Emscripten's resumes the audio
   context on the first click. The page puts a master gain in front of every
   context for mute and volume (remembered in localStorage).
5. **Voices are synthesised with flite** (CMU; its voices allow free use and
   redistribution) at pack-build time; effects are synthesised in Node. The
   pack build needs `flite` installed.
6. **CI gate:** the engine logs the first draw of every file
   (`[asset-draw]`, `WC_ASSET_AUDIT`), and every scripted match fails if a
   file generated by `wireframes.js` was drawn. The default skirmish job also
   fails unless sound played after the first click.

### Consequences
- The art is consistent and cheap to change, but it is "programmer art" by
  design; human-authored art can replace any file later under the same
  contracts.
- The first visit grows by about 1.2 MB (sound) and stays well inside the
  15 MB budget.
- Both factions share one roster until M7 gives them distinct units.

### Addendum (2026-11-26): readable menus and the power gauge
Owner feedback: the menus were hard to read and the power gauge came and went.
- **Font.** Every font file now uses an original proportional face with
  lower case and baked shadow and outline pixels (`tools/content/art/font.js`)
  instead of the M2 5x7 capitals-only face.
- **Dialog style.** `WC_BROWSER_UI` (browser build only) routes `Draw_Box`
  to `browser/engine/ui_style.cpp`: steel panels with a teal inner edge,
  bevelled buttons that light up when pressed, dark list wells. Layout is
  unchanged. The dialog palette entries are retuned, and generated labels
  read "Side:", "Select map", "Crystal regrows" (no franchise term).
- **Power gauge.** The sidebar redraws its panels without redrawing the
  gauge (sidebar.cpp:767-806), so the panels now leave the gauge channel
  transparent; the gauge frames reach the bottom of the screen.
The look is a step toward the owner's reference mock-up, not a copy of it:
the engine keeps its own dialog layouts and 640x400 resolution.

### Addendum (2026-11-26): skirmish dialog layout (UI-F)
The owner approved the full mock-up look ("I would like the full look"),
which is the approval UI-F needed. Under `WC_BROWSER_UI` the skirmish setup
dialog (`tiberiandawn/nulldlg.cpp`) takes its geometry from
`Browser_Skirmish_Layout` (`browser/engine/ui_style.cpp`): headed sections
(PLAYER NAME, SIDE, COLOR, SELECT MAP, DIFFICULTY), a wide map list, labelled
gauges with value wells, and large OK >> / CANCEL buttons. Difficulty is
three EASY / NORMAL / HARD buttons that set the stock difficulty value; the
option list keeps Bases and Crystal regrows (crates and capture-the-flag are
off, outside the minimum roster). Native builds keep the stock dialog. The
dialog prints its button and list positions (`[browser-event]
skirmish-dialog`) so the browser tests click the real controls.

### Addendum (2026-12-02): comms centre and walls; full tech tree switch
The owner's playtest found the game hard to judge without the radar and
walls, which change how a match plays. The owner chose final art for the
three structures plus a test switch for the rest of the tree.
- **Roster.** The comms centre (`HQ`, which switches the sidebar radar on),
  the sandbag wall (`SBAG`) and the concrete wall (`BRIK`) join
  `RosterBuildings` in `roster.cpp`, each with final art
  (`tools/content/art/models.js`: `commsCenter`, `sandbagWall`,
  `concreteWall`), HD sheets and cameos. Stock rules stand: the comms centre
  needs a refinery and drains 40 power; walls are built as structures and
  become ownerless overlays (`cell.cpp` `Wall_Update`), so their art carries
  no house colour. The roster is now fourteen objects the player can name.
  The engine's foundation for the comms centre (`ComList`) occupies its
  north-west, south-west and south-east cells; the north-east cell is
  overlap only, so its art keeps that corner bare and the radar tower stands
  in the north-west cell.
- **Full tech tree.** `[Options] FullTechTree` in `conquer.ini`, set from
  the play view's Settings and off by default, makes
  `Browser_Apply_Roster()` keep the stock tech tree and its faction split
  (Aster builds the stock "good guy" types, Forge the "bad guy" ones; the
  owner chose the split). Types without final art draw their wireframe
  placeholders. Every CI match job fails on a wireframe draw, so CI never
  turns it on; `settings-match` checks that the switch writes the file both
  ways and that the engine reads it. The other `WC_MINIMUM_ROSTER` limits
  (starting units, crews, no crates) still apply.
- **Saves keep their tech tree.** The type tables are not part of a save,
  so the mode is: `roster.cpp` keeps the stock build rules and can switch
  either way (`Browser_Set_Roster`), the save session block (ADR-0007,
  block version 2) records the mode in force, and a load restores it,
  whatever Settings say then. A new match takes the Settings value
  (`Select_Game`, `init.cpp`). `save-match` loads a minimum-roster save on a
  page started with the switch on; `save-tree-match` starts with the switch
  on, saves, turns it off and loads; both check the restored mode and the
  count of buildable types (`[browser-event] roster mode=... buildable=...`).

## ADR-0006: HD sprite layer over the 640x400 engine
**Status:** Accepted on 2026-11-27 (owner chose option 3 of the M5 resolution
review). Roadmap: HD track.

### Context
The engine draws one 640x400, 8-bit page with 24-pixel cells
(`ICON_PIXEL_W`, display.h:41), and the browser stretches it. Sprite detail is
capped by those cells: 32x32 vehicles, 24x24 infantry, 48-72 px structures.
The art generator can already render any frame at any scale. The options
reviewed were (1) a larger logical screen, which shows more map at the same
detail; (2) 48-pixel cells, which breaks the 256-lepton cell arithmetic in
about 60 places and every layout and art contract; and (3) an HD sprite
layer at presentation time, the route the engine's own `REMASTER_BUILD`
intercepts (`DLL_Draw_Intercept`, conquer.cpp) were made for.

### Decision
1. **The game keeps its logical resolution.** Rules, coordinates, input,
   layouts and the 1x art stay as they are; the 1x frames remain the
   fallback and what the CI draw audit checks.
2. **`WC_HD` (Emscripten only, needs `WC_ASSET_AUDIT`)** presents the page at
   `[Video] HDScale` times its size (default 2 in the browser; 1 turns it
   off), with the window grown to match.
3. **Capture.** `CC_Draw_Shape` records each tactical-map and sidebar blit
   of a file that has an HD sheet (and each translucent `SHAPE_GHOST` blit,
   such as the build clock, from its own logical frame): file (named through the MIX loader registry), frame,
   page rectangle, remap and shadow tables, and the page pixels just before
   and just after the blit (`common/hdlayer.cpp`). A tactical redraw clears
   the records, and with HD on every tactical redraw is complete (no scroll
   copy or partial cell redraw), so the records always describe the page.
   A sidebar column forgets the records in its area before it redraws.
4. **Compose.** At presentation the page is scaled up in palette indices and
   each record is repainted from its HD frame wherever the page still holds
   what its blit left. Later draws (shroud, pips, health bars, text, other
   sprites) changed those pixels, so they stay on top with no draw list.
   A record drawn over another passes the pixel down when its "before" is
   the lower record's "after", so a unit's transparent HD pixels show the
   terrain tile under it in HD, and the clock darkens the HD cameo.
   Shadow pixels use the blit's own ghost table on the HD pixel under the
   sprite, house colour its remap table, as the 8-bit blitter does.
   The software cursor is drawn after, scaled.
5. **HD sheets** (`NAME.HD2`, `tools/content/art/hd.js`): every frame of
   `NAME.SHP` rendered at the scale, same palette and frame order, run-length
   coded. A sheet is used only if its scale and frame size match.

### Consequences
- An unrecorded opaque draw between two recorded ones ends the chain: the
  lower sprite shows at 1x where they overlap.
- With HD on, the tactical view is fully redrawn whenever it is redrawn at
  all; the cost is small at 640x400 but is measured by the budget job.
- HD sheets add download size (the medium tank at 2x is 66 KB); the whole
  roster must stay inside the M4 budget.
- Sidebar chrome, dialogs and text stay 1x (pixel art, scaled); the build
  cameos are recorded in the sidebar window.

## ADR-0007: Skirmish saves through the engine's own save and load
**Status:** Accepted on 2026-12-01 (owner accepted the recommended options in
the M6/M7 readiness review). Roadmap: M6 "Saves". ADR-0003 stands: the engine
saves and restores the game; the page only stores and moves files.

### Context
Skirmish is the only mode the site offers, and the stock engine cannot save
it:
- **The menu.** `GameOptionsClass::Process` drops Load, Save and Restate
  unless `GameToPlay == GAME_NORMAL` (`tiberiandawn/goptions.cpp:120`).
- **The file.** `Save_Misc_Values` stores the scenario, difficulty, frame
  and waypoints, but not the skirmish session: `GameToPlay`, `ScenPlayer`,
  the `MPlayer*` values (player and AI house counts, colours, bases,
  credits, crystal) or `Special.IsTGrowth`/`IsTSpread`. `Load_Game` fixes up
  the skirmish houses from the *current* `MPlayerCount + MPlayerGhosts`
  (`saveload.cpp:505`) and resets `ScenPlayer` from the player's house
  (`saveload.cpp:925-945`). After a page reload those globals hold
  main-menu values, so a loaded match would fix up the wrong houses, judge
  win and loss as a campaign mission and could switch crystal regrowth.
- **Precedents in this repository.** Red Alert writes a flag and a session
  block into its saves (`redalert/saveload.cpp:276`,
  `Save_MPlayer_Values`). The Remastered TD build reads its own block before
  anything else (`saveload.cpp:339-348`, `DLLLoad`), and its `CNC_Save_Load`
  sets `GameToPlay` before calling `Load_Game` (`dllinterface.cpp`).
- **Storage.** `/game/user` is the engine's user path in the browser
  (`common/paths_posix.cpp:218`). The page already mounts it on IDBFS and
  syncs it every 15 s and when the tab is hidden (`shell.html:555-580`).
- **Versioning.** `SAVEGAME_VERSION` (`saveload.cpp:55`) is a *sum* of class
  sizes, so two layout changes can cancel out and pass the check.

### Decision
1. **Engine saves in skirmish.** `WC_SKIRMISH_SAVES` (set only for the
   Emscripten target in `tiberiandawn/CMakeLists.txt`, beside
   `WC_BROWSER_UI`) enables skirmish saves. Native builds keep the stock
   behaviour and file format.
2. **Menus.** Under the macro, the in-game options menu shows Load and Save
   in `GAME_SKIRMISH`. Restate stays hidden and Delete stays Resign. The main
   menu's existing Load (`init.cpp:1075`) loads campaign and skirmish saves
   alike.
3. **Session block inside the save.** Every save written by a build with
   the macro carries a block directly after the version word. The save list
   (`Get_Savefile_Info`, which reads only the header and version) is
   unchanged. The block holds:
   - a magic tag (`WCSV`), a block version and the block's byte length;
   - the build identity (decision 4);
   - `GameToPlay`, `ScenPlayer`, `Special.IsTGrowth`, `Special.IsTSpread`
     and `Special.IsCaptureTheFlag`;
   - the skirmish values: `MPlayerCount`, `MPlayerGhosts`, `MPlayerBases`,
     `MPlayerCredits`, `MPlayerTiberium`, `MPlayerGoodies`,
     `MPlayerColorIdx`, `MPlayerHouse`, `MPlayerLocalID`, `MPlayerID[]`,
     `MPlayerHouses[]` and `MPlayerNames[]`.

   `Load_Game` reads the version and the block **before** `Clear_Scenario`
   and sets these globals first, so clearing the scenario, loading the map
   and houses, and the post-load fixups all see the saved session. Under the
   macro `SAVEGAME_VERSION` adds a constant, so a build without the macro
   refuses these saves instead of misreading them, and the reverse.
   The implementing session traces every read of `MPlayer*` and `Special`
   in the game loop, the win and loss checks and the score screen, adds
   any value missing from this list, and records the final list in its
   session log.
4. **Build identity; saves from another build are refused.** The page
   passes `--save-id=<id>` to `main()`. The ID is the first 16 hex digits
   of the SHA-256 of `vanillatd.wasm`, then the first 16 of a SHA-256 over
   the sorted `data/` entries in `site.json` (path and SHA-256 of each). The
   block stores it, and a save whose ID differs is refused with the
   engine's obsolete-save message (`TXT_OBSOLETE_SAVEGAME`, given an
   authored label in `tools/content/boot-pack.js`). A deploy that changes
   neither the engine nor the data keeps saves loadable. There is no
   migration before 1.0; the play view says so beside the save buttons.
5. **Storage stays IDBFS.** The roadmap's OPFS is dropped: IDBFS is already
   mounted and works in Chromium, Firefox and WebKit, and OPFS would need
   WasmFS or a custom backend. After each save the engine logs
   `[browser-event] saved slot=N` and the page calls `FS.syncfs(false)` at
   once, so a reload straight after saving keeps the save. The 15 s and
   tab-hide syncs stay.
6. **Export and import.** The play view lists `/game/user/SAVEGAME.*`.
   Export downloads a save unchanged. Import writes a chosen file into a
   free slot in `/game/user` and syncs. The engine stays the only
   validator: an imported save from another build is refused when it is
   loaded.
7. **Autosave and resume (a later session, same format).** The page asks
   the engine to save into a reserved slot when the tab is hidden and every
   few minutes, through an exported request handled at the next frame
   boundary in the main loop (the `test_hooks.cpp` pattern; never from a
   JavaScript callback, see `cooperative.h`). A "Resume last match" button
   loads that slot. It is not part of the M6 gate.
8. **CI gate.** A `STOCK_SCENARIO_SAVE=1` mode in `check-stock-scenario.js`:
   1. Start the strict skirmish and place two structures.
   2. Save to slot 1 through the options menu with real input.
   3. Wait for the `saved` event and the sync, then reload the page.
   4. Load slot 1 from the main menu.
   5. Assert the same credits and structures, `GameToPlay` logged as
      skirmish, and the computer placing at least one more structure after
      the load.
   6. Restart the page with a different `--save-id` and assert the save is
      refused with the message, without a crash.

   Native CI (Linux, Windows, MinGW) stays green.

### Alternatives
- **Campaign-only saves:** no engine change, but nothing to save until M7
  delivers missions.
- **Snapshot WebAssembly memory from JavaScript:** about 100 MB per save,
  any engine update breaks it, the Asyncify stack makes it fragile, and it
  bypasses the engine (ADR-0003).
- **Sidecar file for the session:** the save and its sidecar can be
  separated on export, and the engine would need new calls to report and
  accept the values.
- **Block at the end of the file (Red Alert's order):** it would be read
  after the map and houses had loaded with the wrong globals.
- **OPFS:** needs WasmFS or a custom backend, for no benefit at save-file
  sizes.
- **Keeping old saves loadable across updates:** needs a frozen save format
  and versioned deploys; reconsider in M9 or after 1.0.

### Consequences
- Browser saves and native saves are different formats by design.
- Before 1.0, every engine or data change makes earlier saves unloadable.
- The computer player resumes its plan, because the stock code saves the
  houses and the AI base whole (`Houses.Save`, `Base.Save`); the CI gate
  checks that it keeps building.
- Saving and loading run inside the engine's dialogs and count against the
  250 ms stall budget, which the M6 modal-loop audit measures.
- Multiplayer saves (M8) are out of scope. The block's version field
  leaves room to add them.

### Addendum (2026-12-01): as implemented in M6a
- **Code.** `browser/engine/save_session.cpp` holds the block. The stock
  files change only under `WC_SKIRMISH_SAVES` or `__EMSCRIPTEN__`:
  `saveload.cpp` (block after the version word, read before
  `Clear_Scenario`, checked by `Get_Savefile_Info`), `goptions.cpp` (Load and
  Save in skirmish), `loaddlg.cpp`, `menus.cpp` and `startup.cpp` (test logs
  and `--save-id`).
- **Block contents (version 1),** traced from the skirmish dialog
  (`nulldlg.cpp`), the scenario loader and the score screen: `GameToPlay`,
  `ScenPlayer`, `Special`; `MPlayerCount`, `Ghosts`, `Bases`, `Credits`,
  `Tiberium`, `Goodies`, `UnitCount`, `ColorIdx`, `PrefColor`, `House`,
  `LocalID`, `Blitz`, `ObiWan`, `Solo`; `MPlayerID[]`, `MPlayerHouses[]`,
  `MPlayerNames[]`, `MPlayerName`; and the score tallies (`MPlayerScore[]`,
  `NumScores`, `GamesPlayed`, `CurGame`, `Winner`). The scenario list, colour
  tables and network settings are rebuilt at startup and are not saved.
- **Data digest.** The page hashes the file list in `pack.json` (path and
  SHA-256 of every data file) rather than the `data/` entries of
  `site.json`. They describe the same files, and `pack.json` exists on every
  page, including the CI test pages, which have no `site.json`. The engine
  hash comes from `site.json` where it exists; elsewhere the page hashes
  `vanillatd.wasm` itself.
- **Engine fix: music search.** Loading from the main menu queues the title
  theme (`init.cpp`), and with no music in the pack
  `ThemeClass::Next_Song` searched forever for an allowed theme, freezing
  the page (found with a debugger pause in the local build). Under
  `__EMSCRIPTEN__` it now returns `THEME_NONE` when no theme is allowed
  (`theme.cpp`).
- **Save list.** A skirmish save shows the side the player chose
  ("(Aster)" or "(Forge)") from the block, not the house in the header,
  which is a multiplayer house. Saves from another build are listed as
  "(Other version)" and refused with the authored message. Every text on
  the save and load screens now has an authored label
  (`tools/content/boot-pack.js`).
- **Input.** Enter in the save name field ends editing; it does not save.
  The test types the name and clicks the dialog's Save button, whose centre
  the dialog logs (`[browser-event] save-dialog ... ok=x,y`).
- **Test logs.** `[browser-event] main-menu`, `options-dialog`,
  `save-dialog`, `save-id`, `saved`/`loaded` (slot, mode, credits,
  structures) and `save-refused` (slot, reason).

## ADR-0008: Balance values come from RULES.INI (per-type overrides)
**Status:** Accepted on 2026-12-01 (owner chose option A in section 5.1 of
`docs/milestones/M6-M7-readiness-review.md`). Roadmap: M7. ADR-0003 stands:
the engine runs the rules; the data pack supplies the numbers.

### Context
- The M7 roadmap assumes "all tuning is data (INI and scenarios)". In this
  engine it is not. `RulesClass::Process` reads only the `[AI]`, `[IQ]` and
  difficulty sections (`[Easy]`, `[Normal]`, `[Difficult]`;
  `tiberiandawn/rules.cpp:257-264`, `:470-472`). Cost, strength, speed,
  armour, weapons, prerequisites and owners are compiled into `udata.cpp`,
  `idata.cpp`, `bdata.cpp` and `aadata.cpp`. Weapons and warheads are
  `const` arrays (`const.cpp:69`, `:103`; `externs.h:366-367`).
- The M7 balance harness needs many small, fast changes. Editing C++ for
  each one mixes design with engine work and needs an engine rebuild.
- Red Alert, in this repository, reads per-type INI sections
  (`Read_INI(CCINIClass&)` in `redalert/bdata.cpp`, `hdata.cpp` and
  others), so the idea and most key names have a precedent.
- In skirmish, each house's biases come from the house type it acts like
  (`house.cpp:245`): `GoodGuy` for Aster players, `BadGuy` for Forge.
- `roster.cpp` (ADR-0005) lets both houses build the whole roster; M7 needs
  a roster per faction.
- **Shadowing.** The browser pack ships no `RULES.INI`. When it is missing
  the engine writes a stock copy (`init.cpp:643-649`), and writes with
  relative names land in the user path (`common/cdfile.cpp:124`), which is
  `/game/user` on IndexedDB. The user path is searched first
  (`cdfile.cpp:148`). Once the pack ships a `RULES.INI`, a returning
  player's stale copy would override it.

### Decision
1. **A guarded reader.** `WC_TYPE_RULES` (set only for the Emscripten
   target in `tiberiandawn/CMakeLists.txt`, beside `WC_MINIMUM_ROSTER`)
   compiles `browser/engine/type_rules.cpp`. It reads the `RuleINI` the
   engine has already loaded (`init.cpp:472-475`) and applies the overrides
   once, right after `Browser_Apply_Roster()` (`init.cpp:577`). Native
   builds keep the compiled values and ignore these sections.
2. **Sections and keys (version 1).** Values not given keep their compiled
   values.
   - **Units, infantry, aircraft and buildings**, by their engine INI names
     (`[MTNK]`, `[E1]`, `[PROC]`...): `Cost`, `Strength`, `Armor` (none,
     wood, aluminum, steel, concrete), `Sight` (cells), `Speed` (the
     engine's 0-255 speed units), `Primary` and `Secondary` (a weapon
     section name or `none`), `Prerequisite` (building names), `TechLevel`
     and `Owner` (`GoodGuy`, `BadGuy`, or both).
   - Vehicles and aircraft also take `ROT`. Buildings also take `Power`,
     `Drain` and `Capacity`.
   - **Weapons**, by their enum names (`[WEAPON_RIFLE]`...): `Damage`
     (0-255), `ROF` (0-255 frames) and `Range` (cells, fractions allowed,
     stored as leptons).
   - **Warheads** (`[WARHEAD_SA]`...): `Spread`, and `Verses`, five
     percentages in armour order, stored with 0x100 as 100%.
   - **Faction biases**, `[GoodGuy]` and `[BadGuy]`: `FirePower`,
     `Groundspeed`, `Airspeed`, `Armor`, `ROF`, `Cost` and `BuildTime`,
     the same names the stock difficulty sections use. They multiply with
     the difficulty biases, as `Assign_Handicap` already does.

   Adding a key later is a C++ change plus an addendum to this ADR. The key
   list here is the contract.
3. **Per-faction rosters are data.** `roster.cpp` keeps deciding what can
   be built at all: only types with final art, the safety net behind the
   CI wireframe audit. `Owner=` in `RULES.INI`, applied after it, decides
   which faction builds each type. `Can_Build` checks ownership
   (`house.cpp:557`) against the producing building's `ActLike`
   (`building.cpp:2469`, `bdata.cpp:4153`), which is the faction of whoever
   built it, so this gives Aster and Forge separate rosters without new code
   paths. A captured factory keeps its original faction's list, as in the
   stock game.
4. **Writable tables.** Under the macro, `Weapons[]` and `Warheads[]` are
   defined without `const`: one macro spelling that means `const` in native
   builds and nothing in the browser build. Writing to a `const` object is
   undefined behaviour, and the optimiser may have folded its values. The
   type objects are changed the way `roster.cpp` already changes them,
   through `As_Reference`. After applying, the engine reads every changed
   value back through the normal accessors, logs it
   (`[browser-event] rules key=... value=...`), and logs
   `[browser-event] rules applied=N`.
5. **One source, read from the pack only.** The file lives in the
   repository as `game/content/rules/RULES.INI` (original, CC0,
   hand-edited). It is the single source for balance, difficulty and AI
   values. The pack build validates it and copies it loose into `/game`,
   like the scenario INI files, with a `PROVENANCE.json` entry. Under the
   macro the engine opens `RULES.INI` from the data path only and never
   writes the default copy, so a stale `/game/user/RULES.INI` can no longer
   override it. The page deletes that stale copy once.
   `RULES.INI` is part of the data digest in ADR-0007's save ID, so a
   balance change correctly makes earlier saves unloadable. M8 compares the
   same digest between players.
6. **Strict checking, twice.**
   - **At pack build:** a Node validator (`tools/content/rules.js`, tested
     by `test-rules.js`) fails the build on an unknown section or key, a
     value outside its C++ type's range, or an unknown weapon, building or
     house name.
   - **In the engine:** anything it cannot apply logs
     `[browser-event] rules-error section=... key=...`, and every match
     job fails on such a line, as it does on a wireframe draw.
7. **Baseline.** The implementing session writes the first `RULES.INI` with
   every version 1 key for the roster types at its compiled value, from a
   one-off engine dump that is not shipped. The faction design notes and
   balance passes then start from the real numbers.
8. **CI.**
   - The validator's unit tests.
   - In the strict skirmish: `rules applied` logged, zero `rules-error`
     lines, and every logged read-back value equal to the file.
   - A fixture pack with one changed `Cost` and one changed `Owner`, which
     the skirmish dialog's build list and the sidebar price must reflect.
   - Native CI (Linux, Windows, MinGW) stays green.

### Alternatives
- **Option B, editing the `*data.cpp` constants under a browser macro:** no
  new code path, but every balance change becomes an engine change and a
  rebuild.
- **Every field, Red Alert style:** too broad to validate and test; keys
  are added on demand by addendum.
- **Overrides in scenario INI files** (per-mission balance, Red Alert style):
  not now. The same reader can serve them later for campaign missions.
- **Unvalidated keys:** a typo would silently do nothing.

### Consequences
- Balance passes and the M7 harness change data only; locally a pack
  rebuild is enough.
- Browser and native builds can differ in balance, as they already differ
  in roster.
- A mistake in `RULES.INI` fails the pack build or the match jobs; it is
  never silently ignored.
- The AI follows the same numbers: its threat scoring (`techno.cpp:4764`,
  `:4812`) and production choices read the same fields.
- Weapons and warheads become writable globals in the browser build only.

### Addendum (2026-12-03): as implemented in M7a1
- **Owners survive the roster switch.** `Browser_Set_Roster()` (ADR-0005
  addendum 2026-12-02) restores the stock `Ownable` on every switch: at
  start-up, at each new match (`init.cpp` `Select_Game`) and at each load
  (`save_session.cpp`). Applying `Owner=` once (decision 1) would be undone
  by the first switch. The reader records each `Owner=` and
  `Browser_Set_Roster()` calls `Browser_Apply_Rule_Owners()` at the end of
  every switch, which logs the read-back again. The CI check takes the last
  logged value of each key.
- **`Owner=` shapes the minimum roster only.** With the full tech tree
  switch on (a test mode), the stock faction split stands and `Owner=` is
  ignored; the match test skips `Owner` read-back in that mode. Recommended
  default, pending the owner's confirmation at the playtest.
- **Prerequisites are limited to the first 32 building types.**
  `TechnoTypeClass::Pre` is a 32-bit field of `STRUCTF_` bits, so a
  building at index 32 or later (`defines.h` `StructType`) cannot be a
  prerequisite. The validator rejects one, and the engine logs
  `rules-error ... reason=not-a-prerequisite-building`.
- **Unknown sections are caught by the validator only.** `INIClass` cannot
  list section names, so the engine walks the sections it knows. A
  misspelt section name fails the pack build, never the match.
- **Read-back formats.** `Range` is logged in cells, `Verses` as
  percentages, faction biases to four decimal places, `Cost` from the type's
  own field (`Raw_Cost()` subtracts the free harvester for the refinery).
  The CI check compares numbers within the stored precision and lists as
  sets.
- **The baseline dump is local only.** `WC_TYPE_RULES_DUMP` (never set in
  CI or shipped builds) prints `[rules-dump]` lines; it produced the first
  `RULES.INI` (decision 7).
- **CI.** Every match job checks the read-back after the deploy
  (`check-stock-scenario.js`). The `rules-fixture` job runs the save flow
  on a pack with `[BRIK] Cost=123` and `[SBAG] Owner=BadGuy`
  (`node tools/content/rules.js fixture`), and checks that only Forge's
  build list has the sandbags, after the match starts and after the load
  (`[browser-event] build-list when=start|load`). The fixture updates
  `pack.json`, so the save ID follows the changed file (decision 5).
- **Stale copy.** The page deletes `/game/user/RULES.INI` (either case) each
  time it mounts the user path, not once: deleting a file that is not there
  costs nothing.

## ADR-0009: M6 input, tab handling and order scheme in the browser build
**Status:** Accepted on 2026-12-01 as part of implementing roadmap M6, which
the owner asked for. ADR-0003 stands: each engine edit below is the smallest
that delivers an M6 item, guarded so native builds keep stock behaviour.

### Context
M6 asks that no browser shortcut fires during play, that a hidden tab pauses
a single-player game and resumes cleanly, that every dialog stays within the
stall budget, that settings persist, and that players may choose
right-click orders. Building the M6 tests exposed three faults in the
browser build that no earlier test reached:
- **Showing a hidden tab again left the game out of focus.** SDL's
  Emscripten backend reports a hidden page as `SDL_WINDOWEVENT_HIDDEN`
  (`Focus_Loss`, `GameInFocus = false`) and a shown page only as
  `SDL_WINDOWEVENT_SHOWN`, which the engine ignored. With `GameInFocus`
  false every lock of the visible page fails (`gbuffer.cpp:273`), so after
  switching tabs and back the sidebar and every dialog stopped drawing.
- **The Audio dialog and every slider used shapes the pack did not have**
  (`BTN-PLH`, `BTN-STH`, `BTN-PLUS`, `BTN-MINS`), so their buttons were
  invisible.
- **Loading a save from the main menu froze the page** in
  `ThemeClass::Next_Song` (ADR-0007 addendum).

### Decision
1. **Browser shortcuts are the page's job** (`shell.html`). While the game
   has the keyboard (the canvas or the page body has focus, never a form
   field), the page prevents the browser's default action for F1-F11,
   Backspace, Tab, Page Up/Down, Home, End, `/` and `'` (Firefox quick find),
   Alt alone, Ctrl/Meta with letters used by browser commands, Ctrl/Meta
   with digits, `=` and `-`, and Alt with letters or digits. It also blocks
   Ctrl/Meta + wheel (zoom), the mouse back and forward buttons and
   middle-click autoscroll. The engine still receives every key: only the
   default action is prevented. Keys browsers never give to a page (Ctrl+W,
   Ctrl+T, Ctrl+N, Ctrl+Tab) are out of reach; Ctrl+Shift+number creates a
   group as Ctrl+number does (the engine's Ctrl wins, `conquer.cpp:497`),
   for browsers that keep Ctrl+number. A `beforeunload` prompt guards a
   running match.
2. **Pause while hidden.** The page sets `Module.WCPaused` on
   `visibilitychange` and suspends its audio contexts. `Main_Loop` reads the
   flag through `EM_JS` at the top of each frame
   (`browser/engine/browser_pause.cpp`); in a campaign or skirmish game a
   paused frame only yields. The engine never runs from a JavaScript
   callback, so the Asyncify stack is untouched, and the game paces one
   logic frame per loop, so nothing is replayed on return.
3. **Focus fix.** Under `__EMSCRIPTEN__`, `SDL_WINDOWEVENT_SHOWN` restores
   focus like `EXPOSED`, `RESTORED` and `FOCUS_GAINED`
   (`common/wwkeyboard_sdl2.cpp`).
4. **Right-click orders, off by default.** `[Options] RightClickOrders`
   (`Settings.Options`, read and written only in the browser build). Under
   `WC_BROWSER_UI`, `TacticalClass::Action` (`display.cpp`) turns a right
   press into the order a classic left click would give at that spot (the
   action the cursor already shows), and a left click that would have been
   an order into a selection of the object there, or a cleared selection on
   open ground. Box selection and the placement, repair, sell and targeting
   modes keep the classic buttons, so a right click still cancels them. The
   Remastered DLL has no such logic to reuse; its client did this.
5. **Settings live in `conquer.ini`** in `/game/user` (IndexedDB), the file
   the engine already reads at start. The play view's Settings panel edits
   it before Play and is locked during a match, so the engine (which writes
   the file when the options menu closes) and the page never write it at
   the same time. It sets the order scheme, scroll speed (`ScrollRate`), HD
   sprites (`[Video] HDScale`, which closes the HD track's setting item)
   and key bindings (`[SDLHotkeys]`; engine key codes are SDL scancodes,
   which follow `KeyboardEvent.code`). The game size is the page's own
   (localStorage). Volume stays with the page's sound controls (ADR-0005).
6. **Missing UI art is drawn**, not classified optional: play, stop and the
   slider ends (`tools/content/art/ui.js`, listed in `requirements.json`).
7. **Test logs** (`__EMSCRIPTEN__`): `[browser-event] dialog name=...` when
   the controls, video, audio, confirmation and surrender dialogs open (with
   the controls dialog's button centres), `paused`/`resumed frame=N`,
   `settings ...` (what the engine read), `right-click-order` and
   `left-click select|deselect`.

### Consequences
- The CI jobs `input-match` (shortcuts, pause, dialog stalls, leave prompt),
  `save-match` (ADR-0007), the settings test and the nightly-style `soak`
  (10 minutes, heap growth at most 5%) cover M6.
- Stock behaviour the tests now rely on: Audio returns to the options menu,
  not to Controls; the options menu closes after the resign question;
  Tab toggles the sidebar (`sidebar.cpp:873`).
- Changing a setting during a match needs a reload (save first).

## ADR-0010: The Crystal Cart, a refinery shuttle in the browser build
**Status:** Accepted on 2026-12-02. The owner chose to keep the cart (merged
in PR #83 without a decision record), to guard it and to record it here, as
proposed in `docs/milestones/M6-M7-next-steps.md` section 2.3. ADR-0003
stands; this is a case-by-case exception to its "engine changes only for the
platform or a data format" rule, made by the owner.

### Context
- PR #83 added a new unit type, `UNIT_TIBERIUM_CART` (`TCAR`, "Crystal
  Cart"), and its behaviour to the engine: each new refinery delivers a free
  cart with its harvester; a cart drives alongside a harvester that is at
  least 75% full, matches its speed, takes its load and unloads at the
  refinery like a harvester; players can build more at the Vehicle Factory
  (800 credits, needs a refinery). In skirmish the AI never builds carts
  (`AI_Unit` skips them) but receives the free ones.
- It was switched off only at run time, where the data pack has no `TCAR`
  art. The enum entry applied to every build, so in native builds
  `UNIT_COUNT` grew, which resizes `HouseClass` (`house.h`: `UnitTotals`,
  `DestroyedUnits`, `UQuantity`) and changes `SAVEGAME_VERSION`
  (`saveload.cpp`): native saves from earlier builds were refused. Agent
  guide rule 4 asks for engine-behaviour changes behind a narrowly named
  macro, and the roadmap's definition of done for engine changes guarded so
  native builds keep stock behaviour.
- It is a design feature, not a platform or data-format need, and it
  changes the economy of both sides before the M7 balance harness exists.

### Decision
1. **Keep the cart** as a World-Conquer design feature of the browser build.
2. **Guard it with `WC_CRYSTAL_CART`**, set only for the Emscripten target in
   `tiberiandawn/CMakeLists.txt`, beside `WC_MINIMUM_ROSTER`. Under the
   macro: the enum entry, the type object and its `Pointers` entry
   (`udata.cpp`), the roster entry (`roster.cpp`), the cart methods
   (`unit.h`, `unit.cpp`), and every block that exists only for the cart.
   Conditions that also cover the harvester use
   `Is_Crystal_Cart(UnitType)` (`defines.h`), which is always false without
   the macro. Native and Remastered builds keep the stock unit table, save
   format and behaviour.
3. **The art check stays.** Under the macro, a data pack without `TCAR` art
   still neither builds nor delivers carts.
4. **Its values move to data with M7a.** Cost, strength, speed, owner and
   the rest are compiled in today (`udata.cpp`). The ADR-0008 baseline
   `RULES.INI` includes `[TCAR]`, so balance passes tune it like any other
   type. The behavioural constants (rendezvous at 75% of a load, two steps
   moved per transfer) stay in C++ until a balance pass needs them; adding
   them is an ADR-0008 addendum.
5. **It counts as roster.** Docs, the onboarding text and the playtest form
   list it with the M5 roster (eleven objects).

### Consequences
- The browser and native builds differ by one unit type, as they already
  differ in roster.
- The browser save format already included the type (ADR-0007's save ID
  refuses saves from other builds), so guarding it changes nothing for
  browser saves.
- `check-stock-scenario.js` requires the refinery to deliver both a
  harvester and a cart (`[browser-event] refinery-delivery`), so a build
  without the macro fails the browser jobs rather than silently dropping the
  cart.
- The harvest economy changed before any measurement. The M7 balance harness
  covers it; until then, record any observation in the faction notes.

### Addendum (2026-12-02): follow the nearest harvester; faster unloading
The owner's playtest asked for two changes, both under `WC_CRYSTAL_CART`:
- **No 75% threshold.** A cart follows the nearest of its house's
  harvesters at any load (`Cart_Pick_Harvester`: one no other cart follows
  first, then one carrying crystal, then the nearest) and takes crystal from
  any harvester within a cell and a half of it, not only the one it
  follows. It re-chooses only between moves, so its path is not cut short.
  It goes home when full, or when it carries crystal and no harvester is
  left to follow. A harvester with a cart in attendance fills, and drives
  home, less often; how much of the hauling the carts take is for the M7
  balance harness to measure.
- **1.4x unloading.** At the refinery a cart unloads 7 load steps for every
  5 of the refinery's unloading cycles, where a harvester unloads 5
  (`BuildingClass::Mission_Harvest`): a bail taken at a load of 0 or 3
  modulo 7 moves a second step. A full load of 28 takes 20 cycles instead
  of 28. The rule needs no new state, so the save layout is unchanged.
- **Hose.** The transfer and the hose drawing share one choice of source
  (`Cart_Source`): the hose runs to the harvester being emptied, only while
  the cart is collecting.
- **Evidence.** The refinery logs every bail in raw load steps
  (`[browser-event] refinery-bail ... steps=N left=M`), before silo space
  caps what reaches the house. In `stock-scenario`, right after the
  refinery delivers its units, CI-only test hooks (`test_hooks.cpp`,
  requests 4-6) hold the player's carts and give the harvester a full load,
  which must unload 28 steps in 28 bails; then release the carts and give a
  cart a full load, which must unload in 20. (A free cart would empty a
  full harvester waiting by a busy refinery.) `ai-match` requires the
  computer's carts to show two-step bails and its harvesters none of more
  than one step; a harvester that a cart emptied while it waited docks
  empty, a bail of zero steps.
Decision 4's constants become: no rendezvous threshold, two steps per
transfer, 1.4x unloading.

