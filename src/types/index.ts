export type AIProviderId = 'gemini' | 'openai' | 'anthropic' | 'custom';

export interface AIProviderConfig {
  provider: AIProviderId;
  apiKey: string;
  model: string;
  /** Used when provider === 'custom' (BYOA / OpenAI-compatible agent endpoint) */
  customBaseUrl: string;
  /** Optional custom JSON headers for custom agent endpoints */
  customHeadersJson: string;
  /** Allow offline demo preview when no API key is set */
  demoMode: boolean;
}

export type FitnessGoal = 'bulk' | 'lean_bulk' | 'cut' | 'maintain';
export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';
export type BiologicalSex = 'male' | 'female' | 'unspecified';
export type CoachingIntensity = 'gentle' | 'standard' | 'hardcore';

export interface BodyProfile {
  nickname: string;
  heightCm: number;
  weightKg: number;
  age: number;
  sex: BiologicalSex;
  goal: FitnessGoal;
  experience: ExperienceLevel;
  /** Body proportion / biomechanics notes e.g. "대퇴골이 길고 발목 유연성 부족" */
  bodyNotes: string;
  /** Injuries or pain areas e.g. "오른쪽 어깨 회전근개 불편, 허리 경미한 디스크" */
  injuries: string;
  /** Optional user override for daily macro targets */
  customCalorieTarget?: number;
  customProteinTarget?: number;
  /** Optional goal plan: target weight & duration */
  targetWeightKg?: number;
  planWeeks?: number;
  planStartDate?: string; // YYYY-MM-DD
  planStartWeightKg?: number;
  /** Auto-adjusted daily calorie offset from weekly check-ins (-400 ~ +400) */
  adaptiveCalorieOffset?: number;
  /** PT coaching difficulty / accountability intensity */
  coachingIntensity?: CoachingIntensity;
  /** Active weekly PT push note from last check-in (e.g. catch-up mode) */
  weeklyPushNote?: string;
  /** Extra catch-up sessions prescribed for this week (0 or 1) */
  weeklyExtraSessions?: number;
  lastCheckInDate?: string; // YYYY-MM-DD
}

export interface WeightLog {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg: number;
  weekStart: string; // YYYY-MM-DD
  adherenceRate?: number; // 0-100
  calorieDeltaApplied?: number;
  note?: string;
  createdAt: string;
}

export type MbtiGroup = 'NT' | 'NF' | 'SJ' | 'SP';

export interface TrainerPersona {
  id: string;
  name: string;
  title: string;
  mbti?: string;
  mbtiGroup?: MbtiGroup;
  emoji: string;
  accentColor: string;
  tagline: string;
  toneDescription: string;
  catchphrase: string;
  systemPrompt: string;
  morningCheerTemplates: string[];
  restDayCheerTemplate?: string;
  eveningCheckTemplates: string[];
  isCustom?: boolean;
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface Macros {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface MealEntry {
  id: string;
  date: string; // YYYY-MM-DD
  slot: MealSlot;
  title: string;
  notes?: string;
  imageUri?: string;
  /** Optional "after eating / leftovers" photo so AI estimates actual consumed portion */
  afterImageUri?: string;
  macros: Macros;
  coachFeedback: string;
  createdAt: string;
  isDemo?: boolean;
}

export interface FormCue {
  timestamp: string;
  severity: 'good' | 'caution' | 'fix';
  focus: 'posture' | 'breathing' | 'tempo';
  observation: string;
  correction: string;
}

export interface FormAnalysisRecord {
  id: string;
  date: string; // YYYY-MM-DD
  exerciseName: string;
  videoUri?: string;
  thumbnailUri?: string;
  userNotes?: string;
  overallScore: number; // 0-100
  postureScore: number; // 0-100
  breathingScore: number; // 0-100
  cues: FormCue[];
  breathingGuide: string;
  bodyTailoredTips: string[];
  coachSummary: string;
  analyzedWith: string;
  createdAt: string;
  isDemo?: boolean;
}

/** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type SplitPresetId = 'full_body' | 'upper_lower' | 'ppl' | 'four_day' | 'custom';

export interface PlannedExercise {
  id: string;
  name: string;
  sets: number;
  reps: string;
  breathingTip: string;
  completed?: boolean;
}

export interface DayWorkoutPlan {
  day: DayOfWeek;
  muscleGroup: string;
  exercises: PlannedExercise[];
}

export interface WorkoutSchedule {
  weeklyTargetCount: number;
  preset: SplitPresetId;
  activeDays: DayOfWeek[];
  plansByDay: Record<number, DayWorkoutPlan>;
  reminderEnabled: boolean;
  reminderHour: number;
  reminderMinute: number;
  /** Proactively notify user at their learned breakfast/lunch/dinner times with menu suggestions */
  mealReminderEnabled?: boolean;
}

export interface WorkoutLog {
  id: string;
  date: string; // YYYY-MM-DD
  muscleGroup: string;
  exercises: PlannedExercise[];
  completed: boolean;
  conditionNote?: string;
  wasPivoted?: boolean;
  coachCheer?: string;
  completedAt?: string;
}

export interface ChatAppliedAction {
  kind: 'meal' | 'workout' | 'memory' | 'today_plan' | 'weekly_plan';
  label: string;
  /** Id of the created meal / memory so the user can undo it */
  refId?: string;
  /** JSON snapshot needed to undo schedule / today-routine changes */
  undoData?: string;
  undone?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  personaId: string;
  createdAt: string;
  isDemo?: boolean;
  /** Failed AI call notices — shown but never sent back as history */
  isError?: boolean;
  /** Local proactive check-in from the trainer */
  isCheckIn?: boolean;
  /** User attached a photo (image itself is not persisted) */
  hasImage?: boolean;
  actions?: ChatAppliedAction[];
  suggestions?: string[];
}

export interface CoachMemory {
  id: string;
  fact: string;
  createdAt: string;
}

export interface WeeklyReport {
  id: string;
  weekStart: string;
  weekEnd: string;
  workoutRate: number;
  avgProtein: number;
  avgCalories: number;
  avgFormScore: number | null;
  summary: string;
  highlights: string[];
  nextWeekAction: string;
  createdAt: string;
  personaId: string;
  isDemo?: boolean;
}

export interface MuscleMemoryState {
  profile: BodyProfile;
  selectedPersonaId: string;
  customPersonas: TrainerPersona[];
  schedule: WorkoutSchedule;
  meals: MealEntry[];
  formAnalyses: FormAnalysisRecord[];
  workoutLogs: WorkoutLog[];
  chatMessages: ChatMessage[];
  /** Facts the trainer learned in chat and keeps remembering */
  coachMemories: CoachMemory[];
  weeklyReports: WeeklyReport[];
  weightLogs?: WeightLog[];
  hasCompletedOnboarding: boolean;
}
