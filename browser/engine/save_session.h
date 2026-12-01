// Skirmish saves for the browser build (ADR-0007, roadmap M6 "Saves").
//
// Compiled when WC_SKIRMISH_SAVES is defined (the Emscripten build sets it in
// tiberiandawn/CMakeLists.txt; native builds keep the stock save format).
//
// Every save written by such a build carries a session block directly after
// the save's version word: what the skirmish setup dialog configures (game
// mode, player side, MPlayer* values, Special flags, score tallies) and the
// build identity the page passed as --save-id. Load_Game reads it before
// Clear_Scenario, so the scenario, houses and post-load fixups all see the
// saved session; Get_Savefile_Info reads it to mark saves from another build
// invalid, which the load dialog reports with the obsolete-save message.
#pragma once
#ifdef WC_SKIRMISH_SAVES

class FileClass;

// Added to SAVEGAME_VERSION (saveload.cpp), so a build without the block
// refuses these saves, and the reverse.
#define WC_SAVE_SESSION_VERSION_BIAS 0x5753u

// --save-id=<hex> from main()'s arguments (startup.cpp); the last one wins.
void Browser_Save_Session_Parse(int argc, char** argv);

// Writes the session block. Returns false on a write error.
bool Browser_Save_Session(FileClass& file);

// Reads and checks the session block that follows the version word. With
// apply set, restores the session globals once the block is accepted. On
// failure *reason is a short word for the test log (format, version, build).
// For a skirmish save, *side (if given) receives the side the player chose,
// for the save list's "(Aster)"/"(Forge)" prefix; otherwise it is unchanged.
bool Browser_Load_Session(FileClass& file, bool apply, const char** reason, int* side = nullptr);

// Test log after a save or load of slot (saved/loaded): mode, the player's
// credits and structures, so a test can compare a match before and after.
void Browser_Log_Save_Event(const char* what, int slot);

// Test log when the load dialog refuses a save (Get_Savefile_Info failed).
void Browser_Log_Save_Refused(int slot, const char* reason);

#endif
