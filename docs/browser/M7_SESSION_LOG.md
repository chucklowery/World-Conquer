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
