<h1 align="center"><img src="docs/media/cleflyric.svg" alt="CLEFLYRIC" width="100%"></h1>

<p align="center">
  <strong>A desktop music visualizer for Spotify and YouTube Music.</strong><br>
  Follow the lyrics across a galaxy, fly through a neon tunnel, or fill your screen with the colors of the album cover.
</p>

<p align="center">
  <a href="#get-started"><strong>Get started</strong></a> &nbsp;·&nbsp;
  <a href="https://github.com/PRIYANSHVERMA-droid/Cleflyric/releases">Releases</a> &nbsp;·&nbsp;
  <a href="#visualizers">Visualizers</a> &nbsp;·&nbsp;
  <a href="docs/media/cleflyric-demo.gif">Watch the demo</a> &nbsp;·&nbsp;
  <a href="#shortcuts">Shortcuts</a>
</p>

![Star draws a constellation between lyric lines as Last Train Home plays in CLEFLYRIC.](docs/media/star-galaxy.png)

<p align="center"><sub><kbd>5</kbd> &nbsp; <b>Star</b> &nbsp; · &nbsp; “Last Train Home” by Mira Vale &nbsp; · &nbsp; Fictional track and lyrics for the screenshots</sub></p>

## Get started

CLEFLYRIC is completely free — both the base app and all Theme Store packs cost nothing. It runs alongside your music player: start a song in Spotify or YouTube Music, then open **Now Playing** in CLEFLYRIC. Press <kbd>5</kbd> for the scene above and <kbd>F</kbd> to go fullscreen.

