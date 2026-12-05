// Test-only hooks for the browser CI (roadmap M3, automated win; ADR-0004).
//
// The engine declares a skirmish won only when every other house has no
// buildings, units, infantry or aircraft left (house.cpp, MPlayer_Defeated).
// Beating the computer player by scripted play is slow and unreliable, so the
// test asks for this setup instead:
//
//   request 1 ("reduce"): every computer house loses all of its units,
//     infantry, aircraft and all buildings but one. The kept building is the
//     first one that neither builds nor shoots. The others are removed the
//     way the engine removes a sabotaged building (Limbo, then delete;
//     scenario.cpp): no death and no explosion. Destroying them instead
//     killed the kept building with their death explosions (CI runs
//     45546655452 and 45549805362).
//     The house also stops selling: its expert AI is switched off
//     (IQ 0 and IsBaseBuilding false, house.cpp:932 and 1596; no fire sale
//     or power sale; run 45553930818 set only IsBaseBuilding, which the
//     engine turned back on, and the AI sold the building) and it is
//     given enough credits that a damaged building repairs rather than sells
//     itself (building.cpp:1187). In CI run 45551864057 the computer sold the
//     kept building (logged as a kill with no attacker) before the player's
//     units arrived. Safe to repeat.
//     The area around the kept building is revealed to the player, so a
//     click on it is an attack order rather than a move into the shroud
//     (run 45556700656).
//   request 2 ("show"): centres the view on the kept building and, on the
//     next frame, logs its screen position.
//   request 3 ("units"): centres the view on the player's own units and, on
//     the next frame, logs how many there are and how many are on screen, so
//     the test can box-select them. They start around the MCV's spawn cell,
//     which the test may have driven away from before deploying.
//   Unload cadence (ADR-0010: a full cart unloads in 20 refinery bails, a
//   full harvester in 28). A cart takes crystal from any harvester next to
//   it, even one waiting by a busy refinery, so the harvester is measured
//   with the carts held:
//   request 4 ("full carts"): every Crystal Cart of the player that is out
//     collecting and not docking gets a full load (28 steps) and drives home.
//   request 5 ("hold carts, full harvesters"): the player's carts that are
//     not docking sleep where they are; every harvester of the player that is
//     out harvesting and not docking gets a full load.
//   request 6 ("release carts"): sleeping carts go back to collecting.
//   Each logs the units it changed.
//   request 7 ("hold fire", M7a2): computer houses launch no more attacks
//     (HouseClass::Check_Attack reports no urgency) and do not harm the
//     player: no firing at the player's objects (TechnoClass::Can_Fire), no
//     projectile launched at them by a firing animation already running
//     (TechnoClass::Fire_At), and no crushing the player's infantry
//     (DriveClass::Overrun_Square). The protected tests and the soak then do
//     not depend on how the computer plays. Splash from shots at anything
//     else still lands. Logs `hold-fire on`, then `hold-fire spared` for the
//     first 20 launches and overruns it stopped.
//   request 8 ("fire probe", hold fire off): a new rifleman of the first
//     computer house starts its firing animation at one of the player's
//     objects, then hold fire is switched on, as request 7, before the
//     launch frame. Logs `fire-probe start`, then `fire-probe result=stopped`
//     (no projectile), `launched` (hold fire failed) or `inconclusive`, and
//     removes the rifleman. When the engine ends the shot before its launch
//     frame (another action replaces the animation), the attempt is logged
//     with the rifleman's state and a new rifleman tries, up to five.
//
// The test then destroys the last building with real units and real input,
// so the engine's own defeat check, win screen and restart all run.
//
// Inert unless main() received --browser-test-hooks (only the CI test passes
// it); Browser_Test_Request() returns 0 otherwise.
#ifdef __EMSCRIPTEN__
#include "test_hooks.h"
#include <emscripten/emscripten.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include "tiberiandawn/function.h"

