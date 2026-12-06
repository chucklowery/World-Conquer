# M7 session log — game design and content depth

## M7a1: RULES.INI per-type overrides (2026-12-03)

**Scope.** ADR-0008 as accepted, plus the addendum of 2026-12-03 (owners
re-applied after every roster switch). Next-steps section 4, step 3.

**What was built.**

- `browser/engine/type_rules.cpp` (`WC_TYPE_RULES`, Emscripten only):
  - reads `/game/RULES.INI` from the data path (never the user path) and
    stops the engine writing its default copy;
  - applies the version 1 keys to every building, unit, infantry and
    aircraft type, weapon, warhead and the `[GoodGuy]`/`[BadGuy]` biases;
  - logs each read-back (`[browser-event] rules key=SECTION.Key value=...`),
    `rules applied=N owners=N errors=N`, and a `rules-error` line for
    anything it cannot apply.
- `Owner=` is recorded and re-applied by `Browser_Set_Roster()` at the end
  of every switch (start-up, new match, load), in minimum-roster mode only.
- `[browser-event] build-list when=start|load faction=... types=...` after a
  match starts and after a save loads, for the CI fixture.
- `Weapons[]` and `Warheads[]` lose `const` in the browser build only
  (`WC_TYPE_TABLE_CONST`, `externs.h`).
- `game/content/rules/RULES.INI`: the baseline. Every version 1 key for the
  15 roster types at its compiled value, the four roster weapons, three
  warheads, neutral faction biases, and the stock `[AI]`, `[IQ]`, `[Easy]`,
  `[Normal]` and `[Difficult]` values from the `rules.cpp` constructor.
- `tools/content/rules.js`: the validator (engine names read from the C++
  sources), the pack step, the read-back checker and the CI fixture;
  `tools/content/test-rules.js` tests it. `pack.js` validates the file and
  copies it loose into `/game` with a `PROVENANCE.json` entry.
- `shell.html` deletes a stale `/game/user/RULES.INI` (either case).
- CI: every match job checks the read-back after the deploy; a new
  `rules-fixture` job runs the save flow on a pack with `[BRIK] Cost=123`
  and `[SBAG] Owner=BadGuy`.

**How the baseline was made.** A local build with `WC_TYPE_RULES_DUMP`
printed every type's compiled values (`[rules-dump]` lines); the roster
entries were copied from that dump. The dump flag is never set in CI.

**Findings while building it.**

- `TechnoTypeClass::Pre` is a 32-bit field. The first dump showed
  `Prerequisite=NUKE,V22` for a type that needs only the power plant:
  `1L << s` for `s >= 32` wraps in wasm32. Only building types 0–31 can be
  prerequisites; the validator and the engine now reject the rest.
- `BuildingTypeClass::Raw_Cost()` subtracts the free harvester's cost for
  the refinery, so the read-back uses the `Cost` field.
- `INIClass` cannot list section names, so a misspelt section is caught by
  the validator only (ADR-0008 addendum).

**Local evidence.**

- Node: `test-rules.js` passes (214 per-type values, 19 rejection cases);
  the full pack build validates and ships `RULES.INI` (752 of 752 required
  files) and `test-pack.js` stays deterministic; all content suites pass.
