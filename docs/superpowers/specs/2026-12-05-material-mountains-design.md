# Background: folded-paper mountains (short design)

**Intent.** Replace the home screen's background (five wavy SVG ridgelines with trees) with a
clean, Material-style abstract drawing of mountains, which the owner picked from three
mockups ("option A, folded paper"). The owner refined it: no sun, snowcaps exactly as wide as
the peak at their height, the ground band moved down clear of the buttons and the calendar,
and panels slightly see-through. The day/night colors and the winter snow stay.

**Goals**
- Seven flat peaks in three rows: two tall back peaks, three middle, two near. Each peak is two
  triangles, a lit left face and a shaded right face. A thin flat shadow (black, 18–22%
  opacity, 8px down) sits under each row.
- No sun. A flat ground band at y 1036–1080 (below the buttons' and calendar's 1000 bottom).
- Snow: small caps on the two back peaks all year; in winter (seasons.js `winter()`, Dec 1 to
  Mar 15) those caps are deeper and the three middle peaks get caps too. A cap's outer corners
  lie exactly on the peak's two slopes; its lower edge zigzags; lit and shaded halves.
  The "Seasonal touches" setting off removes only the winter extra.
- Colors through the day as today: four palettes (night, dawn, day, dusk), blended between by
  the existing sunrise/sunset timing, "Always night" and `?sky=` still work. Night shows the
  stars and still sets `sky-dark`. Colors as in the approved mockups (builder's mockup script).
- Panels (app tiles, weather cards, calendar, Scenes/Settings buttons) about 80% opaque; the
  focused one about 92%; the calendar placeholder about 80% too (at 60% its text was unreadable
  over snow). Secondary grey text on these panels is a lighter grey so it reads over bright snow.
- Snowfall and Rain scenes and the picker thumbnails keep cloning `#scenery`, so they show the
  new mountains with no other change.

**Non-goals.** Moving or resizing anything on the home screen; new settings; changing scenes,
fireworks or the clock.

**Anti-goals.** Gradients (they band on TVs); text harder to read on the see-through panels;
snowcaps that stick out past or fall short of a peak's slopes; the ground band edge lining up
with the panels' bottom edge.

**Constraints.** Chromium 47 (ES5, rgba fine, no backdrop blur); one SVG drawn once at
startup, recolored in place each minute (no redraw).

**Approaches.** (1) Redraw inside scenery.js with the same API (`draw`, `update`, `setMode`,
`setSnowcaps`), chosen. (2) Prebuilt images per time of day: band on TVs and can't blend
between palettes. (3) CSS shapes: can't draw the faceted peaks cleanly.

**Builder's calls.** The trees go (they don't fit the style). Exact palette colors and the
transparency levels as mocked up. Tests that pin the old ridges' shapes and the old snowcap
element are rewritten for the new drawing.