namespace {
bool enabled = false;
int pending = 0; // 0 none, 1 reduce, 2 show, 3 units, 4-6 unload cadence, 7 hold fire, 8 fire probe
bool holdFire = false;
int sparedLogged = 0;
// Request 8: the probe rifleman, until its result is logged.
InfantryClass* probe = nullptr;
int probeAttempt = 0; // 1-5 while the probe runs
int probeFrames = 0;
bool probeStopped = false;
bool probeLaunched = false;
bool reportNextFrame = false;
bool reportUnitsNextFrame = false;
BuildingClass* target = nullptr;

bool Is_Computer_House(HouseClass* house)
{
    return house && house != PlayerPtr && !house->IsHuman && !house->IsDefeated && house->Class->House >= HOUSE_MULTI1
           && house->Class->House <= HOUSE_MULTI6;
}

void Remove(TechnoClass* object)
{
    // Whatever is attached goes first. A harvester unloading at a refinery
    // is its cargo, in limbo (building.cpp:3903 Is_Something_Attached);
    // deleting the refinery alone left the harvester orphaned in limbo, where
    // the house still counts it (UScan, house.cpp:1444) and the hook never
    // sees it, so the computer could not be defeated (PR #70 win-match, run
    // 46193467925: harvester docked when the refinery was removed).
    while (object->Is_Something_Attached()) {
        FootClass* cargo = object->Detach_Object();
        if (!cargo)
            break;
        Remove(cargo);
    }
    // As scenario.cpp removes a sabotaged building: off the map and out of
    // the logic list, then deleted. No death, so nothing explodes.
    object->Limbo();
    delete object;
}

bool Target_Alive()
{
    if (!target)
        return false;
    for (int i = 0; i < Buildings.Count(); i++) {
        if (Buildings.Ptr(i) == target)
            return target->IsActive && target->Strength > 0;
    }
    return false;
}

void Reduce()
{
    TechnoClass* doomed[1024];
    int count = 0;
    if (!Target_Alive())
        target = nullptr;
    // Keep one building per call: the first that neither builds nor shoots.
    for (int i = 0; i < Buildings.Count() && !target; i++) {
        BuildingClass* b = Buildings.Ptr(i);
        if (!b->IsInLimbo && Is_Computer_House(b->House) && b->Class->ToBuild == RTTI_NONE
            && b->Class->Primary == WEAPON_NONE) {
            target = b;
        }
    }
    for (int i = 0; i < Buildings.Count() && !target; i++) {
        BuildingClass* b = Buildings.Ptr(i);
        if (!b->IsInLimbo && Is_Computer_House(b->House))
            target = b;
    }
    // Production in progress is a unit in limbo inside a factory, and the
    // house counts it (UScan, house.cpp:1444), so the house could never be
    // defeated once its factory building was removed (CI run 45906085064:
    // the last building was destroyed, the computer kept a half-built unit).
    // Abandon it the engine's way (house.cpp:2529): delete, refund, free.
    for (int h = HOUSE_MULTI1; h <= HOUSE_MULTI6; h++) {
        HouseClass* house = HouseClass::As_Pointer((HousesType)h);
        if (Is_Computer_House(house)) {
            static const RTTIType kinds[] = {RTTI_UNITTYPE, RTTI_INFANTRYTYPE, RTTI_AIRCRAFTTYPE, RTTI_BUILDINGTYPE};
            for (RTTIType kind : kinds)
                house->Abandon_Production(kind);
        }
    }
    // Collect first: removing objects changes the lists being walked.
    for (int i = 0; i < Buildings.Count() && count < 1024; i++) {
        BuildingClass* b = Buildings.Ptr(i);
        if (b != target && !b->IsInLimbo && Is_Computer_House(b->House))
            doomed[count++] = b;
    }
    for (int i = 0; i < Units.Count() && count < 1024; i++) {
        UnitClass* u = Units.Ptr(i);
        if (!u->IsInLimbo && Is_Computer_House(u->House))
            doomed[count++] = u;
    }
    for (int i = 0; i < Infantry.Count() && count < 1024; i++) {
        InfantryClass* n = Infantry.Ptr(i);
        if (!n->IsInLimbo && Is_Computer_House(n->House))
            doomed[count++] = n;
    }
    for (int i = 0; i < Aircraft.Count() && count < 1024; i++) {
        AircraftClass* a = Aircraft.Ptr(i);
        if (!a->IsInLimbo && Is_Computer_House(a->House))
            doomed[count++] = a;
    }
    for (int i = 0; i < count; i++)
        Remove(doomed[i]);
    // Stop the computer selling what is left (see the file comment).
    for (int h = HOUSE_MULTI1; h <= HOUSE_MULTI6; h++) {
        HouseClass* house = HouseClass::As_Pointer((HousesType)h);
        if (Is_Computer_House(house)) {
            // IQ 0 too: house.cpp:932 turns base building back on every tick
            // while IQ >= Rule.IQProduction (CI run 45553930818).
            house->IQ = 0;
            house->IsBaseBuilding = false;
            house->State = STATE_BUILDUP;
            if (house->Credits < 5000)
                house->Credits = 5000;
        }
    }
    if (target) {
        Map.Sight_From(PlayerPtr, Coord_Cell(target->Center_Coord()), 4, false);
        printf("[browser-event] test-reduced removed=%d target=%s house=%s cell=%d,%d\n",
               count,
               target->Class->IniName,
               target->House->Class->IniName,
               Cell_X(Coord_Cell(target->Coord)),
               Cell_Y(Coord_Cell(target->Coord)));
    } else {
        printf("[browser-event] test-reduced removed=%d target=none\n", count);
    }
    fflush(stdout);
}
// The player's mobile units (not in limbo); fills `out` and returns the count.
int Player_Units(FootClass** out, int max)
{
    int count = 0;
    for (int i = 0; i < Units.Count() && count < max; i++) {
        UnitClass* u = Units.Ptr(i);
        if (u->IsActive && !u->IsInLimbo && u->House == PlayerPtr)
            out[count++] = u;
    }
    for (int i = 0; i < Infantry.Count() && count < max; i++) {
        InfantryClass* n = Infantry.Ptr(i);
        if (n->IsActive && !n->IsInLimbo && n->House == PlayerPtr)
            out[count++] = n;
    }
    return count;
}
} // namespace

