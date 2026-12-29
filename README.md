<div align="center">

<img src="assets/logo.svg" alt="CLEFLYRIC logo" width="84" height="84" />

# CLEFLYRIC

**Your music. Your visual universe.**

An immersive cross-platform desktop music visualizer with real-time 3D & WebGL scenes, synchronized lyrics, artwork-driven palettes, a downloadable Theme Store, and a liquid-glass interface.

<p>
  <a href="#supported-platforms--installers"><img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-6d28d9" alt="Platforms" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPLv3-blue.svg" alt="License: GPL v3" /></a>
  <a href="#tech-stack"><img src="https://img.shields.io/badge/Electron-33-47848f?logo=electron&logoColor=white" alt="Electron 33" /></a>
  <a href="#tech-stack"><img src="https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black" alt="React 19" /></a>
  <a href="#tech-stack"><img src="https://img.shields.io/badge/Three.js-WebGL-black?logo=three.js" alt="Three.js" /></a>
</p>

<p>
  <a href="#features">Features</a> &middot;
  <a href="#built-in-base-themes-6-core-themes">Built-In Themes</a> &middot;
  <a href="#theme-store-19-downloadable-packs">Theme Store</a> &middot;
  <a href="#download--quick-start">Quick Start</a> &middot;
  <a href="#keyboard-shortcuts">Shortcuts</a> &middot;
  <a href="#privacy-security--policies">Policies</a>
</p>

<br />

<img src="docs/media/cleflyric-demo.gif" alt="CLEFLYRIC live visualizer demo cycling through Star Galaxy, Kinetic Flow, Party Vortex, and Ambient Stage" width="100%" />

</div>

---

## Visual Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/media/star-galaxy.png" alt="CLEFLYRIC Star Galaxy visualizer with constellation lyrics and shooting stars" />
      <br /><sub><b>Star Galaxy</b> &mdash; Spiral galaxy, shooting stars &amp; constellation lyrics</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/media/kinetic-flow.png" alt="CLEFLYRIC Kinetic Flow visualizer with liquid-glass backdrop and 3D Z-tunnel lyrics" />
      <br /><sub><b>Kinetic Flow</b> &mdash; Refractive liquid-glass backdrop &amp; 3D Z-tunnel lyrics</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/media/ambient-stage.png" alt="CLEFLYRIC Ambient Stage with floating album art, synced lyrics card, and aurora ribbons" />
      <br /><sub><b>Ambient Stage</b> &mdash; Aurora ribbons, floating cover art &amp; synced lyrics card</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/media/lyrics-stage.png" alt="CLEFLYRIC Editorial Lyrics stage with clean nebula backdrop and LRCLIB sync" />
      <br /><sub><b>Editorial Lyrics</b> &mdash; Distraction-free synced lyrics with click-to-seek</sub>
    </td>
  </tr>
</table>

---

## Features

- **Spotify integration (OAuth 2.0 PKCE)** — Zero client secrets, playlist browsing, recently played history, queue management, and remote playback transport controls.
- **YouTube Music system-media sync** — Works on Windows (SMTC) and macOS, syncing browser/PWA metadata, album artwork, and playback controls with zero credential storage.
- **6 built-in core themes** — Shipped inside the app and ready offline from first launch.
- **19-pack downloadable Theme Store** — Served from GitHub Releases with SHA-256 integrity checks and live hot-loading, so themes evolve without rebuilding or reinstalling the app.
- **Synchronized lyrics** — Powered by LRCLIB (or your own configured licensed REST endpoint) with `±2000ms` sync offset, click-to-seek, and Editorial/Constellation views.
- **Live audio reactivity** — Choose between Reactive Beat Synth, Microphone input, or Tab / System Audio loopback spectrum analysis (processed strictly in local memory).
- **Dynamic artwork palettes & Vibe Engine** — Automatically extracts dominant colors and mood profiles from the active track.
- **Multi-monitor fullscreen & Ambient Edge Light** — Span visuals across multiple displays with customizable Mist Glow, LED Line, or LED + Mist perimeter lighting and beat sync.
- **Guided first-launch onboarding** — Sets up your music source (with a one-click copyable Spotify Redirect URI), default visualizer, edge light style, and performance mode in under a minute.
- **Liquid-glass desktop UX** — Frameless window (Windows & Linux) / `hiddenInset` titlebar (macOS), collapsible sidebar, customizable top theme bar (up to 6 pinned themes), global search (`Ctrl/Cmd+K` or `/`), queue drawer (`Q`), Favorites, custom playlists, Mini Player, system tray, and startup splash.

---

## Built-In Base Themes (6 Core Themes)

Every CLEFLYRIC installation includes six core themes built into the base app:

