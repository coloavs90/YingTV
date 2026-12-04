# Installing YingTV on your Samsung TV

These steps work for Samsung smart TVs from **2017 onward** (Tizen 3.0 and newer). They were written for a 2024 QN85D, so menu names on other models may differ slightly; the notes below call out the differences.

This takes about 30–45 minutes the first time. Updates later take about 2 minutes.

You need:
- A Samsung smart TV (2017 or newer) and its remote
- A Mac on the **same Wi‑Fi/network** as the TV
- A free Samsung account (the same kind you use for the TV or a Galaxy phone)

---

## Part 1 – Write down two addresses

**The TV's address**
1. On the TV, press the **Home** button and go to **Settings → All Settings → Connection → Network → Network Status**.
   - On 2017–2021 TVs: **Settings → General → Network → Network Status**.
2. Choose **IP Settings**.
3. Write down the **IP address** (it looks like `192.168.1.50`).

**The Mac's address**
1. On the Mac, open **System Settings → Wi‑Fi** (or **Network**).
2. Click **Details…** next to your network.
3. Write down the **IP address**.

---

## Part 2 – Install Samsung's developer tools on the Mac (one time only)

1. Go to **developer.tizen.org**, open **Tizen Studio**, and download the **macOS installer**.
2. Open it and click through the installer with the default choices. If the Mac asks to install *Rosetta*, say yes.
3. When it finishes, the **Package Manager** opens. (If not, open it from *Applications → tizen-studio → Package Manager*.)
4. Click the **Extension SDK** tab and click **Install** next to:
   - **TV Extensions** (pick the newest version listed; it also supports older TVs)
   - **Samsung Certificate Extension**
5. Wait for both to finish, then close the Package Manager.

---

## Part 3 – Turn on Developer Mode on the TV (one time only)

1. On the TV, press **Home** and open **Apps**.
2. Type **1 2 3 4 5**.
   - If your remote has number buttons, just press them.
   - If it doesn't (like the SolarCell and Smart remotes), press the **123 / colored-dots button** to bring up an on-screen number pad.
3. A **Developer Mode** window appears. Turn it **On**.
4. In **Host PC IP**, enter the **Mac's** address from Part 1, then select **OK**.
5. **Restart the TV.** Hold the remote's power button until the TV turns off and back on, or unplug the TV for 30 seconds.
6. When you open **Apps** again, you should see "Developer Mode" at the top. That means it worked.

---

## Part 4 – Connect the Mac to the TV and make a certificate (one time only)

Samsung TVs only install apps that are "signed", so you make a free signature tied to your TV.

**Connect to the TV**
1. Open **Tizen Studio** (Applications → tizen-studio → TizenStudio).
2. From the menu, open **Tools → Device Manager**.
3. Click the **Remote Device Manager** button (it looks like a monitor with a magnifying glass), then click **+**.
4. Name: `Living Room TV`. IP: the **TV's** address. Port: leave `26101`. Click **Add**.
5. Flip the **Connection** switch to **On**. The TV should appear in the device list.
6. Right-click the TV in the list and choose **Permit to install applications**.

**Make the certificate**
1. In Tizen Studio, open **Tools → Certificate Manager** and click **+**.
2. Choose **Samsung**, then **TV**.
3. Profile name: type exactly **`YingTV`**.
4. Choose **Create a new author certificate**. Enter your name and a password you'll remember. When asked, **sign in with your Samsung account**.
5. Choose **Create a new distributor certificate**, keep privilege **Public**, and check that your TV's ID is listed (it fills in by itself because the TV is connected).
6. Click **Finish**.

---

## Part 5 – Install YingTV

1. Make sure the TV is **on**.
2. In Finder, open the **YingTV** folder and double-click **Install on TV.command**.
   - If the Mac says it can't be opened, right-click the file, choose **Open**, then click **Open** again.
3. Type the **TV's** IP address and press Return.
4. When it asks for the certificate profile name, just press Return (it uses `YingTV`).
5. When you see **"Done!"**, YingTV is on your TV.

### Or: install from a release download (no source code)