namespace {
void Hold_Fire_On(const char* why)
{
    holdFire = true;
    printf("[browser-test] hold-fire on%s\n", why);
    fflush(stdout);
}

bool Probe_Alive()
{
    if (!probe)
        return false;
    for (int i = 0; i < Infantry.Count(); i++) {
        if (Infantry.Ptr(i) == probe)
            return probe->IsActive && !probe->IsInLimbo && probe->Strength > 0;
    }
    return false;
}

// The player's first object on the map: a building, else a unit.
TechnoClass* Player_Target()
{
    for (int i = 0; i < Buildings.Count(); i++) {
        BuildingClass* b = Buildings.Ptr(i);
        if (b->IsActive && !b->IsInLimbo && b->House == PlayerPtr)
            return b;
    }
    FootClass* units[1];
    return Player_Units(units, 1) ? units[0] : nullptr;
}

HouseClass* Probe_House()
{
    for (int h = HOUSE_MULTI1; h <= HOUSE_MULTI6; h++) {
        HouseClass* candidate = HouseClass::As_Pointer((HousesType)h);
        if (Is_Computer_House(candidate))
            return candidate;
    }
    return nullptr;
}

// Starts one attempt: a new rifleman of the computer begins the engine's own
// shot (InfantryClass::AI, FIRE_OK) at one of the player's objects. Returns
// the reason it could not, or nullptr.
const char* Fire_Probe_Attempt()
{
    HouseClass* house = Probe_House();
    TechnoClass* victim = Player_Target();
    // Next to one of the computer's buildings when it has one (its MCV may
    // be about to deploy), away from the player's units: Fire_At does not
    // check range. Later attempts start further out.
    TechnoClass* home = nullptr;
    for (int i = 0; i < Buildings.Count() && house && !home; i++) {
        BuildingClass* b = Buildings.Ptr(i);
        if (b->IsActive && !b->IsInLimbo && b->House == house)
            home = b;
    }
    for (int i = 0; i < Units.Count() && house && !home; i++) {
        UnitClass* u = Units.Ptr(i);
        if (u->IsActive && !u->IsInLimbo && u->House == house)
            home = u;
    }
    if (!house || !home)
        return "no-computer-house";
    if (!victim)
        return "no-player-object";
    CELL cell = Coord_Cell(home->Center_Coord());
    CELL out = XY_Cell(Cell_X(cell), Cell_Y(cell) + 3 * (probeAttempt - 1));
    if (probeAttempt > 1 && Map.In_Radar(out))
        cell = out;
    cell = Map.Nearby_Location(cell);
    InfantryClass* n = new InfantryClass(INFANTRY_E1, house->Class->House);
    if (!n)
        return "no-infantry-slot";
    if (!n->Unlimbo(Cell_Coord(cell), DIR_N)) {
        delete n;
        return "no-room";
    }
    // Sleep keeps the mission from changing the target; the animation runs
    // whatever the mission.
    n->Assign_Mission(MISSION_SLEEP);
    n->Commence();
    n->Assign_Target(victim->As_Target());
    n->Do_Action(DO_FIRE_WEAPON);
    n->IsFiring = true;
    probe = n;
    probeFrames = 0;
    probeStopped = false;
    probeLaunched = false;
    printf("[browser-test] fire-probe start attempt=%d shooter=%s house=%s victim=%s cell=%d,%d launch-stage=%d\n",
           probeAttempt,
           n->Class->IniName,
           house->Class->IniName,
           victim->Class_Of().IniName,
           Cell_X(cell),
           Cell_Y(cell),
           (int)n->Class->FireLaunch);
    fflush(stdout);
    return nullptr;
}

void Fire_Probe_End(const char* result, const char* reason)
{
    printf("[browser-test] fire-probe result=%s attempts=%d frames=%d%s\n", result, probeAttempt, probeFrames, reason);
    fflush(stdout);
    probeAttempt = 0;
}

void Fire_Probe()
{
    if (holdFire || probe || probeAttempt) {
        Fire_Probe_End("inconclusive", holdFire ? " reason=hold-fire-already-on" : " reason=probe-running");
        return;
    }
    probeAttempt = 1;
    const char* reason = Fire_Probe_Attempt();
    if (reason) {
        char text[64];
        snprintf(text, sizeof(text), " reason=%s", reason);
        Fire_Probe_End("inconclusive", text);
        return;
    }
    // Hold fire comes on while the animation runs, before its launch frame.
    Hold_Fire_On(" by=fire-probe");
}

void Fire_Probe_Frame()
{
    if (!probe)
        return;
    probeFrames++;
    const bool alive = Probe_Alive();
    if (probeLaunched || probeStopped) {
        Fire_Probe_End(probeLaunched ? "launched" : "stopped", "");
        if (alive)
            Remove(probe);
        probe = nullptr;
        return;
    }
    const char* reason = nullptr;
    if (!alive) {
        reason = "shooter-gone";
    } else if (!probe->IsFiring) {
        // The engine ended the shot without reaching Fire_At (another action
        // replaced the animation, damage, or the target went away).
        reason = "animation-ended";
    } else if (probeFrames > 150) {
        reason = "timeout";
    }
    if (!reason)
        return;
    char text[256];
    if (alive) {
        snprintf(text,
                 sizeof(text),
                 " reason=%s doing=%d rate=%d stage=%d strength=%d fear=%d prone=%d driving=%d target=%d mission=%d",
                 reason,
                 (int)probe->Doing,
                 probe->Fetch_Rate(),
                 probe->Fetch_Stage(),
                 (int)probe->Strength,
                 (int)probe->Fear,
                 (int)probe->IsProne,
                 (int)probe->IsDriving,
                 (int)Target_Legal(probe->TarCom),
                 (int)probe->Mission);
        Remove(probe);
    } else {
        snprintf(text, sizeof(text), " reason=%s", reason);
    }
    probe = nullptr;
    // Each attempt is logged; up to five, then the probe gives up.
    printf("[browser-test] fire-probe attempt=%d inconclusive frames=%d%s\n", probeAttempt, probeFrames, text);
    fflush(stdout);
    const char* again = probeAttempt < 5 ? (probeAttempt++, Fire_Probe_Attempt()) : "attempts-used";
    if (again) {
        snprintf(text, sizeof(text), " reason=%s", again);
        Fire_Probe_End("inconclusive", text);
    }
}
} // namespace

