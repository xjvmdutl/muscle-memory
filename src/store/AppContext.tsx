import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  AIProviderConfig,
  BodyProfile,
  ChatMessage,
  CoachMemory,
  FormAnalysisRecord,
  MealEntry,
  MuscleMemoryState,
  PlannedExercise,
  TrainerPersona,
  WeeklyReport,
  WeightLog,
  WorkoutLog,
  WorkoutSchedule,
} from '../types';
import { BUILT_IN_PERSONAS, getPersonaById } from '../personas/builtInPersonas';
import {
  createInitialState,
  exportBackupJson,
  loadAppState,
  parseBackupJson,
  saveAppState,
} from '../services/storage/appStorage';
import {
  createDefaultAIConfig,
  loadAIConfig,
  saveAIConfig,
} from '../services/storage/secureStorage';
import { createId, formatDateKey } from '../utils/date';
import { buildPlansFromPreset, getSuggestedDays } from '../utils/splits';
import { WeeklyCheckInEvaluation } from '../utils/weeklyPlan';

interface AppContextValue {
  isHydrated: boolean;
  state: MuscleMemoryState;
  aiConfig: AIProviderConfig;
  activePersona: TrainerPersona;
  allPersonas: TrainerPersona[];
  updateAIConfig: (next: Partial<AIProviderConfig>) => Promise<void>;
  updateProfile: (next: Partial<BodyProfile>) => void;
  selectPersona: (personaId: string) => void;
  upsertCustomPersona: (persona: TrainerPersona) => void;
  deleteCustomPersona: (personaId: string) => void;
  updateSchedule: (next: WorkoutSchedule) => void;
  addMeal: (meal: MealEntry) => void;
  deleteMeal: (mealId: string) => void;
  addFormAnalysis: (record: FormAnalysisRecord) => void;
  deleteFormAnalysis: (id: string) => void;
  upsertWorkoutLog: (log: WorkoutLog) => void;
  toggleTodayExercise: (dateKey: string, exerciseId: string, fallbackMuscle: string, fallbackExercises: PlannedExercise[]) => void;
  toggleWorkoutCompleted: (dateKey: string, muscleGroup: string, exercises: PlannedExercise[], coachCheer?: string) => void;
  addChatMessage: (message: ChatMessage) => void;
  clearChat: () => void;
  updateChatMessage: (id: string, patch: Partial<ChatMessage>) => void;
  addCoachMemory: (memory: CoachMemory) => void;
  deleteCoachMemory: (id: string) => void;
  addWeeklyReport: (report: WeeklyReport) => void;
  applyWeeklyCheckIn: (evalResult: WeeklyCheckInEvaluation, addExtraDay?: boolean) => void;
  completeOnboarding: () => void;
  exportBackup: () => string;
  importBackup: (jsonText: string) => void;
  resetAllData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isHydrated, setIsHydrated] = useState(false);
  const [state, setState] = useState<MuscleMemoryState>(() => createInitialState());
  const [aiConfig, setAIConfig] = useState<AIProviderConfig>(() => createDefaultAIConfig());

  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedState, loadedConfig] = await Promise.all([
        loadAppState(),
        loadAIConfig(),
      ]);
      if (!active) return;
      setState(loadedState);
      setAIConfig(loadedConfig);
      setIsHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Auto-persist app state locally (zero server cost!)
  useEffect(() => {
    if (!isHydrated) return;
    const timer = setTimeout(() => {
      saveAppState(state).catch(() => {});
    }, 150);
    return () => clearTimeout(timer);
  }, [state, isHydrated]);

  const updateAIConfig = useCallback(async (partial: Partial<AIProviderConfig>) => {
    setAIConfig((prev) => {
      const merged = { ...prev, ...partial };
      saveAIConfig(merged).catch(() => {});
      return merged;
    });
  }, []);

  const updateProfile = useCallback((partial: Partial<BodyProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...partial },
    }));
  }, []);

  const selectPersona = useCallback((personaId: string) => {
    setState((prev) => ({ ...prev, selectedPersonaId: personaId }));
  }, []);

  const upsertCustomPersona = useCallback((persona: TrainerPersona) => {
    setState((prev) => {
      const exists = prev.customPersonas.some((p) => p.id === persona.id);
      const customPersonas = exists
        ? prev.customPersonas.map((p) => (p.id === persona.id ? { ...persona, isCustom: true } : p))
        : [...prev.customPersonas, { ...persona, isCustom: true }];
      return {
        ...prev,
        customPersonas,
        selectedPersonaId: persona.id,
      };
    });
  }, []);

  const deleteCustomPersona = useCallback((personaId: string) => {
    setState((prev) => {
      const customPersonas = prev.customPersonas.filter((p) => p.id !== personaId);
      const selectedPersonaId =
        prev.selectedPersonaId === personaId ? BUILT_IN_PERSONAS[0].id : prev.selectedPersonaId;
      return { ...prev, customPersonas, selectedPersonaId };
    });
  }, []);

  const updateSchedule = useCallback((schedule: WorkoutSchedule) => {
    setState((prev) => ({ ...prev, schedule }));
  }, []);

  const addMeal = useCallback((meal: MealEntry) => {
    setState((prev) => ({
      ...prev,
      meals: [meal, ...prev.meals],
    }));
  }, []);

  const deleteMeal = useCallback((mealId: string) => {
    setState((prev) => ({
      ...prev,
      meals: prev.meals.filter((m) => m.id !== mealId),
    }));
  }, []);

  const addFormAnalysis = useCallback((record: FormAnalysisRecord) => {
    setState((prev) => ({
      ...prev,
      formAnalyses: [record, ...prev.formAnalyses],
    }));
  }, []);

  const deleteFormAnalysis = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      formAnalyses: prev.formAnalyses.filter((f) => f.id !== id),
    }));
  }, []);

  const upsertWorkoutLog = useCallback((log: WorkoutLog) => {
    setState((prev) => {
      const idx = prev.workoutLogs.findIndex((l) => l.date === log.date);
      const workoutLogs =
        idx >= 0
          ? prev.workoutLogs.map((l, i) => (i === idx ? log : l))
          : [log, ...prev.workoutLogs];
      return { ...prev, workoutLogs };
    });
  }, []);

  const toggleTodayExercise = useCallback(
    (
      dateKey: string,
      exerciseId: string,
      fallbackMuscle: string,
      fallbackExercises: PlannedExercise[]
    ) => {
      setState((prev) => {
        const existing = prev.workoutLogs.find((l) => l.date === dateKey);
        const baseExercises = existing?.exercises ?? fallbackExercises;
        const nextExercises = baseExercises.map((ex) =>
          ex.id === exerciseId ? { ...ex, completed: !ex.completed } : ex
        );
        const allDone = nextExercises.length > 0 && nextExercises.every((e) => e.completed);
        const nextLog: WorkoutLog = {
          id: existing?.id ?? `wlog_${dateKey}`,
          date: dateKey,
          muscleGroup: existing?.muscleGroup ?? fallbackMuscle,
          exercises: nextExercises,
          completed: allDone || Boolean(existing?.completed),
          conditionNote: existing?.conditionNote,
          wasPivoted: existing?.wasPivoted,
          coachCheer: existing?.coachCheer,
          completedAt: allDone ? new Date().toISOString() : existing?.completedAt,
        };
        const workoutLogs = existing
          ? prev.workoutLogs.map((l) => (l.date === dateKey ? nextLog : l))
          : [nextLog, ...prev.workoutLogs];
        return { ...prev, workoutLogs };
      });
    },
    []
  );

  const toggleWorkoutCompleted = useCallback(
    (
      dateKey: string,
      muscleGroup: string,
      exercises: PlannedExercise[],
      coachCheer?: string
    ) => {
      setState((prev) => {
        const existing = prev.workoutLogs.find((l) => l.date === dateKey);
        const nextCompleted = !existing?.completed;
        const nextExercises = (existing?.exercises ?? exercises).map((ex) => ({
          ...ex,
          completed: nextCompleted,
        }));
        const nextLog: WorkoutLog = {
          id: existing?.id ?? `wlog_${dateKey}`,
          date: dateKey || formatDateKey(),
          muscleGroup: existing?.muscleGroup ?? muscleGroup,
          exercises: nextExercises,
          completed: nextCompleted,
          conditionNote: existing?.conditionNote,
          wasPivoted: existing?.wasPivoted,
          coachCheer: coachCheer ?? existing?.coachCheer,
          completedAt: nextCompleted ? new Date().toISOString() : undefined,
        };
        const workoutLogs = existing
          ? prev.workoutLogs.map((l) => (l.date === dateKey ? nextLog : l))
          : [nextLog, ...prev.workoutLogs];
        return { ...prev, workoutLogs };
      });
    },
    []
  );

  const addChatMessage = useCallback((message: ChatMessage) => {
    setState((prev) => ({
      ...prev,
      chatMessages: [...prev.chatMessages, message],
    }));
  }, []);

  const clearChat = useCallback(() => {
    setState((prev) => ({ ...prev, chatMessages: [] }));
  }, []);

  const updateChatMessage = useCallback((id: string, patch: Partial<ChatMessage>) => {
    setState((prev) => ({
      ...prev,
      chatMessages: prev.chatMessages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  }, []);

  const addCoachMemory = useCallback((memory: CoachMemory) => {
    setState((prev) => {
      const existing = prev.coachMemories ?? [];
      if (existing.some((m) => m.fact === memory.fact)) return prev;
      return { ...prev, coachMemories: [memory, ...existing].slice(0, 40) };
    });
  }, []);

  const deleteCoachMemory = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      coachMemories: (prev.coachMemories ?? []).filter((m) => m.id !== id),
    }));
  }, []);

  const addWeeklyReport = useCallback((report: WeeklyReport) => {
    setState((prev) => {
      const rest = prev.weeklyReports.filter((r) => r.weekStart !== report.weekStart);
      return {
        ...prev,
        weeklyReports: [report, ...rest].slice(0, 12),
      };
    });
  }, []);

  const applyWeeklyCheckIn = useCallback(
    (evalResult: WeeklyCheckInEvaluation, addExtraDay: boolean = false) => {
      const todayKey = formatDateKey();
      setState((prev) => {
        const nextLog: WeightLog = {
          id: createId('wt'),
          date: todayKey,
          weightKg: evalResult.newWeightKg,
          weekStart: evalResult.weekStart,
          adherenceRate: evalResult.adherenceRate,
          calorieDeltaApplied: evalResult.recommendedCalorieDelta,
          note: evalResult.pushNote,
          createdAt: new Date().toISOString(),
        };
        const priorLogs = (prev.weightLogs ?? []).filter(
          (w) => w.weekStart !== evalResult.weekStart
        );
        const weightLogs = [nextLog, ...priorLogs].slice(0, 24);

        let nextSchedule = prev.schedule;
        if (
          addExtraDay &&
          evalResult.recommendedExtraSessions > 0 &&
          prev.schedule.weeklyTargetCount < 6
        ) {
          const nextCount = Math.min(
            6,
            prev.schedule.weeklyTargetCount + evalResult.recommendedExtraSessions
          );
          const nextDays = getSuggestedDays(nextCount);
          nextSchedule = {
            ...prev.schedule,
            weeklyTargetCount: nextCount,
            activeDays: nextDays,
            plansByDay: buildPlansFromPreset(prev.schedule.preset, nextDays),
          };
        }

        return {
          ...prev,
          schedule: nextSchedule,
          weightLogs,
          profile: {
            ...prev.profile,
            weightKg: evalResult.newWeightKg,
            coachingIntensity: evalResult.intensity,
            adaptiveCalorieOffset: evalResult.nextAdaptiveOffset,
            weeklyPushNote: evalResult.pushNote,
            weeklyExtraSessions: evalResult.recommendedExtraSessions,
            lastCheckInDate: todayKey,
          },
        };
      });
    },
    []
  );

  const completeOnboarding = useCallback(() => {
    setState((prev) => ({ ...prev, hasCompletedOnboarding: true }));
  }, []);

  const exportBackup = useCallback(() => exportBackupJson(state), [state]);

  const importBackup = useCallback((jsonText: string) => {
    const restored = parseBackupJson(jsonText);
    setState(restored);
  }, []);

  const resetAllData = useCallback(() => {
    setState(createInitialState());
  }, []);

  const allPersonas = useMemo(
    () => [...BUILT_IN_PERSONAS, ...state.customPersonas],
    [state.customPersonas]
  );

  const activePersona = useMemo(
    () => getPersonaById(state.selectedPersonaId, state.customPersonas),
    [state.selectedPersonaId, state.customPersonas]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      isHydrated,
      state,
      aiConfig,
      activePersona,
      allPersonas,
      updateAIConfig,
      updateProfile,
      selectPersona,
      upsertCustomPersona,
      deleteCustomPersona,
      updateSchedule,
      addMeal,
      deleteMeal,
      addFormAnalysis,
      deleteFormAnalysis,
      upsertWorkoutLog,
      toggleTodayExercise,
      toggleWorkoutCompleted,
      addChatMessage,
      clearChat,
      updateChatMessage,
      addCoachMemory,
      deleteCoachMemory,
      addWeeklyReport,
      applyWeeklyCheckIn,
      completeOnboarding,
      exportBackup,
      importBackup,
      resetAllData,
    }),
    [
      isHydrated,
      state,
      aiConfig,
      activePersona,
      allPersonas,
      updateAIConfig,
      updateProfile,
      selectPersona,
      upsertCustomPersona,
      deleteCustomPersona,
      updateSchedule,
      addMeal,
      deleteMeal,
      addFormAnalysis,
      deleteFormAnalysis,
      upsertWorkoutLog,
      toggleTodayExercise,
      toggleWorkoutCompleted,
      addChatMessage,
      clearChat,
      updateChatMessage,
      addCoachMemory,
      deleteCoachMemory,
      addWeeklyReport,
      applyWeeklyCheckIn,
      completeOnboarding,
      exportBackup,
      importBackup,
      resetAllData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