- Emscripten build (3.1.68, as CI) without the dump flag; the touched engine
  files also pass a native syntax check, and clang-format 14 (the Linux
  job's) leaves them unchanged.
- `rules-fixture` flow, locally: `[BRIK] Cost=123` and `[SBAG] Owner=BadGuy`
  read back (`rules applied=199 owners=15 errors=0`, 214 values checked);
  build lists at start and after the load: GoodGuy 12 types without `SBAG`,
  BadGuy 13 with it. The save loaded, the computer built again.

**Not run here.** The other match jobs and native CI (Linux, Windows,
MinGW); CI on the branch covers them.

## M7a2: the AI stall, the soak, difficulty (2026-12-03)

**How the computer decides to attack (read from the code).**

- `HouseClass::Check_Attack` (`house.cpp`) reports critical urgency once the
  match is a minute old and the `Attack` countdown has run out;
  `AI_Attack` then runs.
- `AI_Attack` sends units to hunt only one time in three: `shuffle` is true
  unless a 33% roll passes (or the house has no buildings left). Otherwise
  its units only shuffle around the base. When a wave goes, each armed unit
  joins with a 75% chance.
- Either way the countdown restarts at `AttackInterval` × 0.5–2 game
  minutes (`TCountDownTimerClass` counts game frames, 15 a second). The
  first countdown is `AttackDelay` × 0.5–2 minutes (`house.cpp:509`).
- With the stock `AttackInterval=3` and `AttackDelay=5`: the first check
  comes 2.5–10 game minutes in, later checks every 1.5–6 minutes, and a real
  wave on average every ~11 game minutes. Meanwhile `DefenseRatio=.5` makes
  half the computer's base guard towers. That is the "turtling" the owner
  saw.
- `[AI]` reaches the timings (`AttackInterval`, `AttackDelay`) and the base
  mix (`DefenseRatio`, `DefenseLimit`, `WarRatio`...). The one-in-three roll
  and the 75% join chance are engine constants, outside `[AI]`.

**Instrumentation (guarded by `__EMSCRIPTEN__`).**

- `[browser-event] ai-attack house= frame= wave=0|1 forced= hunters= next=`
  for every `AI_Attack` decision.
- `[browser-event] seed value= source=arg|dialog` and
  `computer-difficulty value= source=arg|default` for every skirmish.
- Test arguments `--seed=N` and `--difficulty=easy|normal|hard`
  (`test_hooks.cpp`; neither enables the hooks), set by
  `STOCK_SCENARIO_SEED` and `STOCK_SCENARIO_DIFFICULTY`.
- `[browser-event] deploy-blocked name=MCV cell= reason=edge|occupied|ground by= land=`
  when the player's deploy fails (`unit.cpp` `Try_To_Deploy`); the test
  stores it with each attempt.
- `browser-engine.yml` `ai-matrix` (manual runs: `ai_matrix`, `ai_seeds`,
  `ai_difficulties`) and `ai-matrix-summary`
  (`browser/engine/ai-matrix-summary.js`), which prints one table and fails
  if a normal-difficulty match does not end within 30 minutes.

**The soak.** Test hook request 7 ("hold fire") makes `Check_Attack` report
no urgency for every computer house; the soak asks for it after the deploy,
so its ten minutes of match no longer depend on how slowly the computer
wins.

**The Foundry edge start (53,10).** The spawn and all four model sites were
statically clear (`test-deploy-sites.js` now pins that case), and the MCV
stood on each site when its deploy failed, so the blocker was dynamic. The
job's screenshots could not be fetched from this environment (the artifact
host is not reachable), so the cause is not named here; the new
`deploy-blocked` line will name it if it happens again.