| Key | Theme | Highlights |
| --- | --- | --- |
| `1` | **Ambient** | Flowing aurora curtains, translucent silk ribbons, bioluminescent bokeh orbs & optional YouTube video backdrop |
| `2` | **Party** | High-energy geometric torus knots, orbiting neon point lights, particle vortex & synced lyric overlay |
| `3` | **Lyrics** | Centered editorial typography against a calm GLSL nebula ribbon with click-to-seek highlighting |
| `4` | **3D Universe** | Interactive 3D space with sweeping iridescent light ribbons, an eclipsed planet orb & luminous motes |
| `5` | **Star** | Deep-space spiral galaxy with beat-synced shooting stars and track-adaptive constellation lyrics |
| `6` | **Kinetic Flow** | Liquid-glass WebGL flow backdrop refracting album art behind 3D Z-tunnel lyrics and monochrome glyphs |

---

## Theme Store (19 Downloadable Packs)

Additional visualizers live outside the core installer as versioned `.zip` packs published on **GitHub Releases** (built via `npm run build:themes` and [`.github/workflows/publish-themes.yml`](.github/workflows/publish-themes.yml)).

<p align="center">
  <img src="docs/media/theme-store.png" alt="CLEFLYRIC Theme Store showing downloadable packs, Preview filter chip, and In Development Preview badges" width="100%" />
</p>

### Ready-to-Use Packs (11)

- **Sakura** — Audio-reactive 3D stillwater mountain lake scene with planar reflections, waterfall, and falling petals.
- **Particle Dissolve** — Turbulent stardust and kinetic typography that dissolves on every line change.
- **DJ Mode** — Dual turntable decks, interactive waveform scrubbing, 3-band EQ, VU meters, crossfader & live FX pads.
- **Constellation Wave** — Rippling wet-glass album cover with word-level star-chart constellation lyrics.
- **Code Terminal** — Cyberpunk 3D IDE, CRT matrix rain, live oscilloscope & beat-reactive shell.
- **Glyph Motion** — OLED-black neon lyrics paired with solid inline silhouette glyphs.
- **Periodic Table** — Live 118-element audio spectrum matrix and 3D Bohr orbitals with element-fused lyrics.
- **Nucleosynthesis** — Stellar forge with GPU particles and real-shell 3D electron orbitals.
- **Lyric Cover** — Floating album cover assembled live as lyrics fly in from 360°.
- **Watercolor** — Painterly pigment blooms across textured paper with brush script lyrics.
- **Scrapbook** — Ruled journal pages, washi tape accents & cut-out magazine word tiles.

### In Development &middot; Preview Packs (8)

> These packs are early previews still being refined, but you can download and try them inside the Theme Store right now:

- **Lyric Cinema** *(In Development &middot; Preview)* — 5-act music film unique to every song with frosted story cards, glass shatter & neon finale.
- **Doom** *(In Development &middot; Preview)* — Armored emerald WebGL mist, hex lattice, arcane rings & synced lyrics.
- **Hogwarts** *(In Development &middot; Preview)* — Living 3D castle scene sorting each song into a house crest with floating candles & spell energy.
- **Orbit Kinetic** *(In Development &middot; Preview)* — Oversized condensed poster lyrics, rotating 3D word rings & metro station tracks.
- **Studio UI** *(In Development &middot; Preview)* — High-contrast Figma selection frames, freeform canvas & kinetic UI montages.
- **Editorial OS** *(In Development &middot; Preview)* — Fast-cutting 3D desktop windows, broadsheet spreads & route maps.
- **Neon Cards** *(In Development &middot; Preview)* — Pitch-black OLED stage with beat-reactive bezel and dark iOS-style lyric cards.
- **Plasma Wave** *(In Development &middot; Preview)* — Domain-warped cyan-to-magenta audio-reactive smoke shader.

> Packaged builds fetch the official catalog automatically (`https://github.com/PRIYANSHVERMA-droid/Cleflyric/releases/download/themes-v1/catalog.json`). Override it anytime in **Settings → Theme Store & Catalog** or via `CLEFLYRIC_THEME_CATALOG_URL`.

---

## Supported Platforms & Installers

| Platform | Architecture | Installer Targets | Music Sources |
| --- | --- | --- | --- |
| **Windows 10/11** | x64 | NSIS `.exe` installer | Spotify OAuth PKCE & YouTube Music (Windows SMTC) |
| **macOS** | Apple Silicon (`arm64`) & Intel (`x64`) | `.dmg` & `.zip` | Spotify OAuth PKCE & YouTube Music (macOS Media Session) |
| **Linux** | x64 | `.AppImage` & `.deb` | Spotify OAuth PKCE *(YouTube Music OS media sync is currently Windows/macOS only)* |

Spotify playback requires a Spotify account with an active device; Spotify Premium is generally required for remote playback transport controls.

---

## Download & Quick Start

1. Download the installer for your operating system from the [Releases](https://github.com/PRIYANSHVERMA-droid/Cleflyric/releases) page.
2. Launch **CLEFLYRIC** — the **first-launch Onboarding Setup Screen** guides you through connecting music and personalizing your stage. (Reopen anytime via **Settings → Setup Guide**.)
3. Connect a music source:
   - **Spotify**: Create an app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), click **Copy** on the redirect URI (`http://127.0.0.1:43821/callback`) in CLEFLYRIC, paste it into your Spotify app settings, and enter your **Client ID**.
   - **YouTube Music (Windows & macOS)**: Click **Connect System Media Sync**, then play YouTube or YouTube Music in your browser or PWA.
