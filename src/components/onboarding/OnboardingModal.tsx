import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Music2,
  ShieldCheck,
  Sparkles,
  WandSparkles,
  Wifi,
  X,
} from 'lucide-react';
import { CopyableUrlBox, SPOTIFY_REDIRECT_URI } from '@/components/common/CopyableUrlBox';
import { GlassActionButton } from '@/components/liquid-glass/glass-action-button';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { toast } from '@/components/liquid-glass/glass-toast';
import { CleflyricLogo } from '@/components/ui/CleflyricLogo';
import { AI_PROVIDER_LIST, AI_PROVIDERS } from '@/features/visualizers/ai/aiProviders';
import { getElectronAPI } from '@/services/electronBridge';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import {
  AiKeyStatusMap,
  AiProviderId,
  AmbientLineStyle,
  PerformanceMode,
  VisualizerMode,
} from '@/types/cleflyric';
import { CORE_THEME_REGISTRY } from '@/utils/themeRegistry';
import { modalVariants, overlayTransition } from '@/utils/motion';

interface OnboardingModalProps {
  open: boolean;
  onComplete: () => void;
  onConnected: () => void;
}

const EDGE_STYLE_CHOICES: Array<{
  id: 'off' | AmbientLineStyle;
  label: string;
  desc: string;
}> = [
  { id: 'hybrid', label: 'LED + Mist', desc: 'Crisp line & soft glow' },
  { id: 'mist', label: 'Mist Glow', desc: 'Ambient feathered aura' },
  { id: 'led', label: 'LED Line', desc: 'Minimal edge filament' },
  { id: 'off', label: 'Off', desc: 'No edge light' },
];

const PERF_CHOICES: Array<{ id: PerformanceMode; label: string; desc: string }> = [
  { id: 'high', label: 'High', desc: 'Full detail • 1.5x DPR' },
  { id: 'balanced', label: 'Balanced', desc: 'Smooth • 1.25x DPR' },
  { id: 'low', label: 'Low Power', desc: 'Battery friendly • 1.0x' },
];

