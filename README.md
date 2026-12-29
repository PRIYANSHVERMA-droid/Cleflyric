<h1 align="center"><img src="docs/media/cleflyric.svg" width="100%" alt="CLEFLYRIC — Your music. Your visual universe."></h1>

<p align="center">
  <strong>Synced lyrics and real-time visuals for Spotify and YouTube Music.</strong><br>
  A free, open-source desktop app for Windows, macOS, and Linux.
</p>

<p align="center">
  <img src="docs/media/cleflyric-demo.gif" width="100%" alt="CLEFLYRIC switches between Star, Kinetic Flow, Party, and Ambient while the lyrics follow the music.">
</p>

<p align="center">
  <a href="#get-started"><img src="docs/media/start.svg" width="145" alt="Get started"></a>
</p>

<p align="center">
  <a href="#six-built-in-scenes">Scenes</a> ·
  <a href="#theme-store">Themes</a> ·
  <a href="#shortcuts">Shortcuts</a> ·
  <a href="#build-and-contribute">Build</a> ·
  <a href="https://github.com/PRIYANSHVERMA-droid/Cleflyric/releases">Releases</a>
</p>

## Get started

Keep playing music in your usual app. CLEFLYRIC picks up the song, uses the cover art to set the colors, and follows each line as you listen. **The app and all 19 theme packs are free.**

### 1. Open CLEFLYRIC

