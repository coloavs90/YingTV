# Live Scores and Seasonal Touches Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Live and final scores on game cards; snowcaps, fireworks and a holiday countdown.

**Architecture:** `calendar.js` stores each game's state/score (from the schedule and from per-game summaries it polls while a game is on) and stretches live/final games' visible end. `agenda.js` renders scores on cards and the ambient line. New `seasons.js` decides the season, holidays and fireworks windows and drives `scenery.js` (snowcaps) and a fireworks layer; `main.js` calls it each minute.

**Tech Stack:** ES5, CSS animations, Playwright + node tests.

**Spec:** `docs/superpowers/specs/2026-12-05-scores-seasons-design.md`

## Global Constraints
- ES5 only; flat colors; text ≥ 24px; animate transform/opacity only.
- Score title `"<away> <as> · <home> <hs>"`; live sub `"<shortDetail>[ · <tv>]"`; final sub = shortDetail.
- Poll `summary?event=<id>` at most once a minute per live game, only when `!document.hidden`, only for games with start ≤ now < start + 8 h and state ≠ post.
- Final games stay until local midnight after their start; live games stay while state is `in`.
- Snowcaps Dec 1 – Mar 15; fireworks Jul 4 sunset–24:00 and Dec 31 sunset – Jan 1 01:00 (fallback sunset 20:30 Jul, 17:00 Dec).
- Countdown within 30 days; holidays: New Year's Day, Valentine's Day, Easter, 4th of July, Halloween, Thanksgiving, Christmas.
- Setting `seasonal: true` by default; off removes all three.

## Review Focus
1. A game that runs past start + 3 h still shows, and stops polling once ESPN says it's over.
2. No polling at all when none of your games is on (and none while hidden).
3. Final score drops off at midnight, not at start + 3 h.
4. Fireworks never pile up DOM nodes or run under a scene / while hidden.
5. Holiday dates right in other years (Easter, Thanksgiving) and the "tomorrow"/day-of wording.

---

### Task 1: Live scores
**Files:** `app/js/calendar.js`, `app/js/agenda.js`; tests in `tools/test-scenes.js`.
- [ ] Checks (ESPN routed): live summary → card title/sub and ambient "Now:" line; final stays after start+3 h until midnight and is gone after; schedule-only final score shown; still-live game shown at start + 3.5 h; no summary requests when no game is on; polling stops after `post`.
- [ ] Implement; tests pass; commit.

### Task 2: Seasonal touches
**Files:** create `app/js/seasons.js`; modify `app/js/scenery.js` (snowcaps), `app/js/main.js`, `app/index.html`, `app/css/style.css`, `app/js/settings.js` (`seasonal`), `app/js/settings-ui.js` (row); node tests for dates in `tools/test-calendar.js`, browser checks in `tools/test-scenes.js`.
- [ ] Checks: countdown texts for Dec 5 2026 ("Christmas in 20 days"), Dec 24, Dec 25, Dec 26 ("New Year's Day in 6 days"), Easter 2027 (Mar 28), Thanksgiving 2026 (Nov 26) and 2027 (Nov 25); snowcaps shown Dec 5 / hidden Jul 10; fireworks bursts Jul 4 21:30 and Jan 1 00:30, none Jul 4 14:00 / Jan 1 02:00 / under a scene / with the setting off; burst nodes removed (count stays bounded); setting off hides countdown and snowcaps.
- [ ] Implement; tests pass; screenshots checked; commit.

### Task 3: Docs and final review
- [ ] README/INSTALL lines; full test runs; fresh whole-branch review of these two tasks; fix wave.