4. Press `F` for fullscreen, switch core themes with `1`–`6`, press `Esc` to close Settings or exit fullscreen, and explore **Visualizers → Theme Store** for 19 more packs.

> **Unsigned build note:** On first launch before code-signing certificates are attached:
> - **Windows SmartScreen:** Click **More info → Run anyway**.
> - **macOS Gatekeeper:** Right-click **CLEFLYRIC → Open** (or run `xattr -cr /Applications/CLEFLYRIC.app` if prompted).

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `1` – `6` | Switch core themes (`1` Ambient, `2` Party, `3` Lyrics, `4` 3D Universe, `5` Star, `6` Kinetic Flow) |
| `F` or `F11` | Toggle fullscreen |
| `Esc` | Close Settings (or exit fullscreen) |
| `Space` | Play or pause |
| `Cmd/Ctrl + Shift + Space` | Play or pause (app menu shortcut) |
| `Cmd/Ctrl + Left` / `Right` | Previous / Next track |
| `Cmd/Ctrl + K` or `/` | Open global search |
| `Q` | Toggle Up Next queue |
| `Cmd/Ctrl + ,` | Open Settings |

---

## Development & Packaging

### Prerequisites

- Node.js 20 or newer (18+ supported)
- npm

### Local Setup

```bash
git clone https://github.com/PRIYANSHVERMA-droid/Cleflyric.git
cd Cleflyric
npm install
npm run dev
```

### Environment Variables

Copy `.env.example` to `.env` for local overrides (never commit `.env` or tokens):

| Variable | Description | Default |
| --- | --- | --- |
| `SPOTIFY_CLIENT_ID` | Spotify OAuth application Client ID (PKCE) | Optional; can be entered in Onboarding/Settings |
| `CLEFLYRIC_OAUTH_PORT` | Local loopback port for Spotify OAuth callback | `43821` |
| `LYRICS_API_URL` | Licensed lyrics API endpoint | `https://lrclib.net/api/get` |
| `CLEFLYRIC_THEME_CATALOG_URL` | Override URL for the Theme Store `catalog.json` | Official GitHub Releases URL (or local `theme-packs/` in dev) |

### Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Run Electron and Vite in development mode with live reload |
| `npm run typecheck` | Type-check renderer and Electron TypeScript projects |
| `npm run lint` | Run ESLint with `--max-warnings 0` |
| `npm run build` | Compile Electron (`dist-electron/`) and Vite renderer (`dist/`) |
| `npm run build:themes` | Build all 19 downloadable theme packs and `theme-packs/catalog.json` |
| `npm run preview` | Build and launch the production Electron bundle locally |
| `npm run dist:win` | Package Windows NSIS installer (`release/`) |
| `npm run dist:mac` | Package macOS `.dmg` and `.zip` (`arm64` + `x64`) |
| `npm run dist:linux` | Package Linux `.AppImage` and `.deb` (`x64`) |
| `npm run dist:all` | Build all platform targets |

> **Cross-platform build note:** Build Windows installers on Windows (`npm run dist:win`), macOS packages on macOS (`npm run dist:mac`), and Linux `.AppImage`/`.deb` packages on Linux, WSL, Docker, or GitHub Actions (`ubuntu-latest`) via `npm run dist:linux`.

### Publishing Theme Store Updates

Push a tag matching `themes-v*` (or trigger the **Publish Theme Packs** GitHub Action manually) to run `npm run build:themes` and publish `catalog.json` plus all `.zip` packs to GitHub Releases.

---

## Tech Stack

- **Desktop:** Electron 33, electron-builder
- **UI & State:** React 19, TypeScript, Vite 6, Tailwind CSS 4, Zustand, TanStack React Query, Framer Motion
- **Graphics:** Three.js, React Three Fiber, Postprocessing, custom GLSL shaders

---

## Privacy, Security & Policies

- **[Privacy Policy](PRIVACY.md)** — local-first storage, network calls, and what CLEFLYRIC never collects (zero telemetry, no audio recording).
- **[Security Policy](SECURITY.md)** — private vulnerability reporting and Electron hardening (`contextIsolation`, `sandbox`, `safeStorage`, SHA-256 theme verification).
- **[Contributing Guide](CONTRIBUTING.md)** — setup, checks, and authoring Theme Store packs.
- **[Code of Conduct](CODE_OF_CONDUCT.md)** — community standards.
- **[3D Asset Attribution](public/models/ATTRIBUTION.md)** — KhronosGroup glTF-Sample-Assets (CC0 / CC BY 4.0).

---

## Contributors

CLEFLYRIC is built and maintained on GitHub by:

- [@PRIYANSHVERMA-droid](https://github.com/PRIYANSHVERMA-droid)
- Eashan Gupta

---

## License

CLEFLYRIC is licensed under the **GNU General Public License v3.0 or later** (`GPL-3.0-or-later`). See the full text in [`LICENSE`](LICENSE).

Third-party assets and optional Theme Store packs remain subject to their respective licenses and trademarks.
