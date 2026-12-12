# Installing YingTV on your Samsung TV

These steps work for Samsung smart TVs from **2017 onward** (Tizen 3.0 and newer). They were written for a 2024 QN85D, so menu names on other models may differ slightly; the notes below call out the differences.

The first time takes about **15 minutes**. Updates later take about 2 minutes.

You need:
- A Samsung smart TV (2017 or newer) and its remote
- A **Mac, Windows PC or Linux computer** on the **same Wi‑Fi/network** as the TV
- A free Samsung account (the same kind you use for the TV or a Galaxy phone)

The YingTV installer does the technical work for you: it finds the TV, makes the signing certificate Samsung requires, and installs YingTV. Behind the scenes it uses [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung), a free open-source tool, which it downloads and checks by itself. You don't need Samsung's developer tools. (If you'd rather use them, see [Advanced: install with Tizen Studio](#advanced-install-with-tizen-studio).)

---

## Part 1 – Start the installer

Make sure the TV is **on**. Then start the installer on your computer with one line. It downloads the latest YingTV release and checks it, so there's nothing to download first. (Prefer to double-click a file? See [Without a terminal](#without-a-terminal) below.)

**On a Mac**
1. Open **Terminal**: press **⌘ Space**, type **Terminal**, and press Return.
2. Paste this line and press Return:
   ```bash
   bash -c "$(curl -fsSL https://github.com/coloavs90/YingTV/releases/latest/download/install-yingtv.sh)"
   ```

**On Windows**
1. Open **PowerShell**: click **Start**, type **PowerShell**, and press Enter.
2. Paste this line and press Enter:
   ```powershell
   & ([scriptblock]::Create((irm https://github.com/coloavs90/YingTV/releases/latest/download/install-yingtv.ps1)))
   ```

**On Linux**
1. In a terminal, paste this line and press Enter:
   ```bash
   bash -c "$(curl -fsSL https://github.com/coloavs90/YingTV/releases/latest/download/install-yingtv.sh)"
   ```
   If it says `curl` is needed, first run `sudo apt install curl`.

**On a Chromebook** (new, and still being tested; please [tell us how it goes](https://github.com/coloavs90/YingTV/issues/new?template=bug-report.yml))
1. Turn on Linux: open **Settings → About ChromeOS → Developers → Linux development environment → Turn on**, and follow the steps. This takes a few minutes the first time and opens a **Terminal** window.
2. In the Terminal, paste this line and press Enter:
   ```bash
   bash -c "$(curl -fsSL https://github.com/coloavs90/YingTV/releases/latest/download/install-yingtv.sh)"
   ```
   If it says `curl` is needed, first run `sudo apt install curl`.
3. The installer can't search the network from a Chromebook, so it shows the Developer Mode steps and asks for the **TV's IP address** instead. To find it on the TV: **Settings → All Settings → Connection → Network → Network Status → IP Settings**.
4. In Developer Mode (Part 2), use the **Chromebook's** address as Host PC IP: on the Chromebook, open **Settings → Network**, click your Wi‑Fi network, and use the **IP address** shown there. Don't use the `100.115.92.x` address that Linux shows; that one only exists inside the Chromebook.
5. If the Samsung sign-in page says it can't connect, open **Settings → About ChromeOS → Developers → Linux development environment → Port forwarding**, add port **4794** (TCP), and run the installer again.

#### Without a terminal

If you'd rather not paste a command, download YingTV and double-click its installer instead. This installs the copy you downloaded, so to update later, download it again.

On the [YingTV GitHub page](https://github.com/coloavs90/YingTV), click **Code → Download ZIP**, and open the downloaded zip so you have a **YingTV** folder. Then:

- **Mac:** in the **YingTV** folder, double-click **Install on TV.command**.
   - **The first time, the Mac will probably block it** with a security warning (for example, "Apple could not verify…" or "can't be opened"). Click **Done** (or **OK**), then:
     1. Open **System Settings** (from the Apple menu) and click **Privacy & Security**.
     2. Scroll down to the **Security** section. Next to the message about **Install on TV.command**, click **Open Anyway**.
     3. Enter your Mac password if asked, and click **Open Anyway** again in the window that appears.

     You only need to do this once. (On older macOS versions you can instead right-click the file, choose **Open**, then click **Open**.)

- **Windows:** in the **YingTV** folder, double-click **Install on TV (Windows).bat**.
   - If Windows says "Windows protected your PC", click **More info**, then **Run anyway**.

- **Linux:** open a terminal in the **YingTV** folder and run `bash installer/install-yingtv.sh --source`.

The installer downloads its tools and looks for TVs on your network. The first time, it will say your TV isn't ready yet and show **your computer's address** (it looks like `192.168.1.20`). Leave the installer window open and go to Part 2.

---

## Part 2 – Turn on Developer Mode on the TV (one time only)

1. On the TV, press **Home** and open **Apps**.
2. Type **1 2 3 4 5**, **very quickly**: all five numbers within about 1–2 seconds. If you're slower, nothing happens.
   - **Remote with number buttons:** just press them fast.
   - **SolarCell or Smart remote** (no number buttons): press the **123** button to bring up the on-screen number pad, then click **1 2 3 4 5** as fast as you can.
   - **Too hard to click that fast?** Type the numbers with your phone instead (the remote in the **SmartThings** app has a number pad), or with a **Bluetooth keyboard** connected to the TV.
   - Nothing happened? Stay on the Apps screen and try again, faster.
3. A **Developer Mode** window appears. Turn it **On**.
4. In **Host PC IP**, enter the **computer's address the installer showed**, then select **OK**.
5. **Hard-reboot the TV.** A normal press of the power button only puts many TVs to sleep, and Developer Mode won't turn on. Instead, **hold the remote's power button for a few seconds** until the TV turns off and comes back on by itself (often showing the Samsung logo). If that doesn't work, unplug the TV for 30 seconds.
6. When you open **Apps** again, you should see "Developer Mode" at the top. That means it worked.

---

## Part 3 – Finish installing

1. Back at the computer, press Return (Enter on Windows) in the installer window so it looks again. When it lists your TV, press Return (or type its number).
   - If it still says the TV isn't ready, check that the Host PC IP on the TV matches the address the installer shows, and that you hard-rebooted the TV (held the power button until it restarted; see Part 2).
2. **The first time only**, your web browser opens a **Samsung account** sign-in. Sign in. This lets the installer make a free signing certificate for your TV. Then come back to the installer window.
3. When you see **"Done!"**, YingTV is on your TV.
4. The installer then asks whether to **install Jellyfin as well**. [Jellyfin](https://jellyfin.org) is a free app for watching your own movies and shows from a Jellyfin server, and YingTV has a tile for it. It isn't in Samsung's app store, so if you use Jellyfin, answer **y** and the installer puts it on the TV the same way. Otherwise press Return to skip it. When the installer finishes, YingTV opens on the TV.
   - Changed your mind later? Run the installer again; it asks again. (To skip the question, add `--with-jellyfin` or `--no-jellyfin` on a Mac, Linux or Chromebook, or `-WithJellyfin` / `-NoJellyfin` on Windows.)

---

## Part 4 – Put YingTV first on the home row

1. On the TV, press **Home → Apps** and find **YingTV** (it's usually near the bottom, under downloaded apps).
2. Highlight it, press and hold **OK** (or press **Down**), and choose **Add to Home**.
3. On the home row, highlight YingTV, press **Down**, choose **Move**, slide it all the way **left**, and press **OK**.

---

## Part 5 – Set it up with the remote

On YingTV's home screen, press **Down** until **Settings** (under the app tiles) is highlighted, then press **OK**. Until you add a calendar, the right-hand column says where it goes: pressing **OK** there opens Settings at **Calendars**.

- **Temperature** and **Clock**: °F or °C, 12‑hour or 24‑hour.
- **Weather alerts** (Display): US National Weather Service alerts for your cities, shown as a colored chip on their weather cards. Choose **Off** to stop YingTV contacting the NWS. They are not an emergency system: keep NOAA Weather Radio or your phone's emergency alerts on.
- **Sky**: follows sunrise and sunset, or always night.
- **Ambient mode**: how long YingTV waits without a button press before fading to just the clock. Choose **Off** to never do this.
- **Weather cities** (up to 6): **Change** a city or **+ Add a city** opens a keyboard. Type the first few letters with the arrows and **OK**, press **Down** to the list of places, and pick one. The home screen shows three at a time; the dots under them show there are more. The first city also sets sunrise and sunset for the sky.
- **Changing the order** of cities or app tiles: press **Move** on one, then **Up** / **Down** to carry it to its place, and **OK** to put it down. The top one shows first: at the top of the weather, and top left of the app tiles.
- **Seasonal touches** (Display): winter snowcaps, July 4th and New Year's Eve fireworks, and the holiday countdown under the date. Choose **Off** to hide them.
- **Calendars** (up to 8): they show in the **Up next** panel on the right of the home screen.
  - **+ Add your Google Calendar**: Google only shows a calendar's private address on its desktop website. On a computer, open calendar.google.com → **Settings** → your calendar → **Integrate calendar**, and copy **Secret address in iCal format**. Email it to yourself and copy it from that email on your phone. On the TV, select the box and press **OK**; in **SmartThings** on your phone, open this TV's remote, then its keyboard, paste, and press **Done**. Choose **Save**. Keep that address private: anyone who has it can see the calendar.
  - **+ Add holidays or a team**: holiday calendars (US, Christian, Jewish, Muslim, Hindu and several countries), or a team: pick a league (NFL, MLB, NBA, NHL, WNBA, MLS), or **College**, then a conference, a school and Football or Men's basketball. Team schedules come from ESPN's public data, which isn't an official service: if it changes, a team just keeps showing its last known games. While one of your teams is playing, its card shows the score and the clock, checked every minute; the final score stays up until midnight.
  - Under each calendar, a line says what was last read, or why it couldn't be read.
- **Photo albums** (up to 6): each album plays as a full-screen slideshow, a photo every 15 seconds, and shows up in **Scenes** and in **Ambient mode shows**.
  - **+ Add a Google Photos album**: in Google Photos on your phone, open the album, choose **Share**, then **Create link** (or **Copy link**). On the TV, select the box and press **OK**; in **SmartThings** on your phone, open this TV's remote, then its keyboard, paste, and press **Done**. Choose **Save**. YingTV reads the album first and tells you if it can't.
  - **In order** or **Shuffle**: shuffle plays every photo once, in a new random order each time round.
  - Anyone with the link can see the album. The TV gets the first 300 photos of an album, in the album's sort order: to show your newest photos, set the album to newest first in Google Photos (**Edit album → Sort photos**). Settings shows when an album has more, for example "300 of 15,618 photos". Reading shared albums isn't an official Google service, so if Google changes the page, an album can stop playing until YingTV is updated.
- **App tiles** (up to 12; six show at a time): the first time YingTV starts, it picks up to six from what's installed on the TV: YouTube, YouTube TV and Jellyfin if you have them, then popular apps such as Netflix and Prime Video. **+ Add an app** shows the apps installed on the TV: popular ones such as Netflix and Disney+ first, then everything else A to Z. Pick one to add its tile. **Reset all settings** picks the starting tiles again.

Changes save as soon as you make them. Press **Back** to return to the home screen.

---

## Updating, and more than one TV

- **Updating:** run the same command again (or, if you used [Without a terminal](#without-a-terminal), download the zip again and double-click the installer). Your settings are kept.
- **Another TV:** run the installer and turn on Developer Mode on that TV too (Parts 1–2), then pick that TV. It may ask you to sign in to Samsung again so the certificate covers the new TV.
- **Jellyfin:** run the installer again and answer **y** when it asks about Jellyfin. If Jellyfin is already on the TV from somewhere else (another installer or Tizen Studio), it says it has to remove that copy first, which signs you out of your Jellyfin server on that TV.
- **Switching from Tizen Studio:** if you installed YingTV with Tizen Studio before, the installer says it has to remove that copy first, because it was signed with a different certificate. Removing it resets YingTV's settings, so you'll set them again once.

---

## Using YingTV

- The home screen has three columns: the clock and weather on the left, your apps in the middle, the calendar on the right. **Arrow buttons** move between them. **OK** opens the highlighted tile.
- **Down** from the third city shows cities 4–6; **Down** from the bottom row of apps shows apps 7–12 (when you have more than six), and from there on to **Scenes**, **Night sky** and **Settings**. **Up** goes back.
- Highlight a **weather card** and press **OK** for that city's 5‑day forecast. **◀ ▶** shows the other cities.
- **Back** never closes YingTV or does anything surprising. It closes whatever is open; on the home screen it moves the highlight back to the first app.
- After a few minutes without a button press, YingTV fades to just the clock and the mountains. Press any button to bring everything back. (That first press only wakes the screen.)
- Press **Scenes** on the home screen to fill the screen with falling snow, a fireplace, rain, an aquarium, the northern lights, a world clock, the moon's phase, the night sky, a sunrise timelapse or a rainy window (all silent). **Night sky** lists tonight's planets for your first city (when they rise and set and which way to look), the next meteor shower, the Moon, and upcoming rocket launches from US sites. Press any button to close it. **Kitchen timer** is in the same list: Up/Down set the minutes (Left/Right by five), OK starts and pauses, and Back closes it; it beeps when time is up if the TV allows sound. In **Settings**, **Ambient mode shows** opens the same choices plus the plain clock, for what the idle screen shows.
- **Right** from the right-hand column of apps (or from **Settings**) reaches the **Up next** panel. Press **OK** on it for the next 7 days. Calendars are read every 15 minutes (team schedules every 6 hours) and when you come back to YingTV; without internet, the last events read stay on screen.
- Weather updates every 30 minutes. If the internet is down, you'll see the last weather it got, with a note saying when. Alerts are checked every 5 minutes; if they can't be checked for 20 minutes, the forecast screen says so.
- When it's dry but rain or snow is likely within 12 hours, the weather card says when it starts ("Rain at 3:00 PM"). If a city is under an alert, the card shows the alert's name instead; press **OK** for the details. A Warning also shows under the clock when the screen is in ambient mode or showing a scene.

---

## If something goes wrong

| Problem | What to do |
|---|---|
| Typing 1 2 3 4 5 on the Apps screen does nothing | You have to type all five within about 1–2 seconds. On a remote without number buttons, press **123** first, then click the numbers on the on-screen pad as fast as you can. If that's too hard, use the number pad in the **SmartThings** app on your phone or a Bluetooth keyboard. |
| The Mac won't open **Install on TV.command** ("Apple could not verify…" or "can't be opened") | Open **System Settings → Privacy & Security**, scroll down to **Security**, and click **Open Anyway** next to the message about the file. Then open it again (see [Without a terminal](#without-a-terminal)). |
| "The TV already has this app signed with a different certificate" | YingTV is already on the TV from an older install (for example, Tizen Studio). Answer **y** when the installer offers to remove the old copy, or delete it yourself: on the TV, **Apps** → **Settings** gear (top right) → highlight **YingTV** → **Delete**, then run the installer again. This resets YingTV's settings once. |
| The installer finds no TV, or says it "isn't ready" | Make sure the TV is on and on the same network, and that Developer Mode is on with the address the installer shows as Host PC IP (Part 2). Hard-reboot the TV after changing it: hold the power button for a few seconds until it restarts, since a quick press only puts it to sleep. If you know the TV's IP address, you can type it instead. |
| "No Samsung TV answers at …" | The TV is off, asleep, or its IP address changed. Turn it on and run the installer again. |
| The Samsung sign-in page doesn't open, or the installer keeps waiting | Finish the sign-in in the browser window, then come back to the installer. If no browser window opened, run the installer again. A browser extension that blocks pop-ups or local pages can get in the way. |
| Windows blocks `apps2samsung-cli.exe` | Windows **Smart App Control** can block tools that aren't signed yet. Use a Mac or Linux computer, or turn Smart App Control off (Windows Security → App & browser control). It can't be turned back on afterwards without resetting Windows, so only do this if you're comfortable with that. |
| A tile says the app "isn't installed" | Make sure the app is installed from the Samsung app store. Then in **Settings → App tiles**, remove the tile and add it back with **+ Add an app**, which uses the app's exact ID on your TV. To see everything YingTV can find, highlight the first app and press **Up 5 times quickly**. |
| City search says it couldn't search | The TV needs internet access. Check that the weather cards are updating, then try again. |
| YingTV disappears or stops opening later | This can happen after a TV reset or software update. Repeat Parts 2–3. |
| The TV's IP address keeps changing | In your router's settings, "reserve" an IP address for the TV. This step is optional. |
| Something else | The installer keeps a log of its last attempt; it prints where. Please [open an issue](https://github.com/coloavs90/YingTV/issues/new?template=bug-report.yml), or [file a TV report](https://github.com/coloavs90/YingTV/issues/new?template=tv-report.yml) with your model, year and Tizen version. |

---

## Advanced: install with Tizen Studio

If you prefer Samsung's own developer tools (or are developing YingTV), you can sign and install with **Tizen Studio** instead. This is how YingTV was originally installed. It's Mac-focused and takes 30–45 minutes the first time. Do Part 2 first, using your computer's own address as Host PC IP. To find it: on a Mac, **System Settings → Wi‑Fi → Details…**; on Windows, **Settings → Network & internet → Properties** (the **IPv4 address**).

**Install Samsung's developer tools (one time only)**
1. Go to **developer.tizen.org**, open **Tizen Studio**, and download the **macOS installer**.
2. Open it and click through the installer with the default choices. If the Mac asks to install *Rosetta*, say yes.
3. When it finishes, the **Package Manager** opens. (If not, open it from *Applications → tizen-studio → Package Manager*.)
4. Click the **Extension SDK** tab and click **Install** next to:
   - **TV Extensions** (pick the newest version listed; it also supports older TVs)
   - **Samsung Certificate Extension**
5. Wait for both to finish, then close the Package Manager.

**Find the TV's address:** on the TV, go to **Settings → All Settings → Connection → Network → Network Status → IP Settings** (on 2017–2021 TVs: **Settings → General → Network → Network Status**) and write down the **IP address**.

**Connect to the TV (one time only)**
1. Open **Tizen Studio** (Applications → tizen-studio → TizenStudio).
2. From the menu, open **Tools → Device Manager**.
3. Click the **Remote Device Manager** button (it looks like a monitor with a magnifying glass), then click **+**.
4. Name: `Living Room TV`. IP: the **TV's** address. Port: leave `26101`. Click **Add**.
5. Flip the **Connection** switch to **On**. The TV should appear in the device list.
6. Right-click the TV in the list and choose **Permit to install applications**.

**Make the certificate (one time only)**
1. In Tizen Studio, open **Tools → Certificate Manager** and click **+**.
2. Choose **Samsung**, then **TV**.
3. Profile name: type exactly **`YingTV`**.
4. Choose **Create a new author certificate**. Enter your name and a password you'll remember. When asked, **sign in with your Samsung account**.
5. Choose **Create a new distributor certificate**, keep privilege **Public**, and check that your TV's ID is listed (it fills in by itself because the TV is connected).
6. Click **Finish**.

For several TVs, add every TV in Device Manager **before** making the certificate; all connected TVs are included. If you already made one, delete the `YingTV` profile in Certificate Manager and make it again.

**Install**
1. In the **YingTV** folder (from **Code → Download ZIP**, as in [Without a terminal](#without-a-terminal)), double-click **Install with Tizen Studio.command**. If the Mac blocks it, allow it in **System Settings → Privacy & Security → Open Anyway**, as described there.
2. Type the **TV's** IP address and press Return.
3. When it asks for the certificate profile name, just press Return (it uses `YingTV`).
4. When you see **"Done!"**, YingTV is on your TV. To update later, run it again.

If an install fails with a **certificate** or **signature** error, make the certificate again with the TV connected.

**Signing a release download with Tizen Studio:** each [GitHub release](https://github.com/coloavs90/YingTV/releases/latest) includes an unsigned package, `YingTV-<version>-unsigned.wgt`. To sign and install it with your `YingTV` profile, run these in Terminal one at a time, using your TV's IP address and the version you downloaded:

```bash
cd ~/Downloads && rm -rf YingTV-pkg && mkdir YingTV-pkg && cd YingTV-pkg && unzip -q ../YingTV-1.1.0-unsigned.wgt
```

```bash
~/tizen-studio/tools/sdb connect 192.168.1.50
```

```bash
~/tizen-studio/tools/ide/bin/tizen package -t wgt -s YingTV -- "$PWD"
```

```bash
~/tizen-studio/tools/ide/bin/tizen install -n YingTV.wgt -s 192.168.1.50:26101 -- "$PWD"
```
