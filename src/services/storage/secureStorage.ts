import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { AIProviderConfig, AIProviderId } from '../../types';

const AI_CONFIG_KEY = 'musclememory_ai_config_v1';

export const DEFAULT_MODELS: Record<AIProviderId, string> = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-sonnet-4-20250514',
  custom: 'default',
};

/**
 * Gemini models Google has retired (or closed to new users). Saved configs that still
 * point at them are moved to a current free-tier model so calls don't fail with 404.
 */
const RETIRED_GEMINI_MODELS: Record<string, string> = {
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-2.5-pro': 'gemini-3.8-flash',
  'gemini-2.0-flash': 'gemini-3.5-flash-lite',
  'gemini-2.0-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-3.5-flash': 'gemini-3.6-flash',
};

export function migrateGeminiModel(model: string): string {
  const trimmed = model.trim();
  return RETIRED_GEMINI_MODELS[trimmed] ?? trimmed;
}

export function createDefaultAIConfig(): AIProviderConfig {
  const envProvider = (process.env.EXPO_PUBLIC_AI_PROVIDER as AIProviderId | undefined) ?? 'gemini';
  const envKey = process.env.EXPO_PUBLIC_AI_API_KEY ?? '';
  const envModel = process.env.EXPO_PUBLIC_AI_MODEL ?? DEFAULT_MODELS[envProvider] ?? DEFAULT_MODELS.gemini;
  const envCustomUrl = process.env.EXPO_PUBLIC_CUSTOM_AGENT_URL ?? '';

  return {
    provider: envProvider,
    apiKey: envKey,
    model: envModel,
    customBaseUrl: envCustomUrl,
    customHeadersJson: '',
    // Enable demo mode out of the box when no API key is preconfigured so users can try immediately
    demoMode: !envKey && !envCustomUrl,
  };
}

export async function loadAIConfig(): Promise<AIProviderConfig> {
  const fallback = createDefaultAIConfig();
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        raw = window.localStorage.getItem(AI_CONFIG_KEY);
      }
    } else {
      raw = await SecureStore.getItemAsync(AI_CONFIG_KEY);
    }

    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AIProviderConfig>;
    const merged = { ...fallback, ...parsed };
    if (merged.provider === 'gemini') {
      merged.model = migrateGeminiModel(merged.model || DEFAULT_MODELS.gemini);
    }
    return merged;
  } catch {
    return fallback;
  }
}

export async function saveAIConfig(config: AIProviderConfig): Promise<void> {
  const serialized = JSON.stringify(config);
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AI_CONFIG_KEY, serialized);
    }
    return;
  }
  await SecureStore.setItemAsync(AI_CONFIG_KEY, serialized);
}

export async function clearAIConfig(): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(AI_CONFIG_KEY);
    }
    return;
  }
  await SecureStore.deleteItemAsync(AI_CONFIG_KEY);
}
