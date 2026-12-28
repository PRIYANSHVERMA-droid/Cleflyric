"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchThemeCatalog = fetchThemeCatalog;
exports.listInstalledThemes = listInstalledThemes;
exports.installTheme = installTheme;
exports.uninstallTheme = uninstallTheme;
exports.openThemesFolder = openThemesFolder;
exports.registerThemeProtocol = registerThemeProtocol;
const electron_1 = require("electron");
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const store_1 = require("./store");
const zip_1 = require("./zip");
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
const MIME_BY_EXT = {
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
let cachedCatalog = null;
function getDataDir() {
    const dir = node_path_1.default.join(electron_1.app.getPath('userData'), 'cleflyric-data');
    if (!node_fs_1.default.existsSync(dir)) {
        node_fs_1.default.mkdirSync(dir, { recursive: true });
    }
    return dir;
}
function getThemesDir() {
    const dir = node_path_1.default.join(getDataDir(), 'themes');
    if (!node_fs_1.default.existsSync(dir)) {
        node_fs_1.default.mkdirSync(dir, { recursive: true });
    }
    return dir;
}
function getInstalledIndexPath() {
    return node_path_1.default.join(getDataDir(), 'installed-themes.json');
}
function isAllowedCatalogUrl(rawUrl) {
    try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:')
            return true;
        if (parsed.protocol === 'http:' &&
            (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
            return true;
        }
        return false;
    }
    catch {
        return false;
    }
}
function compareSemver(a, b) {
    const parse = (v) => v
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
        if (da > db)
            return 1;
        if (da < db)
            return -1;
    }
    return 0;
}
function findLocalThemePacksDir() {
    const candidates = [
        node_path_1.default.join(process.cwd(), 'theme-packs'),
        node_path_1.default.join(electron_1.app.getAppPath(), 'theme-packs'),
        node_path_1.default.join(process.resourcesPath || '', 'theme-packs'),
    ];
    for (const dir of candidates) {
        if (!dir)
            continue;
        const catalogFile = node_path_1.default.join(dir, 'catalog.json');
        if (node_fs_1.default.existsSync(catalogFile)) {
            return dir;
        }
    }
    return null;
}
function resolveCatalogSource() {
    const settingsUrl = (0, store_1.loadSettings)().themeCatalogUrl?.trim() || '';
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
function isValidCatalog(data) {
    if (!data || typeof data !== 'object')
        return false;
    const obj = data;
    return obj.schemaVersion === 1 && Array.isArray(obj.themes);
}
async function fetchThemeCatalog() {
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
            const catalogPath = node_path_1.default.join(resolved.dir, 'catalog.json');
            const raw = await node_fs_1.default.promises.readFile(catalogPath, 'utf-8');
            const parsed = JSON.parse(raw);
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
        }
        catch (err) {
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
                'User-Agent': `CLEFLYRIC-Desktop/${electron_1.app.getVersion()}`,
                Accept: 'application/json',
            },
        });
        if (response.url && !isAllowedCatalogUrl(response.url)) {
            throw new Error('Theme catalog redirected to an unsupported URL scheme.');
        }
        if (!response.ok) {
            throw new Error(`HTTP ${response.status} while fetching GitHub Releases catalog.`);
        }
        const parsed = await response.json();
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
    }
    catch (err) {
        return {
            ok: false,
            source: 'remote',
            catalogUrl: resolved.url,
            themes: [],
            error: err instanceof Error ? err.message : 'Failed to fetch remote theme catalog.',
        };
    }
}
function readInstalledIndexRaw() {
    const indexPath = getInstalledIndexPath();
    if (!node_fs_1.default.existsSync(indexPath))
        return [];
    try {
        const raw = node_fs_1.default.readFileSync(indexPath, 'utf-8');
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    }
    catch {
        return [];
    }
}
async function writeInstalledIndex(records) {
    const indexPath = getInstalledIndexPath();
    await node_fs_1.default.promises.writeFile(indexPath, JSON.stringify(records, null, 2), 'utf-8');
}
async function listInstalledThemes() {
    const records = readInstalledIndexRaw();
    const themesDir = getThemesDir();
    const valid = [];
    let pruned = false;
    for (const rec of records) {
        if (!rec || typeof rec.id !== 'string' || !THEME_ID_RE.test(rec.id)) {
            pruned = true;
            continue;
        }
        const entryName = rec.entry || 'theme.mjs';
        const entryPath = node_path_1.default.resolve(themesDir, rec.id, entryName);
        if (node_fs_1.default.existsSync(entryPath)) {
            valid.push(rec);
        }
        else {
            pruned = true;
        }
    }
    if (pruned) {
        await writeInstalledIndex(valid).catch(() => { });
    }
    return valid;
}
async function readLocalZipWithProgress(zipPath, expectedTotal, onProgress) {
    const stat = await node_fs_1.default.promises.stat(zipPath);
    const totalBytes = stat.size || expectedTotal;
    if (totalBytes > MAX_DOWNLOAD_BYTES) {
        throw new Error('Theme pack exceeds maximum allowed size (100 MB).');
    }
    return new Promise((resolve, reject) => {
        const chunks = [];
        let received = 0;
        const stream = node_fs_1.default.createReadStream(zipPath, { highWaterMark: 256 * 1024 });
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
async function downloadRemoteZipWithProgress(url, expectedTotal, onProgress) {
    if (!isAllowedCatalogUrl(url)) {
        throw new Error('Theme download URL must use HTTPS (or localhost for development).');
    }
    const response = await fetch(url, {
        redirect: 'follow',
        headers: {
            'User-Agent': `CLEFLYRIC-Desktop/${electron_1.app.getVersion()}`,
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
    const chunks = [];
    let received = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done)
            break;
        if (!value)
            continue;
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
async function installTheme(themeId, sendProgress) {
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
    const appVersion = electron_1.app.getVersion();
    if (entry.minAppVersion && compareSemver(appVersion, entry.minAppVersion) < 0) {
        return {
            ok: false,
            error: `Theme "${entry.label}" requires CLEFLYRIC v${entry.minAppVersion} or newer (you have v${appVersion}).`,
        };
    }
    const themesDir = getThemesDir();
    const tempDir = node_path_1.default.join(themesDir, `.tmp-${themeId}-${Date.now()}`);
    const finalDir = node_path_1.default.join(themesDir, themeId);
    const oldDir = node_path_1.default.join(themesDir, `.old-${themeId}-${Date.now()}`);
    let resolvedSourceUrl = entry.downloadUrl;
    try {
        let zipBuffer;
        const emitDownload = (received, total) => {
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
            const localBase = node_path_1.default.resolve(catalogState.baseDir);
            const localZipPath = node_path_1.default.resolve(localBase, entry.downloadUrl);
            if (!localZipPath.startsWith(localBase + node_path_1.default.sep)) {
                throw new Error('Local theme download path escapes the theme-packs directory.');
            }
            resolvedSourceUrl = localZipPath;
            zipBuffer = await readLocalZipWithProgress(localZipPath, entry.sizeBytes, emitDownload);
        }
        else if (catalogState.baseUrl) {
            resolvedSourceUrl = new URL(entry.downloadUrl, catalogState.baseUrl).toString();
            zipBuffer = await downloadRemoteZipWithProgress(resolvedSourceUrl, entry.sizeBytes, emitDownload);
        }
        else {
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
        const actualHash = node_crypto_1.default.createHash('sha256').update(zipBuffer).digest('hex');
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
        const { totalBytes } = await (0, zip_1.extractZipBufferSafe)(zipBuffer, tempDir);
        const manifestPath = node_path_1.default.join(tempDir, 'manifest.json');
        if (!node_fs_1.default.existsSync(manifestPath)) {
            throw new Error('Theme archive is missing manifest.json.');
        }
        const manifest = JSON.parse(await node_fs_1.default.promises.readFile(manifestPath, 'utf-8'));
        if (manifest.id !== themeId) {
            throw new Error(`Theme manifest ID mismatch ("${manifest.id}" !== "${themeId}").`);
        }
        const entryFile = entry.entry || manifest.entry || 'theme.mjs';
        const entryFullPath = node_path_1.default.resolve(tempDir, entryFile);
        if (!entryFullPath.startsWith(tempDir + node_path_1.default.sep) || !node_fs_1.default.existsSync(entryFullPath)) {
            throw new Error(`Theme archive is missing entry bundle: ${entryFile}`);
        }
        // Atomic directory swap
        const hadOld = node_fs_1.default.existsSync(finalDir);
        if (hadOld) {
            await node_fs_1.default.promises.rename(finalDir, oldDir);
        }
        try {
            await node_fs_1.default.promises.rename(tempDir, finalDir);
        }
        catch (swapErr) {
            if (hadOld && node_fs_1.default.existsSync(oldDir) && !node_fs_1.default.existsSync(finalDir)) {
                await node_fs_1.default.promises.rename(oldDir, finalDir).catch(() => { });
            }
            throw swapErr;
        }
        if (node_fs_1.default.existsSync(oldDir)) {
            await node_fs_1.default.promises.rm(oldDir, { recursive: true, force: true }).catch(() => { });
        }
        const record = {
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
    }
    catch (err) {
        if (node_fs_1.default.existsSync(tempDir)) {
            await node_fs_1.default.promises.rm(tempDir, { recursive: true, force: true }).catch(() => { });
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
async function uninstallTheme(themeId) {
    if (!THEME_ID_RE.test(themeId)) {
        return { ok: false, error: 'Invalid theme ID.' };
    }
    if (CORE_THEME_IDS.has(themeId)) {
        return { ok: false, error: 'Core built-in themes cannot be uninstalled.' };
    }
    try {
        const themeDir = node_path_1.default.resolve(getThemesDir(), themeId);
        const baseDir = node_path_1.default.resolve(getThemesDir());
        if (!themeDir.startsWith(baseDir + node_path_1.default.sep)) {
            return { ok: false, error: 'Invalid theme path.' };
        }
        if (node_fs_1.default.existsSync(themeDir)) {
            await node_fs_1.default.promises.rm(themeDir, { recursive: true, force: true });
        }
        const existing = await listInstalledThemes();
        const updated = existing.filter((r) => r.id !== themeId);
        await writeInstalledIndex(updated);
        return { ok: true };
    }
    catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? err.message : 'Failed to uninstall theme.',
        };
    }
}
async function openThemesFolder() {
    const dir = getThemesDir();
    await electron_1.shell.openPath(dir);
}
function registerThemeProtocol() {
    electron_1.protocol.handle('cleflyric-theme', async (request) => {
        try {
            const parsed = new URL(request.url);
            const themeId = parsed.hostname.toLowerCase();
            const relPath = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
            if (!THEME_ID_RE.test(themeId) || !relPath) {
                return new Response('Not found', { status: 404 });
            }
            const themeRoot = node_path_1.default.resolve(getThemesDir(), themeId);
            const targetPath = node_path_1.default.resolve(themeRoot, relPath);
            if (!targetPath.startsWith(themeRoot + node_path_1.default.sep)) {
                return new Response('Forbidden', { status: 403 });
            }
            const stat = await node_fs_1.default.promises.stat(targetPath);
            if (!stat.isFile()) {
                return new Response('Not found', { status: 404 });
            }
            const ext = node_path_1.default.extname(targetPath).toLowerCase();
            const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
            const data = await node_fs_1.default.promises.readFile(targetPath);
            return new Response(new Uint8Array(data), {
                status: 200,
                headers: {
                    'Content-Type': contentType,
                    'Cache-Control': 'no-store',
                },
            });
        }
        catch {
            return new Response('Not found', { status: 404 });
        }
    });
}
