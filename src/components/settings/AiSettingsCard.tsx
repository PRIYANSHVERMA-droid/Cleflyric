import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Database,
  ExternalLink,
  KeyRound,
  Lock,
  Sparkles,
  Trash2,
  Unlock,
  WandSparkles,
} from 'lucide-react';
import { GlassActionButton } from '@/components/liquid-glass/glass-action-button';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { toast } from '@/components/liquid-glass/glass-toast';
import { GlassSwitch } from '@/components/ui/GlassControls';
import { AI_PROVIDER_LIST, AI_PROVIDERS } from '@/features/visualizers/ai/aiProviders';
import { getElectronAPI } from '@/services/electronBridge';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import type {
  AiCachedVisualizerSummary,
  AiKeyStatusMap,
  AiProviderId,
} from '@/types/cleflyric';

const EMPTY_STATUS: AiKeyStatusMap = {
  google: { configured: false, masked: '' },
  openai: { configured: false, masked: '' },
  anthropic: { configured: false, masked: '' },
};

export function AiSettingsCard() {
  const api = getElectronAPI();
  const settings = useCleflyricStore((s) => s.settings);
  const updateSettings = useCleflyricStore((s) => s.updateSettings);
  const loadSettings = useCleflyricStore((s) => s.loadSettings);
  const setVisualizer = useCleflyricStore((s) => s.setVisualizer);
  const setRoute = useCleflyricStore((s) => s.setRoute);

  const activeProvider: AiProviderId = settings.aiProvider || 'google';
  const [selectedProvider, setSelectedProvider] = useState<AiProviderId>(activeProvider);
  const [keyStatus, setKeyStatus] = useState<AiKeyStatusMap>(EMPTY_STATUS);
  const [keyDraft, setKeyDraft] = useState('');
  const [customModelDraft, setCustomModelDraft] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [cacheList, setCacheList] = useState<AiCachedVisualizerSummary[]>([]);
  const [cacheExpanded, setCacheExpanded] = useState(false);

  const refreshState = useCallback(async () => {
    if (!api?.ai) return;
    const [status, cached] = await Promise.all([
      api.ai.getKeyStatus(),
      api.ai.listCachedVisualizers(),
    ]);
    setKeyStatus(status);
    setCacheList(cached);
  }, [api]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  useEffect(() => {
    setSelectedProvider(activeProvider);
  }, [activeProvider]);

  const providerMeta = AI_PROVIDERS[selectedProvider];
  const currentModel =
    settings.aiModels?.[selectedProvider] || providerMeta.defaultModel;
  const isRecommendedModel = providerMeta.recommendedModels.some(
    (m) => m.value === currentModel
  );

  useEffect(() => {
    setCustomModelDraft(isRecommendedModel ? '' : currentModel);
    setTestResult(null);
  }, [selectedProvider, currentModel, isRecommendedModel]);

  const slot = keyStatus[selectedProvider];
  const pinnedCount = cacheList.filter((item) => item.locked).length;

  const handleSelectProvider = (provider: AiProviderId) => {
    setSelectedProvider(provider);
    setKeyDraft('');
    setTestResult(null);
    void updateSettings({ aiProvider: provider }, { persist: true });
  };

  const handleSaveKey = async () => {
    if (!api?.ai) {
      toast.error('Desktop app required to store encrypted API keys.');
      return;
    }
    const trimmed = keyDraft.trim();
    if (trimmed.length < 10) {
      toast.error('Please enter your complete API key.');
      return;
    }
    const res = await api.ai.setApiKey(selectedProvider, trimmed);
    if (!res.ok) {
      toast.error('Failed to save API key', { description: res.error });
      return;
    }
    setKeyStatus(res.status);
    setKeyDraft('');
    setTestResult(null);
    void updateSettings({ aiProvider: selectedProvider }, { persist: true });
    toast.success(`${providerMeta.shortName} API key saved`, {
      description: 'Encrypted locally using your OS keychain.',
    });
  };

  const handleClearKey = async () => {
    if (!api?.ai) return;
    const res = await api.ai.clearApiKey(selectedProvider);
    setKeyStatus(res.status);
    setTestResult(null);
    toast.info(`Removed ${providerMeta.shortName} API key`);
  };

  const handleTestConnection = async () => {
    if (!api?.ai) {
      setTestResult({ ok: false, message: 'Desktop app bridge unavailable.' });
      return;
    }
    const res = await api.ai.testConnection(selectedProvider, currentModel);
    setTestResult({ ok: res.ok, message: res.message });
    if (res.ok) {
      void loadSettings();
      toast.success('AI provider verified', { description: res.message });
    } else {
      toast.error('Connection test failed', { description: res.message });
    }
  };

  const handleModelChange = (modelValue: string) => {
    const clean = modelValue.trim();
    if (!clean) return;
    void updateSettings(
      {
        aiModels: {
          ...settings.aiModels,
          [selectedProvider]: clean,
        },
      },
      { persist: true }
    );
  };

  const handleToggleCacheLock = async (trackId: string, nextLocked: boolean) => {
    if (!api?.ai) return;
    await api.ai.setVisualizerLocked(trackId, nextLocked);
    void refreshState();
  };

  const handleDeleteCacheItem = async (trackId: string) => {
    if (!api?.ai) return;
    await api.ai.deleteCachedVisualizer(trackId);
    void refreshState();
  };

  const handleClearCache = async (keepLocked: boolean) => {
    if (!api?.ai) return;
    const res = await api.ai.clearCache(keepLocked);
    void refreshState();
    toast.info(
      res.removedCount > 0
        ? `Cleared ${res.removedCount} cached song visualizer${res.removedCount === 1 ? '' : 's'}`
        : 'No unpinned cached visualizers to clear'
    );
  };

  return (
    <div className="glass-surface rounded-3xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-white">
          <WandSparkles className="h-4 w-4 text-violet-glow" />
          <h3 className="font-display text-lg font-semibold">
            Genesis AI Visualizer (Bring Your Own Key)
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              keyStatus[activeProvider].configured
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            {keyStatus[activeProvider].configured
              ? `Active: ${AI_PROVIDERS[activeProvider].shortName}`
              : 'Key Required'}
          </span>
          <GlassButton
            size="sm"
            material="clear"
            icon={<Sparkles />}
            iconPosition="start"
            onClick={() => {
              setVisualizer('ai-genesis');
              setRoute('now-playing');
            }}
          >
            Open Stage
          </GlassButton>
        </div>
      </div>

      <p className="text-xs text-white/60 leading-relaxed">
        Genesis AI generates custom, song-specific motion graphics, GPU shaders, and lyric
        choreography for every track you play — then caches each song locally forever so replays
        cost zero API calls. Start completely free with Google AI Studio, or plug in your OpenAI or
        Anthropic key anytime.
      </p>

      {/* Provider Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {AI_PROVIDER_LIST.map((prov) => {
          const isSelected = selectedProvider === prov.id;
          const isConfigured = keyStatus[prov.id].configured;
          return (
            <button
              key={prov.id}
              type="button"
              onClick={() => handleSelectProvider(prov.id)}
              className={`rounded-2xl border p-3.5 text-left transition-all ${
                isSelected
                  ? 'border-violet-400/65 bg-violet-600/20 text-white shadow-[0_0_24px_rgba(139,92,246,0.2)]'
                  : 'border-white/10 bg-white/[0.03] text-white/75 hover:border-white/22 hover:text-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{prov.shortName}</span>
                {isConfigured ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-200">
                    <Check className="h-2.5 w-2.5" /> Saved
                  </span>
                ) : (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      prov.isFreeTierAvailable
                        ? 'bg-emerald-500/15 text-emerald-200'
                        : 'bg-white/10 text-white/55'
                    }`}
                  >
                    {prov.badge}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-white/55 leading-relaxed">
                {prov.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Step-by-Step Guide for Selected Provider */}
      <div className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-white/90">
            How to collect your {providerMeta.name} API key
          </div>
          <GlassButton
            size="sm"
            material="tinted"
            className="bg-violet-600/85 text-white"
            icon={<ExternalLink />}
            iconPosition="end"
            onClick={() => void api?.system.openExternal(providerMeta.keyConsoleUrl)}
          >
            {providerMeta.keyConsoleLabel}
          </GlassButton>
        </div>
        <ol className="space-y-1 text-xs text-white/65 list-decimal list-inside leading-relaxed">
          {providerMeta.setupSteps.map((stepText, idx) => (
            <li key={idx}>{stepText}</li>
          ))}
        </ol>
      </div>

      {/* Encrypted API Key Input & Actions */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="ai-api-key-input" className="text-xs font-medium text-white/75">
            {providerMeta.shortName} API Key (OS Keychain Encrypted)
          </label>
          {slot.configured && (
            <span className="font-mono text-[11px] text-emerald-300/90">
              Saved: {slot.masked}
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              id="ai-api-key-input"
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSaveKey();
              }}
              placeholder={
                slot.configured
                  ? `Enter a new key to replace ${slot.masked}`
                  : `Paste ${providerMeta.shortName} key (${providerMeta.keyPlaceholder})`
              }
              className="w-full rounded-xl border border-white/12 bg-black/40 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-white/30 focus:border-violet-electric focus:outline-none transition-colors duration-200"
            />
          </div>

          <GlassButton
            size="md"
            material="tinted"
            disabled={keyDraft.trim().length < 10}
            className="bg-violet-600 text-white shrink-0"
            onClick={() => void handleSaveKey()}
          >
            {slot.configured ? 'Update Key' : 'Save Key'}
          </GlassButton>
        </div>

        {slot.configured && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <GlassActionButton
              aria-label="Test AI Connection"
              size="sm"
              material="tinted"
              className="bg-neutral-900 text-white"
              pendingLabel="Testing"
              successLabel={testResult?.ok ? 'Connected' : 'Checked'}
              resetAfter={2500}
              onAction={handleTestConnection}
            >
              Test Connection
            </GlassActionButton>
            <GlassButton
              size="sm"
              material="clear"
              className="text-rose-200/85 hover:text-rose-100"
              icon={<Trash2 />}
              iconPosition="start"
              onClick={() => void handleClearKey()}
            >
              Remove Key
            </GlassButton>
            {testResult && (
              <span
                className={`text-xs ${
                  testResult.ok ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {testResult.message}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Model Selection */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/[0.08]">
        <div>
          <GlassSelect
            label={`${providerMeta.shortName} Model`}
            value={isRecommendedModel ? currentModel : '__custom__'}
            onValueChange={(val) => {
              if (val && val !== '__custom__') {
                handleModelChange(val);
              }
            }}
            options={[
              ...providerMeta.recommendedModels.map((m) => ({
                value: m.value,
                label: m.label,
              })),
              ...(isRecommendedModel
                ? []
                : [{ value: '__custom__', label: `Custom (${currentModel})` }]),
            ]}
          />
          {selectedProvider === 'google' && (
            <p className="mt-1.5 text-[11px] text-white/45">
              Auto-falls back across active Gemini Flash models if a model hits rate limits or
              deprecates.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="ai-custom-model" className="block text-xs text-white/60 mb-1.5">
            Custom Model Override (Optional)
          </label>
          <input
            id="ai-custom-model"
            type="text"
            value={customModelDraft}
            onChange={(e) => setCustomModelDraft(e.target.value)}
            onBlur={() => {
              if (customModelDraft.trim()) {
                handleModelChange(customModelDraft.trim());
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && customModelDraft.trim()) {
                handleModelChange(customModelDraft.trim());
                toast.success('Updated custom model', { description: customModelDraft.trim() });
              }
            }}
            placeholder={providerMeta.defaultModel}
            className="w-full rounded-xl border border-white/12 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-white/30 focus:border-violet-electric focus:outline-none transition-colors duration-200"
          />
        </div>
      </div>

      {/* Vision & Lyrics Toggles */}
      <div className="space-y-4 pt-2 border-t border-white/[0.08]">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm font-medium text-white/90">Album Artwork Vision</div>
            <div className="text-xs text-white/45">
              Let the AI see each track&apos;s album cover so generated motion graphics match its
              art style and color soul
            </div>
          </div>
          <GlassSwitch
            ariaLabel="Album Artwork Vision"
            checked={settings.aiIncludeArtworkVision ?? true}
            onChange={(checked) => void updateSettings({ aiIncludeArtworkVision: checked })}
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm font-medium text-white/90">AI-Styled Kinetic Lyrics</div>
            <div className="text-xs text-white/45">
              Display synced lyrics choreographed with the AI&apos;s chosen typography and motion
              physics
            </div>
          </div>
          <GlassSwitch
            ariaLabel="AI-Styled Kinetic Lyrics"
            checked={settings.aiShowLyricsOverlay ?? true}
            onChange={(checked) => void updateSettings({ aiShowLyricsOverlay: checked })}
          />
        </div>
      </div>

      {/* Local Song Visualizer Cache Vault */}
      <div className="pt-3 border-t border-white/[0.08] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-violet-300" />
            <div>
              <div className="text-sm font-medium text-white/90">
                Local Visualizer Vault ({cacheList.length} song{cacheList.length === 1 ? '' : 's'})
              </div>
              <div className="text-xs text-white/45">
                {pinnedCount > 0
                  ? `${pinnedCount} pinned favorite${pinnedCount === 1 ? '' : 's'} • Cached songs load in 0ms offline`
                  : 'Generated song visualizers are saved permanently on disk for 0ms offline replays'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {cacheList.length > 0 && (
              <>
                <GlassButton
                  size="sm"
                  material="clear"
                  onClick={() => setCacheExpanded((v) => !v)}
                >
                  {cacheExpanded ? 'Hide Vault' : 'Manage Vault'}
                </GlassButton>
                <GlassButton
                  size="sm"
                  material="clear"
                  className="text-amber-200/85"
                  onClick={() => void handleClearCache(true)}
                >
                  Clear Unpinned
                </GlassButton>
              </>
            )}
          </div>
        </div>

        {cacheExpanded && cacheList.length > 0 && (
          <div className="max-h-60 overflow-y-auto space-y-1.5 rounded-2xl border border-white/10 bg-black/30 p-2.5">
            {cacheList.map((item) => (
              <div
                key={item.trackId}
                className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-white truncate">
                    {item.trackTitle}{' '}
                    <span className="text-white/45 font-normal">— {item.trackArtist}</span>
                  </div>
                  <div className="text-[11px] text-violet-300/85 truncate">
                    {item.conceptTitle} &bull;{' '}
                    <span className="text-white/45">
                      {AI_PROVIDERS[item.provider]?.shortName ?? item.provider}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleCacheLock(item.trackId, !item.locked)}
                    title={item.locked ? 'Unpin' : 'Pin favorite'}
                    className={`rounded-lg p-1.5 transition-colors hover:bg-white/10 ${
                      item.locked ? 'text-amber-300' : 'text-white/45 hover:text-white'
                    }`}
                  >
                    {item.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCacheItem(item.trackId)}
                    title="Delete cached visualizer"
                    className="rounded-lg p-1.5 text-white/45 hover:bg-rose-500/15 hover:text-rose-200 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
