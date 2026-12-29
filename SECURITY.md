# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `1.x` | Yes |
| `< 1.0` | No |

---

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, report them privately via **GitHub Security Advisories**:

- [Create a private security advisory](https://github.com/PRIYANSHVERMA-droid/Cleflyric/security/advisories/new)

Please include:
- A clear description of the vulnerability and its potential impact.
- Steps to reproduce (or a minimal proof of concept).
- Affected OS, platform, and CLEFLYRIC version.

We aim to acknowledge reports within 72 hours and coordinate a fix before public disclosure.

---

## Built-In Security Architecture

CLEFLYRIC is built with defense-in-depth Electron defaults:

- **Process isolation:** `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true` on the renderer window.
- **Strict Content Security Policy (CSP):** Restricts script, style, font, image, media, and network origins.
- **Trusted IPC validation:** Every IPC handler validates the sender frame origin and argument types before acting.
- **OAuth 2.0 PKCE:** Spotify authentication requires no client secret and binds only to the local loopback address (`127.0.0.1`).
- **Encrypted local token storage:** Spotify tokens are encrypted via Electron `safeStorage` (OS keychain / DPAPI) when available.
- **Verified Theme Store packs:** Remote catalogs and downloads require HTTPS (localhost allowed only for local development), enforce a 100 MB size limit, verify **SHA-256 checksums**, prevent path traversal (zip-slip), and perform atomic installation swaps.
- **Safe external links:** Popup windows are denied, navigation outside the app bundle is blocked, and external links open only via `http:`/`https:` in the system browser.
