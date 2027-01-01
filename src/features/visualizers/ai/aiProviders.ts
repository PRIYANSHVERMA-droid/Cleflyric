import type { AiProviderId } from '@/types/cleflyric';

export interface AiProviderMetadata {
  id: AiProviderId;
  name: string;
  shortName: string;
  badge: string;
  isFreeTierAvailable: boolean;
  keyConsoleUrl: string;
  keyConsoleLabel: string;
  keyPlaceholder: string;
  defaultModel: string;
  recommendedModels: Array<{ value: string; label: string; note: string }>;
  setupSteps: string[];
  description: string;
}

export const AI_PROVIDERS: Record<AiProviderId, AiProviderMetadata> = {
  google: {
    id: 'google',
    name: 'Google AI Studio (Gemini)',
    shortName: 'Google Gemini',
    badge: 'Free Tier Available',
    isFreeTierAvailable: true,
    keyConsoleUrl: 'https://aistudio.google.com/apikey',
    keyConsoleLabel: 'Get Free Google AI Studio Key',
    keyPlaceholder: 'AQ.A... or AIzaSy...',
    defaultModel: 'gemini-3.5-flash-lite',
    recommendedModels: [
      {
        value: 'gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash-Lite (Recommended)',
        note: 'Fastest multimodal Flash-Lite tier for new Google AI Studio keys',
      },
      {
        value: 'gemini-3.6-flash',
        label: 'Gemini 3.6 Flash (Richer Motion & Shaders)',
        note: 'Higher creative detail for bespoke shaders & multi-act visuals',
      },
      {
        value: 'gemini-3.8-flash',
        label: 'Gemini 3.8 Flash (Flagship Flash)',
        note: 'Latest high-intelligence Flash model with rich art direction',
      },
      {
        value: 'gemini-3-flash-preview',
        label: 'Gemini 3 Flash Preview',
        note: 'Balanced preview model with strong coding & vision',
      },
    ],
    setupSteps: [
      'Click "Get Free Google AI Studio Key" below and sign in with your Google account.',
      'Click "Create API key" (no credit card required on the free tier).',
      'Copy your key (starts with AQ. or AIza...) and paste it below — CLEFLYRIC encrypts it locally with your OS keychain.',
    ],
    description:
      'Best starting point for everyone. Free personal tier with vision support so Gemini can see album artwork alongside your lyrics.',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI (ChatGPT API)',
    shortName: 'OpenAI',
    badge: 'Paid API Key',
    isFreeTierAvailable: false,
    keyConsoleUrl: 'https://platform.openai.com/api-keys',
    keyConsoleLabel: 'Open OpenAI API Keys',
    keyPlaceholder: 'sk-proj-...',
    defaultModel: 'gpt-4o-mini',
    recommendedModels: [
      {
        value: 'gpt-4o-mini',
        label: 'GPT-4o mini (Fast & Affordable)',
        note: 'Great balance of speed, cost, and creative Canvas/GLSL code',
      },
      {
        value: 'gpt-4.1-mini',
        label: 'GPT-4.1 mini (Strong Coding)',
        note: 'Sharp code generation & clean audio-reactive shaders',
      },
      {
        value: 'gpt-4o',
        label: 'GPT-4o (Flagship Multimodal)',
        note: 'High creative variety and strong visual reasoning',
      },
    ],
    setupSteps: [
      'Open platform.openai.com/api-keys and sign in to your OpenAI API account.',
      'Click "Create new secret key" (requires API billing credits).',
      'Paste the key starting with sk-... below to store it encrypted on this device.',
    ],
    description:
      'Ideal if you already have OpenAI API credits and want GPT-4o / GPT-4.1 motion graphics generation.',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic (Claude API)',
    shortName: 'Anthropic Claude',
    badge: 'Paid API Key',
    isFreeTierAvailable: false,
    keyConsoleUrl: 'https://console.anthropic.com/settings/keys',
    keyConsoleLabel: 'Open Anthropic Console Keys',
    keyPlaceholder: 'sk-ant-...',
    defaultModel: 'claude-3-5-haiku-latest',
    recommendedModels: [
      {
        value: 'claude-3-5-haiku-latest',
        label: 'Claude 3.5 Haiku (Fast & Cost-Effective)',
        note: 'Fast bespoke motion graphics at low per-song cost',
      },
      {
        value: 'claude-sonnet-4-20250514',
        label: 'Claude Sonnet 4 (Elite Creative Coding)',
        note: 'Exceptional taste, shaders, and graphic motion design',
      },
      {
        value: 'claude-3-7-sonnet-latest',
        label: 'Claude 3.7 Sonnet',
        note: 'Rich layered aesthetics and clean JavaScript',
      },
    ],
    setupSteps: [
      'Open console.anthropic.com/settings/keys and sign in.',
      'Click "Create Key" (requires Anthropic API credits).',
      'Paste the key starting with sk-ant-... below to store it encrypted locally.',
    ],
    description:
      'Outstanding for bespoke artistic direction, graphic design aesthetics, and ultra-clean procedural code.',
  },
};

export const AI_PROVIDER_LIST: AiProviderMetadata[] = [
  AI_PROVIDERS.google,
  AI_PROVIDERS.openai,
  AI_PROVIDERS.anthropic,
];
