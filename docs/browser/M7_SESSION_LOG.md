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
