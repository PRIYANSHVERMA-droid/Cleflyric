export function resolveThemeAsset(themeId: string, relativePath: string): string {
  const cleanPath = relativePath.replace(/^\.?\//, '').replace(/^\/+/, '');
  if (typeof window !== 'undefined' && Boolean(window.cleflyric)) {
    return `cleflyric-theme://${encodeURIComponent(themeId)}/assets/${cleanPath}`;
  }
  return `./${cleanPath}`;
}
