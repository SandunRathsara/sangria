# Sangria Manual Acceptance Checklist

These are the manual acceptance scenarios **MT-1 through MT-7** from
`docs/requirements.md` §9. Perform them once as the owner on real devices.
Each block lists the requirement IDs it covers, the exact commands to run, the
expected observations, and a checkbox to tick when it passes.

Passwords entered for `sudo` are normal; Sangria never asks other questions.

---

## MT-1 — Install with the README one-liner (Linux and Mac)

**Covers:** INS-1–INS-9

**Prerequisites:** a Linux machine and a Mac that are not already running
Sangria; Tailscale installed and logged in with MagicDNS and HTTPS
certificates enabled; `aria2c` may or may not already be installed.

**Steps (repeat on Linux and on the Mac):**

1. As a regular user (not root), run the exact README command:

   ```sh
   curl -fsSL https://raw.githubusercontent.com/SandunRathsara/sangria/main/install.sh | sh
   ```

2. If `aria2c` was missing, observe the installer print the package command
   before running it and ask for `sudo` only for that command.
3. Watch the installer verify `SHA256SUMS.txt`, install files under
   `~/.local/share/sangria/`, create `~/.config/sangria/config.toml` if absent,
   start the service, wait for `/api/health`, and publish with
   `tailscale serve`.
4. Note the printed `Tailscale URL` (a `https://<host>.<tailnet>.ts.net/`
   address; with a non-443 portal it includes `:<port>`), the `Local URL`
   (`http://127.0.0.1:7264`), and the status, logs and uninstall lines.
5. From a **different** device on the same tailnet (phone or laptop), open the
   printed `Tailscale URL` in a browser.
6. Run the diagnostics on the host:

   ```sh
   sangria version
   sangria doctor
   ```

7. Check the service and logs:

   ```sh
   # Linux
   systemctl --user status sangria.service
   journalctl --user -u sangria.service -n 40 --no-pager

   # macOS
   launchctl print gui/$(id -u)/dev.sangria.daemon
   tail -n 40 "$HOME/Library/Logs/sangria.log"
   ```

**Expected observations:**

- [ ] The one-liner completes with no interactive questions (only any `sudo`
      password prompt) and prints both the `ts.net` URL and the local URL.
- [ ] `sangria version` prints `sangria 0.1.0` (or the installed version).
- [ ] `sangria doctor` prints one OK/FAIL line each for `aria2c`, `data_dir`,
      `default_dir`, `port`, `tailscale` and `tailscale_serve`, and exits 0.
- [ ] The app opens from the other tailnet device at the printed `ts.net`
      URL over HTTPS; the Downloads screen loads and no console/CSP errors
      appear.
- [ ] On Linux the user unit is enabled and linger is enabled
      (`loginctl show-user "$USER" -p Linger` reports `Linger=yes`).
- [ ] On macOS the LaunchAgent plist exists at
      `~/Library/LaunchAgents/dev.sangria.daemon.plist` and is loaded.
- [ ] Files are laid out as `~/.local/share/sangria/versions/0.1.0/`,
      `~/.local/share/sangria/current` symlink, `~/.local/bin/sangria`
      symlink, `~/.config/sangria/config.toml`, and
      `~/.local/share/sangria/data/` with mode `0700`.
- [ ] Re-running the one-liner succeeds as an update, preserves
      `config.toml`, history and locations, and restarts the service.

---

## MT-2 — Reboot the Linux host without logging in

**Covers:** INS-5, DMN-5

**Steps:**

1. Start a download large enough to still be running, or pause one midway and
   note its progress, then wait until it has written some bytes.
2. Reboot the Linux host:

   ```sh
   sudo reboot
   ```

3. Do **not** log in at the console after the reboot. From another tailnet
   device, open the Sangria `ts.net` address.
4. Inspect the interrupted download and wait for it to resume/complete.
5. On the host, verify the service and file state:

   ```sh
   systemctl --user status sangria.service
   sangria doctor
   ```

**Expected observations:**

- [ ] After reboot and before any login, the `ts.net` URL opens the app (linger
      kept the user service running at boot).
- [ ] The download list is intact: previously completed downloads remain in
      history grouped by day, and the unfinished download is still present.
- [ ] The unfinished download resumes from where it stopped (not from 0) and
      completes with the correct file size/checksum.
- [ ] `systemctl --user status sangria.service` shows active (running) and
      `sangria doctor` reports all checks OK.

---

## MT-3 — Install the PWA on Android, iPhone and desktop

**Covers:** PWA-1, PWA-5

**Steps:**

1. **Android (Chrome):** open the `ts.net` URL, open the browser menu and
   choose **Install app** / **Add to Home screen**, then launch Sangria from
   the home screen.
2. **iPhone/iPad (Safari 16.4+):** open the `ts.net` URL, tap Share →
   **Add to Home Screen**, then launch Sangria from the home screen.
3. **Desktop (Chrome or Edge):** open the `ts.net` URL and use the install
   icon/button in the address bar or Settings → **Install app** (if the
   browser fires `beforeinstallprompt`), then launch the installed app.
4. In each installed app, open a detail view on a narrow device and rotate or
   use gestures (including the standalone layout on a notched device).

**Expected observations:**

- [ ] Each platform installs Sangria as a standalone app with the Sangria
      name, icon and theme colour; the 192 px, 512 px and maskable icons and
      Apple touch icon display correctly.
