<div align="center">

# 🏔️ YingTV

**A calm, mountain‑themed home launcher for Samsung Tizen TVs.**
Clock, weather, your favorite apps and HDMI inputs: one screen, readable from the couch, no ads, no tracking.

[![Live demo](https://img.shields.io/badge/▶_Live_demo-try_it_in_your_browser-8fc3ff?style=for-the-badge)](https://coloavs90.github.io/YingTV/app/)

![Tizen 3.0+](https://img.shields.io/badge/Tizen-3.0%2B-1428A0?style=flat-square)
![Samsung TVs 2017–2025](https://img.shields.io/badge/Samsung_TVs-2017--2025-1428A0?style=flat-square)
![No dependencies](https://img.shields.io/badge/dependencies-none-2ea44f?style=flat-square)
![No tracking](https://img.shields.io/badge/tracking-none-2ea44f?style=flat-square)
![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey?style=flat-square)

<img src="docs/screenshots/home.png" alt="YingTV home screen: a large clock, weather cards for three cities, app tiles for YouTube, YouTube TV and Jellyfin, and HDMI 1–4 input tiles over a layered night-time mountain range" width="100%">

</div>

---

## ✨ Features

| | |
|---|---|
| 🏔️ **Mountain scenery** | Five layered ridgelines, stars and a crescent moon, drawn as SVG when the app starts. No photos, nothing downloaded. |
| 🕒 **Clock & date** | Large and easy to read across the room. |
| ⛅ **Weather for 3 places** | Current temperature, conditions icon, and high/low from [Open-Meteo](https://open-meteo.com) (free, no API key). Refreshes every 30 minutes and keeps showing the last good data when offline. |
| ▶️ **App tiles** | YouTube, YouTube TV and Jellyfin. It tries known app IDs first, then falls back to finding the app by name, so it adapts to your TV. |
| 🔌 **HDMI 1–4** | Plays an input full-screen. **Back** returns to the launcher. Tiles show which ports have something connected. |
| 🎮 **Remote-first** | Full D‑pad navigation with a clear glow-and-lift focus state. **Back** never exits or does anything surprising. |
| 🧪 **Browser preview** | Runs in any browser with the arrow keys, Enter and Esc. [Try it now →](https://coloavs90.github.io/YingTV/app/) |
| 🩺 **Built-in diagnostics** | Press **Up five times** on the top row to see installed apps, their IDs, video sources and the TV's Tizen version. |
| 🔒 **Private** | No analytics, ads, web fonts or third-party code. The only network request is the weather. |

## 📸 Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/jellyfin.png" alt="Jellyfin tile focused"><br><sub><b>Focus state:</b> the selected tile lifts and glows.</sub></td>
    <td width="50%"><img src="docs/screenshots/inputs.png" alt="HDMI 2 tile focused"><br><sub><b>Inputs:</b> move down to reach HDMI 1–4.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/toast.png" alt="A message at the bottom of the screen"><br><sub><b>Friendly messages:</b> e.g. if an app isn't installed.</sub></td>
    <td width="50%"><img src="docs/screenshots/scaled-720p.png" alt="The launcher scaled down to 1280 by 720"><br><sub><b>Any screen size:</b> the 1080p layout scales to fit (shown here at 720p).</sub></td>
  </tr>
</table>

## 📺 Compatibility

YingTV is a standard Tizen web app (`.wgt`). It's written so that TVs back to 2017 can run it: plain ES5 JavaScript, and CSS without variables, grid or flex `gap`.

| Model year | Tizen | Web engine | Status |
|---|---|---|---|
| 2025 | 9.0 | Chromium | Expected to work |
| **2024** | **8.0** | Chromium 108 | **Designed for (QN85D)** |
| 2023 | 7.0 | Chromium 94 | Expected to work |
| 2022 | 6.5 | Chromium 85 | Expected to work |
| 2021 | 6.0 | Chromium 76 | Expected to work |
| 2020 | 5.5 | Chromium 69 | Expected to work |
| 2019 | 5.0 | Chromium 63 | Expected to work |
| 2018 | 4.0 | Chromium 56 | Expected to work |
| 2017 | 3.0 | Chromium 47 | Expected to work (oldest engine targeted) |
| 2015–2016 | 2.3 / 2.4 | WebKit | May install; not targeted |

> [!NOTE]
> Hardware testing reports are very welcome. If you run it on a TV, please [open an issue](https://github.com/coloavs90/YingTV/issues) with your model and year. The diagnostics screen (**Up × 5**) shows the details.

## 🚀 Getting started

**Preview it** with no TV needed: open the [live demo](https://coloavs90.github.io/YingTV/app/), or on a Mac, double-click `Preview in Browser.command`.

**Install it on your TV:** follow **[INSTALL.md](INSTALL.md)**. It's written for non-technical people and takes about 30–45 minutes the first time. In short:

1. Install **Tizen Studio** with the **TV Extensions** and the **Samsung Certificate Extension**.
2. On the TV, open **Apps**, type **1 2 3 4 5** and turn on **Developer Mode** with your computer's IP address.
3. Connect to the TV in **Device Manager** and create a **Samsung certificate** named `YingTV`.
4. Double-click **`Install on TV.command`** (or run `./build.sh` and `tizen install`).
5. On the TV, add YingTV to the home row and move it to the front.

## 🛠️ Make it yours

| To change… | Edit |
|---|---|
| Weather cities | `CITIES` at the top of [`app/js/weather.js`](app/js/weather.js) |
| Apps and their IDs | `APPS` at the top of [`app/js/launcher.js`](app/js/launcher.js), plus the tiles in [`app/index.html`](app/index.html) |
| Colors and sizes | [`app/css/style.css`](app/css/style.css) (the palette is listed at the top) |
| The landscape | Layer heights and colors in [`app/js/scenery.js`](app/js/scenery.js) |

<details>
<summary><b>Project layout</b></summary>

```
app/                     the TV app (this folder becomes the .wgt)
  config.xml             Tizen manifest: app ID, privileges, allowed network host
  index.html             page structure + Content-Security-Policy
  css/style.css          look & feel, 1920×1080 canvas
  js/scenery.js          layered mountain SVG
  js/weather.js          Open-Meteo, 30-min refresh, offline cache
  js/launcher.js         app launching, HDMI switching, diagnostics
  js/main.js             clock, D-pad navigation, Back handling, scaling
  icon.png               generated by tools/make_icon.py
build.sh                 builds a signed dist/YingTV.wgt (needs Tizen Studio)
Install on TV.command    double-click: connect, build and install
Preview in Browser.command
docs/screenshots/        images for this page
```
</details>

<details>
<summary><b>How app launching works</b></summary>

Each tile has a list of known Tizen app IDs (for example YouTube's `111299001912`). At startup, YingTV calls `tizen.application.getAppsInfo()`. It uses the first known ID that is installed, or else the first app whose **name** matches. When you press OK, it tries that ID and then every other known ID before saying the app isn't installed. App IDs sometimes differ by TV year and region, so this keeps it working without edits.
</details>

<details>
<summary><b>How HDMI works, and its limits</b></summary>

Tizen doesn't let third-party apps switch the TV's own input. YingTV uses Samsung's **TV Window API** instead (`tizen.systeminfo` `VIDEOSOURCE` plus `tizen.tvwindow.setSource()` and `show()`). This plays the chosen input full-screen *inside* YingTV, and **Back** returns to the launcher.

Because YingTV stays in the foreground, the remote's buttons go to YingTV, not the HDMI device. Anynet+ (HDMI‑CEC) control of a cable box or streaming stick won't work, and Game Mode, VRR and HDR may not engage. For full control of a device, use the TV's own **Source** menu.
</details>

## 🔒 Privacy

- The **only** network request goes to `api.open-meteo.com`. Both `config.xml` (`<access>`) and the page's Content‑Security‑Policy enforce this.
- Older TVs that can't validate modern HTTPS certificates retry the same request over plain HTTP. Nothing else is ever contacted.
- No analytics, ads, cookies, web fonts or third‑party scripts. Weather is cached locally on the TV.

## ❓ FAQ

**Can this replace Samsung's home screen?**
No. Tizen doesn't allow that without root. YingTV is an app you pin first on the home row, so it's one click away.

**Why does it need Developer Mode and a certificate?**
Samsung TVs only install signed apps. A free Samsung certificate signs YingTV for *your* TVs. INSTALL.md explains how to add several TVs.

**A tile says the app isn't installed, but it is.**
Press **Up × 5** to see each installed app's name and ID, then add that ID to `APPS` in `app/js/launcher.js`.

## 📄 License

[MIT](LICENSE). YouTube, YouTube TV, Jellyfin, Samsung and Tizen are trademarks of their respective owners. This project isn't affiliated with or endorsed by any of them.
