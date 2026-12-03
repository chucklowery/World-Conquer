# M6 and M7: status and next steps

**Reviewed:** 2026-12-03 at `vanilla` `6d1f793` (PR #85 merged). This
replaces the 2026-12-02 version of this file (reviewed at `a2ac8cf`; in git
history), whose findings the close-out PR (#84) and PR #85 carried out. The
[M6 and M7 readiness review](M6-M7-readiness-review.md) of 2026-12-01 stays
the design reference (its sections 4.1–4.6 and 5.1–5.5). Where either file
disagrees with `docs/ROADMAP.md`, the roadmap decides.

**Owner decisions still in force:** keep the Crystal Cart, guarded and
recorded (ADR-0010, 2026-12-02); start M7a before the playtest
(2026-12-02); the comms centre and both walls join the roster, and a Settings
switch, off by default, opens the full stock tech tree for testing
(ADR-0005 addendum, 2026-12-02).

## 1. Where things stand

| Milestone | State | What closes it |
| --- | --- | --- |
| M0–M4 | Done, with evidence lines | — |
| M5 | CI and budget gates evidenced. **Player gate not run** (`PLAYTESTS.md` has only an owner session, which does not count) | Owner: the playtest (section 4, step 2) |
| HD | 8 of 9 items done. Open: frame time with full redraws in three browsers, and the owner's side-by-side sign-off | Section 2.6; the sign-off joins the playtest |
| **M6** | **Done except the player gate.** All six items merged (PR #82); the `Evidence (CI):` line is in the roadmap (PR #84). `save-match`, `save-tree-match`, `input-match`, `settings-match` and `soak` are green on `vanilla` at `6d1f793` | The player gate joins the playtest |
| S1 | Not started | Any time; independent |
| **M7** | **Not started.** No `type_rules.cpp`, no `game/content/rules/`, no faction design notes, no AI-versus-AI hook, no new maps, and `scenario.js` cannot emit triggers, team types or briefings | M7a (section 4, step 3) |

Since the 2026-12-02 review:

- **PR #84 (close-out)** merged: ADR-0010 and the `WC_CRYSTAL_CART` guard,
  the M6 `Evidence (CI):` line, authored aircraft names and the franchise
  guard (Apache, Chinook, Nikoomba and Visceroid are now banned), heap at the
  menu in the budget job, heap growth in the soak log, match length in the
  `Observed:` line, and the docs drift fixes. Issue #53 is closed.
- **PR #85 (owner session)** merged: redrawn Repair, Sell and radar buttons
  and arrow cursor; the comms centre, sandbag wall and concrete wall in the
  roster with final art (14 objects); `[Options] FullTechTree`; saves that
  keep the tech tree they were played with (save block version 2,
  `save-tree-match`); and the Crystal Cart rework (follows the nearest
  harvester at any load, unloads 1.4 times as fast; ADR-0010 addendum), with
  a CI check of the unload cadence.
- No pull requests or issues are open.

## 2. Findings

### 2.1 The AI stall is not fixed; the cart rework hides it in some runs

This is the finding that most changes M7a.

`ai-match` puts the computer against an idle player and fails if the match
has not ended after 45 minutes. The `Observed:` line (added in PR #84) gives
the time per map:

| Commit | Foundry Test Range (row 0) | Crossroads (row 1) | Long Valley (row 2) | Run |
| --- | --- | --- | --- | --- |
| `8ad499a` (PR #84 merge, first cart) | 35.8 min | 30.5 min | 16.9 min | [46819619743](https://github.com/chucklowery/World-Conquer/actions/runs/46819619743) |
| `fd7b746` (PR #85 branch, cart rework) | — (test bug, fixed in `c514150`) | — | **no end in 45.1 min** | [46959915086](https://github.com/chucklowery/World-Conquer/actions/runs/46959915086) |
| `6d1f793` (`vanilla` head) | 9.8 min | 10.3 min | 13.5 min | [47003028353](https://github.com/chucklowery/World-Conquer/actions/runs/47003028353) |

The game code that `ai-match` runs is the same at `fd7b746` and `6d1f793`:
only the test driver, the test hooks (off in `ai-match`) and docs changed in
between. So the head's 10–14 minutes is one good draw, not a fix. Timeouts
have now happened on all three maps (`009e08e` row 1, `f6edad5` row 0,
`fd7b746` row 2).

What the runs show:

- **Guard towers are exactly half the base, every run:** 8 of 16, 8 of 16
  and 11 of 22 at the head, 13 of 25, 14 of 26 and 9 of 18 at `8ad499a`, and
  19 of 37 in the timeout. That is `DefenseRatio=.5`, rounded up
  (`tiberiandawn/house.cpp:6254`), with one defensive structure in the
  roster.
- **The army exists but does not finish the job.** In the Long Valley
  timeout the computer built 24 battle tanks, 29 scout cars and 10 rifle
  squads, harvested 62,100 credits, and made 2 kills in 45 minutes. Defence
  spending alone does not explain that.
- **How the stock AI attacks** (`house.cpp:5634`, `:5746`): when its
  `Attack` timer runs out, `AI_Attack` skips the attack two times in three
  (`shuffle` is false only on a 33% roll), then re-arms the timer at
  `AttackInterval` × 0.5 to 2 minutes. When it does attack, 75% of armed
  units get `MISSION_HUNT`. Nothing in the logs says how often hunts are
  launched, or whether hunters fail to reach the base (Long Valley has
  ridges and a pond). Lowering `DefenseRatio` is a hypothesis, not a
  confirmed fix.
- **The seed is not recorded.** The engine seeds from `time(NULL)` unless
  given `SEED<n>` on its command line (`init.cpp:1993`, `:2607`). CI passes
  no seed and logs none, so the timeout cannot be replayed.

What this changes for M7a (section 4, step 3):

1. **Instrument before tuning.** Log each `AI_Attack` decision under
   `__EMSCRIPTEN__` (`[browser-event] ai-attack house=... launched=0|1
   hunters=N`) and the seed at scenario start. Let the test pass a seed.
2. **Baseline with repeats, not single runs.** At least five matches per map
   with recorded seeds (a `workflow_dispatch` matrix), at `6d1f793` first.
3. **Tune through `[AI]` in the pack's `RULES.INI`** (`DefenseRatio`,
   `DefenseLimit`, `AttackInterval`, `AttackDelay`; all already read by
   `rules.cpp:308-321`). If the hard-coded one-in-three skip turns out to be
   the cause, `[AI]` values cannot reach it: record that and stop for an
   owner decision on an engine change (an ADR), as AGENT_GUIDE rule 8 asks.
4. **A stronger gate.** "Three `vanilla` runs in a row under 30 minutes"
   would have passed at `6d1f793` by luck. Use: 15 of 15 matrix matches (5 per
   map, recorded seeds) end within 30 minutes, then three green `vanilla`
   runs. Keep the 45-minute limit in `ai-match`.

### 2.2 ADR-0008's per-faction rosters collide with the tech-tree switch

ADR-0008 (decisions 1 and 3) applies the `RULES.INI` overrides **once**,
right after `Browser_Apply_Roster()` at start-up, and lets `Owner=` decide
which faction builds each type. ADR-0008 was written before PR #85, which
made the roster switchable at run time:

- `Browser_Set_Roster()` (`browser/engine/roster.cpp`) restores the stock
  `IsBuildable` and `Ownable` of every type, then, in minimum mode, sets
  `Ownable |= HOUSEF_GOOD | HOUSEF_BAD` for each roster type.
- It runs at start-up (`init.cpp:580`), **at every new match**
  (`Select_Game`, `init.cpp:1441`) and **at every load**
  (`save_session.cpp:145`).

So an `Owner=` written at start-up is wiped before the first match begins,
and the minimum roster gives every type to both sides again. Cost, strength,
weapons, `Prerequisite` and `TechLevel` survive, because the roster does not
touch them. Only ownership, the basis of per-faction rosters, is lost.

**Settle it in M7a with an ADR-0008 addendum** (recommended):

- Apply ownership at the end of every `Browser_Set_Roster()` call, not
  once at start-up: in minimum mode, a type with `Owner=` in `RULES.INI`
  takes that value instead of both houses.
- **Owner decision:** does `Owner=` apply when the full tech tree is on?
  Recommended: no. The full tree is a test mode that keeps the stock faction
  split the owner chose (ADR-0005 addendum).
- Widen the decision 8 fixture test: check the sidebar's build list after a
  **new match starts** and again after **loading a save**, not only at
  start-up.

### 2.3 The soak depends on the AI being slow

The `soak` job samples engine memory from the start of the match until it
ends, and fails unless that covers 10 minutes. At the head it covered 18.5
minutes (0.0% heap growth): about 9 minutes of scripted base building, then
9.4 minutes before the computer won. Once M7a makes the computer reliably
win in under 25 minutes, a fast attack could end the soak's match before
10 minutes, and the M6 gate job would fail for a reason that has nothing to
do with memory. In M7a, take the AI out of the soak: run it at EASY, or add a
test hook that stops the computer attacking during the soak.

### 2.4 The Crystal Cart now carries most of the computer's income

| | Cart share of the computer's refinery unloads |
| --- | --- |
| `a2ac8cf` (first cart, 75% rendezvous) | 26–31% |
| `6d1f793` (rework: any load, 1.4x unloading) | 59%, 90% and 87% (163 of 275, 240 of 268, 386 of 445) |
| Long Valley timeout at `fd7b746` | 73% (1,064 of 1,456) |

The rework is what the owner asked for, and ADR-0010 leaves its effect to
the balance harness. Three consequences:

- The M7a baseline `RULES.INI` must carry `[TCAR]`, and the faction notes
  should say whether both factions keep the cart (M7b decides).
- The M7c harness should report income with and without carts, so a
  balance change can be traced to the right cause.
- `Cart_Pick_Harvester` scans every unit for each harvester candidate, for
  each cart, every few ticks. That is cheap at today's unit counts; M7b
  should look at frame time once the roster and the unit counts grow.

### 2.5 The computer never builds the comms centre or walls

In all five runs read for this review, the computer built only power
plants, refineries, barracks, vehicle factories and guard towers. The stock
skirmish AI picks buildings from fixed categories, and the comms centre and
walls are not among them. So the radar and walls the owner added are, in
practice, the player's alone. That matters for the faction notes (M7a) and
for any balance reading of walls (M7c). Changing it is an engine change.

### 2.6 CI, budgets and repository health

- **`vanilla` CI is green.** Of the last 40 browser runs on any branch, 24
  passed, 8 were cancelled by newer pushes, and 8 failed: 7 on PR branches
  while work was in progress, and 1 on `vanilla` (`cc1dbc2`, 2026-11-30,
  the Long Valley deploy flake fixed since). Every `vanilla` run since has
  passed.
- **MinGW at the head was cancelled, not failed.** In
  [job 143900554508](https://github.com/chucklowery/World-Conquer/actions/runs/47003028340/job/143900554508)
  (Win64 release), "Provision MinGW toolchain" ran for the whole 25-minute
  job limit: `apt-get update` (900 s) plus `apt-get install` (600 s) can
  take the entire job time. The five other legs passed. `publish-release` was
  skipped, so the `latest` release still has MinGW zips from `8ad499a`.
  Re-run the job. Shorter apt timeouts would make a stuck mirror fail fast
  instead of using up the job.
- **Budgets at `6d1f793`**
  ([run 47007665651](https://github.com/chucklowery/World-Conquer/actions/runs/47007665651)):
  first visit 8.60 / 8.61 / 8.60 MB (budget 15 MB), time to menu
  5.4 / 5.6 / 5.1 s (budget 8 s), repeat visit 0 MB and 0.6 / 0.8 / 1.3 s
  (Chromium / Firefox / WebKit). Engine memory at the menu: 66.1 / 70.8 /
  79.4 MB. 78.94 MB raw unpacks into memory (`CONQUER.MIX` 44.29 MB,
  `vanillatd.wasm` 12.89 MB). Soak heap: 119.9 MB, flat. Transfer is not
  the M7 risk; raw size and heap are, and both are now reported.
- **The HD frame-time item** may need only a reading. `playMatch` already
  writes `frameP50Ms` and `frameP95Ms` to `stock-scenario-metrics.json`,
  and `browser-reach` runs it in Firefox and WebKit. Two gaps: headless
  `requestAnimationFrame` timing is capped by the display rate, so it shows
  a budget miss but not the cost of a frame; and nothing forces full
  tactical redraws during the sample. Close the item with those two noted,
  or add a forced-redraw sample.
- **The Foundry edge-start deploy case** from the close-out PR
  ([job 143214735305](https://github.com/chucklowery/World-Conquer/actions/runs/46808331628/job/143214735305),
  spawn at (53,10)) is still not in `test-deploy-sites.js`. It stays with M7a,
  as planned.
- **`check-stock-scenario.js` is 1,413 lines** and runs ten job modes from
  environment variables. M7 adds at least four more: the rules fixture,
  difficulty, AI versus AI and campaign. Split it into a shared harness and
  one module per mode before M7c builds the balance harness on it.
- **Housekeeping (owner).** There are 39 remote branches, most from merged
  or superseded work (R20, M1–M3, UI-A). `vanilla` has no branch protection;
  that is an M9 item, but requiring the browser, Linux and Windows checks
  now would cost little.

## 3. What was checked

- **CI:** every `vanilla` run since `444e277`; each failed browser job of
  the last 40 runs on any branch, with its error; the `ai-match` and `soak`
  logs at `a2ac8cf`, `8ad499a`, `fd7b746` and `6d1f793`; the budget run and
  the MinGW run at `6d1f793`.
- **Code:** the engine diff `a2ac8cf..6d1f793` (every Crystal Cart change
  is guarded by `WC_CRYSTAL_CART`, every roster change by
  `WC_MINIMUM_ROSTER`, and every test log by `__EMSCRIPTEN__`; the
  unguarded `FullTechTree` field in `common/settings.h` is read only under
  `__EMSCRIPTEN__`); `roster.cpp` against ADR-0008; `rules.cpp`; the
  expert AI in `house.cpp`; seeding in `init.cpp`; the soak and metrics code
  in `check-stock-scenario.js`.
- **Locally at `6d1f793`:** all 19 Node content and loader suites that
  `browser-engine.yml` runs, all passing (`test-boot-pack.js` and
  `test-theater.js` need `vanillamix` built first, as CI does); the full
  pack build (752 of 752 required files) and `test-pack.js` (deterministic).
  **Not run here:** the Emscripten build and the Playwright jobs (no
  Emscripten SDK), and native `VanillaTD` (no SDL2 or OpenAL development
  libraries). CI at `6d1f793` covers those (browser, Linux and Windows green).

## 4. Next steps, in order

1. **Owner (minutes).** Re-run the cancelled MinGW job at `6d1f793`.
   Optionally delete stale branches and require checks on `vanilla`
   (section 2.6).
2. **Owner: one playtest for three gates** (unchanged). The form in
   `docs/browser/PLAYTESTS.md` is ready: 14 objects and the M6 questions.
   Leave the full tech tree switch off; it is off by default. One session
   covers the M5 player gate, the M6 player gate and the HD sign-off, and its
   answers set the order of M7b to M7f.
3. **Agent: M7a, as two sessions** (approved to start before the playtest).
   The 2026-12-02 scope grew with sections 2.1–2.3. The AI work also needs
   repeated 15–45 minute matrix runs, so one PR would be large and slow to
   review. Proposed split:
   - **M7a1, rules infrastructure:** ADR-0008 as written, plus the addendum
     in section 2.2 (ownership re-applied after every roster switch; `Owner=`
     off in full-tree mode unless the owner decides otherwise). It includes
     the reader, writable weapon and warhead tables, `RULES.INI` read from the
     pack only (no default copy written to `/game/user`, any stale copy
     deleted once), the validator and its tests, and the baseline with every
     version 1 key, including `[TCAR]`. Also: the rules-error check in every
     match job, and the fixture test across a new match and a load. Gate:
     ADR-0008 decision 8 plus the wider fixture test; native CI green.
   - **M7a2, AI and difficulty:** the instrumentation, seed and repeat
     baseline from section 2.1; `[AI]` tuning in `RULES.INI`; the soak taken
     off the AI (section 2.3); difficulty evidence (EASY and HARD
     measurably differ, readiness review section 5.3); the Foundry
     edge-start deploy case; and a one-page design note per faction in
     `docs/browser/R05_ORIGINAL_FACTIONS.md`, recording sections 2.4 and
     2.5. Gate: section 2.1, item 4.
4. **S1 (the multiplayer spike), any time.** It is independent. The cart
   code uses no randomness and no wall-clock time, so lockstep should hold.
   S1's 10-minute CRC check confirms it.
5. **M7b to M7f**, ordered by the playtest, as in section 5.6 of the
   readiness review, with these changes:
   - **M7b (roster phase 1):** start from the faction notes; decide whether
     both factions keep the cart; watch frame time as unit counts grow
     (section 2.4).
   - **M7c (balance harness):** split `check-stock-scenario.js` first
     (section 2.6). Add a match time limit with a recorded draw, and count
     win rates only when draws are under 10% of matches. Report income with
     and without carts. Keep the test-only speed-up and a scheduled matrix
     job.
   - **M7d to M7f:** unchanged. The campaign (M7e) starts from nothing in
     `scenario.js`: no `[Triggers]`, `[TeamTypes]`, `[CellTriggers]`,
     `[Base]` or `[Briefing]` yet.
6. **A playtest after M7f** for the M7 player gate.

## 5. Session prompts

Start M7a1 now; start M7a2 once M7a1 is merged.

```text
You are working in the GitHub repository chucklowery/World-Conquer, branch
`vanilla`. Read docs/milestones/AGENT_GUIDE.md, docs/ROADMAP.md (M7),
docs/milestones/M6-M7-next-steps.md (all of it), section 5 of
docs/milestones/M6-M7-readiness-review.md, and ADR-0003, ADR-0005 (with its
addenda), ADR-0007, ADR-0008 and ADR-0010 in docs/browser/DECISIONS.md,
completely.

Your task is session M7a1 only: implement ADR-0008 (the WC_TYPE_RULES reader
in browser/engine/type_rules.cpp, writable weapon and warhead tables,
RULES.INI read from the pack only with no default copy written to
/game/user and any stale copy deleted once, the tools/content/rules.js
validator and its tests, the baseline game/content/rules/RULES.INI with
every version 1 key for the roster types including [TCAR], the rules-error
check in every match job, and the fixture pack test). First write an
ADR-0008 addendum for section 2.2 of M6-M7-next-steps.md: ownership from
RULES.INI is applied after every Browser_Set_Roster() call (start-up, new
match, load), and Owner= does not apply in full tech tree mode unless the
owner has decided otherwise. The fixture test checks the build list after a
new match starts and after loading a save.

Branch from the latest `vanilla`, open a draft PR after the first working
change, and keep a session log in docs/browser/M7_SESSION_LOG.md. Engine
edits must be guarded (WC_TYPE_RULES, WC_MINIMUM_ROSTER or __EMSCRIPTEN__)
and native CI must stay green. Never add EA/Westwood data or trademarks.
Do not tune [AI] values in this session. Finish with the AGENT_GUIDE.md
section 6 report and a Progress line under M7 in the roadmap.
```

```text
You are working in the GitHub repository chucklowery/World-Conquer, branch
`vanilla`. Read docs/milestones/AGENT_GUIDE.md, docs/ROADMAP.md (M6 and M7),
docs/milestones/M6-M7-next-steps.md (all of it), sections 5.3 and 5.4 of
docs/milestones/M6-M7-readiness-review.md, ADR-0008 (with its addenda) and
ADR-0010 in docs/browser/DECISIONS.md, and docs/browser/M7_SESSION_LOG.md,
completely. M7a1 must be merged; if it is not, stop and report blocked.

Your task is session M7a2 only, as scoped in section 4, step 3 of
M6-M7-next-steps.md:
1. Instrument: log each AI_Attack decision and the match seed under
   __EMSCRIPTEN__, and let check-stock-scenario.js pass a seed (the engine
   already parses SEED<n>, init.cpp).
2. Baseline: a workflow_dispatch matrix of at least 5 ai-match runs per map
   with recorded seeds, before any change. Record the times, guard-tower
   share, attacks launched and kills in the session log.
3. Tune [AI] in game/content/rules/RULES.INI. If the cause is outside what
   [AI] keys reach, stop and report it with the evidence instead of
   changing engine behaviour.
4. Take the soak off the AI (EASY, or a test hook that stops the computer
   attacking), so it still covers 10 minutes of match.
5. Difficulty evidence: EASY and HARD measurably differ.
6. Add the Foundry edge-start case (spawn 53,10) to test-deploy-sites.js
   once the screenshots show what blocked it.
7. A one-page design note per faction in
   docs/browser/R05_ORIGINAL_FACTIONS.md, including the cart and the
   computer's building choices (sections 2.4 and 2.5).
Gate: 15 of 15 matrix matches (5 per map) end within 30 minutes, then three
green `vanilla` runs; keep the 45-minute limit. Engine edits must be guarded
and native CI must stay green. Finish with the AGENT_GUIDE.md section 6
report and an Evidence or Progress line under M7 in the roadmap.
```
