// Draws app/icon.png (512×512): the YingTV wordmark over a dusk sky and layered mountains.
// Needs Playwright with Chromium. Run from the repository root:  node tools/make_icon.js
// Optional: node tools/make_icon.js out.png 1024   (another file name and size, for previews)
// Wordmark font: Outfit (SIL Open Font License, see tools/fonts/OFL-Outfit.txt).
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const out = process.argv[2] || path.join(__dirname, '..', 'app', 'icon.png');
const size = Number(process.argv[3]) || 512;
const font = w => fs.readFileSync(path.join(__dirname, 'fonts', `outfit-latin-${w}-normal.woff2`)).toString('base64');

// Smooth curve through points (Catmull-Rom as cubic Béziers), closed down to the bottom edge.
function hills(pts) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
  }
  return d + ' V512 H0 Z';
}
// Angular peaks for the far ranges.
const peaks = pts => 'M' + pts.map(p => p.join(' ')).join(' L') + ' V512 H0 Z';

// Far to near: [fill, path]. Far ranges are hazy and jagged; near ones dark and rolling.
const RIDGES = [
  ['#6b6895', peaks([[0, 338], [34, 326], [58, 330], [96, 304], [118, 312], [146, 296], [170, 306], [214, 270], [236, 282], [262, 262], [286, 274], [300, 268], [338, 300], [366, 292], [404, 314], [436, 304], [470, 322], [512, 310]])],
  ['#454878', peaks([[0, 360], [40, 348], [72, 356], [110, 330], [140, 342], [176, 322], [206, 340], [244, 334], [300, 352], [334, 318], [352, 326], [380, 306], [418, 336], [456, 328], [512, 346]])],
  ['#2a2f58', hills([[0, 384], [70, 368], [150, 386], [230, 372], [310, 390], [390, 368], [460, 380], [512, 372]])],
  ['#181d3c', hills([[0, 418], [80, 404], [170, 422], [260, 408], [350, 426], [440, 406], [512, 418]])],
  ['#0b1024', hills([[0, 454], [100, 440], [210, 456], [320, 442], [420, 458], [512, 446]])]
];
// Lit west faces of the tallest far peaks, catching the glow.
const LIGHT = 'M214 270 L236 282 L222 288 Z M262 262 L286 274 L270 278 Z M146 296 L170 306 L156 309 Z';

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b1328"/>
      <stop offset=".38" stop-color="#1b2a55"/>
      <stop offset=".5" stop-color="#3e4580"/>
      <stop offset=".6" stop-color="#9a6f93"/>
      <stop offset=".68" stop-color="#f0a47e"/>
    </linearGradient>
    <radialGradient id="glow" cx="256" cy="320" r="250" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffd6a8" stop-opacity=".75"/>
      <stop offset=".45" stop-color="#f2a77c" stop-opacity=".22"/>
      <stop offset="1" stop-color="#f2a77c" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0a0f20" stop-opacity="0"/>
      <stop offset="1" stop-color="#0a0f20" stop-opacity=".55"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#sky)"/>
  <rect width="512" height="512" fill="url(#glow)"/>
  ${RIDGES.map(([fill, d]) => `<path d="${d}" fill="${fill}" stroke="${fill}" stroke-width="2" stroke-linejoin="round"/>`).join('\n  ')}
  <path d="${LIGHT}" fill="#8a7fa8" opacity=".55"/>
  <rect y="380" width="512" height="132" fill="url(#haze)"/>
  <text x="256" y="188" text-anchor="middle" font-family="Outfit" font-size="128" letter-spacing="-2" fill="#ffffff"><tspan font-weight="600">Ying</tspan><tspan font-weight="300" fill="#ffc69a" dx="-9">TV</tspan></text>
</svg>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<style>
    @font-face { font-family: Outfit; font-weight: 300; src: url(data:font/woff2;base64,${font(300)}) format('woff2'); }
    @font-face { font-family: Outfit; font-weight: 600; src: url(data:font/woff2;base64,${font(600)}) format('woff2'); }
    html, body { margin: 0; background: #0b1328; } svg { display: block; }
  </style>${svg}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out, omitBackground: false });
  await browser.close();
  console.log('Wrote ' + out);
})();
