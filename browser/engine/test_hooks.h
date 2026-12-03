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

// Request 7: true once the test asked computer houses to stop attacking
// (house.cpp Check_Attack). Always false without --browser-test-hooks.
bool Browser_Test_Hold_Fire();

// Applies a pending request between frames; called once per Main_Loop().
void Browser_Test_Hooks_Frame();

#endif
