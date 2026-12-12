<div align="center">

# 🏔️ YingTV

**A calm, mountain‑themed home launcher for Samsung Tizen TVs.**
Clock, weather, your calendar and your favorite apps, plus silent scenes and tonight's night sky: one screen, readable from the couch, no ads, no tracking.

[![Install on your TV](https://img.shields.io/badge/⬇_Install_on_your_TV-5_steps,_about_15_min-2ea44f?style=for-the-badge)](#install)
[![Live demo](https://img.shields.io/badge/▶_Live_demo-try_it_in_your_browser-8fc3ff?style=for-the-badge)](https://coloavs90.github.io/YingTV/app/)

![Tizen 3.0+](https://img.shields.io/badge/Tizen-3.0%2B-1428A0?style=flat-square)
![Samsung TVs 2017–2025](https://img.shields.io/badge/Samsung_TVs-2017--2025-1428A0?style=flat-square)
![No dependencies](https://img.shields.io/badge/dependencies-none-2ea44f?style=flat-square)
![No tracking](https://img.shields.io/badge/tracking-none-2ea44f?style=flat-square)
![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey?style=flat-square)

<img src="docs/screenshots/home.png" alt="YingTV home screen in the afternoon, in three columns: a large clock with weather cards for three cities stacked under it, six app tiles in the middle with Scenes, Night sky and Settings below, and a space on the right for a calendar, in front of snow-capped mountains under a blue daytime sky" width="100%">

</div>

---

## ✨ Features

| | |
|---|---|
| 🏔️ **Mountain scenery** | Five layered ridgelines drawn as SVG when the app starts. No photos, nothing downloaded. |
| 🌅 **Sky that follows the day** | Night, dawn, daytime blue and a dusk glow, timed from real sunrise and sunset for your first city. Or keep the starry night sky all the time. |
| 🕒 **Clock & date** | Large and easy to read across the room. 12‑ or 24‑hour. |
| ⛅ **Weather for up to 6 places** | Stacked under the clock, three at a time: press **Down** on the third for the rest. Current temperature, conditions and high/low from [Open-Meteo](https://open-meteo.com) (free, no API key), in °F or °C. Refreshes every 30 minutes and keeps showing the last good data when offline. |
| 🌧️ **Rain timing and alerts** | When it's dry now but rain, snow or storms are likely in the next 12 hours, the card says so ("Rain at 3:00 PM"), and the forecast screen adds an hourly strip. A city under a US National Weather Service alert shows a colored chip with its name (red Warning, orange Watch, yellow Advisory); a Warning also shows under the clock in ambient mode and in every full-screen scene. Turn alerts off in Settings. Not an emergency system: it makes no sound and can't wake the TV, so keep NOAA Weather Radio or your phone's emergency alerts on. |
| 📅 **5-day forecast** | Highlight a city and press **OK**: five days of highs, lows, conditions and chance of rain or snow, plus sunrise and sunset. **◀ ▶** switches cities. |
| 📆 **Calendar** | The right-hand column of the home screen, laid out like a phone calendar (each event a colored card under its day), lists what's coming from your Google Calendars, holidays and your teams' games (with the TV channel, and the live score while a game is on). **OK** opens the next 7 days; ambient mode shows the next event under the clock. Add calendars in Settings with the remote (team schedules come from ESPN). |
| ▶️ **Any app as a tile** | Six tiles in the middle of the screen, up to 12 on two pages. On first launch YingTV fills them from what's installed on the TV: YouTube, YouTube TV and Jellyfin if you have them, then popular apps such as Netflix and Prime Video. **Add an app** lists everything installed on the TV, so you can pin Netflix, Plex, Moonlight, Spotify or anything else. No app IDs needed. About 20 well-known apps get a drawn icon; others use the TV's own icon or a colored letter. |
| 🎆 **Seasonal touches** | Snow on the far peaks in winter, fireworks on the nights of July 4th and New Year's Eve, and a countdown under the date to the next big holiday ("Christmas in 20 days"). One switch in Settings turns them off. |
| ⚙️ **Settings on the TV** | Cities, °F/°C, 12/24‑hour, sky, seasonal touches, ambient mode and which tiles appear, in what order. All with the remote; no code to edit. |
| 🌙 **Ambient mode** | After a few minutes without a button press, the tiles fade away and leave just the clock over the landscape. The clock drifts slowly so nothing sits still for hours. Any button brings everything back. |
| 🌌 **Night sky** | Press **Night sky** under the app tiles (next to **Scenes**) for tonight over your first city: when it gets dark and whether it'll be clear, which planets are up, when they rise and set and which way to look, the next meteor shower and the Moon's phase. All worked out on the TV from the date. Alongside it, the next rocket launches from US sites (Florida, California, Texas, Virginia, Alaska) with a countdown, and a note when one should be visible from your city. |
| 🔥 **Scenes** | Silent, full-screen scenes for when guests are over: snowfall, a fireplace, rain, an aquarium, the northern lights, a world clock, the moon's phase, tonight's night sky, a sunrise timelapse and a rainy window. Start one from **Scenes**, or let ambient mode show it. **Kitchen timer** is the one you drive: Up/Down set minutes, OK starts and pauses, Back closes. |
| 🖼️ **Photo albums** | Paste a Google Photos album's share link and it becomes a scene: a full-screen slideshow, a photo every 15 seconds, in order or shuffled. |
| 🎮 **Remote-first** | Full D‑pad navigation with a clear glow-and-lift focus state. **Back** never exits or does anything surprising. |
| 🧪 **Browser preview** | Runs in any browser with the arrow keys, Enter and Esc, settings included. [Try it now →](https://coloavs90.github.io/YingTV/app/) |
| 🩺 **Built-in diagnostics** | Press **Up five times** at the top of the screen to see installed apps, their IDs and the TV's Tizen version. |
| 🔒 **Private** | No analytics, ads, web fonts or third-party code. Network requests go only to Open‑Meteo (weather), the US National Weather Service (alerts, unless you turn them off), The Space Devs' Launch Library (rocket launches, only while the Night sky scene is showing) and, if you add them, Google Calendar, ESPN and Google Photos. |

<a name="install"></a>
## 🚀 Install on your TV in 5 steps

**About 15 minutes.** You need a Mac, Windows or Linux computer on the **same Wi‑Fi as the TV**, and a free **Samsung account**. No developer tools.

### 1️⃣ Run the installer
Nothing to download first: the installer fetches the latest release and checks it.

**Mac or Linux:** open **Terminal** (on a Mac, press **⌘ Space**, type *Terminal*, press Return), paste this line and press Return:

```bash
bash -c "$(curl -fsSL https://github.com/coloavs90/YingTV/releases/latest/download/install-yingtv.sh)"
```

**Windows:** open **PowerShell** (click **Start**, type *PowerShell*, press Enter), paste this line and press Enter:

```powershell
& ([scriptblock]::Create((irm https://github.com/coloavs90/YingTV/releases/latest/download/install-yingtv.ps1)))
```

It shows **your computer's address** (like `192.168.1.20`). Leave it open.

Rather double-click a file than paste a command? See [Without a terminal](INSTALL.md#without-a-terminal).

**Chromebook?** It works through ChromeOS's Linux environment, with a few extra steps: see [On a Chromebook](INSTALL.md#part-1--start-the-installer). (New, and still being tested.)

### 2️⃣ Turn on Developer Mode on the TV
Open **Apps** and type **1 2 3 4 5** — **fast**, all within 1–2 seconds. No number buttons? Press **123** first for the on-screen pad (or use the SmartThings app on your phone). Turn **Developer Mode** on, enter the address from step 1, then **hard-reboot the TV**: hold the power button for a few seconds until it restarts (a quick press just puts it to sleep).

### 3️⃣ Pick your TV
Back in the installer, press **Return** and pick your TV. The first time, sign in to Samsung in the browser window that opens. Wait for **Done!** It then offers to install **Jellyfin** too (answer **y** if you use it).

### 4️⃣ Put it first
On the TV: **Apps** → highlight **YingTV** → **Add to Home**, then move it all the way left.

### 5️⃣ Make it yours
In YingTV, open **Settings** (under the app tiles) to pick your cities, units and apps.

> [!TIP]
> **Stuck?** [INSTALL.md](INSTALL.md) walks through each step in more detail, with fixes for common problems. To update YingTV later, run the same command again; your settings are kept.

**Just looking?** Try the [live demo](https://coloavs90.github.io/YingTV/app/) in your browser, no TV needed (or on a Mac, double-click `Preview in Browser.command`).

<details>
<summary><b>More install options</b></summary>

- **Without a terminal:** download this repository (green **Code** button → **Download ZIP**), open the zip, and double-click **`Install on TV.command`** (Mac) or **`Install on TV (Windows).bat`**. This installs the copy you downloaded rather than the latest release. See [Without a terminal](INSTALL.md#without-a-terminal).
- **Tizen Studio:** Samsung's own developer tools still work. See [Advanced](INSTALL.md#advanced-install-with-tizen-studio).
- **How it works:** the installer is a thin YingTV wrapper around [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung) (GPL-3.0), which makes the Samsung certificate and installs the package. It downloads a pinned version of Apps2Samsung's command-line tool from that project's GitHub releases and checks its SHA-256 before running it; Apps2Samsung itself is not included in this repository.
</details>

## 📸 Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/sky.png" alt="The same home screen at dawn, during the day, at dusk and at night"><br><sub><b>Sky through the day:</b> dawn, day, dusk and night.</sub></td>
    <td width="50%"><img src="docs/screenshots/forecast.png" alt="5-day forecast for Golden, Colorado"><br><sub><b>5-day forecast:</b> press OK on any weather card.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/settings.png" alt="The Settings screen: temperature, clock, seasonal touches, weather alerts, sky and ambient mode"><br><sub><b>Settings:</b> everything is changed with the remote.</sub></td>
    <td width="50%"><img src="docs/screenshots/add-app.png" alt="The Add an app picker listing apps installed on the TV"><br><sub><b>Add an app:</b> pick from what's installed on the TV.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/ambient.png" alt="Ambient mode: only a large clock and the date over the mountains"><br><sub><b>Ambient mode:</b> just the clock and the landscape.</sub></td>
    <td width="50%"><img src="docs/screenshots/scaled-720p.png" alt="The launcher scaled down to 1280 by 720"><br><sub><b>Any screen size:</b> the 1080p layout scales to fit (shown here at 720p).</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/calendar.png" alt="The home screen with the calendar in the right-hand column: days down the side and each event as a colored card under its day, beside the app tiles"><br><sub><b>Up next:</b> your calendars, holidays and teams beside the apps.</sub></td>
    <td width="50%"><img src="docs/screenshots/week.png" alt="The next 7 days: each day with its events as colored cards, or Nothing planned"><br><sub><b>Next 7 days:</b> press OK on the Up next panel.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/night-sky.png" alt="The Night sky scene for Golden, Colorado: dark hours, Venus, Jupiter, Mars and Saturn with when and where to look, the Geminids and the Moon on the left, and the next four rocket launches from US sites on the right"><br><sub><b>Night sky:</b> tonight's planets, meteors and Moon for your first city, and the next US rocket launches.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/scenes.png" alt="The Scenes picker: Snowfall, Fireplace, Rain, Aquarium, Northern lights and World clock, each with a small preview, and more below"><br><sub><b>Scenes:</b> snowfall, a fireplace, rain, an aquarium, the northern lights, a world clock and more, all silent. Start one from <b>Scenes</b>, or let ambient mode show it.</sub></td>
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
> Hardware testing reports are very welcome. If you run it on a TV, please [fill in a TV report](https://github.com/coloavs90/YingTV/issues/new?template=tv-report.yml). It asks for the model, year and Tizen version; the diagnostics screen (**Up × 5**) shows the details.

## 🛠️ Make it yours

Most things are in **Settings** on the TV: cities, °F/°C, 12/24‑hour, the sky, seasonal touches, weather alerts, ambient mode, calendars, photo albums, and which app tiles appear in what order. Settings are saved on each TV.

To change what a **fresh install** starts with, or to go further:

| To change… | Edit |
|---|---|
| Starting cities, units, tiles | `DEFAULTS` at the top of [`app/js/settings.js`](app/js/settings.js) |
| Built-in tiles (drawn icons, known app IDs) | `APPS` at the top of [`app/js/launcher.js`](app/js/launcher.js) |
| Drawn icons for other apps (matched by name) | `KNOWN_ICONS` in [`app/js/launcher.js`](app/js/launcher.js) |
| Colors and sizes | [`app/css/style.css`](app/css/style.css) (the palette is listed at the top) |
| The landscape and sky colors | Layers and `PHASES` in [`app/js/scenery.js`](app/js/scenery.js) |
| Night sky: planets, meteor showers, launch sites | `PLANETS` and `SHOWERS` in [`app/js/sky.js`](app/js/sky.js); `SITES` in [`app/js/launches.js`](app/js/launches.js) |

<details>
<summary><b>Project layout</b></summary>

```
app/                     the TV app (this folder becomes the .wgt)
  config.xml             Tizen manifest: app ID, privileges, allowed network hosts
  index.html             page structure + Content-Security-Policy
  css/style.css          look & feel, 1920×1080 canvas
  js/settings.js         saved settings and their defaults
  js/nav.js              remote navigation shared by every screen
  js/scenery.js          layered mountain SVG, sky through the day
  js/weather.js          Open-Meteo, 30-min refresh, offline cache, 5-day forecast, rain timing
  js/alerts.js           US National Weather Service alerts: fetching, ranking, expiry
  js/seasons.js          winter snowcaps, holiday fireworks and countdown
  js/scenes.js           full-screen scenes (snowfall, fireplace, rain, aquarium, aurora, world clock, moon, night sky, sunrise, rainy window, kitchen timer)
  js/sky.js              tonight's sky: planet positions, rise and set, dark hours, meteor showers
  js/launches.js         upcoming US rocket launches from Launch Library 2, cached
  js/photos.js           Google Photos albums: reading a shared album, the slideshow
  js/launcher.js         app tiles, installed-app list, first-launch tiles, launching, diagnostics
  js/settings-ui.js      Settings screen, city search, "Add an app"
  js/home.js             the app grid and its pages, the remote across the three columns
  js/main.js             clock, ambient mode, scaling, starting everything
  icon.png, icon-256.png generated by tools/make_icon.js (node tools/make_icon.js)
installer/
  install-yingtv.sh      the installer for Mac and Linux
  install-yingtv.ps1     the installer for Windows
Install on TV.command    Mac: double-click to install from this folder
Install on TV (Windows).bat   Windows: the same
Install with Tizen Studio.command   advanced route: build and install with Tizen Studio
build.sh                 builds a signed dist/YingTV.wgt (needs Tizen Studio)
Preview in Browser.command
tools/make_icon.js       draws app/icon.png; tools/fonts/ holds the Antonio font it uses
tools/screenshots.js     retakes docs/screenshots from made-up weather and calendars (node tools/screenshots.js)
tools/test-*.js          tests; tools/fixtures/ holds the sample data they use
.github/                 issue templates; check.yml (syntax checks); release.yml (release files)
docs/screenshots/        images for this page
```
</details>

<details>
<summary><b>How app launching works</b></summary>

**Built-in tiles** have a list of known Tizen app IDs (for example YouTube's `111299001912`). At startup, YingTV calls `tizen.application.getAppsInfo()`. It uses the first known ID that is installed, or else the first app whose **name** matches. When you press OK, it tries that ID and then every other known ID before saying the app isn't installed. App IDs sometimes differ by TV year and region, so this keeps it working without edits.

**Apps added with "Add an app"** come straight from that same list, so YingTV stores the exact ID the TV reported. Well-known apps (Netflix, Plex, Moonlight, Disney+ and so on, matched by name) get a drawn icon. Other apps use the TV's own app icon when the TV allows it, and a colored letter otherwise.
</details>

<details>
<summary><b>How the sky works</b></summary>

The weather request also returns today's sunrise and sunset for each city. The sky uses the first city's times: it blends from night to dawn starting about 80 minutes before sunrise, reaches full daylight about an hour after, and passes through a dusk glow into night in the hour or so after sunset. Colors update once a minute. Before any weather has loaded (a new install with no internet, say), it works out sunrise and sunset from the first city's location, so the sky is right offline too.

To see each look in the browser preview, add `?sky=dawn`, `?sky=day`, `?sky=dusk` or `?sky=night` to the address.
</details>

<details>
<summary><b>Releases</b></summary>

Publishing a GitHub release runs [`.github/workflows/release.yml`](.github/workflows/release.yml). It packages `app/` as `YingTV-<version>-unsigned.wgt`, sets the package version from the tag (`v1.2.0` → `1.2.0`), and attaches it to the release with a SHA-256 checksum. It also attaches the same package as `YingTV-unsigned.wgt`, plus `install-yingtv.sh` and `install-yingtv.ps1`. Those names never change, so `releases/latest/download/…` links always point at the newest release; that's what the installer one-liners use. The package can't be signed there: each person signs it with their own Samsung certificate, which only works for their own TVs (the installer does this for them).
</details>

## 🔒 Privacy

- Without calendars or photo albums, the **only** network requests go to Open‑Meteo (`api.open-meteo.com` for the weather, and `geocoding-api.open-meteo.com` only while you search for a city in Settings) and the US National Weather Service (`api.weather.gov`, one request per city every 5 minutes, sending only that city's coordinates; **Settings → Weather alerts → Off** stops it). Both `config.xml` (`<access>`) and the page's Content‑Security‑Policy enforce this.
- The **Night sky** scene works out the planets, meteors and Moon on the TV. Only its launch list uses the network: while the scene is showing, at most once every 3 hours, it asks The Space Devs' Launch Library (`ll.thespacedevs.com`) for upcoming US launches. That request carries no location or other details about you. If you never open the scene (or pick it for ambient mode), YingTV never contacts them.
- Calendars you add are read from Google Calendar and ESPN. Photo albums you add are read from their share page (`photos.app.goo.gl`, `photos.google.com`), and the photos load from `lh3.googleusercontent.com`.
- Older TVs that can't validate modern HTTPS certificates retry the weather request over plain HTTP (they get no alerts). Nothing beyond the hosts above is ever contacted.
- No analytics, ads, cookies, web fonts or third‑party scripts. Settings and weather are stored locally on the TV.

## ❓ FAQ

**Can this replace Samsung's home screen?**
No. Tizen doesn't allow that without root. YingTV is an app you pin first on the home row, so it's one click away.

**Why does it need Developer Mode and a certificate?**
Samsung TVs only install signed apps. A free Samsung certificate signs YingTV for *your* TVs; the installer makes it for you when you sign in. INSTALL.md explains how to add several TVs.

**Can it switch HDMI inputs?**
No. Samsung doesn't let apps change the TV's input source, so YingTV has no HDMI tiles. Use the **Source** button on the remote.

**A tile says the app isn't installed, but it is.**
Open **Settings → App tiles**, remove that tile, then use **+ Add an app** and pick the app from the TV's own list. That uses the exact ID your TV reports.

**Will my settings survive an update?**
Updating YingTV keeps them; uninstalling it erases them. Switching from a Tizen Studio install to the installer needs a one-time uninstall (the certificates differ), so settings reset once. They're stored on each TV, so each TV is set up on its own.

## 📄 License

[MIT](LICENSE). The app icon's wordmark uses the [Antonio](https://github.com/googlefonts/antonioFont) font (SIL Open Font License, [`tools/fonts/OFL-Antonio.txt`](tools/fonts/OFL-Antonio.txt)). YouTube, YouTube TV, Jellyfin, Netflix, Plex, Spotify, Samsung and Tizen are trademarks of their respective owners. This project isn't affiliated with or endorsed by any of them.
