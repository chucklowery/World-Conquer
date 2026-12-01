// Pause while the browser tab is hidden (roadmap M6 "Tab handling").
//
// The page sets Module.WCPaused on visibilitychange (shell.html). Main_Loop
// asks Browser_Paused() at the top of every frame; while it is true in a
// single-player game (campaign or skirmish), the frame is skipped: no input,
// logic or rendering, only a cooperative yield. The game paces one logic
// frame per Main_Loop call (FrameTimer, Sync_Delay), so nothing is replayed
// on return. Browsers throttle hidden tabs' timers anyway; without this the
// match kept running, slowly, while nobody watched.
#pragma once
#ifdef __EMSCRIPTEN__

// True while the page reports itself hidden. Logs each change with the game
// frame ([browser-event] paused/resumed frame=N).
bool Browser_Paused(void);

#endif
