import type { ComponentType } from 'react';
import type { InstalledThemeRecord } from '@/types/cleflyric';

export interface LoadedThemeModule {
  default: ComponentType<Record<string, unknown>>;
  LyricsOverlay?: ComponentType<Record<string, unknown>>;
}

const moduleCache = new Map<string, Promise<LoadedThemeModule>>();

function getCacheKey(record: InstalledThemeRecord): string {
  return `${record.id}@${record.version}`;
}

function isValidReactExport(value: unknown): value is ComponentType<Record<string, unknown>> {
  return typeof value === 'function' || (typeof value === 'object' && value !== null);
}

function ensureThemeStylesheet(record: InstalledThemeRecord): void {
  if (!record.css || typeof document === 'undefined') return;
  const selector = `link[data-cleflyric-theme-css="${CSS.escape(record.id)}"]`;
  const href = `cleflyric-theme://${encodeURIComponent(record.id)}/${record.css.replace(/^\/+/, '')}?v=${encodeURIComponent(record.version)}`;
  const existing = document.head.querySelector(selector) as HTMLLinkElement | null;
  if (existing) {
    if (existing.getAttribute('href') !== href) {
      existing.setAttribute('href', href);
    }
    return;
  }
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.setAttribute('data-cleflyric-theme-css', record.id);
  document.head.appendChild(link);
}

export function loadInstalledThemeModule(
  record: InstalledThemeRecord
): Promise<LoadedThemeModule> {
  const key = getCacheKey(record);
  const cached = moduleCache.get(key);
  if (cached) return cached;

  const entryFile = (record.entry || 'theme.mjs').replace(/^\/+/, '');
  const moduleUrl = `cleflyric-theme://${encodeURIComponent(record.id)}/${entryFile}?v=${encodeURIComponent(record.version)}`;

  const promise = (async (): Promise<LoadedThemeModule> => {
    ensureThemeStylesheet(record);
    const mod = (await import(/* @vite-ignore */ moduleUrl)) as Partial<LoadedThemeModule>;
    if (!isValidReactExport(mod.default)) {
      throw new Error(`Theme "${record.id}" did not export a valid React component.`);
    }
    return {
      default: mod.default,
      LyricsOverlay: isValidReactExport(mod.LyricsOverlay) ? mod.LyricsOverlay : undefined,
    };
  })();

  moduleCache.set(key, promise);
  promise.catch(() => {
    moduleCache.delete(key);
  });

  return promise;
}

export function unloadThemeResources(themeId: string): void {
  const prefix = `${themeId}@`;
  for (const key of Array.from(moduleCache.keys())) {
    if (key.startsWith(prefix)) {
      moduleCache.delete(key);
    }
  }
  if (typeof document !== 'undefined') {
    const selector = `link[data-cleflyric-theme-css="${CSS.escape(themeId)}"]`;
    document.head.querySelectorAll(selector).forEach((el) => el.remove());
  }
}