extern "C" EMSCRIPTEN_KEEPALIVE int Browser_Test_Request(int request)
{
    if (!enabled || request < 1 || request > 8)
        return 0;
    pending = request;
    return 1;
}

bool Browser_Test_Hold_Fire()
{
    return holdFire;
}

bool Browser_Test_Spares(TechnoClass const* by, ObjectClass const* victim)
{
    return holdFire && by && victim && PlayerPtr && !by->House->IsHuman && victim->Is_Techno()
           && ((TechnoClass const*)victim)->House == PlayerPtr;
}

bool Browser_Test_Spare(TechnoClass const* by, ObjectClass const* victim, const char* how)
{
    if (!Browser_Test_Spares(by, victim))
        return false;
    if (by == probe)
        probeStopped = true;
    if (sparedLogged < 20) {
        sparedLogged++;
        printf("[browser-test] hold-fire spared how=%s by=%s house=%s victim=%s\n",
               how,
               by->Class_Of().IniName,
               by->House->Class->IniName,
               victim->Class_Of().IniName);
        fflush(stdout);
    }
    return true;
}

void Browser_Test_Launched(TechnoClass const* by)
{
    if (by && by == probe)
        probeLaunched = true;
}

static unsigned seed = 0;
static int difficulty = -1;

unsigned Browser_Test_Seed()
{
    return seed;
}

int Browser_Test_Difficulty()
{
    return difficulty;
}

