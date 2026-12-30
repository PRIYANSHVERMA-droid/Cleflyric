import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Check,
  Download,
  FolderOpen,
  Lock,
  Mic,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Store,
  Trash2,
  Unlock,
} from 'lucide-react';
import { GlassBadge } from '@/components/liquid-glass/glass-badge';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { toast } from '@/components/liquid-glass/glass-toast';
import { getElectronAPI } from '@/services/electronBridge';
import { MAX_TOP_BAR_THEMES, useCleflyricStore } from '@/store/useCleflyricStore';
import { HogwartsHouseOverride, SakuraTimeOverride, StarFormationOverride } from '@/types/cleflyric';
import { audioEngine, type AudioSourceMode } from '@/utils/audioAnalyser';
import { HOGWARTS_HOUSE_LIST } from '@/utils/hogwartsHouses';
import { pageTransition } from '@/utils/motion';
import { resolveThemeAsset } from '@/utils/themeAssets';
import {
  compareSemver,
  formatThemeBytes,
  getBundledCoreThemeVersion,
  getEffectiveCoreThemeOverride,
  getInstalledThemeDefinitions,
  isCoreTheme,
  resolveThemeIcon,
} from '@/utils/themeRegistry';

type PageTab = 'installed' | 'store';
type StoreFilter = 'all' | 'available' | 'installed' | 'preview' | 'audio' | 'low-gpu';