**Baseline, stock `[AI]`** ([run 47043053023](https://github.com/chucklowery/World-Conquer/actions/runs/47043053023)
at `9be3a13`; 5 seeds per map, normal difficulty, idle human player).
13 of 15 matches ended within 30 minutes; all 15 within the 45-minute limit.

| Map | Seed 1101 | 2202 | 3303 | 4404 | 5505 | Tower share | Kills |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Foundry Test Range | 11.7 | 13.2 | 13.5 | 6.3 | 20.0 | 25–53% | 10–13 |
| Crossroads | 13.9 | 22.9 | 12.6 | 7.7 | **32.2** | 42–50% | 8–12 |
| Long Valley | **35.8** | 12.9 | 24.1 | 18.9 | 27.9 | 50–53% | 10–14 |

Minutes of match. "Tower share" is guard towers among the computer's
buildings. The attack counts in that run include the neutral and special
houses (they also run `AI_Attack`), so they are not used; `8124014` counts
skirmish houses only. The summary job reported success although the gate
failed (a `tee` without pipefail; fixed in `e6409bc`).

A local run with the same seed on Crossroads (1101) did **not** end in 45
minutes (8 attack decisions, all shuffles, 37 buildings, 51% towers, one
kill), while CI's ended in 13.9. A seed fixes the match's random numbers,
but player input timing (the deploy clicks) still differs between machines,
so a seed replays a match only on the same machine and timing.

**Tuning trial** (`c5e8b20`): `AttackInterval` 3 → 1, `AttackDelay` 5 → 2,
`DefenseRatio` .5 → .25. Locally on Crossroads (seed 1101): ended in 9.3
minutes; 6 attack decisions, 3 waves of up to 13 units, first wave at 3
game minutes; 11 buildings, 27% towers, 10 kills. Crystal Carts made 160 of
the computer's 188 refinery unloads (85%).

**Tuned `[AI]`** ([run 47048951365](https://github.com/chucklowery/World-Conquer/actions/runs/47048951365)
at `e6409bc`; same maps, seeds and difficulty). **15 of 15 matches ended
within 30 minutes** (the M7a2 matrix gate).

| Map | Seed 1101 | 2202 | 3303 | 4404 | 5505 | Tower share | Waves | First wave (game min) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Foundry Test Range | 11.8 | 9.7 | 10.1 | 9.8 | 13.3 | 27–31% | 1–3 | 2.9–6.2 |
| Crossroads | 7.6 | 11.8 | 13.8 | 5.8 | 8.8 | 25–29% | 1–2 | 3.2–9.7 |
| Long Valley | 7.8 | 6.0 | 13.2 | 8.6 | 9.9 | 22–31% | 2–3 | 3.2–10.1 |

Baseline against tuned: 6.3–35.8 minutes (median 13.9) became 5.8–13.8
(median 9.8); guard towers went from about half the computer's base to a
quarter; it built 8–15 buildings instead of 8–35. Kills stayed at 8–13 (the
idle player's starting units and base). Everything here was reached through
`[AI]` keys; no engine behaviour changed.

**Consequence for the other tests.** With the first wave within three game
minutes, the computer now attacks while the slower test flows are still
building: in the same run `stock-scenario` ("JEEP was not produced", its
rifle squad killed by the computer) and WebKit `browser-reach` (the yard
destroyed while placing the factory) failed. `48b67ee` holds the
computer's fire (request 7) in every test except the matches that must end
and `win-match`.

**Still to do for the gate:** three green `vanilla` runs after merge (the
owner's merge; keep the 45-minute limit in `ai-match`).

**Post-merge `vanilla` run 47541895748** (at `562e278`): every job passed
except WebKit `browser-reach`, which failed during refinery placement: the
log shows `ready name=PROC`, then the placement clicks, then the yard
destroyed, with no `ai-attack` wave logged. The computer's own units
(guards and new infantry) engaged the player's base, which WebKit reached
only on the third deploy site. Manual run 47544798466 at the same commit
failed the same way in Firefox (yard destroyed while placing PYLE). Hold
fire stopped new waves only. `check-stock-scenario.js` now asks for it
before the deploy instead of after, and in test mode it also stops every
way the computer harmed the player in these runs (all under
`__EMSCRIPTEN__`, only with `--browser-test-hooks`):

- firing at the player's objects (`TechnoClass::Can_Fire`);
- launching at them from a firing animation that started before hold fire
  (`TechnoClass::Fire_At`: `InfantryClass::Can_Fire` returns `FIRE_REARM`
  while `IsFiring`, and the animation calls `Fire_At` directly);
- crushing the player's infantry (`DriveClass::Overrun_Square`). The
  passing WebKit run on the branch (47545999379) still lost three player
  riflemen to the computer after hold fire, the first right after
  `SQUISH2.AUD`, which the overrun plays before recording the kill.

Each stop logs `[browser-test] hold-fire spared how=launch|overrun`. Test
hook request 8 (fire probe) checks the launch case deterministically: a
new computer rifleman starts firing at the player, hold fire comes on
before the launch frame, and the probe reports `stopped` or `launched`.
`stock-scenario` runs it (`STOCK_SCENARIO_FIRE_PROBE=1`). Locally on
`SCM94EA` it reported `stopped`, and `launched` with the `Fire_At` check
removed.

**Hold fire, checked** ([run 47051676563](https://github.com/chucklowery/World-Conquer/actions/runs/47051676563)
at `48b67ee`): every regular job passed, including `stock-scenario` and
`browser-reach` in Firefox and WebKit, which had failed under the tuned
`[AI]` without it.

**Difficulty evidence** (same run; 2 seeds per map, tuned `[AI]`).

| Computer house difficulty | Matches | Ended | Mean minutes | Mean built | Mean waves |
| --- | --- | --- | --- | --- | --- |
| `easy` | 6 | 6 | 8.4 | 11.2 | 1.7 |
| `normal` (tuned matrix) | 15 | 15 | 9.9 | 11.9 | 1.9 |
| `hard` | 6 | 6 | 12.4 | 12.7 | 2.2 |

The levels differ measurably, and in the engine's direction: a difficulty
section describes the game for the house that has it (`Assign_Handicap`,
`house.cpp:240`), so a computer at `easy` gets `[Easy]` (firepower 1.1,
build time .6, cost .8) and is the strongest. The stock menu gives a player
who picks "easy" a computer at `DIFF_HARD` (`init.cpp:945`); the skirmish
option the roadmap asks for (M7, AI difficulty) must map the same way.
Recorded in `test_hooks.h`.

**Native CI.** Linux and MinGW green at `20dd626` and `815e7c4`. Windows
failed three times, each at the step that downloads SDL2 from libsdl.org
(connection timed out), before any compiling; `vanilla`'s last Windows run
(`6d1f793`) was green. To re-run once libsdl.org answers.

**Session report (AGENT_GUIDE section 6).**

- Gate, matrix part: **met**, 15 of 15 within 30 minutes (run 47048951365).
  Gate, vanilla part: three green `vanilla` runs, after the owner merges.
- `[AI]` tuning is data only: `AttackInterval=1`, `AttackDelay=2`,
  `DefenseRatio=.25`. The one-in-three attack roll and the 75% join chance
  are engine constants and were not changed.
- Soak off the AI: done (hold fire); soak green at 18.3 minutes, 0.0% heap
  growth, longest stall 0 ms.
- Difficulty evidence: done (table above).
- Foundry edge start: pinned in `test-deploy-sites.js`; cause not named
  (screenshots unreachable from here). The engine now logs why a player
  deploy fails, including "moving" and "rotating"; a WebKit run showed
  three failed deploys with no footprint block, which those reasons should
  explain next time.
- Faction notes: `R05_ORIGINAL_FACTIONS.md`, with the cart (85% of the
  computer's unloads in the local tuned run) and the computer never
  building the comms centre or walls.
- Flake seen once: `settings-match` at `9be3a13` (box-selected group gave
  no right-click order, corner start); green in the two runs after.
