# Playtests

Player gates (roadmap, "Playtest protocol") are recorded here. A gate is met
only by a session on the **published** site with at least three people who
have not worked on the project, and no help beyond the in-game text and the
play page's guide.

## How to run a session

1. Send each tester the play link: https://chucklowery.github.io/World-Conquer/
   and nothing else. Do not explain the controls or the goal.
2. Ask them to play one skirmish against the computer, thinking aloud if
   they can (a screen recording helps, but is optional).
3. After the match, ask the questions below and fill in one table row per
   tester. Quote them exactly for the "quote" column.

One session can cover three gates at once: the M5 player gate, the M6
player gate and the HD sign-off (sections below).

Questions:

- Which browser and operating system did you use?
- How long from opening the link until your match started? (Measure it if
  you are watching.)
- Did you finish a match (win or lose)? If not, why did you stop?
- What could you not identify or work out?
- For each of these, what is it for? Construction Yard, Power Plant,
  Refinery, Barracks, Vehicle Factory, Guard Tower, Harvester, Crystal Cart,
  Rifle Squad, Scout Car, Battle Tank. (Score how many of the 11 they named
  correctly.)
- Did any key or click do something you did not expect? Did the page ever
  go back, reload, zoom, open a browser menu or leave the game? (M6)
- If you switched to another tab during the match, did the game wait for
  you? If you saved, did loading bring the match back? (M6; only if they
  tried it)
- Anything else? (one quote)

## M5 player gate

Pass when: 3 of 3 testers start a match unaided, at least 2 of 3 finish a
match against the AI, and every tester names what each of the 11 roster
objects is for (10 before the Crystal Cart, ADR-0010).

Site version tested: _commit SHA from the page footer or the deploy run_

| Tester | Browser / OS | Time to first match | Started unaided | Finished match | Roster named (of 11) | Could not work out | Quote |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | | | | | | | |
| T2 | | | | | | | |
| T3 | | | | | | | |

Result: **not yet run.** Record the date, the testers (initials or an
alias) and the outcome here, then add an `Evidence:` line to M5 in
`docs/ROADMAP.md`.

## M6 player gate

Pass when: no tester reports lost input or an accidental page navigation
(roadmap M6). Use the M6 questions above; record each tester's answer.

| Tester | Unexpected key or click | Page navigated, zoomed or opened a menu | Tab switch / save (if tried) |
| --- | --- | --- | --- |
| T1 | | | |
| T2 | | | |
| T3 | | | |

Result: **not yet run.**

## HD sign-off (owner)

The HD exit gate needs the owner to sign off a side-by-side capture of the
default skirmish with HD sprites on and off (play view, Settings, HD
sprites). Record the date, the site version and the decision here, then add
the HD `Evidence:` line to `docs/ROADMAP.md`.

Result: **not yet done.**