Check [GitHub Releases](https://github.com/PRIYANSHVERMA-droid/Cleflyric/releases) for an app version such as `v1.0.0`. Choose the file for your system under **Assets**. Releases named `themes-v*` contain optional visualizers. If no installer is listed, [run from source](#run-from-source).

| System | Package to look for | Music sources |
| --- | --- | --- |
| Windows x64 | `.exe` setup wizard | Spotify, YouTube Music |
| macOS · Apple Silicon or Intel | `.dmg` or `.zip` for arm64 or x64 | Spotify, YouTube Music |
| Linux x64 | `.AppImage` or `.deb` | Spotify |

### Connect your music

Choose **Get Started** on first launch. You can return to **Settings → Setup Guide** at any time.

**YouTube Music** · Windows and macOS  
Play a song in your browser or the installed web app. Select **YouTube Music → Connect System Media Sync**. CLEFLYRIC reads the track information from your operating system, so you stay signed in through your browser.

**Spotify** · All platforms *(requires Spotify Premium)*

CLEFLYRIC itself is 100% free and does not charge anything, but **Spotify’s API requires an active Spotify Premium account** — free accounts can create a Developer Client ID, but it will not work with CLEFLYRIC without Premium. **This is a restriction enforced by Spotify on their side, not by CLEFLYRIC.** *(On Windows and macOS, YouTube Music System Media Sync works without Spotify Premium.)*

1. Create an app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
2. In CLEFLYRIC, select **Spotify** and copy the redirect URI into your Spotify app settings. The default is `http://127.0.0.1:43821/callback`.
3. Paste your **Client ID** into CLEFLYRIC and choose **Authorize with Spotify**. You don’t need a client secret.
4. Start playback on an active Spotify device.

<details>
<summary>See the Spotify setup screen</summary>

![Spotify setup with the redirect URI, Copy button, Client ID field, and authorization button.](docs/media/spotify-setup.png)

</details>

## Visualizers

All six scenes come with the app. Try the number keys during the same verse to see how each one treats the music.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/ambient-stage.png" alt="A floating album cover and scrolling lyrics against a blue and violet aurora.">
      <br><kbd>1</kbd> <strong>Ambient</strong><br>
      Keep the cover art and lyrics side by side.
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/party.png" alt="A neon tunnel with karaoke lyrics above the playback controls.">
      <br><kbd>2</kbd> <strong>Party</strong><br>
      Follow the beat through a neon tunnel.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/universe.png" alt="A 3D player with album art, frequency meters, and a volume dial.">
      <br><kbd>4</kbd> <strong>3D Universe</strong><br>
      Scrub the track or turn the volume dial in 3D.
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/kinetic-flow.png" alt="Individual words moving forward against a close-up of the album cover.">
      <br><kbd>6</kbd> <strong>Kinetic Flow</strong><br>
      Watch the words come toward you one at a time.
    </td>
  </tr>
</table>

### Follow the lyrics

Press <kbd>3</kbd> for **Lyrics**. Click a timed line to jump back to it, or switch to **Constellation** to see the words spread across the sky. Press <kbd>5</kbd> for **Star** with the playback controls in view.

![The Lyrics view highlights the current line and shows timing controls and the Editorial and Constellation options.](docs/media/lyrics-stage.png)

CLEFLYRIC looks up lyrics on LRCLIB by default. Some songs only have plain text or no match. If the words appear early or late, adjust **Settings → Lyric Sync** by up to two seconds in either direction.

### Tune the scene

- **React to live audio.** Under **Visualizers → Audio Reactivity Source**, choose **Microphone** or **Tab / System Audio** where available. **Beat Synth** works without capture permissions.
- **Use a second screen.** In **Settings**, enable **Span Fullscreen Across All Monitors** and choose an **Ambient Edge Light** style. For slower hardware, try **Balanced** or **Low Power** under **Performance Mode**.
- **Save a favorite look.** Adjust particle density, lock the album palette, and save a preset in **Visualizers**. Pin up to six themes to the top bar.

<details>
<summary><strong>Theme Store</strong> · 19 optional packs, including 8 previews</summary>

Open **Visualizers → Theme Store**. When the catalog is available, choose **Download** on a pack, then **Use Theme**. The **Preview** filter shows packs still in development.

![Theme Store with pack cards, filters, and preview labels.](docs/media/theme-store.png)

| Category | Packs |
| --- | --- |
| Scenery and artwork | Sakura, Watercolor, Scrapbook, Lyric Cover |
| Typography | Particle Dissolve, Constellation Wave, Glyph Motion, Code Terminal |
| Instruments and science | DJ Mode, Periodic Table, Nucleosynthesis |
| In development | Lyric Cinema, Doom, Hogwarts, Orbit Kinetic, Studio UI, Editorial OS, Neon Cards, Plasma Wave |

If you’re running from source, `npm run build:themes` builds the packs and local catalog. Open **Settings → Theme Store & Catalog → Reload Catalog** to refresh the list.

</details>

## Shortcuts

| Keys | Action |
| --- | --- |
| <kbd>1</kbd> through <kbd>6</kbd> | Ambient, Party, Lyrics, 3D Universe, Star, Kinetic Flow |
| <kbd>F</kbd> / <kbd>Esc</kbd> | Toggle fullscreen / leave fullscreen or close Settings |
| <kbd>Space</kbd> | Play or pause |
| <kbd>Ctrl</kbd> + <kbd>←</kbd> / <kbd>→</kbd> | Previous / next track |
| <kbd>/</kbd> or <kbd>Ctrl</kbd> + <kbd>K</kbd> | Search |
| <kbd>Q</kbd> | Show or hide the queue |

Use <kbd>⌘</kbd> in place of <kbd>Ctrl</kbd> on macOS.

## Run from source

Install Git, Node.js 20 or newer, and npm. Run these commands in a terminal to open the Electron app.

```sh
git clone https://github.com/PRIYANSHVERMA-droid/Cleflyric.git
cd Cleflyric
npm ci
npm run dev
```

The desktop app handles music connections. The Vite page alone can display the interface. You can enter your Spotify Client ID during setup or configure it locally using [`.env.example`](.env.example).

<details>
<summary>Build, package, and publish themes</summary>

CLEFLYRIC uses Electron, React, TypeScript, Three.js, and React Three Fiber. Run the packaging command on the target operating system. Installers go into `release/`.

| Command | Result |
| --- | --- |
| `npm run typecheck` and `npm run lint` | Check the renderer and Electron code |
| `npm run build` | Compile the app into `dist/` and `dist-electron/` |
| `npm run preview` | Build and open the production app locally |
| `npm run dist:win` | Build the Windows installer |
| `npm run dist:mac` | Build Apple Silicon and Intel packages |
| `npm run dist:linux` | Build AppImage and Debian packages |
| `npm run build:themes` | Create `theme-packs/catalog.json` and the pack archives |

The [theme publishing workflow](.github/workflows/publish-themes.yml) runs manually or on a `themes-v*` tag. Packaged apps use the `themes-v1` catalog by default. See the [contributing guide](CONTRIBUTING.md) for pack development and [release metadata](docs/release.json) for build targets and screenshots.

</details>

## Privacy and credits

CLEFLYRIC analyzes live audio on your device without recording it. Lyrics lookups send track details to the configured provider. You can disable them in **Settings → Licensed Lyrics Integration**. See the [privacy policy](PRIVACY.md) for other network requests and local storage.

Built by [@PRIYANSHVERMA-droid](https://github.com/PRIYANSHVERMA-droid) and Eashan Gupta. Licensed under [GPL-3.0-or-later](LICENSE). Third-party assets and optional theme packs retain their own licenses.

[Report a bug](https://github.com/PRIYANSHVERMA-droid/Cleflyric/issues) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [3D asset credits](public/models/ATTRIBUTION.md)
