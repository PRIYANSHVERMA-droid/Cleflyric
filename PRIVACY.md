# Privacy Policy

**Effective Date:** December 29, 2026  
**Application:** CLEFLYRIC Desktop (macOS, Windows, and Linux)

CLEFLYRIC is designed as a **local-first, privacy-respecting desktop music visualizer**. We do not run telemetry servers, collect analytics, serve ads, or sell user data.

---

## 1. Data Stored Locally on Your Device

CLEFLYRIC stores only the data needed for the app to function, locally on your computer:

- **Application settings (`settings.json`)** — visual preferences, performance mode, Ambient Edge Light settings, optional Spotify Client ID override, lyrics API URL, Theme Catalog URL, and onboarding status.
- **Spotify OAuth tokens (`spotify-tokens.bin`)** — access and refresh tokens for your Spotify session, encrypted via Electron `safeStorage` (Windows DPAPI, macOS Keychain, or Linux secret service when available).
- **Downloaded Theme Store packs (`themes/` and `installed-themes.json`)** — theme bundles you explicitly install from the Theme Store.
- **UI state (`localStorage`)** — liked track IDs, custom playlists, visualizer presets, pinned top-bar themes, and lyric sync offset.

---

## 2. External Network Requests

CLEFLYRIC connects directly from your device to third-party services only when required for features you use:

- **Spotify (`accounts.spotify.com`, `api.spotify.com`)** — authenticates via OAuth 2.0 PKCE using your own Client ID and fetches playback state, playlists, and recently played tracks. Governed by Spotify's Privacy Policy.
- **Lyrics provider (`https://lrclib.net/api/get` by default, or your configured URL)** — sends only the current track's title, artist, album, and duration to look up synchronized lyrics. Can be disabled in **Settings → Licensed Lyrics Integration**.
- **GitHub Releases (`github.com`)** — fetches `catalog.json` and downloadable `.zip` Theme Store packs when you refresh or download from the Theme Store.
- **Update checks (`api.github.com`)** — when you click **Settings → Check for Updates**, queries public GitHub Releases metadata for the latest version tag (no personal data is sent).
- **Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`)** — loads typography stylesheets and font files used by the UI and lyric stages.
- **Album artwork CDNs** — loads cover images directly from Spotify / YouTube / artwork URLs returned with playback metadata.
- **Optional YouTube video backdrop** — if active in Ambient mode for compatible tracks, embeds the video from `youtube.com` / `youtube-nocookie.com`.
- **Optional DJ Mode preview lookup** — only if you download and use the DJ Mode Theme Store pack, searches public preview metadata from iTunes / Deezer.

---

## 3. What We Do NOT Collect

- **No telemetry or usage tracking** — CLEFLYRIC has no analytics SDKs, crash reporters, or tracking pixels.
- **No audio recording or upload** — when you enable Microphone or Tab/System Audio reactivity, audio is analyzed strictly in real time in local Web Audio memory (`AnalyserNode`). It is **never** recorded, saved to disk, or sent over the network.
- **No Google / YouTube Music credentials** — YouTube Music sync reads only local operating system media-session metadata (title, artist, artwork, playback status) on Windows and macOS. CLEFLYRIC never accesses or stores your Google password or browser cookies.
- **No developer-operated backend** — CLEFLYRIC does not send your listening history, playlists, or account details to the developers.

---

## 4. Deleting Your Data & Disconnecting Accounts

- **Disconnect Spotify or YouTube Music:** Go to **Settings → Music Sources** and click **Disconnect**. This deletes stored Spotify tokens immediately.
- **Remove downloaded themes:** Open **Visualizers → Installed** and click **Uninstall**, or click **Open Themes Folder** in Settings to inspect/delete files directly.
- **Delete all local app data:** Quit CLEFLYRIC and remove the `cleflyric-data` folder inside Electron's application data directory:
  - **Windows:** `%APPDATA%\cleflyric\cleflyric-data`
  - **macOS:** `~/Library/Application Support/cleflyric/cleflyric-data`
  - **Linux:** `~/.config/cleflyric/cleflyric-data`

---

## 5. Contact

For privacy questions, open an issue at [github.com/PRIYANSHVERMA-droid/Cleflyric/issues](https://github.com/PRIYANSHVERMA-droid/Cleflyric/issues).