export function VisualizersPage() {
  const api = getElectronAPI();
  const visualizer = useCleflyricStore((s) => s.visualizer);
  const setVisualizer = useCleflyricStore((s) => s.setVisualizer);
  const setRoute = useCleflyricStore((s) => s.setRoute);
  const installedThemes = useCleflyricStore((s) => s.installedThemes);
  const themeCatalog = useCleflyricStore((s) => s.themeCatalog);
  const themeCatalogStatus = useCleflyricStore((s) => s.themeCatalogStatus);
  const themeCatalogSource = useCleflyricStore((s) => s.themeCatalogSource);
  const themeCatalogError = useCleflyricStore((s) => s.themeCatalogError);
  const themeDownloads = useCleflyricStore((s) => s.themeDownloads);
  const refreshThemeCatalog = useCleflyricStore((s) => s.refreshThemeCatalog);
  const installTheme = useCleflyricStore((s) => s.installTheme);
  const uninstallTheme = useCleflyricStore((s) => s.uninstallTheme);
  const starFormationOverride = useCleflyricStore((s) => s.starFormationOverride);
  const setStarFormationOverride = useCleflyricStore((s) => s.setStarFormationOverride);
  const hogwartsHouseOverride = useCleflyricStore((s) => s.hogwartsHouseOverride);
  const setHogwartsHouseOverride = useCleflyricStore((s) => s.setHogwartsHouseOverride);
  const sakuraTimeOverride = useCleflyricStore((s) => s.sakuraTimeOverride);
  const setSakuraTimeOverride = useCleflyricStore((s) => s.setSakuraTimeOverride);
  const particleDensity = useCleflyricStore((s) => s.particleDensity);
  const setParticleDensity = useCleflyricStore((s) => s.setParticleDensity);
  const colorLock = useCleflyricStore((s) => s.colorLock);
  const setColorLock = useCleflyricStore((s) => s.setColorLock);
  const beatSync = useCleflyricStore((s) => s.beatSync);
  const setBeatSync = useCleflyricStore((s) => s.setBeatSync);
  const topBarThemes = useCleflyricStore((s) => s.topBarThemes);
  const atTopBarLimit = topBarThemes.length >= MAX_TOP_BAR_THEMES;
  const toggleTopBarTheme = useCleflyricStore((s) => s.toggleTopBarTheme);
  const moveTopBarTheme = useCleflyricStore((s) => s.moveTopBarTheme);
  const resetTopBarThemes = useCleflyricStore((s) => s.resetTopBarThemes);
  const visualizerPresets = useCleflyricStore((s) => s.visualizerPresets);
  const saveVisualizerPreset = useCleflyricStore((s) => s.saveVisualizerPreset);
  const applyVisualizerPreset = useCleflyricStore((s) => s.applyVisualizerPreset);
  const deleteVisualizerPreset = useCleflyricStore((s) => s.deleteVisualizerPreset);

  const [activeTab, setActiveTab] = useState<PageTab>('installed');
  const [searchQuery, setSearchQuery] = useState('');
  const [storeFilter, setStoreFilter] = useState<StoreFilter>('all');
  const [presetName, setPresetName] = useState('');
  const [audioMode, setAudioMode] = useState<AudioSourceMode>(() => audioEngine.getMode());

  useEffect(() => {
    return audioEngine.subscribe(() => setAudioMode(audioEngine.getMode()));
  }, []);

  useEffect(() => {
    if (themeCatalogStatus === 'idle') {
      void refreshThemeCatalog();
    }
  }, [themeCatalogStatus, refreshThemeCatalog]);

  const installedDefs = useMemo(
    () => getInstalledThemeDefinitions(installedThemes),
    [installedThemes]
  );

  const installedById = useMemo(
    () => new Map(installedThemes.map((t) => [t.id, t])),
    [installedThemes]
  );

  const catalogById = useMemo(
    () => new Map(themeCatalog.map((t) => [t.id, t])),
    [themeCatalog]
  );

  const hogwartsInstalled = installedById.has('hogwarts');
  const sakuraInstalled = installedById.has('sakura');

  const downloadableCatalog = useMemo(
    () => themeCatalog.filter((entry) => !isCoreTheme(entry.id)),
    [themeCatalog]
  );

  const availableCount = useMemo(
    () => downloadableCatalog.filter((entry) => !installedById.has(entry.id)).length,
    [downloadableCatalog, installedById]
  );

  const previewCount = useMemo(
    () => downloadableCatalog.filter((entry) => Boolean(entry.inDevelopment)).length,
    [downloadableCatalog]
  );

  const updatableThemes = useMemo(() => {
    const list: Array<{ id: string; label: string; targetVersion: string }> = [];
    for (const exp of installedDefs) {
      const effectiveVersion = exp.version ?? installedById.get(exp.id)?.version ?? '1.0.0';
      const catalogRec = catalogById.get(exp.id);
      if (catalogRec && compareSemver(catalogRec.version, effectiveVersion) > 0) {
        list.push({ id: exp.id, label: exp.label, targetVersion: catalogRec.version });
      }
    }
    return list;
  }, [installedDefs, installedById, catalogById]);
  const updatesCount = updatableThemes.length;
  const [updatingAll, setUpdatingAll] = useState(false);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return downloadableCatalog.filter((entry) => {
      const isInstalled = installedById.has(entry.id);
      if (storeFilter === 'available' && isInstalled) return false;
      if (storeFilter === 'installed' && !isInstalled) return false;
      if (storeFilter === 'preview' && !entry.inDevelopment) return false;
      if (storeFilter === 'audio' && !entry.supportsAudioReactivity) return false;
      if (storeFilter === 'low-gpu' && entry.performanceCost !== 'low') return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.label.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        entry.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [downloadableCatalog, installedById, searchQuery, storeFilter]);

  const handleAudioSource = async (mode: AudioSourceMode) => {
    if (mode === 'reactive-synth') {
      audioEngine.disableLive();
      toast.info('Switched to Reactive Beat Synth');
      return;
    }
    const ok =
      mode === 'microphone'
        ? await audioEngine.enableMicrophone()
        : await audioEngine.enableSystemAudio();
    if (ok) {
      toast.success(
        mode === 'microphone'
          ? 'Live microphone spectrum active'
          : 'Live system audio spectrum active'
      );
    } else {
      toast.error('Audio permission declined or unavailable');
    }
  };

  const handleInstallTheme = async (themeId: string, label: string, isUpdate = false) => {
    const res = await installTheme(themeId);
    if (res.ok) {
      toast.success(isUpdate ? `Updated ${label}` : `Installed ${label}`, {
        description: 'Ready to launch right now — no restart needed.',
      });
    } else {
      toast.error(`Failed to ${isUpdate ? 'update' : 'download'} ${label}`, {
        description: res.error,
      });
    }
  };

  const handleUninstallTheme = async (themeId: string, label: string) => {
    const res = await uninstallTheme(themeId);
    if (res.ok) {
      toast.info(`Removed ${label}`);
    } else {
      toast.error(`Could not remove ${label}`, { description: res.error });
    }
  };

  const handleRevertCoreTheme = async (themeId: string, label: string) => {
    const res = await uninstallTheme(themeId);
    if (res.ok) {
      const bundledVersion = getBundledCoreThemeVersion(themeId) ?? '1.0.0';
      toast.info(`Reverted ${label} to built-in v${bundledVersion}`, {
        description: 'Theme switched back to the bundled version immediately.',
      });
    } else {
      toast.error(`Could not revert ${label}`, { description: res.error });
    }
  };

  const handleUpdateAllThemes = async () => {
    if (updatingAll || updatableThemes.length === 0) return;
    setUpdatingAll(true);
    let updated = 0;
    try {
      for (const item of updatableThemes) {
        const res = await installTheme(item.id);
        if (res.ok) {
          updated++;
        } else {
          toast.error(`Failed to update ${item.label}`, { description: res.error });
        }
      }
      if (updated > 0) {
        toast.success(`Updated ${updated} theme${updated === 1 ? '' : 's'}`, {
          description: 'All updates are live immediately — no app update needed.',
        });
      }
    } finally {
      setUpdatingAll(false);
    }
  };

  const sourceLabel =
    themeCatalogSource === 'remote'
      ? 'GitHub Releases'
      : themeCatalogSource === 'local'
        ? 'Local Packs'
        : 'Not Configured';

  return (
    <section className="relative z-10 h-full w-full overflow-x-hidden overflow-y-auto px-4 sm:px-6 lg:px-10 xl:px-16 pt-5 pb-48">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.3em] text-violet-glow mb-2">
              Visual Engine
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
              Visual Experiences &amp; Themes
            </h1>
            <p className="mt-2 text-sm text-white/65 max-w-xl">
              Core themes ship built-in. Download extra shader and kinetic packs anytime from
              GitHub Releases with SHA-256 verification and instant live loading.
            </p>
          </div>

          <GlassTabs
            aria-label="Theme library view"
            size="md"
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as PageTab)}
            highlightClassName="bg-violet-600"
            options={[
              {
                value: 'installed',
                label:
                  updatesCount > 0
                    ? `Installed (${installedDefs.length}) • ${updatesCount} update${updatesCount === 1 ? '' : 's'}`
                    : `Installed (${installedDefs.length})`,
                icon: <Sparkles />,
              },
              {
                value: 'store',
                label: availableCount > 0 ? `Theme Store (${availableCount})` : 'Theme Store',
                icon: <Store />,
              },
            ]}
          />
        </div>

        {activeTab === 'installed' ? (
          <div className="space-y-5">
            <div className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-white/90">
                  {updatesCount > 0
                    ? `${updatesCount} theme update${updatesCount === 1 ? '' : 's'} ready`
                    : 'All installed themes are up to date'}
                </p>
                <p className="text-[11px] text-white/55">
                  {updatesCount > 0
                    ? 'Update themes individually without updating the whole app.'
                    : 'Built-in and downloaded themes check for theme-only updates here.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {updatesCount > 0 && (
                  <GlassButton
                    size="sm"
                    material="tinted"
                    disabled={updatingAll}
                    className="bg-violet-600 text-white"
                    icon={<Download />}
                    iconPosition="start"
                    onClick={() => void handleUpdateAllThemes()}
                  >
                    {updatingAll ? 'Updating…' : `Update All (${updatesCount})`}
                  </GlassButton>
                )}
                <GlassButton
                  size="sm"
                  material="clear"
                  icon={
                    <RefreshCw
                      className={themeCatalogStatus === 'loading' ? 'animate-spin' : ''}
                    />
                  }
                  iconPosition="start"
                  disabled={themeCatalogStatus === 'loading' || updatingAll}
                  onClick={() => void refreshThemeCatalog()}
                >
                  Check for Updates
                </GlassButton>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {installedDefs.map((exp, idx) => {
              const Icon = exp.icon;
              const active = visualizer === exp.id;
              const installedRec = installedById.get(exp.id);
              const coreOverride = exp.isBuiltIn
                ? getEffectiveCoreThemeOverride(exp.id, installedThemes)
                : undefined;
              const effectiveVersion = exp.version ?? installedRec?.version ?? '1.0.0';
              const catalogRec = catalogById.get(exp.id);
              const hasUpdate = Boolean(
                catalogRec && compareSemver(catalogRec.version, effectiveVersion) > 0
              );
              const download = themeDownloads[exp.id];
              const isBusy =
                download &&
                (download.status === 'downloading' ||
                  download.status === 'verifying' ||
                  download.status === 'extracting');
              const statusText =
                download?.status === 'downloading'
                  ? `Downloading ${download.percent}%`
                  : download?.status === 'verifying'
                    ? 'Verifying SHA-256…'
                    : download?.status === 'extracting'
                      ? 'Extracting…'
                      : download?.status === 'error'
                        ? download.error || 'Update failed'
                        : null;
              const showFooter =
                !exp.isBuiltIn ||
                hasUpdate ||
                Boolean(coreOverride) ||
                Boolean(isBusy) ||
                download?.status === 'error';

              return (
                <motion.div
                  key={exp.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...pageTransition, delay: Math.min(idx * 0.02, 0.2) }}
                  className={`group relative overflow-hidden rounded-3xl p-7 text-left glass-surface transition-[border-color] duration-200 ${
                    active
                      ? 'border-violet-400/60 ring-1 ring-violet-400/40'
                      : 'hover:border-white/22'
                  }`}
                >
                  <div
                    className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${exp.tintClass} opacity-75 group-hover:opacity-100 transition-opacity duration-200`}
                  />

                  <div className="relative z-10 flex h-full flex-col">
                    <button
                      type="button"
                      onClick={() => {
                        setVisualizer(exp.id);
                        setRoute(exp.id === 'lyrics' ? 'lyrics' : 'now-playing');
                      }}
                      className="flex-1 text-left focus-visible:outline-none"
                    >
                      <div className="flex items-center justify-between gap-2 mb-5">
                        {exp.id === 'hogwarts' ? (
                          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-black/35 border border-amber-400/25 p-1.5">
                            <img
                              src={resolveThemeAsset('hogwarts', 'hogwarts/hogwarts-crest.png')}
                              alt="Hogwarts Crest"
                              className="h-full w-full object-contain drop-shadow-[0_2px_10px_rgba(252,211,77,0.4)]"
                            />
                          </div>
                        ) : (
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.07] border border-white/12">
                            <Icon className="h-5 w-5 text-white" />
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {active && <GlassBadge>Live</GlassBadge>}
                          {exp.inDevelopment && (
                            <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-medium text-amber-200">
                              In Development &bull; Preview
                            </span>
                          )}
                          <span className="rounded-full border border-white/12 bg-black/30 px-2.5 py-0.5 text-[10px] font-medium text-white/75">
                            {exp.isBuiltIn
                              ? coreOverride
                                ? 'Built-in · Updated'
                                : 'Built-in'
                              : 'Downloaded'}
                          </span>
                        </div>
                      </div>

                      <h2 className="font-display text-2xl font-bold tracking-wide text-white mb-1">
                        {exp.title}
                      </h2>
                      <p className="text-xs font-medium text-violet-glow mb-3">{exp.subtitle}</p>
                      <p className="text-sm text-white/70 leading-relaxed mb-5">
                        {exp.description}
                      </p>

                      <div className="flex flex-wrap gap-2">
                        {exp.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-white/[0.06] border border-white/10 px-2.5 py-0.5 text-[11px] text-white/75"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <div className="mt-4 flex flex-wrap gap-1.5 text-[10px] font-medium text-white/65">
                        {exp.supportsLyricsOverlay && (
                          <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5">
                            Lyrics
                          </span>
                        )}
                        {exp.supportsAudioReactivity && (
                          <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5">
                            Audio reactive
                          </span>
                        )}
                        <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5">
                          {exp.performanceCost} GPU
                        </span>
                        <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5 font-mono">
                          v{effectiveVersion}
                          {installedRec && (!exp.isBuiltIn || coreOverride)
                            ? ` • ${formatThemeBytes(installedRec.installedSizeBytes)}`
                            : ''}
                        </span>
                      </div>
                    </button>

                    {showFooter && (
                      <div className="mt-5 space-y-2.5 border-t border-white/[0.08] pt-4">
                        {isBusy && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-white/75">
                              <span>{statusText}</span>
                              <span className="font-mono">{download.percent}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-[width] duration-200"
                                style={{ width: `${Math.max(5, download.percent)}%` }}
                              />
                            </div>
                          </div>
                        )}
                        {download?.status === 'error' && statusText && (
                          <p className="text-[11px] text-rose-300">{statusText}</p>
                        )}
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {hasUpdate && (
                            <GlassButton
                              size="sm"
                              material="tinted"
                              disabled={Boolean(isBusy) || updatingAll}
                              className="bg-violet-600 text-white"
                              icon={<Download />}
                              iconPosition="start"
                              onClick={() => void handleInstallTheme(exp.id, exp.label, true)}
                            >
                              {isBusy ? 'Updating…' : `Update v${catalogRec?.version}`}
                            </GlassButton>
                          )}
                          {exp.isBuiltIn && coreOverride && (
                            <GlassButton
                              size="sm"
                              material="clear"
                              disabled={Boolean(isBusy) || updatingAll}
                              icon={<RotateCcw />}
                              iconPosition="start"
                              onClick={() => void handleRevertCoreTheme(exp.id, exp.label)}
                            >
                              Revert to Built-in
                            </GlassButton>
                          )}
                          {!exp.isBuiltIn && (
                            <GlassButton
                              size="sm"
                              material="clear"
                              disabled={Boolean(isBusy) || updatingAll}
                              icon={<Trash2 />}
                              iconPosition="start"
                              onClick={() => void handleUninstallTheme(exp.id, exp.label)}
                            >
                              Uninstall
                            </GlassButton>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}

            {/* Prompt card to jump to Theme Store */}
            <button
              type="button"
              onClick={() => setActiveTab('store')}
              className="group flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-white/18 bg-white/[0.025] p-7 text-center transition-colors hover:border-violet-400/55 hover:bg-violet-600/[0.08]"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-400/35 bg-violet-600/18 text-violet-glow group-hover:scale-105 transition-transform">
                <Store className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Explore Theme Store
                </h3>
                <p className="mt-1 text-xs text-white/60 max-w-xs">
                  {availableCount > 0
                    ? `${availableCount} more theme pack${availableCount === 1 ? '' : 's'} ready to download.`
                    : 'Browse downloadable shader and kinetic lyric themes.'}
                </p>
              </div>
            </button>
          </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Store Toolbar */}
            <div className="glass-surface rounded-3xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search themes, shaders, or tags..."
                    aria-label="Search theme store"
                    className="w-full rounded-xl border border-white/12 bg-black/35 py-2 pl-10 pr-3 text-sm text-white placeholder:text-white/40 focus:border-violet-400/60 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-white/75">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        themeCatalogSource === 'remote'
                          ? 'bg-emerald-400'
                          : themeCatalogSource === 'local'
                            ? 'bg-sky-400'
                            : 'bg-amber-400'
                      }`}
                    />
                    {sourceLabel}
                  </span>
                  <GlassButton
                    size="sm"
                    material="clear"
                    icon={<RefreshCw className={themeCatalogStatus === 'loading' ? 'animate-spin' : ''} />}
                    iconPosition="start"
                    disabled={themeCatalogStatus === 'loading'}
                    onClick={() => void refreshThemeCatalog()}
                  >
                    Refresh
                  </GlassButton>
                  {api && (
                    <GlassButton
                      size="sm"
                      material="clear"
                      icon={<FolderOpen />}
                      iconPosition="start"
                      onClick={() => void api.themes.openThemesFolder()}
                    >
                      Open Folder
                    </GlassButton>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'all', label: `All (${downloadableCatalog.length})` },
                    { id: 'available', label: `Available (${availableCount})` },
                    {
                      id: 'installed',
                      label: `Installed (${downloadableCatalog.length - availableCount})`,
                    },
                    ...(previewCount > 0
                      ? [{ id: 'preview' as const, label: `Preview (${previewCount})` }]
                      : []),
                    { id: 'audio', label: 'Audio Reactive' },
                    { id: 'low-gpu', label: 'Low GPU' },
                  ] as const
                ).map((chip) => {
                  const active = storeFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setStoreFilter(chip.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-violet-400/60 bg-violet-600/30 text-white'
                          : 'border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Catalog State / Empty / Error */}
            {themeCatalogStatus === 'error' && (
              <div className="rounded-3xl border border-rose-400/30 bg-rose-500/10 p-6 text-center">
                <p className="text-sm font-semibold text-rose-200">
                  Could not load theme catalog
                </p>
                <p className="mt-1 text-xs text-rose-100/75">{themeCatalogError}</p>
              </div>
            )}

            {themeCatalogStatus === 'loading' && downloadableCatalog.length === 0 ? (
              <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-12 text-center text-sm text-white/60">
                Loading theme catalog…
              </div>
            ) : filteredCatalog.length === 0 ? (
              <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-10 text-center">
                <p className="font-display text-lg font-semibold text-white">
                  {downloadableCatalog.length === 0
                    ? 'No theme catalog loaded'
                    : 'No themes match your filter'}
                </p>
                <p className="mt-2 text-xs text-white/60 max-w-md mx-auto leading-relaxed">
                  {downloadableCatalog.length === 0
                    ? 'Check your internet connection and click Refresh, or verify your Theme Catalog URL in Settings.'
                    : 'Try clearing your search query or switching to the All filter.'}
                </p>
                {downloadableCatalog.length === 0 && (
                  <div className="mt-4">
                    <GlassButton
                      size="sm"
                      material="tinted"
                      className="bg-violet-600 text-white"
                      onClick={() => setRoute('settings')}
                    >
                      Configure in Settings
                    </GlassButton>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredCatalog.map((entry, idx) => {
                  const Icon = resolveThemeIcon(entry.iconName);
                  const installedRec = installedById.get(entry.id);
                  const isInstalled = Boolean(installedRec);
                  const hasUpdate = Boolean(
                    installedRec && compareSemver(entry.version, installedRec.version) > 0
                  );
                  const download = themeDownloads[entry.id];
                  const isBusy =
                    download &&
                    (download.status === 'downloading' ||
                      download.status === 'verifying' ||
                      download.status === 'extracting');
                  const statusText =
                    download?.status === 'downloading'
                      ? `Downloading ${download.percent}%`
                      : download?.status === 'verifying'
                        ? 'Verifying SHA-256…'
                        : download?.status === 'extracting'
                          ? 'Extracting…'
                          : download?.status === 'error'
                            ? download.error || 'Download failed'
                            : null;

                  return (
                    <motion.div
                      key={entry.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...pageTransition, delay: Math.min(idx * 0.02, 0.2) }}
                      className="group relative overflow-hidden rounded-3xl p-6 glass-surface flex flex-col justify-between"
                    >
                      <div
                        className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${entry.tintClass} opacity-65 group-hover:opacity-95 transition-opacity duration-200`}
                      />

                      <div className="relative z-10">
                        <div className="flex items-start justify-between gap-3 mb-4">
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.07] border border-white/12 shrink-0">
                            <Icon className="h-5 w-5 text-white" />
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {entry.inDevelopment && (
                              <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-medium text-amber-200">
                                In Development &bull; Preview
                              </span>
                            )}
                            <span className="rounded-full border border-white/12 bg-black/30 px-2.5 py-0.5 font-mono text-[10px] text-white/75">
                              {formatThemeBytes(entry.sizeBytes)}
                            </span>
                            {isInstalled && <GlassBadge>{hasUpdate ? 'Update' : 'Installed'}</GlassBadge>}
                          </div>
                        </div>

                        <h2 className="font-display text-xl font-bold tracking-wide text-white">
                          {entry.title}
                        </h2>
                        <p className="mt-0.5 text-xs font-medium text-violet-glow">
                          {entry.subtitle}
                        </p>
                        <p className="mt-2.5 text-sm text-white/70 leading-relaxed">
                          {entry.description}
                        </p>

                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {entry.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-white/[0.06] border border-white/10 px-2.5 py-0.5 text-[11px] text-white/75"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-medium text-white/65">
                          {entry.supportsLyricsOverlay && (
                            <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5">
                              Lyrics
                            </span>
                          )}
                          {entry.supportsAudioReactivity && (
                            <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5">
                              Audio reactive
                            </span>
                          )}
                          <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5">
                            {entry.performanceCost} GPU
                          </span>
                          <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5 font-mono">
                            v{entry.version}
                          </span>
                        </div>

                        {entry.inDevelopment && (
                          <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-500/[0.08] px-3 py-2 text-[11px] leading-relaxed text-amber-100/85">
                            Early preview &mdash; this theme is still in development, but you can download and try it now.
                          </p>
                        )}
                      </div>

                      <div className="relative z-10 mt-5 border-t border-white/[0.08] pt-4 space-y-2.5">
                        {isBusy && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-white/75">
                              <span>{statusText}</span>
                              <span className="font-mono">{download.percent}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-[width] duration-200"
                                style={{ width: `${Math.max(5, download.percent)}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {download?.status === 'error' && statusText && (
                          <p className="text-[11px] text-rose-300">{statusText}</p>
                        )}

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {isInstalled ? (
                            <>
                              {hasUpdate && (
                                <GlassButton
                                  size="sm"
                                  material="tinted"
                                  disabled={Boolean(isBusy)}
                                  className="bg-violet-600 text-white"
                                  icon={<Download />}
                                  iconPosition="start"
                                  onClick={() =>
                                    void handleInstallTheme(entry.id, entry.label, true)
                                  }
                                >
                                  Update
                                </GlassButton>
                              )}
                              <GlassButton
                                size="sm"
                                material="clear"
                                disabled={Boolean(isBusy)}
                                icon={<Trash2 />}
                                iconPosition="start"
                                onClick={() => void handleUninstallTheme(entry.id, entry.label)}
                              >
                                Uninstall
                              </GlassButton>
                              <GlassButton
                                size="sm"
                                material="tinted"
                                className="bg-violet-600 text-white"
                                onClick={() => {
                                  setVisualizer(entry.id);
                                  setRoute('now-playing');
                                }}
                              >
                                Use Theme
                              </GlassButton>
                            </>
                          ) : (
                            <GlassButton
                              size="sm"
                              material="tinted"
                              disabled={Boolean(isBusy)}
                              className="bg-violet-600 text-white"
                              icon={<Download />}
                              iconPosition="start"
                              onClick={() => void handleInstallTheme(entry.id, entry.label, false)}
                            >
                              {isBusy ? 'Installing…' : `Download (${formatThemeBytes(entry.sizeBytes)})`}
                            </GlassButton>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Scene Customization & Presets */}
        <div className="mt-8 glass-surface rounded-3xl p-6 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Scene Customization &amp; Audio Engine
              </h2>
              <p className="text-xs text-white/60">
                Tune star formation, particle density, live audio spectrum input, and saved presets.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBeatSync(!beatSync)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  beatSync
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/12 bg-white/[0.04] text-white/70 hover:text-white'
                }`}
              >
                <Radio className="h-3.5 w-3.5" />
                {beatSync ? 'Beat Sync: On' : 'Beat Sync: Off'}
              </button>
              <button
                type="button"
                onClick={() => setColorLock(!colorLock)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  colorLock
                    ? 'border-violet-400/50 bg-violet-600/25 text-white'
                    : 'border-white/12 bg-white/[0.04] text-white/70 hover:text-white'
                }`}
              >
                {colorLock ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {colorLock ? 'Palette Locked' : 'Dynamic Album Palette'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/50">
                Audio Reactivity Source
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'reactive-synth', label: 'Beat Synth', icon: Radio },
                    { id: 'microphone', label: 'Microphone', icon: Mic },
                    { id: 'system-audio', label: 'Tab / System Audio', icon: Sparkles },
                  ] as const
                ).map((item) => {
                  const SrcIcon = item.icon;
                  const active = audioMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleAudioSource(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-violet-400/60 bg-violet-600/30 text-white'
                          : 'border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
                      }`}
                    >
                      <SrcIcon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-[0.18em] text-white/50">
                  Particle Density
                </span>
                <span className="font-mono text-white/80">{Math.round(particleDensity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.5}
                step={0.1}
                value={particleDensity}
                onChange={(e) => setParticleDensity(Number(e.target.value))}
                aria-label="Particle density"
                className="w-full accent-violet-500"
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/50">
              Star Constellation Formation
            </p>
            <div className="flex flex-wrap gap-2">
              {(['auto', 'cascade', 'orbit', 'ascent', 'spiral'] as StarFormationOverride[]).map(
                (fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setStarFormationOverride(fmt)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors ${
                      starFormationOverride === fmt
                        ? 'border-violet-400/60 bg-violet-600/30 text-white'
                        : 'border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
                    }`}
                  >
                    {fmt === 'auto' ? 'Auto by Song' : fmt}
                  </button>
                )
              )}
            </div>
          </div>

          {hogwartsInstalled && (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/50">
                Hogwarts House Sorting
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setHogwartsHouseOverride('auto')}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    hogwartsHouseOverride === 'auto'
                      ? 'border-amber-400/60 bg-amber-500/25 text-white'
                      : 'border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
                  }`}
                >
                  Auto by Song
                </button>
                {HOGWARTS_HOUSE_LIST.map((h) => {
                  const selected = hogwartsHouseOverride === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setHogwartsHouseOverride(h.id as HogwartsHouseOverride)}
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
                      style={
                        selected
                          ? {
                              borderColor: h.accent,
                              backgroundColor: h.pillBg,
                              color: h.spellCore,
                            }
                          : {
                              borderColor: 'rgba(255, 255, 255, 0.1)',
                              backgroundColor: 'rgba(255, 255, 255, 0.04)',
                              color: 'rgba(255, 255, 255, 0.72)',
                            }
                      }
                    >
                      <img
                        src={resolveThemeAsset('hogwarts', `hogwarts/${h.id}.png`)}
                        alt={h.name}
                        className="h-4 w-4 object-contain"
                      />
                      {h.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {sakuraInstalled && (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/50">
                Sakura Atmosphere
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { value: 'auto', label: 'Auto by Song' },
                    { value: 'day', label: 'Daylight Stillwater' },
                    { value: 'night', label: 'Moonlit Stillwater' },
                  ] as Array<{ value: SakuraTimeOverride; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSakuraTimeOverride(opt.value)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      sakuraTimeOverride === opt.value
                        ? 'border-pink-400/60 bg-pink-500/25 text-white'
                        : 'border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Customize Upper Theme Bar */}
          <div className="border-t border-white/[0.08] pt-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/50">
                  Upper Theme Bar ({topBarThemes.length}/{MAX_TOP_BAR_THEMES} active)
                </p>
                <p className="text-[11px] text-white/45">
                  Choose and reorder up to {MAX_TOP_BAR_THEMES} installed themes to appear in the
                  top bar on Now Playing.
                </p>
              </div>
              <button
                type="button"
                onClick={resetTopBarThemes}
                className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/70 hover:text-white transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {installedDefs.map((t) => {
                const enabled = topBarThemes.includes(t.id);
                const idx = topBarThemes.indexOf(t.id);
                const disabledAdd = !enabled && atTopBarLimit;
                const Icon = t.icon;
                return (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                      enabled
                        ? 'border-violet-400/45 bg-violet-600/15'
                        : disabledAdd
                          ? 'border-white/10 bg-white/[0.02] opacity-45'
                          : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={disabledAdd}
                      title={
                        disabledAdd
                          ? `Maximum ${MAX_TOP_BAR_THEMES} themes in the upper bar. Remove one to add another.`
                          : undefined
                      }
                      onClick={() => toggleTopBarTheme(t.id)}
                      className={`flex flex-1 min-w-0 items-center gap-2 text-left ${
                        disabledAdd ? 'cursor-not-allowed' : ''
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded border shrink-0 ${
                          enabled
                            ? 'border-violet-400 bg-violet-600 text-white'
                            : 'border-white/25 bg-transparent'
                        }`}
                      >
                        {enabled && <Check className="h-3 w-3" />}
                      </span>
                      <Icon className="h-3.5 w-3.5 text-violet-glow shrink-0" />
                      <span className="truncate text-xs font-medium text-white">{t.label}</span>
                    </button>
                    {enabled && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveTopBarTheme(t.id, -1)}
                          aria-label={`Move ${t.label} earlier`}
                          className="rounded p-1 text-white/55 hover:bg-white/10 hover:text-white disabled:opacity-25"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === topBarThemes.length - 1}
                          onClick={() => moveTopBarTheme(t.id, 1)}
                          aria-label={`Move ${t.label} later`}
                          className="rounded p-1 text-white/55 hover:bg-white/10 hover:text-white disabled:opacity-25"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-white/[0.08] pt-4">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-white/50">
              Saved Presets
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const saved = saveVisualizerPreset(presetName);
                setPresetName('');
                toast.success(`Saved preset "${saved.name}"`);
              }}
              className="flex flex-wrap items-center gap-2 mb-3"
            >
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Preset name (e.g. Midnight Orbit)..."
                aria-label="Preset name"
                className="flex-1 min-w-[200px] rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-violet-400/60 focus:outline-none"
              />
              <GlassButton
                type="submit"
                size="sm"
                material="tinted"
                className="bg-violet-600 text-white"
                icon={<BookmarkPlus />}
                iconPosition="start"
              >
                Save Preset
              </GlassButton>
            </form>

            {visualizerPresets.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {visualizerPresets.map((p) => (
                  <div
                    key={p.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] pl-3 pr-1.5 py-1 text-xs text-white/85"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const isInstalled =
                          isCoreTheme(p.mode) || installedById.has(p.mode);
                        applyVisualizerPreset(p.id);
                        if (isInstalled) {
                          toast.info(`Applied "${p.name}"`);
                        } else {
                          toast.info(`"${p.name}" uses an uninstalled theme`, {
                            description: 'Download it from the Theme Store tab to restore it.',
                          });
                          setActiveTab('store');
                        }
                      }}
                      className="hover:text-violet-glow transition-colors"
                    >
                      {p.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete preset ${p.name}`}
                      onClick={() => deleteVisualizerPreset(p.id)}
                      className="rounded-full p-1 text-white/45 hover:bg-rose-500/20 hover:text-rose-200 transition-colors"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