[GitHub Releases](https://github.com/PRIYANSHVERMA-droid/Cleflyric/releases) currently offers theme packs only. To run the desktop app from source, install Node.js 20 or newer with npm.

Clone [the repository](https://github.com/PRIYANSHVERMA-droid/Cleflyric) or choose **Code → Download ZIP** and extract it. Open a terminal in the folder containing `package.json` and run both commands.

```sh
npm ci
npm run dev
```

Use the Electron window that opens. It handles the connection to your music player.

### 2. Choose your player

Select **Get Started** on first launch. You can reopen the guide through **Settings → Setup Guide**.

**YouTube Music** &nbsp;·&nbsp; Windows and macOS

Play a song in your browser or the YouTube Music web app. Select **YouTube Music → Connect System Media Sync**. CLEFLYRIC reads the current track from your operating system. You stay signed in through your browser.

**Spotify** &nbsp;·&nbsp; Windows, macOS, and Linux

You can create a Client ID with a free account. Spotify requires an active **Spotify Premium** subscription to use it with CLEFLYRIC.

<details>
<summary><strong>Connect Spotify</strong> · Client ID, redirect URI, and setup screenshot</summary>

1. Create an app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
2. Select **Spotify** in CLEFLYRIC. Copy the redirect URI into your Spotify app settings and save it. The default is `http://127.0.0.1:43821/callback`.
3. Paste the **Client ID** into CLEFLYRIC, select **Authorize with Spotify**, and approve the connection in your browser. You don’t need a client secret.
4. Play a track on a Spotify device so CLEFLYRIC can pick it up.

![The Spotify connection screen shows the redirect URI, Copy button, and Client ID field.](docs/media/spotify-setup.png)

</details>

### 3. Try it on the chorus

Open **Now Playing** and press <kbd>5</kbd>. The current line becomes a point in a constellation. Press <kbd>F</kbd> and leave the mouse still for three seconds to let the controls fade. To hear the chorus again, press <kbd>3</kbd> and click its first line.

## Six built-in scenes

All six screenshots show the same moment in *Last Train Home* by Mira Vale, a fictional track for this tour. Use the number keys to switch scenes while your song keeps playing.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/media/ambient-stage.png"><img src="docs/media/ambient-stage.png" alt="Floating album cover and a scrolling lyric panel against a violet aurora."></a><br>
      <kbd>1</kbd> &nbsp;<strong>Ambient</strong><br>
      Keep the cover art beside the words.
    </td>
    <td width="50%" valign="top">
      <a href="docs/media/party.png"><img src="docs/media/party.png" alt="A neon tunnel with a karaoke line above the playback controls."></a><br>
      <kbd>2</kbd> &nbsp;<strong>Party</strong><br>
      Sing along as the tunnel lights pulse.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/media/lyrics-stage.png"><img src="docs/media/lyrics-stage.png" alt="Editorial lyrics with the current line highlighted and timing controls above."></a><br>
      <kbd>3</kbd> &nbsp;<strong>Lyrics</strong><br>
      Click a line to replay it.
    </td>
    <td width="50%" valign="top">
      <a href="docs/media/universe.png"><img src="docs/media/universe.png" alt="A 3D music player with frequency meters and a volume dial."></a><br>
      <kbd>4</kbd> &nbsp;<strong>3D Universe</strong><br>
      Drag the playhead or turn the volume dial.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/media/star-galaxy.png"><img src="docs/media/star-galaxy.png" alt="A constellation connects lyric lines against a spiral galaxy."></a><br>
      <kbd>5</kbd> &nbsp;<strong>Star</strong><br>
      Trace each verse across the night sky.
    </td>
    <td width="50%" valign="top">
      <a href="docs/media/kinetic-flow.png"><img src="docs/media/kinetic-flow.png" alt="Words moving toward the listener over a close-up of the album cover."></a><br>
      <kbd>6</kbd> &nbsp;<strong>Kinetic Flow</strong><br>
      Watch each word fly out of the artwork.
    </td>
  </tr>
</table>

**A beat early or late?** Use the **−** and **+** controls in Lyrics to shift the timing in 50 ms steps, up to two seconds either way. CLEFLYRIC uses LRCLIB by default. Timing and click-to-seek depend on the song having synced lyrics.

## Theme Store

Explore **11 released packs** and [8 previews](#preview-packs). Select any screenshot for a closer look. To try a theme, open **Visualizers → Theme Store**, choose **Download**, then **Use Theme**.

<p align="center">
  <a href="docs/media/sakura.jpg"><img src="docs/media/sakura.jpg" width="100%" alt="Lyrics beneath a flowering cherry tree reflected in a moonlit lake."></a><br>
  <strong>Sakura</strong> · Night scene
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/media/scrapbook.jpg"><img src="docs/media/scrapbook.jpg" alt="The words The city blinks behind us in cutout letters on a scrapbook page."></a><br>
      <strong>Scrapbook</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/media/watercolor.jpg"><img src="docs/media/watercolor.jpg" alt="Handwritten lyrics over a bloom of pink and blue pigment."></a><br>
      <strong>Watercolor</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/media/code-ide.jpg"><img src="docs/media/code-ide.jpg" alt="A code editor types the verse as Python while an oscilloscope runs below."></a><br>
      <strong>Code Terminal</strong>
    </td>
    <td align="center">
      <a href="docs/media/periodic-table.jpg"><img src="docs/media/periodic-table.jpg" alt="Element symbols light up inside the lyrics on a periodic table."></a><br>
      <strong>Periodic Table</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/media/dj.jpg"><img src="docs/media/dj.jpg" alt="Two turntables with a central mixer, crossfader, and level meters."></a><br>
      <strong>DJ Mode</strong>
    </td>
    <td align="center">
      <a href="docs/media/nucleosynthesis.jpg"><img src="docs/media/nucleosynthesis.jpg" alt="An orbiting particle field surrounds the letters of the word city."></a><br>
      <strong>Nucleosynthesis</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/media/glyph-motion.jpg"><img src="docs/media/glyph-motion.jpg" alt="Bright red lyrics on a black screen framed by a fine red line."></a><br>
      <strong>Glyph Motion</strong>
    </td>
    <td align="center">
      <a href="docs/media/particle-dissolve.jpg"><img src="docs/media/particle-dissolve.jpg" alt="Tiny points of light form the lyrics inside a swirling particle field."></a><br>
      <strong>Particle Dissolve</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/media/constellation-wave.jpg"><img src="docs/media/constellation-wave.jpg" alt="A glowing star traces the words over rippling album artwork."></a><br>
      <strong>Constellation Wave</strong>
    </td>
    <td align="center">
      <a href="docs/media/lyric-cover.jpg"><img src="docs/media/lyric-cover.jpg" alt="A floating album cover takes shape from a grid of glowing letters."></a><br>
      <strong>Lyric Cover</strong>
    </td>
  </tr>
</table>

### Preview packs

Select **Preview** in the Theme Store to try these eight themes while they’re still in development.

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/media/plasma-wave.jpg"><img src="docs/media/plasma-wave.jpg" alt="Lyrics above a luminous cyan wave in clouds of purple mist."></a><br>
      <strong>Plasma Wave</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/media/neon-cards.jpg"><img src="docs/media/neon-cards.jpg" alt="A translucent lyric card floats over a neon background and equalizer bars."></a><br>
      <strong>Neon Cards</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/media/studio-ui.jpg"><img src="docs/media/studio-ui.jpg" alt="A camera viewfinder frames the current line against a white wall of type."></a><br>
      <strong>Studio UI</strong>
    </td>
    <td align="center">
      <a href="docs/media/desktop-editorial.jpg"><img src="docs/media/desktop-editorial.jpg" alt="A search window turns the current lyric into a query with matching images and a song result."></a><br>
      <strong>Editorial OS</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/media/lyric-cinema.jpg"><img src="docs/media/lyric-cinema.jpg" alt="A blue glass lyric card sits over rows of oversized text."></a><br>
      <strong>Lyric Cinema</strong>
    </td>
    <td align="center">
      <a href="docs/media/orbit-kinetic.jpg"><img src="docs/media/orbit-kinetic.jpg" alt="Individual words travel along elliptical paths above the artist’s name."></a><br>
      <strong>Orbit Kinetic</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/media/doom.jpg"><img src="docs/media/doom.jpg" alt="Lyrics and a green audio spectrum glow through rain and mist over a hexagonal grid."></a><br>
      <strong>Doom</strong>
    </td>
    <td align="center">
      <a href="docs/media/hogwarts.jpg"><img src="docs/media/hogwarts.jpg" alt="Lyrics over an illuminated castle surrounded by floating candles and gold ribbons."></a><br>
      <strong>Hogwarts</strong>
    </td>
  </tr>
</table>

<details>
<summary>Finding and downloading themes</summary>

If the list is empty, select **Settings → Theme Store & Catalog → Reload Catalog**. You can also [browse the published archives](https://github.com/PRIYANSHVERMA-droid/Cleflyric/releases/tag/themes-v1).

![The Theme Store shows download sizes, filters, and preview labels.](docs/media/theme-store.png)

</details>

## Make it yours

- **React to the room.** Open **Visualizers → Audio Reactivity Source**. Choose **Microphone** for live sound, **Tab / System Audio** for playback where supported, or **Beat Synth** to leave capture off.
- **Fill a second display.** In **Settings**, turn on **Span Fullscreen Across All Monitors**. Choose **Ambient Edge Light** to carry the album colors to the edges of your screen.
- **Save your setup.** Lock the palette and adjust particle density in **Visualizers**, then save a preset. Pin up to six favorites to the top bar.
- **Reduce motion.** Enable **Reduced Motion** for gentler transitions or choose **Low Power** under **Performance Mode** to reduce graphics load.

## Shortcuts

| Keys | Action |
| --- | --- |
| <kbd>1</kbd> – <kbd>6</kbd> | Switch between the [built-in scenes](#six-built-in-scenes) |
| <kbd>F</kbd> | Toggle fullscreen |
| <kbd>Esc</kbd> | Leave fullscreen or close Settings |
| <kbd>Space</kbd> | Play or pause |
| <kbd>Ctrl</kbd> + <kbd>←</kbd> or <kbd>→</kbd> | Previous or next track |
| <kbd>/</kbd> or <kbd>Ctrl</kbd> + <kbd>K</kbd> | Search |
| <kbd>Q</kbd> | Show or hide the queue |

Use <kbd>⌘</kbd> in place of <kbd>Ctrl</kbd> on macOS.

## Build and contribute

CLEFLYRIC uses Electron, React, TypeScript, Three.js, and React Three Fiber. Start with the [setup commands](#get-started) and see [Contributing](CONTRIBUTING.md) to add a scene or improve a theme.

<details>
<summary>Development commands and installer targets</summary>

Use [`.env.example`](.env.example) for optional overrides. You can also enter the Spotify Client ID in the app.

| Command | Result |
| --- | --- |
| `npm run typecheck` and `npm run lint` | Check the renderer and Electron code |
| `npm run build` | Compile the desktop app |
| `npm run preview` | Build and launch the production app locally |
| `npm run dist:win` | Windows x64 installer (`.exe`) |
| `npm run dist:mac` | Apple Silicon and Intel packages (`.dmg` and `.zip`) |
| `npm run dist:linux` | Linux x64 packages (`.AppImage` and `.deb`) |
| `npm run build:themes` | Build the local theme catalog and pack archives |

Run packaging commands on the target operating system. Installers go into `release/`. The [theme publishing workflow](.github/workflows/publish-themes.yml) runs manually or on a `themes-v*` tag.

</details>

## Privacy

Live audio analysis stays on your device. CLEFLYRIC never records or uploads the audio. Lyric lookups send track details to the configured provider. Turn them off in **Settings → Licensed Lyrics Integration**.

[Privacy policy](PRIVACY.md) · [Security](SECURITY.md) · [Report a bug](https://github.com/PRIYANSHVERMA-droid/Cleflyric/issues) · [Code of conduct](CODE_OF_CONDUCT.md) · [3D asset credits](public/models/ATTRIBUTION.md)

---

<p align="center">
  <img src="assets/logo.svg" width="48" alt="CLEFLYRIC"><br>
  Built by <a href="https://github.com/PRIYANSHVERMA-droid">@PRIYANSHVERMA-droid</a> and Eashan Gupta (<a href="https://github.com/tokaexs">@tokaexs</a>)<br>
  <sub><a href="LICENSE">GPL-3.0-or-later</a> · Third-party assets and optional packs retain their own licenses.</sub>
</p>