export function OnboardingModal({ open, onComplete, onConnected }: OnboardingModalProps) {
  const api = getElectronAPI();
  const settings = useCleflyricStore((s) => s.settings);
  const updateSettings = useCleflyricStore((s) => s.updateSettings);
  const setVisualizer = useCleflyricStore((s) => s.setVisualizer);
  const setActiveProvider = useCleflyricStore((s) => s.setActiveProvider);
  const connectionStatus = useCleflyricStore((s) => s.connectionStatus);
  const setConnectionStatus = useCleflyricStore((s) => s.setConnectionStatus);
  const ytMusicStatus = useCleflyricStore((s) => s.ytMusicStatus);
  const setYtMusicStatus = useCleflyricStore((s) => s.setYtMusicStatus);
  const platform = useCleflyricStore((s) => s.windowState.platform);

  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [providerTab, setProviderTab] = useState<'spotify' | 'ytmusic'>('spotify');
  const [clientIdInput, setClientIdInput] = useState(settings.spotifyClientId || '');
  const [error, setError] = useState<string | null>(null);
  const [aiProviderTab, setAiProviderTab] = useState<AiProviderId>(settings.aiProvider || 'google');
  const [aiKeyInput, setAiKeyInput] = useState('');
  const [aiSaving, setAiSaving] = useState(false);
  const [aiKeyStatus, setAiKeyStatus] = useState<AiKeyStatusMap>({
    google: { configured: false, masked: '' },
    openai: { configured: false, masked: '' },
    anthropic: { configured: false, masked: '' },
  });

  useEffect(() => {
    if (open) {
      setStep(0);
      setError(null);
      setClientIdInput(settings.spotifyClientId || '');
      setAiKeyInput('');
      setAiProviderTab(settings.aiProvider || 'google');
      if (api?.ai) {
        void api.ai.getKeyStatus().then(setAiKeyStatus);
      }
    }
  }, [api, open, settings.aiProvider, settings.spotifyClientId]);

  const anyAiKeySaved =
    aiKeyStatus.google.configured ||
    aiKeyStatus.openai.configured ||
    aiKeyStatus.anthropic.configured;

  const openExternalUrl = (url: string) => {
    if (api) void api.system.openExternal(url);
    else window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSaveAiKey = async () => {
    if (!api?.ai) {
      toast.error('Desktop app bridge is unavailable in browser preview.');
      return;
    }
    const trimmed = aiKeyInput.trim();
    if (trimmed.length < 10) {
      toast.error('Paste your full API key first.');
      return;
    }
    setAiSaving(true);
    try {
      const res = await api.ai.setApiKey(aiProviderTab, trimmed);
      if (!res.ok) {
        toast.error('Could not save API key', { description: res.error });
        return;
      }
      setAiKeyStatus(res.status);
      setAiKeyInput('');
      await updateSettings({ aiProvider: aiProviderTab }, { persist: true });
      toast.success(`${AI_PROVIDERS[aiProviderTab].shortName} key saved`, {
        description: 'Genesis AI is now ready to generate custom visuals for every song.',
      });
    } finally {
      setAiSaving(false);
    }
  };

  const isLinux = platform === 'linux';
  const connected = connectionStatus.connected || ytMusicStatus.connected;

  const openSpotifyDashboard = () => {
    const url = 'https://developer.spotify.com/dashboard';
    if (api) void api.system.openExternal(url);
    else window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleConnectSpotify = async () => {
    if (!api) {
      const msg = 'Desktop app bridge is unavailable in browser preview.';
      setError(msg);
      throw new Error(msg);
    }
    setError(null);
    const status = await api.spotify.connect(clientIdInput.trim() || undefined);
    setConnectionStatus(status);
    if (status.connected) {
      setActiveProvider('spotify');
      onConnected();
      toast.success('Spotify connected');
    } else {
      const msg = status.error || 'Spotify authentication failed.';
      setError(msg);
      toast.error('Connection failed', { description: msg });
      throw new Error(msg);
    }
  };

  const handleConnectYtMusic = async () => {
    if (!api) {
      const msg = 'Desktop app bridge is unavailable in browser preview.';
      setError(msg);
      throw new Error(msg);
    }
    setError(null);
    const status = await api.ytmusic.connect();
    setYtMusicStatus(status);
    if (status.connected) {
      setActiveProvider('ytmusic');
      onConnected();
      toast.success('YouTube Music sync enabled');
    } else {
      const msg = status.error || 'Failed to start System Media Sync.';
      setError(msg);
      toast.error('Connection failed', { description: msg });
      throw new Error(msg);
    }
  };

  const selectedEdgeChoice: 'off' | AmbientLineStyle =
    (settings.ambientLineVisibility ?? 'fullscreen') === 'off'
      ? 'off'
      : settings.ambientLineStyle ?? 'hybrid';

  const handleEdgeChoice = (choice: 'off' | AmbientLineStyle) => {
    if (choice === 'off') {
      void updateSettings({ ambientLineVisibility: 'off' });
      return;
    }
    const nextVis =
      (settings.ambientLineVisibility ?? 'fullscreen') === 'off'
        ? 'fullscreen'
        : settings.ambientLineVisibility;
    void updateSettings({
      ambientLineStyle: choice,
      ambientLineVisibility: nextVis,
      ...((choice === 'led' || choice === 'hybrid') &&
      (settings.ambientLineThickness ?? 3) > 10
        ? { ambientLineThickness: 3 }
        : {}),
    });
  };

  const handleFinish = () => {
    void updateSettings({ onboardingCompleted: true }, { persist: true });
    onComplete();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="onboarding-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={overlayTransition}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xl"
        >
          <motion.div
            key="onboarding-card"
            variants={modalVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={overlayTransition}
            role="dialog"
            aria-modal="true"
            aria-label="CLEFLYRIC First-Time Setup"
            className="glass-surface relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0e0c18]/92 shadow-[0_32px_90px_rgba(0,0,0,0.9)]"
          >
            {/* Header Progress & Skip */}
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
              <div className="flex items-center gap-3">
                <CleflyricLogo className="h-6 w-6 shrink-0" label="CLEFLYRIC" />
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        i === step
                          ? 'w-7 bg-violet-500'
                          : i < step
                            ? 'w-3 bg-violet-400/60'
                            : 'w-3 bg-white/15'
                      }`}
                    />
                  ))}
                </div>
                <span className="ml-1 font-mono text-[11px] text-white/50">
                  Step {step + 1} of 4
                </span>
              </div>

              <button
                type="button"
                onClick={handleFinish}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-white/65 transition-colors hover:bg-white/10 hover:text-white"
              >
                <span>Skip setup</span>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8">
              <AnimatePresence mode="wait" initial={false}>
                {step === 0 && (
                  <motion.div
                    key="step-welcome"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-6"
                  >
                    <div className="text-center">
                      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-violet-400/30 bg-violet-600/15 shadow-[0_0_40px_rgba(139,92,246,0.28)]">
                        <CleflyricLogo className="h-10 w-10" />
                      </div>
                      <h2 className="font-display text-3xl font-bold tracking-tight text-white">
                        Welcome to CLEFLYRIC
                      </h2>
                      <p className="mt-1.5 text-sm tracking-[0.18em] uppercase text-violet-glow">
                        Your music. Your visual universe.
                      </p>
                      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/65">
                        Let&apos;s get your music connected and dial in your stage in less than a minute.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                        <Sparkles className="mb-2.5 h-5 w-5 text-violet-glow" />
                        <div className="text-sm font-semibold text-white">Genesis AI + Core Worlds</div>
                        <p className="mt-1 text-xs leading-relaxed text-white/55">
                          Per-song AI motion graphics (BYOK), 7 built-in worlds, plus Theme Store packs.
                        </p>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                        <Music2 className="mb-2.5 h-5 w-5 text-cyan-300" />
                        <div className="text-sm font-semibold text-white">Synced Lyrics &amp; Edge Light</div>
                        <p className="mt-1 text-xs leading-relaxed text-white/55">
                          Real-time synced lyrics and beat-reactive perimeter lighting.
                        </p>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                        <ShieldCheck className="mb-2.5 h-5 w-5 text-emerald-300" />
                        <div className="text-sm font-semibold text-white">Local &amp; Private</div>
                        <p className="mt-1 text-xs leading-relaxed text-white/55">
                          Zero telemetry, no audio recording, and OS-encrypted Spotify tokens.
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}

                {step === 1 && (
                  <motion.div
                    key="step-connect"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-5"
                  >
                    <div>
                      <h2 className="font-display text-2xl font-bold text-white">
                        Connect Your Music
                      </h2>
                      <p className="mt-1 text-xs text-white/60">
                        Choose Spotify (OAuth 2.0 PKCE) or YouTube Music System Media Sync. You can change this anytime in Settings.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-black/30 p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setProviderTab('spotify');
                          setError(null);
                        }}
                        className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                          providerTab === 'spotify'
                            ? 'border border-violet-400/40 bg-violet-600/30 text-white'
                            : 'border border-transparent text-white/60 hover:text-white'
                        }`}
                      >
                        <Wifi className="h-3.5 w-3.5" />
                        <span>Spotify</span>
                        {connectionStatus.connected && (
                          <span className="h-2 w-2 rounded-full bg-[#1DB954]" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProviderTab('ytmusic');
                          setError(null);
                        }}
                        className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                          providerTab === 'ytmusic'
                            ? 'border border-rose-400/40 bg-rose-600/30 text-white'
                            : 'border border-transparent text-white/60 hover:text-white'
                        }`}
                      >
                        <Music2 className="h-3.5 w-3.5" />
                        <span>YouTube Music</span>
                        {ytMusicStatus.connected && (
                          <span className="h-2 w-2 rounded-full bg-[#FF0033]" />
                        )}
                      </button>
                    </div>

                    {providerTab === 'spotify' ? (
                      connectionStatus.connected && connectionStatus.user ? (
                        <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white">
                              Connected as {connectionStatus.user.displayName}
                            </div>
                            <p className="text-xs text-emerald-100/75">
                              Spotify is ready. Click Continue to personalize your stage.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-500/[0.08] p-3 text-xs leading-relaxed text-amber-100/90">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                            <span>
                              <strong className="text-white">CLEFLYRIC is completely free</strong>, but Spotify&apos;s API requires an active <strong className="text-white">Spotify Premium</strong> account. You can create a Developer Client ID on a free account, but it will not work until you have Premium. This is a restriction from Spotify&apos;s side, not CLEFLYRIC.
                            </span>
                          </div>
                          <ol className="space-y-3 text-xs text-white/75">
                            <li className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                              <span>
                                <strong className="text-white">1.</strong> Create an app in the Spotify Developer Dashboard.
                              </span>
                              <button
                                type="button"
                                onClick={openSpotifyDashboard}
                                className="inline-flex items-center gap-1 font-medium text-violet-glow hover:underline"
                              >
                                Open Dashboard <ExternalLink className="h-3 w-3" />
                              </button>
                            </li>
                            <li className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                              <div>
                                <strong className="text-white">2.</strong> Copy this Redirect URI into your Spotify app settings:
                              </div>
                              <CopyableUrlBox compact url={SPOTIFY_REDIRECT_URI} />
                            </li>
                            {connectionStatus.clientIdSource !== 'env' && (
                              <li className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                                <label
                                  htmlFor="onboarding-spotify-client-id"
                                  className="block"
                                >
                                  <strong className="text-white">3.</strong> Paste your Spotify Client ID:
                                </label>
                                <input
                                  id="onboarding-spotify-client-id"
                                  type="text"
                                  value={clientIdInput}
                                  onChange={(e) => setClientIdInput(e.target.value)}
                                  placeholder="Your Spotify Developer Client ID"
                                  className="w-full rounded-xl border border-white/12 bg-black/45 px-3.5 py-2 text-xs text-white placeholder-white/30 focus:border-violet-400 focus:outline-none select-text"
                                />
                              </li>
                            )}
                          </ol>

                          {error && (
                            <div className="flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                              <span>{error}</span>
                            </div>
                          )}

                          <GlassActionButton
                            aria-label="Authorize with Spotify"
                            size="md"
                            material="tinted"
                            className="bg-violet-600 text-white"
                            pendingLabel="Authorizing"
                            successLabel="Connected"
                            resetAfter={2500}
                            onAction={handleConnectSpotify}
                          >
                            Authorize with Spotify
                          </GlassActionButton>
                        </div>
                      )
                    ) : ytMusicStatus.connected ? (
                      <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
                        <div>
                          <div className="text-sm font-semibold text-white">
                            YouTube Music Sync Active
                          </div>
                          <p className="text-xs text-emerald-100/75">
                            Play any song in Chrome, Edge, Brave, Arc, Safari, or the YT Music PWA.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {isLinux && (
                          <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                              YouTube Music system media sync is currently supported on Windows and macOS only. On Linux, please connect via Spotify.
                            </span>
                          </div>
                        )}
                        <p className="text-xs leading-relaxed text-white/70">
                          Stay signed in to YouTube Music in your regular browser. CLEFLYRIC reads only local OS Now Playing metadata &mdash; zero Google passwords or cookies are ever stored.
                        </p>
                        {error && (
                          <div className="flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{error}</span>
                          </div>
                        )}
                        {!isLinux && (
                          <GlassActionButton
                            aria-label="Connect YouTube Music"
                            size="md"
                            material="tinted"
                            className="bg-rose-600 text-white"
                            pendingLabel="Connecting"
                            successLabel="Connected"
                            resetAfter={2500}
                            onAction={handleConnectYtMusic}
                          >
                            Connect System Media Sync
                          </GlassActionButton>
                        )}
                      </div>
                    )}
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="step-ai-byok"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <div>
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-violet-200 mb-2">
                        <WandSparkles className="h-3 w-3" />
                        Optional &bull; Free Google Tier Supported
                      </div>
                      <h2 className="font-display text-2xl font-bold text-white">
                        Unlock Genesis AI Visualizer
                      </h2>
                      <p className="mt-1 text-xs text-white/65 leading-relaxed">
                        Genesis AI builds unique motion graphics and GPU shaders for every song you
                        play. Bring your own free <strong className="text-white">Google AI Studio</strong>{' '}
                        key (or plug in <strong className="text-white">OpenAI</strong> /{' '}
                        <strong className="text-white">Anthropic</strong>). Cached forever on your device.
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {AI_PROVIDER_LIST.map((prov) => {
                        const selected = aiProviderTab === prov.id;
                        const saved = aiKeyStatus[prov.id].configured;
                        return (
                          <button
                            key={prov.id}
                            type="button"
                            onClick={() => {
                              setAiProviderTab(prov.id);
                              setAiKeyInput('');
                            }}
                            className={`rounded-xl border p-2.5 text-left transition-colors ${
                              selected
                                ? 'border-violet-400/60 bg-violet-600/20 text-white'
                                : 'border-white/10 bg-white/[0.03] text-white/75 hover:border-white/20 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold truncate">{prov.shortName}</span>
                              {saved && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                            </div>
                            <span
                              className={`mt-1 inline-block rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                                prov.isFreeTierAvailable
                                  ? 'bg-emerald-500/20 text-emerald-200'
                                  : 'bg-white/10 text-white/60'
                              }`}
                            >
                              {prov.badge}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white/90">
                          How to get your {AI_PROVIDERS[aiProviderTab].shortName} key
                        </span>
                        <button
                          type="button"
                          onClick={() => openExternalUrl(AI_PROVIDERS[aiProviderTab].keyConsoleUrl)}
                          className="inline-flex items-center gap-1 rounded-full border border-violet-400/40 bg-violet-600/25 px-2.5 py-1 text-[11px] font-semibold text-violet-100 hover:bg-violet-600/35 transition-colors"
                        >
                          <span>{AI_PROVIDERS[aiProviderTab].keyConsoleLabel}</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </div>
                      <ol className="space-y-1 text-xs text-white/65 list-decimal list-inside leading-relaxed">
                        {AI_PROVIDERS[aiProviderTab].setupSteps.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ol>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                        <input
                          type="password"
                          value={aiKeyInput}
                          onChange={(e) => setAiKeyInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleSaveAiKey();
                          }}
                          placeholder={
                            aiKeyStatus[aiProviderTab].configured
                              ? `Saved (${aiKeyStatus[aiProviderTab].masked}) — paste to replace`
                              : `Paste key (${AI_PROVIDERS[aiProviderTab].keyPlaceholder})`
                          }
                          className="w-full rounded-xl border border-white/12 bg-black/45 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-white/35 focus:border-violet-400 focus:outline-none"
                        />
                      </div>
                      <GlassButton
                        size="md"
                        material="tinted"
                        disabled={aiSaving || aiKeyInput.trim().length < 10}
                        className="bg-violet-600 text-white shrink-0"
                        onClick={() => void handleSaveAiKey()}
                      >
                        {aiSaving ? 'Saving…' : 'Save Key'}
                      </GlassButton>
                    </div>

                    {anyAiKeySaved && (
                      <div className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/12 px-3.5 py-2 text-xs text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>
                          API key encrypted &amp; ready! You can pick <strong>Genesis AI</strong> on the next step or switch keys anytime in Settings.
                        </span>
                      </div>
                    )}
                  </motion.div>
                )}

                {step === 3 && (
                  <motion.div
                    key="step-personalize"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-6"
                  >
                    <div>
                      <h2 className="font-display text-2xl font-bold text-white">
                        Personalize Your Stage
                      </h2>
                      <p className="mt-1 text-xs text-white/60">
                        Pick your starting visualizer, perimeter edge light, and performance level.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold uppercase tracking-[0.18em] text-white/55">
                        Default Visualizer
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {CORE_THEME_REGISTRY.map((theme) => {
                          const Icon = theme.icon;
                          const active = settings.defaultVisualizer === theme.id;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => {
                                setVisualizer(theme.id as VisualizerMode);
                                void updateSettings({ defaultVisualizer: theme.id as VisualizerMode });
                              }}
                              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                                active
                                  ? 'border-violet-400/60 bg-violet-600/25 text-white'
                                  : 'border-white/10 bg-white/[0.03] text-white/75 hover:bg-white/[0.08] hover:text-white'
                              }`}
                            >
                              <Icon className="h-4 w-4 shrink-0 text-violet-glow" />
                              <span className="truncate text-xs font-medium">{theme.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold uppercase tracking-[0.18em] text-white/55">
                        Ambient Edge Light
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {EDGE_STYLE_CHOICES.map((choice) => {
                          const active = selectedEdgeChoice === choice.id;
                          return (
                            <button
                              key={choice.id}
                              type="button"
                              onClick={() => handleEdgeChoice(choice.id)}
                              className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                                active
                                  ? 'border-violet-400/60 bg-violet-600/25 text-white'
                                  : 'border-white/10 bg-white/[0.03] text-white/75 hover:bg-white/[0.08]'
                              }`}
                            >
                              <div className="text-xs font-semibold">{choice.label}</div>
                              <div className="text-[10px] text-white/50">{choice.desc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold uppercase tracking-[0.18em] text-white/55">
                        Performance Mode
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {PERF_CHOICES.map((choice) => {
                          const active = settings.performanceMode === choice.id;
                          return (
                            <button
                              key={choice.id}
                              type="button"
                              onClick={() => void updateSettings({ performanceMode: choice.id })}
                              className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                                active
                                  ? 'border-violet-400/60 bg-violet-600/25 text-white'
                                  : 'border-white/10 bg-white/[0.03] text-white/75 hover:bg-white/[0.08]'
                              }`}
                            >
                              <div className="text-xs font-semibold">{choice.label}</div>
                              <div className="text-[10px] text-white/50">{choice.desc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Footer Controls */}
            <div className="flex items-center justify-between gap-3 border-t border-white/10 px-6 py-4">
              {step > 0 ? (
                <GlassButton
                  size="md"
                  material="clear"
                  icon={<ArrowLeft />}
                  iconPosition="start"
                  onClick={() => setStep((s) => (s === 3 ? 2 : s === 2 ? 1 : 0))}
                >
                  Back
                </GlassButton>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                {step === 1 && !connected && (
                  <GlassButton
                    size="md"
                    material="clear"
                    onClick={() => setStep(2)}
                  >
                    Skip for now
                  </GlassButton>
                )}
                {step === 2 && !anyAiKeySaved && (
                  <GlassButton
                    size="md"
                    material="clear"
                    onClick={() => setStep(3)}
                  >
                    Skip for now
                  </GlassButton>
                )}
                {step < 3 ? (
                  <GlassButton
                    size="md"
                    material="tinted"
                    className="bg-violet-600 text-white"
                    icon={<ArrowRight />}
                    onClick={() => setStep((s) => (s === 0 ? 1 : s === 1 ? 2 : 3))}
                  >
                    {step === 0 ? 'Get Started' : 'Continue'}
                  </GlassButton>
                ) : (
                  <GlassButton
                    size="md"
                    material="tinted"
                    className="bg-violet-600 text-white"
                    icon={<Sparkles />}
                    iconPosition="start"
                    onClick={handleFinish}
                  >
                    Enter CLEFLYRIC
                  </GlassButton>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
