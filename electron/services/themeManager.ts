import { app, protocol, shell } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { loadSettings } from './store';
import { extractZipBufferSafe } from './zip';

export type ThemeRenderKind = 'core-scene' | 'r3f-scene' | 'stage';

export interface ThemeCatalogEntry {
  id: string;
  version: string;
  minAppVersion: string;
  label: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  description: string;
  tags: string[];
  tintClass: string;
  iconName: string;
  supportsLyricsOverlay: boolean;
  supportsAudioReactivity: boolean;
  performanceCost: 'low' | 'medium' | 'high';
  renderKind: ThemeRenderKind;
  isLightTheme?: boolean;
  isInteractive?: boolean;
  usesGlyphViewport?: boolean;
  customCamera?: boolean;
  hasLyricsOverlayComponent?: boolean;
  sizeBytes: number;
  sha256: string;
  downloadUrl: string;
  entry?: string;
  css?: string | null;
  assets?: string[];
}

export interface ThemeCatalog {
  schemaVersion: 1;
  generatedAt: string;
  baseUrl?: string;
  themes: ThemeCatalogEntry[];
}

export interface InstalledThemeRecord extends ThemeCatalogEntry {
  installedAt: string;
  installedSizeBytes: number;
  sourceUrl?: string;
}

export interface ThemeDownloadProgress {
  themeId: string;
  status: 'downloading' | 'verifying' | 'extracting' | 'installed' | 'error';
  receivedBytes: number;
  totalBytes: number;
  percent: number;
  error?: string;
}

export interface ThemeCatalogResponse {
  ok: boolean;
  source: 'remote' | 'local' | 'empty';
  catalogUrl: string | null;
  themes: ThemeCatalogEntry[];
  error?: string;
}

const CORE_THEME_IDS = new Set([
  'ambient',
  'party',
  'lyrics',
  'star',
  'universe',
  'particle-dissolve',
  'lyric-cinema',
]);

const THEME_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_DOWNLOAD_BYTES = 100 * 1024 * 1024;

const MIME_BY_EXT: Record<string, string> = {
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
};

interface CachedCatalog {
  catalog: ThemeCatalog;
  source: 'remote' | 'local';
  baseUrl: string | null;
  baseDir: string | null;
}

let cachedCatalog: CachedCatalog | null = null;

