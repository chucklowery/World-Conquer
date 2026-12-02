# M6 and M7 readiness review and next steps

**Reviewed:** 2026-12-01 at `vanilla` `444e277` (PR #81 merged). This is a
review and a plan only. It changes no code. Where it disagrees with
`docs/ROADMAP.md`, the roadmap still decides until the owner accepts the
changes proposed here.

> **Status update (2026-12-02):** M6 is merged, and the Crystal Cart
> (PR #83) has landed. For the current status and order of work, see
> [`M6-M7-next-steps.md`](M6-M7-next-steps.md). Sections 4.1–4.6 and
> 5.1–5.5 below remain the design reference.

## 1. Verdict

| Milestone | State | Can it start? |
| --- | --- | --- |
| M0–M4 | Done, with evidence lines | — |
| M5 | CI and budget gate evidenced. **Player gate not run** (`PLAYTESTS.md` is empty) | Owner action: run the playtest |
| HD track | 7 of 9 items done. The budget is half met (first visit fine; frame time with full redraws not measured in three browsers). No play-view toggle. No owner side-by-side sign-off | Two small items left; fold the toggle into M6 |
| **M6** | **Implemented (2026-12-01)**: saves (ADR-0007), input, tab pause, dialog audit, soak, settings and right-click orders (ADR-0009); see section 4.8 | CI evidence on `vanilla` and the M6 player gate remain |
| S1 | Not started | Yes, any time; nothing blocks it |
| **M7** | Planning only: the mobile roster plan (PR #77). Nothing implemented | **Not yet.** It waits on the M5 player gate, which the roadmap requires. (Where balance numbers live is decided: ADR-0008, section 5.1.) |

Five findings change the plan:

1. **The stock engine has no skirmish saves.** The options menu hides Load
   and Save unless `GameToPlay == GAME_NORMAL` (`tiberiandawn/goptions.cpp:120`),
   and the save file does not record the skirmish session (section 4.1).
   The M6 gate (save, reload the page, load) is the exact case that breaks.
2. **Unit balance is not data.** Vanilla TD's `RULES.INI` reader handles only
   the `[AI]`, `[IQ]` and difficulty sections (`tiberiandawn/rules.cpp:257-264`).
   Cost, strength, speed, weapons and prerequisites are compiled into
   `udata.cpp`, `idata.cpp`, `bdata.cpp`, `aadata.cpp` and `bbdata.cpp`.
   M7's premise ("all tuning is data") is false for this engine (section 5.1;
   decided by ADR-0008).
3. **CI on `vanilla` is not reliably green.** The browser workflow failed in
   4 of the last 11 runs, all from flaky tests. macOS has "failed" three
   runs in a row because GitHub had no runner for it (section 3).
4. **Each AI match takes 11–42 minutes in CI.** A 10-match-per-map balance
   harness is about 50 matches. It needs a speed-up hook and a scheduled
   job, not a per-PR job (section 5.4).
5. **Some M6 work is already done.** `/game/user` is already on IDBFS
   (IndexedDB), settings already live in `CONQUER.INI` there, hotkeys can
   already be remapped through INI, and dialog loops already yield to the
   browser. M6 is smaller than its item list suggests (section 4).

## 2. Where each milestone stands

### M5: readable vertical slice

- CI and budget evidence is recorded (browser CI 45861069057, budget
  45865249108). Art passes have continued since (PRs #68–#81), so the
  latest run is the better reference: the live site at `c755bac` (budget run
  46482007710) sends **8.44 MB** on a first visit (budget 15 MB) and reaches
  the menu in **4.6 / 4.6 / 6.0 s** (Chromium / Firefox / WebKit; budget
  8 s). A repeat visit sends 0 B and takes 0.5–1.2 s.
- Open: the **player gate**, which needs 3 outside testers on the published
  site using the protocol in `docs/browser/PLAYTESTS.md`. The roadmap also
  notes that the wireframe catalog's per-slot entries are not ticked.
- Risk: the art passes since d7a698e have no fresh evidence line. The
  latest green `vanilla` browser run (`c755bac`, run 46472284752) covers
  them, but the roadmap still cites the older run.

### HD track

- Done: the prototype, roster units and buildings, effects, terrain, shroud
  edges, CI `[hd-draw]` audit, and cameos and sidebar.
- Open: (1) the **budget**. The first visit fits (8.44 MB with all
  sheets). Frame time with complete tactical redraws has not been measured
  in Firefox and WebKit. (2) **The HD setting.** The engine already
  reads `[Video] HDScale` (`common/settings.cpp:86`), but the play view has
  no control. This belongs in the M6 settings panel. (3) The owner's
  side-by-side sign-off.

### M6: persistence, controls and settings

No item is started. The table shows what the code already provides.

| Item | Already in place | Missing |
| --- | --- | --- |
| Saves | The engine's save and load (`tiberiandawn/saveload.cpp`). Saves go to the user path, `/game/user` (`common/paths_posix.cpp:218`, scanned by `loaddlg.cpp:613`). `shell.html:555-580` mounts that path on **IDBFS** and syncs every 15 s and when the tab is hidden | Load and Save are hidden in skirmish. No session state is saved. No sync right after a save. No export or import. No pack-SHA check |
| Modal-loop audit | Every dialog loop reaches `Frame_Limiter()`, which yields (`common/framelimit.cpp:26`; e.g. `goptions.cpp:470`, `loaddlg.cpp:521`, `msgbox.cpp:422`). The page watchdog records stalls (`WCWatchdog`) | A test that opens each dialog and the save and load paths and asserts no stall over 250 ms. `Save_Game` and `Load_Game` run without yielding and are the likely offenders |
| Input conflicts | Blocked on the canvas: the context menu, arrow keys and Space; F12 and Alt+Enter go to full screen (`shell.html:306-333`) | Ctrl+wheel and pinch zoom, F1/F3/F5/F6/F7/F10/F11, Ctrl+S/P/F/D/R, Alt (menu bar), Firefox quick find (`/` and `'`), Backspace. No `beforeunload` guard during a match. Ctrl+0–9 team keys (`conquer.cpp:772`) need an alternative where the browser keeps them |
| Order scheme | TD has only the classic left-click scheme. The Remastered DLL path already has modern right-click handling to port (`dllinterface.cpp:3621`, `INPUT_REQUEST_MOUSE_RIGHT_CLICK`) | The option, behind a setting |
| Settings | `CONQUER.INI` in `/game/user` (IDBFS) already holds volume, scroll rate, hotkeys (`[Hotkeys]`, `options.cpp:582`) and video settings (`settings.cpp`). Mute and volume are also kept in localStorage (`shell.html:145-153`). Full screen is done (PR #72) | A play-view settings panel that writes `CONQUER.INI` before `callMain`; the HD toggle; UI scale |
| Tab handling | The shell only logs `tab hidden; no stock pause API exposed` (`shell.html:357-359`). SDL focus events call `Focus_Loss`/`Focus_Restore` (`wwkeyboard_sdl2.cpp:98-105`) | An exported pause call (`__EMSCRIPTEN__`-guarded) that the main loop honours in single player. Until then, a hidden tab crawls at the browser's throttled timer rate instead of pausing |
| 10-minute soak | `STOCK_SCENARIO_OBSERVE_MINUTES` exists in `check-stock-scenario.js`. Heap was flat over 2 minutes in M2 | A soak job (manual or nightly) that asserts heap growth of 5% or less over 10 minutes |

### M7: game design and content depth

| Item | State |
| --- | --- |
| Faction identity | `R05_ORIGINAL_FACTIONS.md` covers art direction only, with no strengths or weaknesses. Both factions share one roster by design (ADR-0005; `roster.cpp` sets `Ownable \|= GOOD\|BAD`) |
| Roster expansion | `M7_MOBILE_ROSTER.md` plans 42 new mobile types in phases 0–6. None is implemented. The buildings that produce them (Hand, Airstrip, Comms, Repair, Helipad...) are a "companion effort" with no plan yet |
| AI difficulty | **Mostly there.** UI-F added EASY / NORMAL / HARD (`nulldlg.cpp:381-383`). They set `Scen.Difficulty`/`CDifficulty` (`nulldlg.cpp:1036-1059`), which feed house handicaps and `Rule.Diff` biases (`house.cpp:246`). `RULES.INI` can tune those biases (`rules.cpp:194-205`). Nothing tests whether the three levels actually play differently, and the pack ships no `RULES.INI` |
| Balance harness | None. `ai-match` is an idle human against the AI. No hook makes both sides computer players |
| Maps | 3 of 5. The generator accepts only `TEMPERATE` (`tools/content/scenario.js:20`) and supports ponds, ridges, roads and tree lines. A river crossing needs bridge templates painted; an island map needs water units (roster phase 5) |
| Campaign | None. This needs the `GAME_NORMAL` path (choosing a side, `SCG`/`SCB` scenario names, briefings, possibly missing movies) and trigger and team-type authoring that `scenario.js` cannot emit yet. Campaign missions use `GAME_NORMAL`, so stock save and load work there |
| Accessibility | None. Colour-blind-safe remaps would go in `tools/content/art/palette.js` house ramps. Captions can reuse the text flite speaks from (`tools/content/sound.js`). UI scale is shared with M6 |

## 3. Repository health (fix before M6/M7 add more tests)

1. **Flaky `ai-match (map row 2)`, Long Valley.** "The MCV could not be
   deployed" at `cc1dbc2` (job 141924808942) and `32588a3`, after PR #75
   tried to fix edge starts. M6 adds save/reload and soak tests on the same
   harness, so fix this first. **Fixed (2026-12-01):** the cause was the
   test's retry moves, fixed offsets towards the map centre. From Long
   Valley's edge slots they all ended on the central crystal field or the
   pond's beach. Retries now drive to sites chosen from the map's own
   terrain (`browser/engine/deploy-sites.js`, tested by
   `test-deploy-sites.js` against the CI history of 523 deploy attempts).
2. **Flaky Firefox `browser-reach`**: "The harvester did not deliver a load"
   (runs 46202822965 and 46202808209 on 2026-11-28). It has not happened
   since the pack-loader change (PR #70). Watch it; don't fix it blind.
3. **macOS runs show red with no code fault.** Runs 46472284747,
   46449308044 and 46438933002 were cancelled because no runner picked
   the jobs up ("not acquired by Runner… capacity constraints"). The matrix
   runs four `macos-15` arm64 jobs one at a time (`max-parallel: 1`), so it
   queues for up to an hour. **Decision (2026-12-01):** macOS CI is paused.
   `macos.yml` now runs only on manual dispatch, so pull requests and
   pushes no longer build or publish macOS. The last macOS zips (`444e277`)
   stay in the `latest` release until they are deleted or a build replaces
   them. M9 branch protection must not require macOS while it is paused.
4. **Docs drift.** `docs/milestones/README.md` still says "M2c in progress",
   has no M3–M7 rows, and its prompt targets M2. The "Current state
   (2026-11-24)" section of `docs/ROADMAP.md` predates M4, M5 and HD.
   `BROWSER_PORT.md` is dated 2026-11-24. `docs/browser/BACKLOG.md` says
   Issues are disabled, but the repository has them enabled.
5. **Stale open PRs** that the roadmap has superseded, for the owner to close:
   #7 (TI importer), #55 (R20 evidence), #62 (M3 evidence, merged
   elsewhere in #66), #64 and #65 (UI-A to UI-F, delivered inside M5).
6. **Budget headroom for M7.** 8.44 MB of the 15 MB first visit is used,
   with `vanillatd.wasm` (4.15 MB) as the largest part. Art is cheap: the
   18 HD roster sheets are about 0.2 MB gzipped. The raw size is the
   constraint: 78.7 MB unpacks into MEMFS and the heap is about 100 MB. Add a
   heap figure to the budget job before the roster grows.

## 4. M6 guide

### 4.1 Saves: an engine change, so an ADR first

What is missing, and why:

- **The menu.** `GameOptionsClass::Process` drops Load, Save and Restate
  when `GameToPlay != GAME_NORMAL` (`goptions.cpp:120`). Skirmish is
  `GAME_SKIRMISH`, the only mode the site offers.
- **Session state.** `Save_Misc_Values` stores the scenario, difficulty,
  frame and waypoints. It does not store `GameToPlay`, `ScenPlayer`,
  `MPlayerCount`, `MPlayerGhosts`, bases, crystal regrowth or colours.
  `Load_Game` then fixes up skirmish houses from the *current*
  `MPlayerCount + MPlayerGhosts` (`saveload.cpp:505`) and resets
  `ScenPlayer` from the player's house (`saveload.cpp:925-945`). After a
  page reload those globals hold main-menu values.
- **The precedent.** The Remastered DLL's `CNC_Save_Load`
  (`dllinterface.cpp`, around line 1750) sets `GameToPlay` and `ScenPlayer`
  *before* `Load_Game` to load multiplayer saves. The browser needs the same
  thing, with the extra values written as well.

**Decided: [ADR-0007](../browser/DECISIONS.md#adr-0007-skirmish-saves-through-the-engines-own-save-and-load)**
(accepted 2026-12-01). In short:

1. `WC_SKIRMISH_SAVES` (browser build only) shows Load and Save in skirmish.
2. The skirmish session goes into a versioned block inside the save,
   directly after the version word. `Load_Game` reads it before
   `Clear_Scenario`, so every later step sees the saved session. No sidecar
   file.
3. The page passes a save ID (engine hash plus data digest from
   `site.json`). A save from another build is refused with the obsolete-save
   message. No migration before 1.0.
4. Storage stays IDBFS, with a sync straight after each save. The play view
   gets export and import.
5. Autosave and "Resume last match" come in a later session, in the same
   format.

The CI gate test (`STOCK_SCENARIO_SAVE=1`) is specified in the ADR,
decision 8: save, reload the page, load, then assert the same credits and
structures, skirmish mode, the AI still building, and refusal of a save
from another build.

### 4.2 Modal-loop audit

This is mostly measurement, because the dialog loops already yield.
Add a scripted pass that opens every dialog reachable in a skirmish: options,
game controls, sound, visual, save, load, delete, surrender and each message
box. It asserts `WCWatchdog.maxStallMs <= 250` for each. If `Save_Game` or
`Load_Game` stalls, add `Browser_Cooperative_Yield()` at their existing
`Call_Back()` points, under `__EMSCRIPTEN__`.

### 4.3 Browser input conflicts

- Block in the shell during play (`body[data-mode=game]`, capture phase):
  Ctrl and Meta + wheel (`wheel` listener with `passive:false`), touch-pad
  pinch, F1–F11 (except what the engine binds), Ctrl+S/P/F/D/R/U, Alt
  alone (Firefox and Windows menu bar), Backspace, `/` and `'`.
- Add a `beforeunload` prompt only while a match is running.
- Some keys cannot be blocked: Ctrl+W/T/N/Tab everywhere, and on some
  browsers Ctrl+1–9. The Keyboard Lock API works only in Chromium full
  screen. The test must record which keys each browser lets through. Where
  the browser keeps Ctrl+number, offer an alternative modifier for creating
  a team (a `[Hotkeys]` entry; the engine already makes team keys
  remappable through `Options.KeyTeam1..10`).
- Test: for each key in the table, dispatch it with Playwright in each
  browser, then assert the URL, scroll position and zoom are unchanged and
  the engine received the key where it should.

### 4.4 Order scheme

Port the Remastered right-click logic (`dllinterface.cpp:3621`) into the
normal mouse path behind `[Options] RightClickOrders=1`, under
`WC_BROWSER_UI`. The default stays classic. Justify it in the ADR. Test:
with the option on, a right-click on the ground moves the selection and a
left-click selects only.

### 4.5 Settings and tab handling

- **Settings panel** in the play view, outside the canvas. It writes
  `CONQUER.INI` before `callMain`: HD on/off (`[Video] HDScale`, which
  closes the HD track item), scroll speed, volume (one source of truth;
  retire the localStorage copy or mirror it), the order scheme, team
  modifier, and UI scale (CSS only). Settings changed in a match take effect
  on the next start unless the engine's own dialogs already apply them.
- **Pause.** Export `Browser_Set_Paused(int)` (`__EMSCRIPTEN__` only). The
  game loop skips logic ticks while it is set, in `GAME_SKIRMISH` and
  `GAME_NORMAL` only. The shell calls it on `visibilitychange`. Test: hide
  the page (`page.evaluate` that overrides `document.hidden` and dispatches
  the event, or a second tab), wait 20 s, and assert the game frame count
  barely moved and nothing catches up on return.

### 4.6 Soak

Add a `soak` job (`workflow_dispatch` and nightly, not per-PR):
10 minutes in `ai-match`, with heap sampled every 30 s. It fails if heap
growth exceeds 5% or any stall exceeds 250 ms. This is the M6 CI gate's
second part and gives a frame-time figure the HD budget item can cite.

### 4.7 Proposed M6 sessions (3)

| Session | Scope | Gate |
| --- | --- | --- |
| **M6a** | Implement ADR-0007: skirmish save and load, the session block, the save ID, sync after save, export and import | ADR-0007 decision 8 test green on `vanilla` |
| **M6b** | Input conflicts, `beforeunload`, tab pause, modal-loop audit test, nightly soak | Key-conflict test in all three browsers; soak within 5% |
| **M6c** | Settings panel (HD toggle, scroll, volume, UI scale, key remap), order scheme option | Settings persist across reload; the right-click test passes |

The M6 player gate ("no lost input, no accidental navigation") rides on the
next playtest, so run M6b before the M7 playtest at the latest.

### 4.8 Status (2026-12-01)

M6a, M6b and M6c were done together on `claude/vibrant-archimedes-hjyfo8`,
built and tested locally first (Emscripten 3.1.68 from its official image).
New CI jobs: `save-match`, `input-match`, `settings-match` and, on pushes to
`vanilla` and manual runs, `soak`. Beyond the plan, the tests found and the
work fixed three faults players would have hit: a freeze when loading from
the main menu (music search), lost focus after switching browser tabs (no
sidebar or dialogs), and invisible audio and slider buttons. The roadmap's
M6 section records each item; its evidence line follows the first green
`vanilla` run.

## 5. M7 guide

### 5.1 Decision first: where do balance numbers live?

The roadmap expects data-only tuning, but the type tables are C++.
Options:

| Option | Pros | Cons |
| --- | --- | --- |
| **A. Per-type INI overrides** (recommended): a guarded `Read_INI` for a short key list, RA-style: `Cost`, `Strength`, `Speed`, `Sight`, `Primary`, `Secondary`, `Prerequisite`, `TechLevel`, `Owner`, and weapon `Damage`, `ROF`, `Range`, applied after `One_Time()` beside `Browser_Apply_Roster()` | The balance harness tunes `RULES.INI` in the pack without rebuilding the engine. Upstream-friendly; native builds unaffected | One engine session. The parser must reject unknown keys loudly |
| B. Edit the `*data.cpp` constants under a browser macro | No new code path | Every balance change rebuilds the engine. Diffs mix engine and design work |

**Decided: option A,
[ADR-0008](../browser/DECISIONS.md#adr-0008-balance-values-come-from-rulesini-per-type-overrides)**
(accepted 2026-12-01). Per-faction rosters come with it: `roster.cpp`
keeps the art-backed allowlist, and `Owner=` in `RULES.INI` decides which
faction builds each type. The ADR also closes a trap found while writing
it: the engine dumps a stock `RULES.INI` into `/game/user` when none
exists, and the user path is searched first, so the browser build will
read `RULES.INI` from the pack only.

### 5.2 Scope the gate to something finishable

`M7_MOBILE_ROSTER.md` covers 42 types across six phases. That fits "M7
continues after 1.0", but it is not a gate. The roadmap's roster bullet
asks for "support units, an anti-armour and an anti-infantry option per
faction". **Recommend:** the M7 gate requires roster phase 1 only (E2, E3,
E4, E6, BGGY, BIKE, LTNK, plus HAND and AFLD, and C17 delivery), split
between the factions by the design notes. Phases 2–6 become post-gate
sessions.

Naming: every new type needs an authored label in
`tools/content/boot-pack.js` (`LABELS`). The franchise guard
(`test-boot-pack.js:48`) does not catch real-world designations, and today
`TXT_A10` and `TXT_C17` would ship as "A10" and "C17". Add original names,
and extend the guard with Apache, Chinook, Nikoomba and Visceroid. The
roster plan's source names (Moebius, Delphi, Chan...) are internal
references only.

### 5.3 Difficulty: close it early, it is nearly free

Ship a `RULES.INI` in the pack with explicit `[Easy]`, `[Normal]` and
`[Difficult]` biases, and record the values in the faction note. Add an
`ai-match` variant at EASY and at HARD and record the computer's build count
and time to kill the idle base. Evidence that the three levels differ meets
the roadmap item.

### 5.4 Balance harness

- **Both sides computer.** Add a test-hook request (the
  `browser/engine/test_hooks.cpp` pattern, inert without
  `--browser-test-hooks`) that hands the player's house to the AI
  (`IsHuman = false`, the IQ the skirmish uses, `IsBaseBuilding = true`).
  Alternatively, start with zero humans if the engine allows it.
- **Speed.** Matches take 11–42 minutes in real time (run 46472284752).
  Add a test-only speed-up (frame limiter off, the fastest game speed, and
  skip presentation every N frames). Measure the gain before sizing the
  matrix.
- **Volume.** With 2 factions, the gate's "pairing" is Aster against Forge
  (mirror matches are 50% by construction). That is 10 matches × 5 maps =
  50. Run a matrix on `workflow_dispatch` and a weekly schedule (the
  repository is public, so standard runners cost nothing). Write a JSON
  report with win rate, match length and units built, and a markdown summary.
- **Determinism.** Vary the random seed per match and record it, so any
  outlier can be replayed.

### 5.5 Maps 4 and 5, and the campaign

- Maps: extend `scenario.js` with river bands, bridge templates (check the
  land masks from `templates.json`) and expansion fields. Add a river
  crossing and an open map with expansions. Keep islands until water units
  exist.
- Campaign infrastructure, in order:
  1. Confirm the `GAME_NORMAL` path from the main menu runs on the pack:
     choose a side, missing movies skipped, `SCG01EA.INI` loaded.
  2. Extend `scenario.js` to emit `[Triggers]`, `[TeamTypes]`,
     `[CellTriggers]`, `[Base]` and `[Briefing]`.
  3. Write mission 1 (one mechanic, a briefing) and a scripted completion
     test, the way `win-match` works.

  Stock save and load work in `GAME_NORMAL`, so the M6 save test can
  cover missions for free.

### 5.6 Proposed M7 sessions (6, split as the roadmap requires)

| Session | Scope | Gate |
| --- | --- | --- |
| **M7a** | Implement ADR-0008: the reader, the validator, the baseline `RULES.INI` in the pack, per-faction `Owner=`. Difficulty evidence. A one-page design note per faction | ADR-0008 decision 8 checks; native and browser CI green; EASY and HARD measurably differ |
| **M7b** | Roster phase 1 for both factions: art and HD sheets, labels, HAND and AFLD, C17 delivery, AI production | No wireframe or HD-missing draws; each new unit produced by player and AI |
| **M7c** | Balance harness (AI against AI, speed-up, matrix job) and a first data-only balance pass | One full harness report |
| **M7d** | Maps 4 and 5 and generator features | `ai-match` green on all five |
| **M7e** | Campaign path, trigger and team authoring, mission 1, completion test | Mission 1 completed by a scripted run |
| **M7f** | Missions 2–3, accessibility (colour-blind remaps, COMMS captions, UI scale) | M7 CI gate; then the M7 playtest |

## 6. Recommended order

1. **Owner (a few minutes):** close PRs #7, #55, #62, #64 and #65.
   (Decided: macOS CI paused, section 3.3; ADR-0007 accepted, section 4.1;
   ADR-0008 accepted, section 5.1.)
2. **Owner:** run the M5 playtest on the published site, plus the HD
   side-by-side sign-off. This unblocks M7, and the answers will reorder M7
   priorities.
3. **Agent, in parallel with 2:** a short hygiene session: refresh
   `docs/milestones/README.md` and the roadmap's "Current state", and add
   the latest evidence for the post-d7a698e art passes. (The `ai-match`
   row 2 fix is done, section 3.1.) Then **M6a**.
4. **M6b, then M6c.** Optionally run **S1** (the multiplayer spike) beside
   them; it is independent and de-risks M8.
5. **M7a** once the playtest is in. Then
   M7b–M7f in order, with a playtest after M7f for both the M6 and M7
   player gates.

## 7. Session prompt template

Use the existing pattern from `docs/milestones/README.md`:

```text
You are working in the GitHub repository chucklowery/World-Conquer, branch
`vanilla`. Read docs/milestones/AGENT_GUIDE.md, docs/ROADMAP.md (M6 or M7
as relevant), ADR-0003 to ADR-0006 in docs/browser/DECISIONS.md, and
docs/milestones/M6-M7-readiness-review.md, completely.

Your task is session <S> only, as scoped in section 4.7 or 5.6 of the
readiness review. If its ADR is not accepted in DECISIONS.md, stop and
report it as blocked. Branch from the latest `vanilla`, open a draft PR
after the first working change, and keep a session log in
docs/browser/<M>_SESSION_LOG.md. Engine edits must be guarded
(__EMSCRIPTEN__, WC_BROWSER_UI or a named macro) and native CI must stay
green. Never add EA/Westwood data or trademarks. Finish with the
AGENT_GUIDE.md section 6 report and an Evidence or Progress line in the
roadmap.
```