Each [GitHub release](https://github.com/coloavs90/YingTV/releases/latest) includes a ready-made package named like `YingTV-1.1.0-unsigned.wgt`. It isn't signed, because a Samsung certificate only works for the TVs it was made for. You sign it with your own certificate from Part 4, then install it. Parts 1–4 are still needed.

1. Download the `.wgt` file from the release into your **Downloads** folder.
2. Open **Terminal** (Applications → Utilities → Terminal).
3. Run these commands one at a time, pressing Return after each. Use your TV's IP address and the version number you downloaded.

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

The third command signs the package with your `YingTV` certificate profile and makes `YingTV.wgt`. The last one installs it. You should see "Installed the package" at the end.

---

## Part 6 – Put YingTV first on the home row

1. On the TV, press **Home → Apps** and find **YingTV** (it's usually near the bottom, under downloaded apps).
2. Highlight it, press and hold **OK** (or press **Down**), and choose **Add to Home**.
3. On the home row, highlight YingTV, press **Down**, choose **Move**, slide it all the way **left**, and press **OK**.

---

## Part 7 – Set it up with the remote

On YingTV's home screen, press **Down** until **Settings** (under the app tiles) is highlighted, then press **OK**.

- **Temperature** and **Clock**: °F or °C, 12‑hour or 24‑hour.
- **Sky**: follows sunrise and sunset, or always night.
- **Ambient mode**: how long YingTV waits without a button press before fading to just the clock. Choose **Off** to never do this.
- **Weather cities**: **Change** a city or **+ Add a city** opens a keyboard. Type the first few letters with the arrows and **OK**, press **Down** to the list of places, and pick one. The first city also sets sunrise and sunset for the sky.
- **App tiles**: **Move left** / **Move right** sets the order. **+ Add an app** shows every app installed on the TV; pick one to add its tile.

Changes save as soon as you make them. Press **Back** to return to the home screen.

---

## Installing on more than one TV

Your certificate lists which TVs it may install on.
1. Turn on Developer Mode on every TV (Part 3).
2. Add every TV in Device Manager (Part 4, "Connect to the TV").
3. Then make the certificate (Part 4, "Make the certificate"). All connected TVs are included automatically.
4. Run **Install on TV.command** once per TV, typing that TV's IP address each time.

If you already made a certificate, delete the `YingTV` profile in Certificate Manager and make it again with all TVs connected.

---

## Using YingTV

- **Arrow buttons** move between tiles. **OK** opens the highlighted tile.
- Highlight a **weather card** and press **OK** for that city's 5‑day forecast. **◀ ▶** shows the other cities.
- **Back** never closes YingTV or does anything surprising. It closes whatever is open; on the home screen it moves the highlight back to the first app.
- After a few minutes without a button press, YingTV fades to just the clock and the mountains. Press any button to bring everything back. (That first press only wakes the screen.)
- Weather updates every 30 minutes. If the internet is down, you'll see the last weather it got, with a note saying when.

---

## If something goes wrong

| Problem | What to do |
|---|---|
| "Could not reach the TV" | Make sure the TV is on, Developer Mode is still on (Part 3), and the IP address hasn't changed. |
| Install fails with a **certificate** or **signature** error | Repeat Part 4. Make sure the TV was connected *before* you made the certificate. |
| A tile says the app "isn't installed" | Make sure the app is installed from the Samsung app store. Then in **Settings → App tiles**, remove the tile and add it back with **+ Add an app**, which uses the app's exact ID on your TV. To see everything YingTV can find, highlight a weather card and press **Up 5 times quickly**. |
| City search says it couldn't search | The TV needs internet access. Check that the weather cards are updating, then try again. |
| Something isn't right with YingTV on your TV | Please [file a TV report](https://github.com/coloavs90/YingTV/issues/new?template=tv-report.yml) with your model, year and Tizen version. |
| YingTV disappears or stops opening later | This can happen after a TV reset or software update. Repeat Parts 3–5. |
| The TV's IP address keeps changing | In your router's settings, "reserve" an IP address for the TV. This step is optional. |

**Updating YingTV later:** double-click **Install on TV.command** again. Your settings are kept.