void Browser_Test_Hooks_Parse(int& argc, char** argv)
{
    int out = 0;
    for (int i = 0; i < argc; i++) {
        if (i > 0 && strcmp(argv[i], "--browser-test-hooks") == 0) {
            enabled = true;
            continue;
        }
        if (i > 0 && strncmp(argv[i], "--difficulty=", 13) == 0) {
            const char* v = argv[i] + 13;
            if (strcmp(v, "easy") == 0) {
                difficulty = DIFF_EASY;
            } else if (strcmp(v, "normal") == 0) {
                difficulty = DIFF_NORMAL;
            } else if (strcmp(v, "hard") == 0) {
                difficulty = DIFF_HARD;
            } else {
                printf("[browser-game] ignored invalid %s\n", argv[i]);
            }
            continue;
        }
        if (i > 0 && strncmp(argv[i], "--seed=", 7) == 0) {
            long value = strtol(argv[i] + 7, NULL, 10);
            if (value >= 1 && value <= 65535) {
                seed = (unsigned)value;
            } else {
                printf("[browser-game] ignored invalid %s\n", argv[i]);
            }
            continue;
        }
        argv[out++] = argv[i];
    }
    argc = out;
    if (enabled) {
        printf("[browser-test] test hooks enabled\n");
        fflush(stdout);
    }
}

void Browser_Test_Hooks_Frame()
{
    if (!enabled)
        return;
    if (reportNextFrame) {
        reportNextFrame = false;
        int x, y;
        if (Target_Alive() && Map.Coord_To_Pixel(target->Center_Coord(), x, y)) {
            printf("[browser-event] test-target name=%s x=%d y=%d\n",
                   target->Class->IniName,
                   x + Map.TacPixelX,
                   y + Map.TacPixelY);
        } else {
            printf("[browser-event] test-target name=none\n");
        }
        fflush(stdout);
    }
    if (reportUnitsNextFrame) {
        reportUnitsNextFrame = false;
        FootClass* units[256];
        int total = Player_Units(units, 256), visible = 0;
        for (int i = 0; i < total; i++) {
            int x, y;
            if (Map.Coord_To_Pixel(units[i]->Center_Coord(), x, y))
                visible++;
        }
        printf("[browser-event] test-units total=%d visible=%d\n", total, visible);
        fflush(stdout);
    }
    Fire_Probe_Frame();
    int request = pending;
    pending = 0;
    if (request == 1) {
        Reduce();
    } else if (request == 2) {
        if (Target_Alive()) {
            Map.Center_Map(target->Center_Coord());
            Map.Flag_To_Redraw(true);
        }
        reportNextFrame = true;
    } else if (request == 3) {
        FootClass* units[256];
        int total = Player_Units(units, 256);
        if (total) {
            long x = 0, y = 0;
            for (int i = 0; i < total; i++) {
                x += Coord_X(units[i]->Center_Coord());
                y += Coord_Y(units[i]->Center_Coord());
            }
            Map.Center_Map(XY_Coord((int)(x / total), (int)(y / total)));
            Map.Flag_To_Redraw(true);
        }
        reportUnitsNextFrame = true;
    } else if (request == 7) {
        Hold_Fire_On("");
    } else if (request == 8) {
        Fire_Probe();
    } else if (request >= 4 && request <= 6) {
        int changed = 0;
        for (int i = 0; i < Units.Count(); i++) {
            UnitClass* u = Units.Ptr(i);
            if (!u->IsActive || u->IsInLimbo || u->House != PlayerPtr || u->In_Radio_Contact())
                continue;
            const bool cart = Is_Crystal_Cart(u->Class->Type);
            if (!cart && *u != UNIT_HARVESTER)
                continue;
            if (request == 6) {
                if (cart && u->Mission == MISSION_SLEEP) {
                    u->Assign_Mission(MISSION_HARVEST);
                    printf("[browser-event] test-cart-release id=%d\n", (int)u->As_Target());
                    changed++;
                }
            } else if (request == 5 && cart) {
                if (u->Mission != MISSION_SLEEP) {
                    u->Assign_Destination(TARGET_NONE);
                    u->Assign_Mission(MISSION_SLEEP);
                    printf("[browser-event] test-cart-hold id=%d\n", (int)u->As_Target());
                    changed++;
                }
            } else if (u->Mission == MISSION_HARVEST && cart == (request == 4)) {
                u->Tiberium = UnitTypeClass::STEP_COUNT;
                u->Mark(MARK_CHANGE);
                printf("[browser-event] test-full-load unit=%s id=%d\n", u->Class->IniName, (int)u->As_Target());
                changed++;
            }
        }
        printf("[browser-event] test-request request=%d changed=%d\n", request, changed);
        fflush(stdout);
    }
}
#endif
