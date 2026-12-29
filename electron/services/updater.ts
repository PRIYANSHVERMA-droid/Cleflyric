import { app } from 'electron';

export interface UpdateCheckResult {
  available: boolean;
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  downloadUrl?: string;
  publishedAt?: string;
  message: string;
  error?: string;
}

interface GitHubAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubRelease {
  tag_name?: string;
  html_url?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubAsset[];
}

const REPO_SLUG = 'PRIYANSHVERMA-droid/Cleflyric';
const RELEASES_API_URL = `https://api.github.com/repos/${REPO_SLUG}/releases?per_page=20`;
const RELEASES_PAGE_URL = `https://github.com/${REPO_SLUG}/releases`;
const APP_TAG_RE = /^v?(\d+\.\d+\.\d+)$/i;

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function isSafeHttpsUrl(raw?: string): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  try {
    return new URL(raw).protocol === 'https:';
  } catch {
    return false;
  }
}

function pickPlatformDownloadUrl(release: GitHubRelease): string | undefined {
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const valid = assets.filter(
    (a): a is { name: string; browser_download_url: string } =>
      typeof a.name === 'string' && isSafeHttpsUrl(a.browser_download_url)
  );
  const lower = (s: string) => s.toLowerCase();

  let match: { browser_download_url: string } | undefined;
  if (process.platform === 'win32') {
    match = valid.find((a) => lower(a.name).endsWith('.exe'));
  } else if (process.platform === 'darwin') {
    const archTag = process.arch === 'arm64' ? 'arm64' : 'x64';
    match =
      valid.find((a) => lower(a.name).endsWith('.dmg') && lower(a.name).includes(archTag)) ||
      valid.find((a) => lower(a.name).endsWith('.dmg')) ||
      valid.find((a) => lower(a.name).endsWith('.zip') && lower(a.name).includes(archTag)) ||
      valid.find((a) => lower(a.name).endsWith('.zip'));
  } else if (process.platform === 'linux') {
    match =
      valid.find((a) => lower(a.name).endsWith('.appimage')) ||
      valid.find((a) => lower(a.name).endsWith('.deb'));
  }

  return match?.browser_download_url ?? (isSafeHttpsUrl(release.html_url) ? release.html_url : undefined);
}

export async function checkForAppUpdates(): Promise<UpdateCheckResult> {
  const currentVersion = app.getVersion();

  if (process.windowsStore) {
    return {
      available: false,
      currentVersion,
      releaseUrl: 'https://apps.microsoft.com/detail/9NPRRZ396JNF',
      message: 'CLEFLYRIC updates are managed automatically by the Microsoft Store.',
    };
  }

  try {
    const response = await fetch(RELEASES_API_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `CLEFLYRIC-Desktop/${currentVersion}`,
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const hint =
        response.status === 403
          ? 'GitHub API rate limit reached. Try again later.'
          : `GitHub Releases returned HTTP ${response.status}.`;
      return {
        available: false,
        currentVersion,
        releaseUrl: RELEASES_PAGE_URL,
        message: 'Could not check for updates right now.',
        error: hint,
      };
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) {
      return {
        available: false,
        currentVersion,
        releaseUrl: RELEASES_PAGE_URL,
        message: 'Could not parse GitHub Releases response.',
        error: 'Unexpected response format.',
      };
    }

    let highestVersion: string | null = null;
    let highestRelease: GitHubRelease | null = null;

    for (const item of payload as GitHubRelease[]) {
      if (!item || item.draft || item.prerelease || typeof item.tag_name !== 'string') {
        continue;
      }
      const m = APP_TAG_RE.exec(item.tag_name.trim());
      if (!m) continue; // Skips theme catalog tags like themes-v1, themes-v2, etc.
      const ver = m[1];
      if (!highestVersion || compareSemver(ver, highestVersion) > 0) {
        highestVersion = ver;
        highestRelease = item;
      }
    }

    const releaseUrl = isSafeHttpsUrl(highestRelease?.html_url)
      ? highestRelease!.html_url!
      : RELEASES_PAGE_URL;

    if (!highestVersion || !highestRelease || compareSemver(highestVersion, currentVersion) <= 0) {
      return {
        available: false,
        currentVersion,
        latestVersion: highestVersion ?? currentVersion,
        releaseUrl,
        message: `CLEFLYRIC v${currentVersion} is up to date.`,
      };
    }

    return {
      available: true,
      currentVersion,
      latestVersion: highestVersion,
      releaseUrl,
      downloadUrl: pickPlatformDownloadUrl(highestRelease),
      publishedAt: highestRelease.published_at,
      message: `CLEFLYRIC v${highestVersion} is available (you have v${currentVersion}).`,
    };
  } catch (err) {
    return {
      available: false,
      currentVersion,
      releaseUrl: RELEASES_PAGE_URL,
      message: 'Could not reach GitHub Releases to check for updates.',
      error: err instanceof Error ? err.message : 'Network error.',
    };
  }
}