function getDataDir(): string {
  const dir = path.join(app.getPath('userData'), 'cleflyric-data');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getThemesDir(): string {
  const dir = path.join(getDataDir(), 'themes');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getInstalledIndexPath(): string {
  return path.join(getDataDir(), 'installed-themes.json');
}

function isAllowedCatalogUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function findLocalThemePacksDir(): string | null {
  const candidates = [
    path.join(process.cwd(), 'theme-packs'),
    path.join(app.getAppPath(), 'theme-packs'),
    path.join(process.resourcesPath || '', 'theme-packs'),
  ];
  for (const dir of candidates) {
    if (!dir) continue;
    const catalogFile = path.join(dir, 'catalog.json');
    if (fs.existsSync(catalogFile)) {
      return dir;
    }
  }
  return null;
}

function resolveCatalogSource():
  | { source: 'remote'; url: string }
  | { source: 'local'; dir: string }
  | { source: 'empty' } {
  const settingsUrl = loadSettings().themeCatalogUrl?.trim() || '';
  if (settingsUrl && isAllowedCatalogUrl(settingsUrl)) {
    return { source: 'remote', url: settingsUrl };
  }
  const envUrl = process.env.CLEFLYRIC_THEME_CATALOG_URL?.trim() || '';
  if (envUrl && isAllowedCatalogUrl(envUrl)) {
    return { source: 'remote', url: envUrl };
  }
  const localDir = findLocalThemePacksDir();
  if (localDir) {
    return { source: 'local', dir: localDir };
  }
  return { source: 'empty' };
}

function isValidCatalog(data: unknown): data is ThemeCatalog {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Partial<ThemeCatalog>;
  return obj.schemaVersion === 1 && Array.isArray(obj.themes);
}

export async function fetchThemeCatalog(): Promise<ThemeCatalogResponse> {
  const resolved = resolveCatalogSource();
  if (resolved.source === 'empty') {
    cachedCatalog = null;
    return {
      ok: true,
      source: 'empty',
      catalogUrl: null,
      themes: [],
      error: undefined,
    };
  }

  if (resolved.source === 'local') {
    try {
      const catalogPath = path.join(resolved.dir, 'catalog.json');
      const raw = await fs.promises.readFile(catalogPath, 'utf-8');
      const parsed: unknown = JSON.parse(raw);
      if (!isValidCatalog(parsed)) {
        return {
          ok: false,
          source: 'local',
          catalogUrl: catalogPath,
          themes: [],
          error: 'Local theme catalog.json has an invalid schema.',
        };
      }
      cachedCatalog = {
        catalog: parsed,
        source: 'local',
        baseUrl: null,
        baseDir: resolved.dir,
      };
      return {
        ok: true,
        source: 'local',
        catalogUrl: catalogPath,
        themes: parsed.themes,
      };
    } catch (err) {
      return {
        ok: false,
        source: 'local',
        catalogUrl: null,
        themes: [],
        error: err instanceof Error ? err.message : 'Failed to read local theme catalog.',
      };
    }
  }

  try {
    const response = await fetch(resolved.url, {
      redirect: 'follow',
      headers: {
        'User-Agent': `CLEFLYRIC-Desktop/${app.getVersion()}`,
        Accept: 'application/json',
      },
    });
    if (response.url && !isAllowedCatalogUrl(response.url)) {
      throw new Error('Theme catalog redirected to an unsupported URL scheme.');
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} while fetching GitHub Releases catalog.`);
    }
    const parsed: unknown = await response.json();
    if (!isValidCatalog(parsed)) {
      throw new Error('Remote theme catalog.json has an invalid schema.');
    }
    cachedCatalog = {
      catalog: parsed,
      source: 'remote',
      baseUrl: parsed.baseUrl || resolved.url,
      baseDir: null,
    };
    return {
      ok: true,
      source: 'remote',
      catalogUrl: resolved.url,
      themes: parsed.themes,
    };
  } catch (err) {
    return {
      ok: false,
      source: 'remote',
      catalogUrl: resolved.url,
      themes: [],
      error: err instanceof Error ? err.message : 'Failed to fetch remote theme catalog.',
    };
  }
}

function readInstalledIndexRaw(): InstalledThemeRecord[] {
  const indexPath = getInstalledIndexPath();
  if (!fs.existsSync(indexPath)) return [];
  try {
    const raw = fs.readFileSync(indexPath, 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InstalledThemeRecord[]) : [];
  } catch {
    return [];
  }
}

async function writeInstalledIndex(records: InstalledThemeRecord[]): Promise<void> {
  const indexPath = getInstalledIndexPath();
  await fs.promises.writeFile(indexPath, JSON.stringify(records, null, 2), 'utf-8');
}

export async function listInstalledThemes(): Promise<InstalledThemeRecord[]> {
  const records = readInstalledIndexRaw();
  const themesDir = getThemesDir();
  const valid: InstalledThemeRecord[] = [];
  let pruned = false;

  for (const rec of records) {
    if (!rec || typeof rec.id !== 'string' || !THEME_ID_RE.test(rec.id)) {
      pruned = true;
      continue;
    }
    const entryName = rec.entry || 'theme.mjs';
    const entryPath = path.resolve(themesDir, rec.id, entryName);
    if (fs.existsSync(entryPath)) {
      valid.push(rec);
    } else {
      pruned = true;
    }
  }

  if (pruned) {
    await writeInstalledIndex(valid).catch(() => {});
  }
  return valid;
}

async function readLocalZipWithProgress(
  zipPath: string,
  expectedTotal: number,
  onProgress: (received: number, total: number) => void
): Promise<Buffer> {
  const stat = await fs.promises.stat(zipPath);
  const totalBytes = stat.size || expectedTotal;
  if (totalBytes > MAX_DOWNLOAD_BYTES) {
    throw new Error('Theme pack exceeds maximum allowed size (100 MB).');
  }
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let received = 0;
    const stream = fs.createReadStream(zipPath, { highWaterMark: 256 * 1024 });
    stream.on('data', (chunk) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      chunks.push(buf);
      received += buf.length;
      onProgress(received, totalBytes);
    });
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

async function downloadRemoteZipWithProgress(
  url: string,
  expectedTotal: number,
  onProgress: (received: number, total: number) => void
): Promise<Buffer> {
  if (!isAllowedCatalogUrl(url)) {
    throw new Error('Theme download URL must use HTTPS (or localhost for development).');
  }

  const response = await fetch(url, {
    redirect: 'follow',
    headers: {
      'User-Agent': `CLEFLYRIC-Desktop/${app.getVersion()}`,
      Accept: 'application/octet-stream, application/zip, */*',
    },
  });

  if (response.url && !isAllowedCatalogUrl(response.url)) {
    throw new Error('Theme download redirected to an unsupported URL scheme.');
  }
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while downloading theme pack.`);
  }

  const contentLength = Number(response.headers.get('content-length') || '0');
  const totalBytes = contentLength > 0 ? contentLength : expectedTotal;
  if (contentLength > MAX_DOWNLOAD_BYTES) {
    throw new Error('Theme pack exceeds maximum allowed size (100 MB).');
  }

  if (!response.body) {
    const arr = new Uint8Array(await response.arrayBuffer());
    if (arr.byteLength > MAX_DOWNLOAD_BYTES) {
      throw new Error('Theme pack exceeds maximum allowed size (100 MB).');
    }
    onProgress(arr.byteLength, arr.byteLength);
    return Buffer.from(arr);
  }

  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    received += value.byteLength;
    if (received > MAX_DOWNLOAD_BYTES) {
      await reader.cancel();
      throw new Error('Theme pack exceeds maximum allowed size (100 MB).');
    }
    chunks.push(Buffer.from(value));
    onProgress(received, totalBytes || received);
  }

  return Buffer.concat(chunks);
}

