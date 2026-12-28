import * as React from 'react';
import * as ReactDOM from 'react-dom';
import * as ReactJsxRuntime from 'react/jsx-runtime';
import * as FramerMotion from 'framer-motion';
import * as THREE from 'three';
import * as ReactThreeFiber from '@react-three/fiber';
import * as ReactThreePostprocessing from '@react-three/postprocessing';
import * as StoreModule from '@/store/useCleflyricStore';
import * as ElectronBridgeModule from '@/services/electronBridge';
import * as UseSyncedLyricIndexModule from '@/hooks/useSyncedLyricIndex';
import * as UseLyricsQueryModule from '@/hooks/useLyricsQuery';
import * as UseStageSettingsModule from '@/hooks/useStageSettings';
import * as AudioAnalyserModule from '@/utils/audioAnalyser';
import * as PlaybackClockModule from '@/utils/playbackClock';
import * as LyricTimelineModule from '@/utils/lyricTimeline';
import * as StarBeatModule from '@/utils/starBeat';
import * as DjAudioEngineModule from '@/utils/djAudioEngine';
import * as GlyphViewportModule from '@/features/lyrics/glyphViewport';
import * as GlassToastModule from '@/components/liquid-glass/glass-toast';
import * as ThemeAssetsModule from '@/utils/themeAssets';

function withDefault<T extends Record<string, unknown>>(mod: T): T & { default: unknown } {
  const existingDefault = 'default' in mod ? mod.default : undefined;
  return {
    ...mod,
    default: existingDefault ?? mod,
  };
}

declare global {
  var __CLEFLYRIC_RUNTIME__: Readonly<Record<string, unknown>> | undefined;
}

let initialized = false;

export function initThemeRuntime(): void {
  if (initialized) return;
  initialized = true;

  const runtime: Record<string, unknown> = {
    react: withDefault(React),
    'react/jsx-runtime': withDefault(ReactJsxRuntime),
    'react-dom': withDefault(ReactDOM),
    'framer-motion': withDefault(FramerMotion),
    three: withDefault(THREE),
    '@react-three/fiber': withDefault(ReactThreeFiber),
    '@react-three/postprocessing': withDefault(ReactThreePostprocessing),
    '@/store/useCleflyricStore': StoreModule,
    '@/services/electronBridge': ElectronBridgeModule,
    '@/hooks/useSyncedLyricIndex': UseSyncedLyricIndexModule,
    '@/hooks/useLyricsQuery': UseLyricsQueryModule,
    '@/hooks/useStageSettings': UseStageSettingsModule,
    '@/utils/audioAnalyser': AudioAnalyserModule,
    '@/utils/playbackClock': PlaybackClockModule,
    '@/utils/lyricTimeline': LyricTimelineModule,
    '@/utils/starBeat': StarBeatModule,
    '@/utils/djAudioEngine': DjAudioEngineModule,
    '@/features/lyrics/glyphViewport': GlyphViewportModule,
    '@/components/liquid-glass/glass-toast': GlassToastModule,
    '@/utils/themeAssets': ThemeAssetsModule,
  };

  globalThis.__CLEFLYRIC_RUNTIME__ = Object.freeze(runtime);
}