- [ ] The installed app opens to the Downloads screen without browser chrome.
- [ ] On device notch/home-indicator areas the layout uses safe areas; no
      controls are clipped and no hover-only or back-button-only interaction is
      required.
- [ ] In Settings/About the app shows app and daemon version, aria2 version
      and state, host name, theme choice and the matching install instructions
      (or an **Install app** button where supported).
- [ ] With the host temporarily unreachable the app opens from cache and shows
      the “Disconnected — retrying” state, then recovers automatically.

---

## MT-4 — Notifications on each device

**Covers:** NTF-1–NTF-3

**Steps (repeat on an Android phone, an iPhone with the PWA installed to the
home screen on iOS/iPadOS 16.4+, and a desktop browser):**

1. Open Sangria → Settings → Notifications.
2. Enable notifications, accept the browser permission prompt, and press
   **Send test notification**.
3. **Close** the installed app (or the browser tab).
4. On the host, trigger a completion and a failure, for example start a small
   download from the fixture or any reachable URL, and a download from a URL
   that returns 404.
5. When the notification arrives, tap it.

**Expected observations:**

- [ ] The test notification arrives after enabling and shows a test message.
- [ ] With the app closed, a completion notification shows the download name
      and “Download complete” with its size; a failure notification shows
      “Download failed” with the reason.
- [ ] Tapping a notification opens Sangria on that download's detail view.
- [ ] While the app is open and visible, completion and failure also show as
      an in-app toast.
- [ ] On a platform/browser that cannot support push, the notification control
      is hidden or disabled with a one-line explanation.
- [ ] Disabling notifications on a device removes its subscription; a device
      that no longer exists is pruned automatically.
- [ ] With `[push] enabled = false` in `config.toml` and the service
      restarted, notification controls are hidden in Settings and no push is
      sent.

---

## MT-5 — Android share target

**Covers:** ADD-13

**Steps:**

1. On Android, with Sangria installed as a PWA, open a browser page or app
   that has a link (or a text containing a link).
2. Use the system **Share** sheet and choose **Sangria**.
3. Share plain non-link text as a second check.

**Expected observations:**

- [ ] Sharing a valid link opens Sangria at the add dialog with the link
      already filled in and validated.
- [ ] The shared link goes through the same validation as pasted links; a
      preview can be generated normally.
- [ ] Sharing non-link text does not prefill an invalid link (the field stays
      empty or the invalid line is rejected with a reason).

---

## MT-6 — Real magnet link preview and download

**Covers:** ADD-5, ADD-6, DL-3

**Steps:**

1. Open **Add download** and paste a real magnet link (with reachable peers).
2. Observe the preview while metadata is fetched, then wait for it to become
   ready.
3. Choose a location and press **Start download**.
4. Observe the download list and detail view as it progresses and completes.
5. Optionally check the destination directory on the host.

**Expected observations:**

- [ ] The preview shows the display name/size from `dn`/`xl` immediately when
      present, and shows elapsed time and peers found while probing, with a
      **Cancel** control.
- [ ] Probing writes no files into the chosen download location.
- [ ] When metadata arrives, the preview shows the torrent title, total size,
      kind **Magnet**, source, and number of files with the first files' names
      and sizes.
- [ ] After pressing **Start download**, the entry appears within 1 s in
      **Preparing** (or **Queued**/**Downloading**) status and progresses over
      live updates; statuses shown are exactly Queued, Preparing, Downloading,
      Paused, Completed, Failed.
- [ ] The download completes with the expected files on the host, and the
      completed entry shows size, finish time and location.

---

## MT-7 — Uninstall with and without `--purge`

**Covers:** INS-11

**Steps:**

1. Note that a downloaded file exists in a saved location on the host, and
   that configuration/state exist under `~/.config/sangria/` and
   `~/.local/share/sangria/`.
2. Uninstall **without** purge:

   ```sh
   curl -fsSL https://raw.githubusercontent.com/SandunRathsara/sangria/main/install.sh | sh -s -- --uninstall
   ```

3. Verify the service is gone, the `tailscale serve` entry for Sangria is
   removed (other serve entries untouched), program files and the
   `~/.local/bin/sangria` symlink are removed, and that configuration, state
   and downloaded files remain.
4. Reinstall with the one-liner and confirm history/locations/configuration
   were kept.
5. Uninstall **with** purge:

   ```sh
   curl -fsSL https://raw.githubusercontent.com/SandunRathsara/sangria/main/install.sh | sh -s -- --uninstall --purge
   ```

6. Verify configuration and state are removed while the downloaded file on
   disk still exists.
7. Check the service status command no longer finds an active service, for
   example:

   ```sh
   # Linux
   systemctl --user status sangria.service || true

   # macOS
   launchctl print gui/$(id -u)/dev.sangria.daemon || true
   ```

**Expected observations:**

- [ ] `--uninstall` stops and removes the service, removes only Sangria's own
      `tailscale serve` entry, removes program files and the
      `~/.local/bin/sangria` symlink, and keeps configuration, history,
      locations and downloaded files.
- [ ] Reinstalling after `--uninstall` restores access with configuration,
      history and saved locations preserved.
- [ ] `--uninstall --purge` additionally removes configuration and daemon
      state, and **never** removes downloaded files.
- [ ] After uninstall the local port is no longer served by Sangria and the
      service status check shows no active service.
