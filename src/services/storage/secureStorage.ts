import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { AIProviderConfig, AIProviderId } from '../../types';

const AI_CONFIG_KEY = 'musclememory_ai_config_v1';

export const DEFAULT_MODELS: Record<AIProviderId, string> = {
  gemini: 'gemini-2.5-flash',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-sonnet-4-20250514',
  custom: 'default',
};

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
    return {
      ...fallback,
      ...parsed,
    };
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
