# M7 mobile roster and implementation plan

The target roster contains **48 mobile types** across infantry, vehicles, and aircraft. Six have M5 art and browser coverage, including the Crystal Cart, a World-Conquer addition with no V4 source entry ([ADR-0010](DECISIONS.md#adr-0010-the-crystal-cart-a-refinery-shuttle-in-the-browser-build)). The other **42** are planned, including **19** marked for normal purchase in V4 and **23** that enter through missions, scripts, modes, or delivery systems.

The attached *CnC Gold Roster Data V4* provides the source IDs, purchase classifications, and technology reference. It describes the classic Tiberian Dawn source-constructor profile. Verify current engine behavior before adopting balance values or gates. The display names below identify source types and existing World-Conquer aliases. New visuals, audio, and scenario fixtures use original World-Conquer content.

## Roster

“Purchase” means normal purchase in the V4 reference. M7 browser availability is determined by the faction, producer, prerequisites, and phase. The Mobile Base is a starting and deployable unit in M5. Its later purchase path is tracked in phase 4. Linked asset slots identify engine bindings in the repository. Frame sizes and counts for planned assets need draw-code verification.

### Infantry

| ID | Unit | V4 purchase or entry path | Catalog slot | Phase |
| --- | --- | --- | --- | --- |
| `E1` | Rifle Squad | Purchase | [WF-0185](../../game/content/wireframes/previews/WF-0185.svg) | M5 |
| `E2` | Grenadier | Purchase | [WF-0186](../../game/content/wireframes/previews/WF-0186.svg) | 1 |
| `E3` | Rocket soldier | Purchase | [WF-0187](../../game/content/wireframes/previews/WF-0187.svg) | 1 |
| `E4` | Flamethrower | Purchase | [WF-0188](../../game/content/wireframes/previews/WF-0188.svg) | 1 |
| `E5` | Chemical warrior | Purchase | [WF-0189](../../game/content/wireframes/previews/WF-0189.svg) | 4 |
| `E6` | Engineer | Purchase | [WF-0190](../../game/content/wireframes/previews/WF-0190.svg) | 1 |
| `RMBO` | Commando | Purchase | [WF-0192](../../game/content/wireframes/previews/WF-0192.svg) | 4 |
| `MOEBIUS` | Dr. Moebius | Scenario placement or spawn | [WF-0191](../../game/content/wireframes/previews/WF-0191.svg) | 6 |
| `DELPHI` | Agent Delphi | Scenario placement or spawn | [WF-0184](../../game/content/wireframes/previews/WF-0184.svg) | 6 |
| `CHAN` | Dr. Chan | Scenario placement or spawn | [WF-0183](../../game/content/wireframes/previews/WF-0183.svg) | 6 |
| `C1` | Civilian 1 (Joe) | Scenario placement or spawn | [WF-0173](../../game/content/wireframes/previews/WF-0173.svg) | 6 |
| `C2` | Civilian 2 | Scenario placement or spawn | [WF-0175](../../game/content/wireframes/previews/WF-0175.svg) | 6 |
| `C3` | Civilian 3 | Scenario placement or spawn | [WF-0176](../../game/content/wireframes/previews/WF-0176.svg) | 6 |
| `C4` | Civilian 4 | Scenario placement or spawn | [WF-0177](../../game/content/wireframes/previews/WF-0177.svg) | 6 |
| `C5` | Civilian 5 | Scenario placement or spawn | [WF-0178](../../game/content/wireframes/previews/WF-0178.svg) | 6 |
| `C6` | Civilian 6 | Scenario placement or spawn | [WF-0179](../../game/content/wireframes/previews/WF-0179.svg) | 6 |
| `C7` | Civilian 7 | Scenario placement or spawn | [WF-0180](../../game/content/wireframes/previews/WF-0180.svg) | 6 |
| `C8` | Civilian 8 | Scenario placement or spawn | [WF-0181](../../game/content/wireframes/previews/WF-0181.svg) | 6 |
| `C9` | Civilian 9 | Scenario placement or spawn | [WF-0182](../../game/content/wireframes/previews/WF-0182.svg) | 6 |
| `C10` | Civilian 10 (Nikoomba) | Scenario placement or spawn | [WF-0174](../../game/content/wireframes/previews/WF-0174.svg) | 6 |

### Vehicles

| ID | Unit | V4 purchase or entry path | Catalog slot | Phase |
| --- | --- | --- | --- | --- |
| `JEEP` | Scout Car | Purchase | [WF-0283](../../game/content/wireframes/previews/WF-0283.svg) | M5 |
| `MTNK` | Battle Tank | Purchase | [WF-0289](../../game/content/wireframes/previews/WF-0289.svg) | M5 |
| `HTNK` | Mammoth tank | Purchase | [WF-0282](../../game/content/wireframes/previews/WF-0282.svg) | 2 |
| `BGGY` | Nod buggy | Purchase | [WF-0277](../../game/content/wireframes/previews/WF-0277.svg) | 1 |
| `BIKE` | Recon bike | Purchase | [WF-0276](../../game/content/wireframes/previews/WF-0276.svg) | 1 |
| `LTNK` | Light tank | Purchase | [WF-0284](../../game/content/wireframes/previews/WF-0284.svg) | 1 |
| `FTNK` | Flame tank | Purchase | [WF-0278](../../game/content/wireframes/previews/WF-0278.svg) | 2 |
| `STNK` | Stealth tank | Purchase | [WF-0291](../../game/content/wireframes/previews/WF-0291.svg) | 2 |
| `ARTY` | Artillery | Purchase | [WF-0275](../../game/content/wireframes/previews/WF-0275.svg) | 2 |
| `MLRS` | SSM launcher | Purchase | [WF-0288](../../game/content/wireframes/previews/WF-0288.svg) | 4 |
| `MSAM` | Mobile rocket launcher (MLRS) | Purchase | [WF-0287](../../game/content/wireframes/previews/WF-0287.svg) | 4 |
| `APC` | Armored personnel carrier | Purchase | [WF-0274](../../game/content/wireframes/previews/WF-0274.svg) | 2 |
| `HARV` | Harvester | Purchase | [WF-0280](../../game/content/wireframes/previews/WF-0280.svg) | M5 |
| `TCAR` | Crystal Cart | Free with each refinery; purchase at the Vehicle Factory (World-Conquer, ADR-0010) | None (original art in `tools/content/art/models.js`) | M5 |
| `MCV` | Mobile Base | Purchase in V4, starting unit in M5 | [WF-0285](../../game/content/wireframes/previews/WF-0285.svg) | M5 |
| `MHQ` | Mobile headquarters | Mode objective | [WF-0286](../../game/content/wireframes/previews/WF-0286.svg) | 5 |
| `VICE` | Visceroid | Scenario spawn | [WF-0295](../../game/content/wireframes/previews/WF-0295.svg) | 5 |
| `LST` | Hovercraft / landing craft | Scripted transport | [WF-0281](../../game/content/wireframes/previews/WF-0281.svg) | 5 |
| `BOAT` | Gunboat | Scripted patrol | [WF-0279](../../game/content/wireframes/previews/WF-0279.svg) | 5 |
| `TRIC` | Triceratops | Scenario placement or spawn | [WF-0294](../../game/content/wireframes/previews/WF-0294.svg) | 6 |
| `TREX` | Tyrannosaurus | Scenario placement or spawn | [WF-0293](../../game/content/wireframes/previews/WF-0293.svg) | 6 |
| `RAPT` | Velociraptor | Scenario placement or spawn | [WF-0290](../../game/content/wireframes/previews/WF-0290.svg) | 6 |
| `STEG` | Stegosaurus | Scenario placement or spawn | [WF-0292](../../game/content/wireframes/previews/WF-0292.svg) | 6 |

### Aircraft

| ID | Unit | V4 purchase or entry path | Catalog slot | Phase |
| --- | --- | --- | --- | --- |
| `ORCA` | Orca | Purchase | [WF-0004](../../game/content/wireframes/previews/WF-0004.svg) | 3 |
| `HELI` | Apache | Purchase | [WF-0003](../../game/content/wireframes/previews/WF-0003.svg) | 3 |
| `TRAN` | Chinook | Purchase | [WF-0005](../../game/content/wireframes/previews/WF-0005.svg) | 3 |
| `A10` | A-10 | Scripted airstrike | [WF-0001](../../game/content/wireframes/previews/WF-0001.svg) | 5 |
| `C17` | Cargo plane | Airstrip delivery | [WF-0002](../../game/content/wireframes/previews/WF-0002.svg) | 1 |

## Implementation sequence

### 0. Establish the expansion path

Keep the existing M5 profile as the browser regression target. Add an M7 profile with a reviewed allowlist keyed by engine type and faction. Audit save/load and scenario spawns along with player and AI production. For each planned unit, trace its constructor, producer exit or script path, draw routines, and required resources before enabling it. Reuse the native runtime behavior where verified. Record intentional balance or faction changes alongside the profile.

Check frame counts, pivots, facing order, packed filenames, and overlays against the draw code. Extend the procedural art pipeline under `tools/content/art/` and the pack contracts under `game/content/pack/`. Generate original 1× and 2× map sprites and 2× build cameos for purchase units. Special units need the art their entry paths actually draw. Resolve any shared body and death filenames in the pack and frame audit before enabling the four Jurassic units.

### 1. Basic infantry and ground vehicles

Add **E2, E3, E4, E6, BGGY, BIKE, LTNK, C17**. Bring up the Hand of Nod (`HAND`) and Airstrip (`AFLD`) as dependencies alongside the existing Barracks and Vehicle Factory. Implement and test the cargo plane's arrival, unload, and departure as the airstrip delivery path. Verify infantry firing and locomotion states, rocket targeting, engineer capture, turret and body facings, factory exits, and AI production. Use the existing [cargo-plane art candidate](WF_0002_CARGO_ART.md) as the starting point for reviewing `C17` frames and delivery animation.

### 2. Ground specialists and support

Add **HTNK, FTNK, STNK, ARTY, APC**. Bring up the Communications Center (`HQ`) and Repair Facility (`FIX`) where required. Verify heavy tank repair and weapon selection, flame effects, stealth concealment and reveal, artillery targeting, and APC boarding, capacity, unload, and door frame offsets. Run producer and prerequisite tests for both houses, including source-derived substitutions such as the Hand of Nod satisfying a Barracks requirement where supported.

### 3. Player-controlled aircraft

Add **ORCA, HELI, TRAN** with the Helipad (`HPAD`) and the necessary air targeting and defense behavior. Verify helipad delivery, takeoff and landing, airborne and grounded targeting, attack and rearm cycles, transport loading and unloading, and AI use. Check bundled helipad aircraft and separately ordered aircraft so their costs and delivery paths remain distinct.

### 4. Late-tech units and Mobile Base purchase

Add **E5, RMBO, MLRS, MSAM** and enable the late-tech **MCV** purchase path under the M7 profile. Audit the advanced communications center (`EYE`), advanced guard tower (`ATWR`), and Temple of Nod (`TMPL`) dependencies and substitutions against current engine behavior. Verify that each intended faction can reach its units from a normal start. Exercise commando sabotage, both distinct launcher types, and a newly purchased MCV deploying into a construction yard.

### 5. Scripted air, water, and special vehicles

Add **A10, MHQ, VICE, LST, BOAT** through their respective entry paths. Use a scripted airstrike fixture, a capture-the-flag objective fixture, a scenario-spawn fixture, and a water map for landing craft and gunboat. Verify entry and removal, targeting, transport unloading, shore or water movement, and objective ownership as applicable. Keep the purchase menu limited to the profile's eligible units.

### 6. Campaign and scenario populations

Add **MOEBIUS, DELPHI, CHAN, C1–C10, TRIC, TREX, RAPT, STEG** in original scenario fixtures. Verify placement, movement and death frames, scripted objectives, and any attack or crush behavior the engine actually exposes. Validate every individual ID and exercise the four dinosaur death animations where asset names overlap the unit art.

## Acceptance and rollout

- Each of the 42 planned IDs has a source binding, verified frame contract, packed assets, and a fixture that renders the unit through its intended entry path.
- Each of the 19 planned purchase units is verified in the correct faction's menu, can finish production through its intended producer, and respects prerequisite and technology gates. Test the separate MCV purchase and deployment path.
- Scripted, mode, mission, or delivery units appear through their intended paths and stay out of normal purchase menus. Verify that changes survive save/load where the game supports it.
- Run the content pack and art tests, 1× and 2× browser rendering checks, and the existing M5 skirmish gates. Expanded scenarios exercise all new IDs, reject wireframe draws, and check the build-time and browser budgets before public rollout.
- Use the existing browser AI-match harness for build diversity and balance once both factions have their planned unlocks. Confirm extended tech trees in scripted faction runs.

The plan includes buildings that unlock and deliver mobile units. General building and wall expansion remains a companion roster effort. See the [M5 browser rules](../../browser/engine/roster.cpp), [M2 frame audit](M2_ROSTER_CONTRACTS.md), and [M7 roadmap](../ROADMAP.md#m7-game-design-and-content-depth-ongoing-after-m5).
