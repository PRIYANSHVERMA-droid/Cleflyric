import { Component, type ReactNode, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import type { InstalledThemeRecord } from '@/types/cleflyric';
import { loadInstalledThemeModule, type LoadedThemeModule } from '@/utils/dynamicThemeLoader';

interface ErrorBoundaryProps {
  themeId: string;
  themeLabel: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

class ThemeErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (prevProps.themeId !== this.props.themeId && this.state.error) {
      this.setState({ error: null });
    }
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <ThemeFallbackCard
          themeLabel={this.props.themeLabel}
          message={this.state.error.message || 'An unexpected rendering error occurred.'}
        />
      );
    }
    return this.props.children;
  }
}

function ThemeFallbackCard({ themeLabel, message }: { themeLabel: string; message: string }) {
  const setVisualizer = useCleflyricStore((s) => s.setVisualizer);
  return (
    <div className="pointer-events-auto flex h-full w-full items-center justify-center bg-[#05040a] p-6">
      <div className="max-w-md rounded-3xl border border-white/12 bg-white/[0.04] p-7 text-center backdrop-blur-xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/15 text-amber-300">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="font-display text-xl font-bold text-white">
          {themeLabel} failed to render
        </h2>
        <p className="mt-2 text-xs text-white/65 leading-relaxed">{message}</p>
        <button
          type="button"
          onClick={() => setVisualizer('universe')}
          className="mt-5 inline-flex items-center justify-center rounded-full border border-violet-400/50 bg-violet-600/80 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-600 transition-colors"
        >
          Switch to 3D Universe
        </button>
      </div>
    </div>
  );
}

function useDynamicTheme(record: InstalledThemeRecord): {
  mod: LoadedThemeModule | null;
  error: string | null;
} {
  const [state, setState] = useState<{
    key: string;
    mod: LoadedThemeModule | null;
    error: string | null;
  }>({
    key: '',
    mod: null,
    error: null,
  });

  const targetKey = `${record.id}@${record.version}`;

  useEffect(() => {
    let cancelled = false;
    loadInstalledThemeModule(record)
      .then((loaded) => {
        if (!cancelled) {
          setState({ key: targetKey, mod: loaded, error: null });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setState({
            key: targetKey,
            mod: null,
            error: err instanceof Error ? err.message : 'Could not load theme module.',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [record, targetKey]);

  if (state.key !== targetKey) {
    return { mod: null, error: null };
  }
  return { mod: state.mod, error: state.error };
}

export function DynamicStageTheme({ themeRecord }: { themeRecord: InstalledThemeRecord }) {
  const { mod, error } = useDynamicTheme(themeRecord);

  if (error) {
    return <ThemeFallbackCard themeLabel={themeRecord.label} message={error} />;
  }
  if (!mod) {
    return (
      <div className="pointer-events-none absolute inset-0 bg-[#05040a]" />
    );
  }
  const StageComponent = mod.default;
  return (
    <ThemeErrorBoundary themeId={themeRecord.id} themeLabel={themeRecord.label}>
      <StageComponent />
    </ThemeErrorBoundary>
  );
}

export function DynamicR3FSceneTheme({
  themeRecord,
  sceneProps,
}: {
  themeRecord: InstalledThemeRecord;
  sceneProps: Record<string, unknown>;
}) {
  const { mod, error } = useDynamicTheme(themeRecord);

  if (error || !mod) {
    return null;
  }
  const SceneComponent = mod.default;
  return <SceneComponent {...sceneProps} />;
}

export function DynamicThemeLyricsOverlay({
  themeRecord,
}: {
  themeRecord: InstalledThemeRecord;
}) {
  const { mod, error } = useDynamicTheme(themeRecord);

  if (error || !mod?.LyricsOverlay) {
    return null;
  }
  const OverlayComponent = mod.LyricsOverlay;
  return (
    <ThemeErrorBoundary themeId={`${themeRecord.id}-overlay`} themeLabel={themeRecord.label}>
      <OverlayComponent />
    </ThemeErrorBoundary>
  );
}