export async function installTheme(
  themeId: string,
  sendProgress: (progress: ThemeDownloadProgress) => void
): Promise<{ ok: boolean; installed?: InstalledThemeRecord; error?: string }> {
  if (!THEME_ID_RE.test(themeId)) {
    return { ok: false, error: 'Invalid theme ID.' };
  }
  if (CORE_THEME_IDS.has(themeId)) {
    return { ok: false, error: 'Core built-in themes are already installed.' };
  }

  if (!cachedCatalog) {
    const fetched = await fetchThemeCatalog();
    if (!fetched.ok) {
      return { ok: false, error: fetched.error || 'Unable to load theme catalog.' };
    }
  }

  const catalogState = cachedCatalog;
  if (!catalogState) {
    return { ok: false, error: 'No theme catalog is currently configured.' };
  }

  const entry = catalogState.catalog.themes.find((t) => t.id === themeId);
  if (!entry) {
    return { ok: false, error: `Theme "${themeId}" was not found in the catalog.` };
  }

  const appVersion = app.getVersion();
  if (entry.minAppVersion && compareSemver(appVersion, entry.minAppVersion) < 0) {
    return {
      ok: false,
      error: `Theme "${entry.label}" requires CLEFLYRIC v${entry.minAppVersion} or newer (you have v${appVersion}).`,
    };
  }

  const themesDir = getThemesDir();
  const tempDir = path.join(themesDir, `.tmp-${themeId}-${Date.now()}`);
  const finalDir = path.join(themesDir, themeId);
  const oldDir = path.join(themesDir, `.old-${themeId}-${Date.now()}`);
  let resolvedSourceUrl = entry.downloadUrl;

  try {
    let zipBuffer: Buffer;
    const emitDownload = (received: number, total: number) => {
      const safeTotal = Math.max(total, received, 1);
      const percent = Math.min(99, Math.round((received / safeTotal) * 100));
      sendProgress({
        themeId,
        status: 'downloading',
        receivedBytes: received,
        totalBytes: safeTotal,
        percent,
      });
    };

    if (catalogState.source === 'local' && catalogState.baseDir) {
      const localBase = path.resolve(catalogState.baseDir);
      const localZipPath = path.resolve(localBase, entry.downloadUrl);
      if (!localZipPath.startsWith(localBase + path.sep)) {
        throw new Error('Local theme download path escapes the theme-packs directory.');
      }
      resolvedSourceUrl = localZipPath;
      zipBuffer = await readLocalZipWithProgress(localZipPath, entry.sizeBytes, emitDownload);
    } else if (catalogState.baseUrl) {
      resolvedSourceUrl = new URL(entry.downloadUrl, catalogState.baseUrl).toString();
      zipBuffer = await downloadRemoteZipWithProgress(resolvedSourceUrl, entry.sizeBytes, emitDownload);
    } else {
      throw new Error('Cannot resolve theme download URL without a catalog base URL.');
    }

    sendProgress({
      themeId,
      status: 'verifying',
      receivedBytes: zipBuffer.length,
      totalBytes: zipBuffer.length,
      percent: 100,
    });

    if (!entry.sha256 || !/^[a-f0-9]{64}$/i.test(entry.sha256)) {
      throw new Error('Catalog entry is missing a valid SHA-256 checksum.');
    }
    const actualHash = crypto.createHash('sha256').update(zipBuffer).digest('hex');
    if (actualHash.toLowerCase() !== entry.sha256.toLowerCase()) {
      throw new Error('SHA-256 integrity verification failed. Download aborted.');
    }

    sendProgress({
      themeId,
      status: 'extracting',
      receivedBytes: zipBuffer.length,
      totalBytes: zipBuffer.length,
      percent: 100,
    });

    const { totalBytes } = await extractZipBufferSafe(zipBuffer, tempDir);

    const manifestPath = path.join(tempDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      throw new Error('Theme archive is missing manifest.json.');
    }
    const manifest = JSON.parse(await fs.promises.readFile(manifestPath, 'utf-8')) as {
      id?: string;
      entry?: string;
    };
    if (manifest.id !== themeId) {
      throw new Error(`Theme manifest ID mismatch ("${manifest.id}" !== "${themeId}").`);
    }

    const entryFile = entry.entry || manifest.entry || 'theme.mjs';
    const entryFullPath = path.resolve(tempDir, entryFile);
    if (!entryFullPath.startsWith(tempDir + path.sep) || !fs.existsSync(entryFullPath)) {
      throw new Error(`Theme archive is missing entry bundle: ${entryFile}`);
    }

    // Atomic directory swap
    const hadOld = fs.existsSync(finalDir);
    if (hadOld) {
      await fs.promises.rename(finalDir, oldDir);
    }
    try {
      await fs.promises.rename(tempDir, finalDir);
    } catch (swapErr) {
      if (hadOld && fs.existsSync(oldDir) && !fs.existsSync(finalDir)) {
        await fs.promises.rename(oldDir, finalDir).catch(() => {});
      }
      throw swapErr;
    }
    if (fs.existsSync(oldDir)) {
      await fs.promises.rm(oldDir, { recursive: true, force: true }).catch(() => {});
    }

    const record: InstalledThemeRecord = {
      ...entry,
      entry: entryFile,
      installedAt: new Date().toISOString(),
      installedSizeBytes: totalBytes,
      sourceUrl: resolvedSourceUrl,
    };

    const existing = await listInstalledThemes();
    const updated = [...existing.filter((r) => r.id !== themeId), record];
    await writeInstalledIndex(updated);

    sendProgress({
      themeId,
      status: 'installed',
      receivedBytes: zipBuffer.length,
      totalBytes: zipBuffer.length,
      percent: 100,
    });

    return { ok: true, installed: record };
  } catch (err) {
    if (fs.existsSync(tempDir)) {
      await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
    const message = err instanceof Error ? err.message : 'Theme installation failed.';
    sendProgress({
      themeId,
      status: 'error',
      receivedBytes: 0,
      totalBytes: entry.sizeBytes || 0,
      percent: 0,
      error: message,
    });
    return { ok: false, error: message };
  }
}

export async function uninstallTheme(themeId: string): Promise<{ ok: boolean; error?: string }> {
  if (!THEME_ID_RE.test(themeId)) {
    return { ok: false, error: 'Invalid theme ID.' };
  }
  if (CORE_THEME_IDS.has(themeId)) {
    return { ok: false, error: 'Core built-in themes cannot be uninstalled.' };
  }
  try {
    const themeDir = path.resolve(getThemesDir(), themeId);
    const baseDir = path.resolve(getThemesDir());
    if (!themeDir.startsWith(baseDir + path.sep)) {
      return { ok: false, error: 'Invalid theme path.' };
    }
    if (fs.existsSync(themeDir)) {
      await fs.promises.rm(themeDir, { recursive: true, force: true });
    }
    const existing = await listInstalledThemes();
    const updated = existing.filter((r) => r.id !== themeId);
    await writeInstalledIndex(updated);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to uninstall theme.',
    };
  }
}

export async function openThemesFolder(): Promise<void> {
  const dir = getThemesDir();
  await shell.openPath(dir);
}

export function registerThemeProtocol(): void {
  protocol.handle('cleflyric-theme', async (request) => {
    try {
      const parsed = new URL(request.url);
      const themeId = parsed.hostname.toLowerCase();
      const relPath = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
      if (!THEME_ID_RE.test(themeId) || !relPath) {
        return new Response('Not found', { status: 404 });
      }
      const themeRoot = path.resolve(getThemesDir(), themeId);
      const targetPath = path.resolve(themeRoot, relPath);
      if (!targetPath.startsWith(themeRoot + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }
      const stat = await fs.promises.stat(targetPath);
      if (!stat.isFile()) {
        return new Response('Not found', { status: 404 });
      }
      const ext = path.extname(targetPath).toLowerCase();
      const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
      const data = await fs.promises.readFile(targetPath);
      return new Response(new Uint8Array(data), {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'no-store',
        },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}
