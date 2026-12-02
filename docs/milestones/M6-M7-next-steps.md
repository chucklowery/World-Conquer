# M6 and M7: status and next steps

**Reviewed:** 2026-12-02 at `vanilla` `a2ac8cf` (PR #83 merged). This
follows the [M6 and M7 readiness review](M6-M7-readiness-review.md) of
2026-12-01. That review stays the design reference (its sections 4.1–4.6
and 5.1–5.5). This file replaces its status and its order of work
(sections 1, 3 and 6). Where the two disagree with `docs/ROADMAP.md`, the
roadmap decides.

**Owner decisions (2026-12-02):** keep the Crystal Cart, guard it and record
it (ADR-0010); start M7a before the playtest; close issue #53; land the
close-out as one PR. The close-out PR carries out step 3 of section 4 and
records these decisions in the roadmap.

## 1. Where things stand

| Milestone | State | What closes it |
| --- | --- | --- |
| M0–M4 | Done, with evidence lines | — |
| M5 | CI and budget gates evidenced. **Player gate not run** (`PLAYTESTS.md` is empty) | Owner: the playtest (section 4, step 2) |
| HD | 8 of 9 items done (the setting came with M6). Open: frame time with full redraws in three browsers, and the owner's side-by-side sign-off | One measurement; the sign-off can join the playtest |
| **M6** | **All six items merged (PR #82). The CI gate is green on `vanilla`** (section 2.1); the close-out PR adds the `Evidence:` line | The player gate joins the playtest |
| S1 | Not started | Any time; independent |
| **M7** | Not started: no `RULES.INI` reader, faction notes, balance harness, new maps or campaign. One unplanned M7-type change has landed: the Crystal Cart (PR #83, section 2.3) | M7a next, approved to start before the playtest (section 4, step 4) |

Since the readiness review:

- PR #82 (M6) and PR #83 (Crystal Cart) were merged.
- The stale PRs #7, #55, #62, #64 and #65 are closed. Issue #53 (R20) is
  still open, and superseded.
- The `ai-match` Long Valley deploy flake is fixed (`fcad58f`). The four
  runs since that included Long Valley all passed.
- A different `ai-match` failure has appeared twice (section 2.2).

## 2. Findings

### 2.1 M6's CI gate is met on `vanilla`

Browser CI [run 46725960661](https://github.com/chucklowery/World-Conquer/actions/runs/46725960661)
at `f6edad5` (the PR #82 merge): `save-match`, `input-match`,
`settings-match` and `soak` passed on the first attempt. Those are the three
parts of the M6 CI gate (save, reload and load; a 10-minute soak within the
heap budget; each blocked shortcut leaves the page in place). The only
failure in attempt 1 was `ai-match (map row 0)`, which is not part of the
gate (section 2.2). Attempt 2 passed and the site was published
([run 46780100362](https://github.com/chucklowery/World-Conquer/actions/runs/46780100362)).
The budget run on that site
([46780805840](https://github.com/chucklowery/World-Conquer/actions/runs/46780805840))
passed in all three browsers: first visit 8.51 MB, time to menu
5.2 / 4.8 / 5.0 s, repeat visit 0 MB and 0.5 / 0.7 / 1.1 s (Chromium /
Firefox / WebKit).

The engine edits are guarded as the agent guide requires
(`WC_SKIRMISH_SAVES`, `WC_BROWSER_UI` or `__EMSCRIPTEN__`). The one
unguarded addition is the `Options.RightClickOrders` field in
`common/settings.h`, which is harmless.

Small gaps outside the gate: the soak log reports only a pass, not the heap
growth figure, so the evidence line can cite the 5% check but no number
measured on `vanilla`. The site budget job still has no heap row.

### 2.2 New flake: the AI sometimes cannot finish an idle player in 45 minutes

`ai-match` puts the computer against an idle human and requires the match to
end. It failed with "The match did not end within 45 minutes" twice: on
`codex/m5-hd-art-pass` at `009e08e` (row 1, Crossroads, 2026-11-29), and on
`vanilla` at `f6edad5` (row 0, Foundry Test Range, 2026-12-01). Since
2026-11-28 the `ai-match` jobs on `vanilla` took 9 to 47 minutes, and the
slowest are getting slower: three of the last 15 took over 40 minutes.

The failed match shows the pattern. The computer placed 26 structures, 13 of
them guard towers. It built 34 units and harvested 35,112 credits, but made
only 3 kills. The 10-minute soak on the same commit is similar: 12 guard
towers among 21 structures, and no kills.

The first `vanilla` run with the Crystal Cart (`a2ac8cf`) passed on all
three maps in 14 to 27 minutes, but the pattern held: guard towers were 11
of 22, 8 of 16 and 12 of 23 structures.

**Likely cause (to confirm).** The stock AI spends up to half its base on
defence (`DefenseRatio=.5`, `DefenseLimit=25`; `tiberiandawn/rules.cpp:98-99`).
The minimum roster has only one defensive structure, so the whole defence
budget becomes guard towers: 13 of 26 is exactly half. Attack timing
(`AttackInterval=3`, `AttackDelay=5`) and how attack teams form also matter.

Why it matters now:

- Publishing waits for a green browser run (`publish-play.yml:30`). Each
  timeout holds the site back until someone re-runs the job; on 2026-12-01
  that took about four hours.
- The M7 balance harness will put two of these AIs against each other. If
  both turtle, matches end by timeout, and the gate's 60% win-rate limit
  cannot be measured.

**Where the fix belongs.** The engine already reads every `[AI]` key needed
from `RULES.INI` (`DefenseRatio`, `DefenseLimit`, `AttackInterval`,
`AttackDelay`, `RefineryLimit`; `rules.cpp:308-321`). The only obstacle is
the shadowing problem that ADR-0008 decision 5 fixes. With no `RULES.INI`
in the pack, the engine writes a stock copy into `/game/user`, which it
searches first. So the fix is part of M7a. Do not raise the 45-minute limit
to hide it.

**A second flake, in the test's MCV deploy.** On this close-out PR,
`win-match` failed with "The MCV could not be deployed" on Foundry Test
Range ([job 143214735305](https://github.com/chucklowery/World-Conquer/actions/runs/46808331628/job/143214735305)).
The MCV started at cell (53,10), near the top-right edge. The four sites
`deploy-sites.js` chose, (53,15), (48,7), (56,15) and (51,5), were all
refused, and the MCV reached the first three before it was. The same commit
passed in the control run ([46808362628](https://github.com/chucklowery/World-Conquer/actions/runs/46808362628)),
where it started at (31,8) and deployed at its first site. This is the class
`fcad58f` fixed for Long Valley's edge starts. Its model calls those sites
clear, so something dynamic blocked them; the run's screenshots will show
what. The next session that touches `check-stock-scenario.js` (M7a) should
add this case to `test-deploy-sites.js` once the screenshots show the cause.

### 2.3 The Crystal Cart (PR #83) is an engine feature with no recorded decision

**What it does.** PR #83 adds a unit type, `UNIT_TIBERIUM_CART` (`TCAR`,
"Crystal Cart"), at the end of the `UnitType` enum. Each new refinery
delivers a free cart with its harvester. A cart drives alongside a harvester
that is at least 75% full, matches its speed, takes its load and unloads at
the refinery. The behaviour is about 190 new lines in `unit.cpp`, with smaller
changes in `building.cpp`, `drive.cpp`, `display.cpp`, `house.cpp` and
`udata.cpp`. Players can build more carts at the Vehicle Factory for 800
credits. In skirmish the AI never builds them (`AI_Unit` skips them), but it
gets the free ones. The cart is switched off at run time when the data has
no `TCAR` art (`Get_Image_Data()`), not by a build macro.

**What checks out.**

- Linux, Windows and MinGW are green at `a2ac8cf`.
- Locally, the content, art and pack tests pass, including `test-pack.js`
  (752 of 752 required files, deterministic).
- The cart has a sprite with three load states, a cameo and an HD sheet
  (generated with the rest of the roster, so the HD audit covers it).
- On the PR branch, CI passed the strict skirmish, `save-match`,
  `input-match`, `settings-match`, `win-match`, Firefox, WebKit, and
  `ai-match` on Crossroads. Pull requests run `ai-match` only on that map,
  so the `vanilla` run at `a2ac8cf` is the first with the cart on the other
  two maps (result in section 3).

**What does not.**

1. **Agent guide rules 4 and 5, and ADR-0003.** These allow engine C++
   changes only when "the platform or a data format needs it", and require
   engine-behaviour changes to sit behind a narrowly named macro. The cart is
   a design feature, and the enum change applies to every build. In native
   builds `UNIT_COUNT` grows, which resizes `HouseClass`
   (`house.h:310`, `:318`, `:846`) and so changes `SAVEGAME_VERSION`
   (`saveload.cpp:58`). Native saves from earlier builds are now refused
   (cleanly, with no crash). The risk is low, but nothing records this
   divergence from upstream.
2. **Docs were not updated in the same PR**, which the roadmap's definition
   of done requires. The roadmap's M5 roster still lists four units. The
   playtest form asks testers to name 10 objects; there are now 11.
   `M7_MOBILE_ROSTER.md` counts 47 mobile types and does not include the
   cart.
3. **Balance changed before anything measures it.** A free 800-credit unit
   per refinery raises both sides' income, and only the human can buy more
   carts.
4. **Its numbers are compiled in** (cost, strength, speed, owners). ADR-0008
   moves exactly these values into `RULES.INI`.

**Owner decision (2026-12-02): keep it, guard it and record it.** The
close-out PR does what follows.

- Write ADR-0010: the cart is a deliberate World-Conquer design feature;
  record what it changes and its effect on native builds.
- Put the type, the enum entry and the behaviour behind `WC_CRYSTAL_CART`,
  set for the Emscripten target beside `WC_MINIMUM_ROSTER`. Native and
  Remastered builds then keep the stock type table and save format. This is
  about a dozen `#ifdef` sites. (A cheaper alternative is to keep the enum
  entry unconditional and rely on the art check, recording the native
  save-format change in the ADR. That is weaker on rule 4.)
- Include `TCAR` in the ADR-0008 baseline `RULES.INI`.
- Update the roadmap's M5 roster, the playtest form and the M7 roster plan.

The rejected option was to revert PR #83 and bring the cart back as an M7
roster item once the harvest economy is measured.

The guard is verified locally: native `VanillaTD` builds both without the
macro (no cart symbols in the binary; `UNIT_COUNT` back to 22, so native
saves match the builds before PR #83) and with `-DWC_CRYSTAL_CART` defined.

**In play** (the `vanilla` run at `a2ac8cf`): carts made 224 of 863, 84 of
324 and 224 of 728 of the computer's refinery unloads (26–31%).

### 2.4 Aircraft names are never checked

`test-boot-pack.js` checks that every object type has an authored name by
scanning `bdata`, `udata`, `idata` and `adata.cpp`. Aircraft live in
`aadata.cpp` (`adata.cpp` holds animations), so they are never scanned.
`TXT_A10`, `TXT_HELI` and `TXT_TRANS` have no authored names and would show
generated ones. `TXT_C17` passes only by accident: it matches the numbered
civilian family (`^TXT_C\d+$` in `boot-pack.js`), so the cargo plane would
read **"Civilian"**. The close-out PR authors all four (Strike Jet, Cargo
Plane, Attack Copter, Transport Copter), scans `aadata.cpp`, and fails the
test on any type named only by the civilian family. The franchise pattern also still lacks Apache, Chinook,
Nikoomba and Visceroid, which the readiness review flagged (its section 5.2).
Fix both before roster phase 1 brings in the delivery plane.

### 2.5 Docs drift (unchanged since the review)

- `docs/milestones/README.md` still says "M2c in progress", has no M3–M7
  rows, and its prompt targets M2.
- The "Current state (2026-11-24)" section of `docs/ROADMAP.md` predates M4,
  M5, HD and M6.
- `BROWSER_PORT.md` status is dated 2026-11-24.
- `docs/browser/BACKLOG.md` says Issues are disabled. They are enabled.
- Issue #53 is open, and superseded.

### 2.6 Headroom before M7

The first visit uses 8.51 MB of the 15 MB budget, and `vanillatd.wasm`
accounts for 4.20 MB (12.84 MB raw). The site unpacks 78.93 MB into memory;
`CONQUER.MIX` alone is 44.34 MB raw. Roster phase 1 adds seven units, two
buildings and an aircraft at 1x and 2x. Gzipped art is cheap, so the
transfer budget is not the risk. Raw in-memory size and heap are, and no
budget job records heap. Add that before M7b.

## 3. What was checked

- CI: every browser workflow run on any branch since 2026-11-28, the logs of
  each failed job, and the jobs of the `vanilla` runs at `444e277`,
  `07bc711`, `f6edad5` and `a2ac8cf`.
- Code: the M6 diff (`444e277..f6edad5`) and the Crystal Cart diff
  (`f6edad5..a2ac8cf`), ADR-0007 to ADR-0009, and the relevant parts of
  `rules.cpp`, `saveload.cpp`, `house.cpp` and `house.h`.
- Locally at `a2ac8cf`: a native `vanillamix` build, and the 19 content and
  loader test suites that `browser-engine.yml` runs before its browser jobs,
  including the full pack build (`test-pack.js`). All passed. The Emscripten
  build and the Playwright match jobs were not run locally (no Emscripten
  SDK); CI covers them.
- `vanilla` CI at `a2ac8cf` (first run with the cart):
  [run 46803522870](https://github.com/chucklowery/World-Conquer/actions/runs/46803522870):
  every job passed on the first attempt (Linux, Windows and MinGW too). The
  three `ai-match` maps ended in 14 to 27 minutes.

## 4. Next steps, in order

1. **Done (2026-12-02): the Crystal Cart decision** (section 2.3): keep,
   guard and record.
2. **Owner: one playtest for three gates.** Run the M5 playtest on the
   published site once step 3 has updated the form. Add the M6 questions:
   did any key or click do something unexpected; did the page ever navigate
   away, zoom or open a browser menu; if you switched tabs, did the game
   pause? Do the HD side-by-side sign-off at the same time. One session then
   covers the M5 player gate, the M6 player gate and the HD sign-off, and
   its answers set the order of M7b to M7f.
3. **Agent: close-out session.** Done in the close-out PR (branch
   `claude/admiring-lovelace-vlm3wl`):
   - add the M6 `Evidence:` line (section 5);
   - carry out the Crystal Cart decision from step 1 (ADR-0010,
     `WC_CRYSTAL_CART`, docs);
   - update the playtest form: 11 roster objects and the M6 questions;
   - the naming fixes in section 2.4;
   - print the soak's heap growth, report the engine's memory at the menu in
     the site budget job, and print how long each observed match took;
   - fix the docs drift in section 2.5, and close issue #53.
4. **Agent: M7a, without waiting for the playtest** (approved 2026-12-02 and
   recorded in the roadmap). M7a is infrastructure: the
   ADR-0008 reader, the validator, and a baseline `RULES.INI` read from the
   pack only. It does not depend on what testers say, and it is the only way
   to ship the AI fix. Add to its scope:
   - **the AI fix (section 2.2):** run `ai-match` with a lower
     `DefenseRatio` and `DefenseLimit` and a shorter `AttackDelay`, ship
     values that end every map in under 25 minutes, and record the times
     before and after;
   - `TCAR` in the baseline;
   - the difficulty evidence (EASY and HARD play differently) from section
     5.3 of the readiness review.

   Gate: the ADR-0008 decision 8 checks, plus three `vanilla` runs in a row
   in which every `ai-match` map ends within 30 minutes.
5. **S1 (the multiplayer spike), any time.** It is independent of the steps
   above. The cart adds unit scans each frame (`Cart_Collect_Tiberium` in
   `unit.cpp`) but uses no randomness and no wall-clock time, so lockstep
   should hold. S1's 10-minute CRC check will confirm it.
6. **M7b to M7f** as in section 5.6 of the readiness review, with these
   changes:
   - **M7b (roster phase 1):** start from the faction notes M7a writes, and
     decide whether both factions keep the cart. The aircraft names are fixed
     in step 3.
   - **M7c (balance harness):** add a match time limit with a recorded
     "draw" result, and count win rates only when draws are under 10% of
     matches. Keep the test-only speed-up and the scheduled matrix job.
   - **M7d to M7f:** unchanged.
7. **A playtest after M7f** for the M7 player gate.

## 5. The M6 `Evidence:` line (CI part)

Added under M6 in `docs/ROADMAP.md` by the close-out PR:

```text
Evidence (CI): 2026-12-01 · `f6edad5e4659d07b68b43040a24171bf6be18219` · [browser CI](https://github.com/chucklowery/World-Conquer/actions/runs/46725960661) (attempt 2; attempt 1 failed only `ai-match (map row 0)`, outside this gate), [Linux](https://github.com/chucklowery/World-Conquer/actions/runs/46725960613), [Windows](https://github.com/chucklowery/World-Conquer/actions/runs/46725960651), [MinGW](https://github.com/chucklowery/World-Conquer/actions/runs/46725960749), [publish](https://github.com/chucklowery/World-Conquer/actions/runs/46780100362), [site budget](https://github.com/chucklowery/World-Conquer/actions/runs/46780805840) · headless Chromium (Playwright 1.56.1); budget in Chromium, Firefox and WebKit · on `vanilla`: `save-match` saved mid-match, reloaded the page, loaded the save and found the same credits and structures; `soak` ran a 10-minute match on Long Valley within the 5% heap budget; `input-match` showed each blocked browser shortcut left the page in place; `settings-match` passed; the M4 budgets pass on the published site (first visit 8.51 MB, time to menu 5.2 / 4.8 / 5.0 s, repeat visit 0 MB and 0.5 / 0.7 / 1.1 s). The player part waits for the next playtest.
```

## 6. Session prompt for M7a

Start it once the close-out PR is merged:

```text
You are working in the GitHub repository chucklowery/World-Conquer, branch
`vanilla`. Read docs/milestones/AGENT_GUIDE.md, docs/ROADMAP.md (M7),
docs/milestones/M6-M7-next-steps.md, section 5 of
docs/milestones/M6-M7-readiness-review.md, and ADR-0003, ADR-0007, ADR-0008
and ADR-0010 in docs/browser/DECISIONS.md, completely.

Your task is session M7a only: implement ADR-0008 (the WC_TYPE_RULES reader
in browser/engine/type_rules.cpp, writable weapon and warhead tables, the
pack-only RULES.INI with no default copy written to /game/user, the
tools/content/rules.js validator and its tests, the baseline
game/content/rules/RULES.INI with every version 1 key for the roster types
including [TCAR], the rules-error check in every match job, and the fixture
pack test), plus the additions in section 4, step 4 of M6-M7-next-steps.md:
the AI fix through [AI] values (measure ai-match before and after on all
three maps; every map must end within 25 minutes), the difficulty evidence
(EASY and HARD measurably differ), and a one-page design note per faction in
docs/browser/R05_ORIGINAL_FACTIONS.md.

Branch from the latest `vanilla`, open a draft PR after the first working
change, and keep a session log in docs/browser/M7_SESSION_LOG.md. Engine
edits must be guarded (WC_TYPE_RULES or __EMSCRIPTEN__) and native CI must
stay green. Never add EA/Westwood data or trademarks. The gate is the
ADR-0008 decision 8 checks plus three `vanilla` runs in a row in which every
ai-match map ends within 30 minutes (read the "Observed:" line, not the job
time). Finish with the AGENT_GUIDE.md section 6 report and a Progress or
Evidence line under M7 in the roadmap.
```
