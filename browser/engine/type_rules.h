// Balance values from RULES.INI, per type (roadmap M7; ADR-0008).
//
// Compiled when WC_TYPE_RULES is defined (the Emscripten build sets it in
// tiberiandawn/CMakeLists.txt; native builds keep the compiled values).
#pragma once
#ifdef WC_TYPE_RULES

class CCINIClass;
class TechnoTypeClass;

// The data path copy of RULES.INI, never the user path (ADR-0008
// decision 5). Returns false when the pack has none.
bool Browser_Load_Type_Rules(CCINIClass& ini);

// Call once after Browser_Apply_Roster() (init.cpp): applies every
// per-type, weapon, warhead and faction value, logs each read-back and
// `rules applied=N`, then re-applies the roster so ownership takes effect.
void Browser_Apply_Type_Rules(CCINIClass& ini);

// Called by Browser_Set_Roster() at the end of every switch (start-up, new
// match, load; ADR-0008 addendum 2026-12-03). In minimum-roster mode, every
// type with an Owner= key takes that ownership; in full-tech-tree mode the
// stock faction split stands.
void Browser_Apply_Rule_Owners(bool full_tech_tree);

// Test log: each faction's build list (buildable types it owns, before
// prerequisites), after a match starts and after a save loads.
void Browser_Log_Build_List(const char* when);

#endif
