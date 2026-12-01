// Pause while the browser tab is hidden (roadmap M6). See browser_pause.h.
#ifdef __EMSCRIPTEN__
#include "browser_pause.h"
#include "tiberiandawn/function.h"

#include <cstdio>
#include <emscripten/emscripten.h>

// Read the page's flag. The engine calls out to JavaScript here; nothing
// calls into the engine, which is not safe while Asyncify has it suspended.
EM_JS(int, browser_page_paused, (), { return (typeof Module !== "undefined" && Module.WCPaused) ? 1 : 0; });

bool Browser_Paused(void)
{
    static bool was = false;
    bool now = browser_page_paused() != 0;
    if (now != was) {
        was = now;
        std::printf("[browser-event] %s frame=%d\n", now ? "paused" : "resumed", Frame);
        std::fflush(stdout);
    }
    return now;
}
#endif
