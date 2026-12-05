# Scenes: snowfall and fireplace

## Intent

Let people turn the TV into part of the room's mood, for example a crackling fireplace or falling
snow while guests are over. The TV isn't being watched; it sets the atmosphere. Scenes are put on
deliberately, and can optionally appear by themselves when the TV sits idle.

## Goals

- Two illustrated, animated scenes: **Snowfall** and **Fireplace**.
- Start one on purpose from the home screen; it fills the screen until someone presses a button.
- Optionally show a scene instead of the plain clock when ambient mode starts after idle time.
- Smooth on older Samsung TVs (Tizen 3.0 / Chromium 47 and up).
- Same flat look as the rest of YingTV.

## Non-goals

- Sound (decided: silent). People can play their own music over a scene.
- Real video footage (decided: illustrated).
- Scenes beyond these two for now. The structure should make adding one easy later.
- User-customizable scenes (speed, density, colors).

## Anti-goals (a failure even if it technically works)

- Stuttering or choppy motion: a calm scene that jerks is worse than none.
- Visible color banding: no gradients (the scenery just went flat for this reason).
- Burn-in on the TV from a scene left on for hours.
- Samsung's own screensaver taking over in the middle of a scene.

## Approaches considered

- **A. Moving layers (chosen).** Each scene is a few pre-drawn layers that only move, scale or
  fade (CSS transform/opacity animations), which TVs run in graphics hardware. Smooth even on old
  TVs, and it matches how the app already animates. Trade-off: motion follows set loops; hidden by
  giving each layer a different loop length.
- **B. Drawing every frame in code (canvas).** More natural, never repeats, but redrawing the full
  screen 60 times a second is likely to stutter on older TVs. Rejected for that reason.
- Pre-rendered video-style animations: bigger and blurrier, and illustrated was chosen. Ruled out.

## Decided

- Illustrated, flat style; silent; animated with moving layers (approach A).
- Started from the home screen, and optionally used as the idle screen.

## My calls (correct any of these)

- **Scenes button** next to Settings under the app tiles. It opens a small picker with two large
  cards (Snowfall, Fireplace); OK starts the scene.
- **Leaving a scene:** any button returns to the home screen, with focus where it was. That first
  press only leaves the scene; it doesn't also open an app.
- **A small clock** in a corner during a scene, so the TV stays useful at a glance.
- **Snowfall** falls over the existing mountain landscape, in the current time of day's colors,
  with the home screen's tiles and weather hidden. Three layers of flakes: near ones bigger and
  faster, far ones smaller and slower, with a little sideways drift for depth. Each layer loops
  seamlessly over a different length of time.
- **Fireplace** is its own picture: a dark room, a stone hearth and logs in flat shapes, several
  layers of flame shapes that sway and flicker (anchored at their base), a few embers drifting up,
  and the warm light on the hearth pulsing gently via the opacity of solid shapes (no gradients).
- **Idle setting:** Settings gets an "Ambient mode shows" choice: Clock (today's behavior,
  default), Snowfall or Fireplace. The existing "after N minutes" setting still decides when.
- **Samsung's screensaver** is turned off while a scene shows and restored after, through
  Samsung's TV app interface (webapis), which the app doesn't load yet.
- **Burn-in:** the whole scene shifts by a few pixels every few minutes, like the ambient clock does
  now.
- **Performance:** only transform and opacity animate; animations pause when the app is hidden.

## Left to the builder

- Exact shapes, colors, counts and loop lengths, tuned by eye in the browser preview.
- How the scene layers are drawn (SVG made at startup, like the mountains, is the natural fit).
- Where the scene code lives (a new `app/js/scenes.js` is the natural fit).

## Constraints

- Chromium 47: ES5, no CSS variables, grid or flex `gap`; `-webkit-` prefixes on animations.
- Fixed 1920x1080 stage, scaled to the window.
- Remote navigation goes through the existing scope system in `app/js/nav.js`.
