// The M5 skirmish roster (roadmap M5, "minimum roster only"; ADR-0005).
//
// Compiled when WC_MINIMUM_ROSTER is defined (the Emscripten build sets it in
// tiberiandawn/CMakeLists.txt; native builds keep the stock rules).
#pragma once
#ifdef WC_MINIMUM_ROSTER

// Call once after the type classes' One_Time() (init.cpp): applies the mode
// the player chose in Settings ([Options] FullTechTree). See roster.cpp.
void Browser_Apply_Roster();

// Switches the build rules between the minimum roster (exactly the roster,
// buildable by both sides) and the stock tech tree (full = true). Safe to call
// any number of times: it starts from the stock values each time. A new match
// takes the Settings value (init.cpp Select_Game); a loaded save takes the
// mode it was saved with (save_session.cpp).
void Browser_Set_Roster(bool full);

// The mode in force: true for the stock tech tree.
bool Browser_Full_Tech_Tree();

#endif
