# Agent instructions for the roadmap milestones

This folder holds self-contained instructions that let a coding agent (for
example Codex or Claude Code) work on a roadmap milestone without any earlier
conversation. A session is one branch and one PR, roughly 6–8 hours of work.
`docs/ROADMAP.md` is the authority on milestones and gates; these files say
how to carry out a session.

| File | What it is |
| --- | --- |
| [`AGENT_GUIDE.md`](AGENT_GUIDE.md) | Shared context, hard rules, build/test commands, code map, PR and report format. **Include it in every session.** |
| [`M6-M7-next-steps.md`](M6-M7-next-steps.md) | **Current status and order of work** (2026-12-03): findings at `6d1f793`, M7a as two sessions (M7a1, M7a2) and the rest of M7, with session prompts |
| [`M6-M7-readiness-review.md`](M6-M7-readiness-review.md) | M6 and M7 design reference (2026-12-01): saves, input, settings, balance data, harness, maps and campaign, with proposed sessions |
| [`M1-engine-in-browser.md`](M1-engine-in-browser.md) | M1 as a single-session plan (Phases 0–9) and its exit gate (done) |
| [`M2-original-data-pack.md`](M2-original-data-pack.md) | M2 as four sessions (M2a: Phases 0–3, M2b: 4–6, M2c: 7–8, M2d: 9–10), with session gates and the exit gate (done) |
| [`UI-command-interface.md`](UI-command-interface.md) | UI design brief and six sessions (UI-A to UI-F); delivered inside M5 |

## Order of work

| Step | Session | Status |
| --- | --- | --- |
| Done | **M1** stock engine in the browser; **M2a–M2d** original data pack; **M3** playable skirmish; **M4** load, budgets and browser reach; **M5** readable slice (CI and budget gates; UI-A to UI-F delivered inside it) | Merged: PRs #56–#61, #66–#81. See the roadmap's `Evidence:` lines |
| Open | **HD** sprites: 8 of 9 items done. Left: frame time with full redraws in three browsers, and the owner's side-by-side sign-off | Roadmap HD section; the sign-off joins the playtest |
| Done | **M6** saves, input, tab pause, settings, right-click orders | Merged: [PR #82](https://github.com/chucklowery/World-Conquer/pull/82). CI gate evidenced; player gate waits for the playtest |
| Done | **Crystal Cart** (ADR-0010) | Merged: [PR #83](https://github.com/chucklowery/World-Conquer/pull/83); guarded and recorded in the M6 close-out |
| Done | **M6 close-out**: M6 evidence, Crystal Cart guard and ADR, naming fixes, heap reporting, docs and playtest form | Merged: [PR #84](https://github.com/chucklowery/World-Conquer/pull/84) |
| Done | **Owner session follow-ups**: comms centre and walls in the roster (14 objects), full tech tree switch, saves keep their tech tree, Crystal Cart rework | Merged: [PR #85](https://github.com/chucklowery/World-Conquer/pull/85). Feedback only; it does not count toward a player gate |
| Owner | **Re-run MinGW** at `6d1f793` (cancelled by a stuck package mirror), then the **playtest**: the M5 and M6 player gates and the HD sign-off, in one session | Next-steps section 4, steps 1–2; `docs/browser/PLAYTESTS.md` |
| Review | **M7a1** (`RULES.INI` per-type overrides, ADR-0008 and addendum) and **M7a2** (AI instrumentation, seeded matrix, `[AI]` tuning, soak off the AI, difficulty evidence, faction notes), as separate commits on branch `claude/sweet-wright-fzl4tt` | CI green except Windows (libsdl.org download). M7a2 gate: 15 of 15 matrix matches within 30 minutes; three green `vanilla` runs after merge. `docs/browser/M7_SESSION_LOG.md` |
| Then | **M7b → M7f**: roster phase 1, balance harness, maps 4–5, campaign, accessibility | Readiness review section 5.6, as amended by next-steps section 4, step 5. Order set by the playtest |
| Any time | **S1**: multiplayer spike | Roadmap S1; independent |

**Review and merge each PR before starting the next session in its own
track.** The merge between sessions is the checkpoint for catching problems
(for example, rebuild locally and look at the screenshots) before later work
builds on them.

## How to start a session

Give the agent repository access (`chucklowery/World-Conquer`) and send the
prompt for that session from section 5 of
[`M6-M7-next-steps.md`](M6-M7-next-steps.md) (M7a1 and M7a2). For M7
sessions after M7a, use the template in section 7 of the readiness review
with `<S>` replaced by the session.

If a session is interrupted, resume with: "Continue session <S>. Read its
session log and the PR first, then carry on from the first item not marked
done."

## Reviewing the agent's PR (the owner's checklist)

1. Every item of that session's gate has evidence (CI links, logs,
   screenshots or metrics), not just a claim. Look at the match jobs'
   screenshots: the map, sidebar and radar should be drawn by the engine,
   and placed or produced objects should be visible.
2. Check the test asserts what matters: `[browser-event]` lines for placed,
   produced, harvest-unload and credits, plus `[browser-input]` positions for
   clicks. A test that only checks "the frame changed" is not enough; that
   gap hid a real mouse bug in M1.
3. No binary game data is committed; generated outputs live only in CI
   artifacts. Run `git diff --stat` and look for `.MIX`, `.SHP`, `.PAL`,
   `.CPS`, `.FNT`, `.TEM` or `.BIN` files.
4. No parallel simulation code (AGENT_GUIDE.md rule 1); the legacy demos
   were removed in M3.
5. Engine C++ changes are small, guarded by `__EMSCRIPTEN__` or a named
   macro (`WC_BROWSER_UI`, `WC_MINIMUM_ROSTER`, `WC_SKIRMISH_SAVES`,
   `WC_CRYSTAL_CART`, ...), recorded in an ADR when they change gameplay,
   and the native build jobs are green.
6. Docs are updated in the same PR: the roadmap's `Evidence:` or
   `Progress:` line, and any roster, onboarding or playtest text the change
   affects.
