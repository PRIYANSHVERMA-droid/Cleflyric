# Contributing to CLEFLYRIC

Thank you for contributing to CLEFLYRIC! We welcome bug reports, documentation updates, UI improvements, and new Theme Store visualizers.

---

## Local Setup

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/PRIYANSHVERMA-droid/Cleflyric.git
   cd Cleflyric
   ```
2. Install dependencies (Node.js 20+ recommended):
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` if you want to configure a default Spotify Client ID or custom lyrics endpoint.
4. Start the app in development mode:
   ```bash
   npm run dev
   ```

---

## Before Opening a Pull Request

Run all checks and make sure they pass with zero warnings:

```bash
npm run typecheck
npm run lint
npm run build
```

If you modified or added a downloadable Theme Store pack, also run:

```bash
npm run build:themes
```

And test installing/loading your updated pack from the local `theme-packs/` directory inside CLEFLYRIC.

---

## Adding or Refining Theme Store Packs

- Core built-in themes live in `CORE_THEME_REGISTRY` ([`src/utils/themeRegistry.ts`](src/utils/themeRegistry.ts)) and are limited to the 6 base experiences.
- Optional / downloadable packs are registered in [`scripts/build-themes.mjs`](scripts/build-themes.mjs).
- Incomplete or experimental themes should set `inDevelopment: true` so the Theme Store displays the **In Development · Preview** badge.
- Do not commit generated `theme-packs/*.zip` archives or `.env` files — GitHub Actions builds and publishes theme packs automatically on `themes-v*` tags.

---

## Code & Licensing Guidelines

- Follow existing TypeScript, React, Tailwind, and ESLint conventions.
- Never commit secrets, Spotify tokens, or copyrighted media without proper licensing/attribution.
- By contributing, you agree that your contributions are licensed under the **GNU General Public License v3.0 or later** (`GPL-3.0-or-later`).
- Please follow our [Code of Conduct](CODE_OF_CONDUCT.md).
