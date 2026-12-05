// Draws app/icon.png (512×512): the YingTV name standing in the same daytime mountain scene
// the app opens to (sky, snow-edged ridge and pine forest colors come from app/js/scenery.js).
// The ridge sits on the letters' baseline, so only the tail of the "g" goes behind it.
// Also writes app/icon-256.png for the small icon in the TV's Apps bar. The TV scales sideloaded
// icons without smoothing, so a 128px icon blown up there shows stair-stepped diagonals (the Y and V);
// 256px leaves it only scaling down a little. config.xml lists both and the TV picks one.
// Needs Playwright with Chromium. Run from the repository root:  node tools/make_icon.js
// Optional: node tools/make_icon.js out.png 1024   (one file at another size, for previews)
// Wordmark font: Antonio Bold (SIL Open Font License, see tools/fonts/OFL-Antonio.txt).
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const APP = path.join(__dirname, '..', 'app');
const targets = process.argv[2]
  ? [[process.argv[2], Number(process.argv[3]) || 512]]
  : [[path.join(APP, 'icon.png'), 512], [path.join(APP, 'icon-256.png'), 256]];
const font = fs.readFileSync(path.join(__dirname, 'fonts', 'antonio-latin-700-normal.woff2')).toString('base64');

const BASELINE = 304;     // wordmark baseline; the snow ridge's peaks rise just above it
const WORD_WIDTH = 430;   // wordmark is scaled to this width
const SNOW_LINE = 314;    // ridge edges above this get a snow highlight

const range = pts => 'M' + pts.map(p => p.join(' ')).join(' L');
const FAR = [[0, 326], [30, 314], [58, 322], [92, 304], [118, 316], [150, 308], [182, 324], [214, 310], [244, 320], [272, 300], [300, 314], [332, 322], [364, 306], [394, 318], [428, 310], [462, 324], [490, 316], [512, 322]];
const MID = [[0, 376], [60, 360], [120, 372], [190, 352], [250, 368], [320, 356], [390, 372], [450, 358], [512, 368]];

// A row of pines along a gently rolling line, like the app's foreground forest.
function pines(y0) {
  let d = '';
  for (let x = -6; x < 520; x += 9 + (x * 7 % 5)) {
    const h = 22 + ((x * 13) % 17), y = y0 + Math.sin(x / 47) * 6;
    d += `M${x - 6} ${y} L${x} ${y - h} L${x + 6} ${y} Z `;
  }
  return d;
}

const svg = size => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#245ca6"/><stop offset=".5" stop-color="#4a88c9"/><stop offset=".72" stop-color="#9cc4e6"/>
    </linearGradient>
    <linearGradient id="far" x1="0" y1="0" x2="0" y2="1">
      <stop offset=".55" stop-color="#7893b5"/><stop offset=".8" stop-color="#587394"/>
    </linearGradient>
    <clipPath id="snow"><rect width="512" height="${SNOW_LINE}"/></clipPath>
  </defs>
  <rect width="512" height="512" fill="url(#sky)"/>
  <text id="word" x="256" y="${BASELINE}" text-anchor="middle" font-family="Antonio" font-size="200" fill="#fff">YingTV</text>
  <path d="${range(FAR)} V512 H0 Z" fill="url(#far)"/>
  <path d="${range(FAR)}" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round" clip-path="url(#snow)"/>
  <path d="${range(MID)} V512 H0 Z" fill="#3e5878"/>
  <path d="M0 430 C120 414 260 436 512 418 V512 H0 Z" fill="#132119"/>
  <path d="${pines(432)}" fill="#132119"/>
  <rect y="462" width="512" height="50" fill="#0c1510" opacity=".6"/>
</svg>`;

(async () => {
  const browser = await chromium.launch();
  for (const [out, size] of targets) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<style>
      @font-face { font-family: Antonio; src: url(data:font/woff2;base64,${font}) format('woff2'); }
      html, body { margin: 0; } svg { display: block; }
    </style>${svg(size)}`);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(w => {
      const t = document.getElementById('word');
      t.setAttribute('font-size', (200 * w / t.getBBox().width).toFixed(2));
    }, WORD_WIDTH);
    await page.screenshot({ path: out });
    await page.close();
    console.log('Wrote ' + out);
  }
  await browser.close();
})();
