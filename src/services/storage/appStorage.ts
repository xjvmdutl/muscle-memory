import AsyncStorage from '@react-native-async-storage/async-storage';
import { MuscleMemoryState } from '../../types';
import { createDefaultSchedule } from '../../utils/splits';

const STATE_KEY = 'musclememory_state_v1';

export function createInitialState(): MuscleMemoryState {
  return {
    profile: {
      nickname: '회원님',
      heightCm: 174,
      weightKg: 72,
      age: 29,
      sex: 'male',
      goal: 'lean_bulk',
      experience: 'intermediate',
      bodyNotes: '',
      injuries: '',
    },
    selectedPersonaId: 'iron_kim',
    customPersonas: [],
    schedule: createDefaultSchedule(),
    meals: [],
    formAnalyses: [],
    workoutLogs: [],
    chatMessages: [],
    coachMemories: [],
    weeklyReports: [],
    weightLogs: [],
    hasCompletedOnboarding: false,
  };
}

export async function loadAppState(): Promise<MuscleMemoryState> {
  const defaults = createInitialState();
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<MuscleMemoryState>;
    return {
      ...defaults,
      ...parsed,
      profile: {
        ...defaults.profile,
        ...(parsed.profile ?? {}),
      },
      schedule: {
        ...defaults.schedule,
        ...(parsed.schedule ?? {}),
      },
    };
  } catch {
    return defaults;
  }
}

export async function saveAppState(state: MuscleMemoryState): Promise<void> {
  await AsyncStorage.setItem(STATE_KEY, JSON.stringify(state));
}

export function exportBackupJson(state: MuscleMemoryState): string {
  return JSON.stringify(
    {
      app: 'MuscleMemory',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      data: state,
    },
    null,
    2
  );
}

export function parseBackupJson(jsonText: string): MuscleMemoryState {
  const parsed = JSON.parse(jsonText) as {
    app?: string;
    data?: Partial<MuscleMemoryState>;
  };

  if (!parsed || typeof parsed !== 'object' || !parsed.data) {
    throw new Error('올바른 MuscleMemory 백업 JSON 형식이 아닙니다.');
  }

  const defaults = createInitialState();
  return {
    ...defaults,
    ...parsed.data,
    profile: {
      ...defaults.profile,
      ...(parsed.data.profile ?? {}),
    },
    schedule: {
      ...defaults.schedule,
      ...(parsed.data.schedule ?? {}),
    },
  };
}
