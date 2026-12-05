// Test-only hooks for the browser CI (roadmap M3, automated win).
//
// Compiled into the Emscripten build only. Every hook is inert unless main()
// received --browser-test-hooks, which only the CI test passes; the play
// view calls main() with no arguments. See test_hooks.cpp.
#pragma once
#ifdef __EMSCRIPTEN__

// Removes --browser-test-hooks from argv (so the engine's own command-line
// parser never sees it) and enables the hooks if it was present.
void Browser_Test_Hooks_Parse(int& argc, char** argv);

// M7a2: the skirmish seed from --seed=N (1-65535; removed from argv by
// Browser_Test_Hooks_Parse; it does not enable the hooks). 0 when absent, and
// then the skirmish dialog's random seed stands. Init_Random() applies it
// and logs `[browser-event] seed value=N source=arg|dialog` for every match.
unsigned Browser_Test_Seed();

// M7a2: the computer players' difficulty from --difficulty=easy|normal|hard
// (a DiffType), or -1 when absent, and then the engine's default (normal)
// stands. Applied by Init_Random() with the seed; difficulty evidence only,
// until the skirmish dialog offers a choice (roadmap M7, AI difficulty).
// It is the computer house's own level: a house at DIFF_EASY gets the
// [Easy] biases and has the easy time (it is the strongest computer). The
// stock menu gives a player who picks "easy" a computer at DIFF_HARD
// (init.cpp Select_Game), and a player-facing option must do the same.
int Browser_Test_Difficulty();

class ObjectClass;
class TechnoClass;

// Request 7: true once the test asked computer houses to hold fire. Always
// false without --browser-test-hooks.
bool Browser_Test_Hold_Fire();

// Hold fire: true when `victim` is one of the player's objects and `by`
// belongs to a computer house. Used by TechnoClass::Can_Fire (no log).
bool Browser_Test_Spares(TechnoClass const* by, ObjectClass const* victim);

// As Browser_Test_Spares, at the point of harm: `how` is "launch"
// (TechnoClass::Fire_At, which an infantry firing animation reaches without
// asking Can_Fire again) or "overrun" (DriveClass::Overrun_Square). Logs
// `[browser-test] hold-fire spared how= by= house= victim=` (the first 20).
bool Browser_Test_Spare(TechnoClass const* by, ObjectClass const* victim, const char* how);

// TechnoClass::Fire_At created a projectile (request 8 watches its shooter).
void Browser_Test_Launched(TechnoClass const* by);

// Applies a pending request between frames; called once per Main_Loop().
void Browser_Test_Hooks_Frame();

#endif
