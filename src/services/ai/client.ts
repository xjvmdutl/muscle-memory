import {
  AIProviderConfig,
  ChatMessage,
  FormCue,
  Macros,
  MealSlot,
  MuscleMemoryState,
  PlannedExercise,
  TrainerPersona,
  WeeklyReport,
} from '../../types';
import { createId, formatDateKey, getCurrentWeekRange, getDayOfWeek } from '../../utils/date';
import { extractJsonObject } from '../../utils/jsonParser';
import { buildMuscleMemoryContext } from '../../utils/memoryBuilder';
import {
  buildChatHistory,
  buildCoachActionInstructions,
  parseCoachReply,
  ParsedCoachReply,
  visibleStreamText,
} from '../../utils/coachChat';
import { calculateMacroTargets, remainingMacros, sumMacros } from '../../utils/nutrition';
import {
  buildProactiveMealRecommendation,
  formatHourMinute,
  learnMealTimePatterns,
} from '../../utils/mealPattern';
import { prepareVideoForAI, readUriAsBase64 } from '../video/frameExtractor';
import {
  buildDemoChatReply,
  buildDemoFormAnalysis,
  buildDemoMealAnalysis,
  buildDemoPivotWorkout,
} from './demoFallback';
import { callAnthropic } from './providers/anthropic';
import { callCustomAgent } from './providers/customAgent';
import { callGemini } from './providers/gemini';
import { callOpenAI } from './providers/openai';
import { AICompletionRequest, AICompletionResponse, MediaAttachment } from './types';

export function isAIConfigured(config: AIProviderConfig): boolean {
  if (config.provider === 'custom') {
    return Boolean(config.customBaseUrl.trim());
  }
  return Boolean(config.apiKey.trim());
}

export async function runAICompletion(
  config: AIProviderConfig,
  req: AICompletionRequest
): Promise<AICompletionResponse> {
  switch (config.provider) {
    case 'gemini':
      return callGemini(config, req);
    case 'openai':
      return callOpenAI(config, req);
    case 'anthropic':
      return callAnthropic(config, req);
    case 'custom':
      return callCustomAgent(config, req);
    default:
      throw new Error(`지원하지 않는 프로바이더입니다: ${String(config.provider)}`);
  }
}

export async function testAIConnection(
  config: AIProviderConfig,
  persona: TrainerPersona
): Promise<{ ok: boolean; message: string; providerLabel?: string }> {
  try {
    const res = await runAICompletion(config, {
      systemPrompt: persona.systemPrompt,
      userPrompt: '연결 테스트입니다. 캐릭터 말투로 짧게 한 문장 인사해주세요.',
      temperature: 0.7,
      maxTokens: 120,
    });
    return {
      ok: true,
      message: res.text,
      providerLabel: res.providerLabel,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : '알 수 없는 연결 오류',
    };
  }
}

export async function analyzeMealWithAI(params: {
  config: AIProviderConfig;
  state: MuscleMemoryState;
  persona: TrainerPersona;
  slot: MealSlot;
  description: string;
  imageUri?: string;
  afterImageUri?: string;
}): Promise<{
  title: string;
  macros: Macros;
  coachFeedback: string;
  isDemo: boolean;
}> {
  if (params.config.demoMode || !isAIConfigured(params.config)) {
    const demo = buildDemoMealAnalysis({
      slot: params.slot,
      description: params.description,
      hasPhoto: Boolean(params.imageUri),
      hasAfterPhoto: Boolean(params.afterImageUri),
      persona: params.persona,
    });
    return { ...demo, isDemo: true };
  }

  const attachments: MediaAttachment[] = [];
  if (params.imageUri) {
    const encoded = await readUriAsBase64(params.imageUri);
    attachments.push({
      kind: 'image',
      mimeType: encoded.mimeType.startsWith('image/') ? encoded.mimeType : 'image/jpeg',
      base64: encoded.base64,
      label: params.afterImageUri ? '먹기 전 음식 사진' : '식단 사진',
    });
  }
  if (params.afterImageUri) {
    const encoded = await readUriAsBase64(params.afterImageUri);
    attachments.push({
      kind: 'image',
      mimeType: encoded.mimeType.startsWith('image/') ? encoded.mimeType : 'image/jpeg',
      base64: encoded.base64,
      label: '먹은 후(잔반) 사진',
    });
  }

  const hasBeforeAfter = Boolean(params.imageUri && params.afterImageUri);
  const memory = buildMuscleMemoryContext(params.state);
  const systemPrompt = `${params.persona.systemPrompt}

${memory}

반드시 아래 JSON 형식으로만 응답하세요(추가 설명 금지):
{
  "title": "음식 이름 요약 (한국어, 25자 이내)",
  "calories": 숫자(실제 섭취한 kcal),
  "protein": 숫자(실제 섭취한 단백질 g),
  "carbs": 숫자(실제 섭취한 탄수화물 g),
  "fat": 숫자(실제 섭취한 지방 g),
  "coachFeedback": "트레이너 캐릭터 말투로 2~3문장 식단 평가 및 다음 끼니 보완 팁"
}`;

  const portionInstruction = hasBeforeAfter
    ? '첫 번째 사진은 [먹기 전], 두 번째 사진은 [먹은 후(잔반)]입니다. 두 사진을 비교해 각 음식을 실제로 얼마나 먹었는지(예: 밥 60%, 고기 100%, 반찬 70%) 추정한 뒤, 남긴 양을 제외한 "실제 섭취량" 기준으로 칼로리와 탄·단·지를 계산하고 피드백에 실제 섭취 비율도 짧게 언급해주세요.'
    : '위 식단의 칼로리와 탄수화물/단백질/지방을 현실적으로 추정하고 캐릭터 말투로 코칭해주세요.';

  const userPrompt = `끼니: ${params.slot}
입력 내용: ${params.description || (hasBeforeAfter ? '먹기 전·후 사진 2장을 비교해 실제 섭취량을 분석해주세요.' : '첨부된 식단 사진을 분석해주세요.')}
${portionInstruction}`;

  const res = await runAICompletion(params.config, {
    systemPrompt,
    userPrompt,
    attachments,
    expectJson: true,
    maxTokens: 700,
  });

  const parsed = extractJsonObject<{
    title?: string;
    calories?: number;
    protein?: number;
    carbs?: number;
    fat?: number;
    coachFeedback?: string;
  }>(res.text);

  if (!parsed) {
    return {
      title: params.description || '기록된 식단',
      macros: { calories: 500, protein: 28, carbs: 55, fat: 15 },
      coachFeedback: res.text,
      isDemo: false,
    };
  }

  return {
    title: parsed.title?.trim() || params.description || '기록된 식단',
    macros: {
      calories: Math.max(0, Math.round(Number(parsed.calories) || 0)),
      protein: Math.max(0, Math.round(Number(parsed.protein) || 0)),
      carbs: Math.max(0, Math.round(Number(parsed.carbs) || 0)),
      fat: Math.max(0, Math.round(Number(parsed.fat) || 0)),
    },
    coachFeedback: parsed.coachFeedback?.trim() || '식단 기록 완료!',
    isDemo: false,
  };
}

export async function suggestNextMealWithAI(params: {
  config: AIProviderConfig;
  state: MuscleMemoryState;
  persona: TrainerPersona;
  dateKey: string;
}): Promise<{ text: string; isDemo: boolean }> {
  const targets = calculateMacroTargets(
    params.state.profile,
    params.state.schedule.weeklyTargetCount
  );
  const todayMeals = params.state.meals.filter((m) => m.date === params.dateKey);
  const consumed = sumMacros(todayMeals);
  const rem = remainingMacros(targets, consumed);
  const proactive = buildProactiveMealRecommendation({
    allMeals: params.state.meals,
    todayMeals,
    targets,
    persona: params.persona,
  });

  if (params.config.demoMode || !isAIConfigured(params.config)) {
    const freqLine =
      proactive.frequentFoods.length > 0
        ? `\n평소 자주 드신 메뉴 참고: ${proactive.frequentFoods.join(', ')}`
        : '';
    return {
      text: `${proactive.personaPitch}${freqLine}\n\n대안 메뉴: 연어 포케 볼(소스 절반) 또는 편의점 닭가슴살 1팩 + 햇반 + 삶은 계란 2개\n(API 키 연결 시 축적된 식단 기록을 AI가 더 정밀 분석해 추천해드려요!)`,
      isDemo: true,
    };
  }

  const patternsText = learnMealTimePatterns(params.state.meals)
    .map(
      (p) =>
        `${p.label} ${formatHourMinute(p.hour, p.minute)}(${
          p.isLearned ? `기록 ${p.sampleCount}회 학습` : '기본값'
        })`
    )
    .join(', ');

  const memory = buildMuscleMemoryContext(params.state, params.dateKey);
  const res = await runAICompletion(params.config, {
    systemPrompt: `${params.persona.systemPrompt}\n\n${memory}`,
    userPrompt: `사용자의 학습된 식사 시간 패턴: ${patternsText}
자주 먹은 음식 이력: ${proactive.frequentFoods.join(', ') || '아직 축적 중'}
다가오는 끼니: ${proactive.slotLabel} (${proactive.scheduledTimeText})
오늘 남은 목표 영양소: ${rem.calories}kcal (단백질 ${rem.protein}g, 탄수화물 ${rem.carbs}g, 지방 ${rem.fat}g).

사용자의 식사 시간에 맞춰 "오늘은 닭가슴살 OOg이랑 햇반 O개 먹을 때야!"처럼 **구체적인 음식과 정확한 그램(g)/개수 분량**을 포함해 2가지 메뉴를 캐릭터 말투로 역추천해주세요.`,
    maxTokens: 650,
  });

  return { text: res.text, isDemo: false };
}

export async function analyzeWorkoutFormWithAI(params: {
  config: AIProviderConfig;
  state: MuscleMemoryState;
  persona: TrainerPersona;
  exerciseName: string;
  videoUri?: string;
  durationMs?: number;
  userNotes?: string;
}): Promise<{
  overallScore: number;
  postureScore: number;
  breathingScore: number;
  cues: FormCue[];
  breathingGuide: string;
  bodyTailoredTips: string[];
  coachSummary: string;
  thumbnailUri?: string;
  analyzedWith: string;
  isDemo: boolean;
}> {
  const preferNativeVideo = params.config.provider === 'gemini';
  let extractedThumbnail: string | undefined;
  let attachments: MediaAttachment[] = [];
  let modeLabel = '텍스트 기반';

  if (params.videoUri) {
    try {
      const prepared = await prepareVideoForAI({
        videoUri: params.videoUri,
        durationMs: params.durationMs,
        preferNativeVideo: preferNativeVideo && !params.config.demoMode,
        frameCount: 6,
      });
      extractedThumbnail = prepared.thumbnailUri;
      attachments = prepared.attachments;
      modeLabel =
        prepared.mode === 'native_video'
          ? '네이티브 영상 분석'
          : `키프레임 ${prepared.frameCount}장 분석`;
    } catch {
      modeLabel = '텍스트 폴백';
    }
  }

  if (params.config.demoMode || !isAIConfigured(params.config)) {
    const demo = buildDemoFormAnalysis({
      exerciseName: params.exerciseName,
      bodyNotes: params.state.profile.bodyNotes,
      injuries: params.state.profile.injuries,
      persona: params.persona,
    });
    return {
      ...demo,
      thumbnailUri: extractedThumbnail,
      analyzedWith: `데모 모드 (${modeLabel})`,
      isDemo: true,
    };
  }

  const memory = buildMuscleMemoryContext(params.state);
  const systemPrompt = `${params.persona.systemPrompt}

${memory}

당신은 운동 영상/키프레임을 보고 **자세(관절 정렬, 무게중심, 가동범위)**와 **호흡(들숨 복압 브레이싱, 발살바 유지, 날숨 타이밍)**을 사용자의 체형·부상 이력에 맞춰 코칭하는 전문 트레이너입니다.
반드시 아래 JSON 형식으로만 응답하세요:
{
  "overallScore": 0~100 숫자,
  "postureScore": 0~100 숫자,
  "breathingScore": 0~100 숫자,
  "cues": [
    {
      "timestamp": "0:02",
      "severity": "good" | "caution" | "fix",
      "focus": "posture" | "breathing" | "tempo",
      "observation": "관찰된 동작/호흡 특징",
      "correction": "즉시 적용할 구체적 교정 큐"
    }
  ],
  "breathingGuide": "이 운동에 맞는 들숨-복압-날숨 1줄 리듬 가이드",
  "bodyTailoredTips": ["사용자 체형/부상 이력 맞춤 팁 1", "맞춤 팁 2"],
  "coachSummary": "트레이너 캐릭터 말투로 2~3문장 핵심 총평"
}`;

  const userPrompt = `운동 종목: ${params.exerciseName}
사용자 메모/불편감: ${params.userNotes || '없음'}
첨부된 운동 영상(${modeLabel})을 분석해서 자세와 호흡 위주로 내 몸에 맞는 맞춤 티칭을 JSON으로 작성해주세요.`;

  const res = await runAICompletion(params.config, {
    systemPrompt,
    userPrompt,
    attachments,
    expectJson: true,
    maxTokens: 1500,
    temperature: 0.4,
  });

  const parsed = extractJsonObject<{
    overallScore?: number;
    postureScore?: number;
    breathingScore?: number;
    cues?: FormCue[];
    breathingGuide?: string;
    bodyTailoredTips?: string[];
    coachSummary?: string;
  }>(res.text);

  if (!parsed) {
    return {
      overallScore: 78,
      postureScore: 78,
      breathingScore: 75,
      cues: [
        {
          timestamp: '전체',
          severity: 'caution',
          focus: 'posture',
          observation: '상세 분석 텍스트가 반환되었습니다.',
          correction: res.text.slice(0, 260),
        },
      ],
      breathingGuide: '하강 전 코로 360도 복압 세팅 → 전환점 유지 → 상승 후반 힘차게 날숨',
      bodyTailoredTips: ['다음 촬영 시 측면 45도 각도에서 전신이 보이게 촬영하면 더 정밀합니다.'],
      coachSummary: res.text,
      thumbnailUri: extractedThumbnail,
      analyzedWith: `${res.providerLabel} · ${modeLabel}`,
      isDemo: false,
    };
  }

  return {
    overallScore: Math.min(100, Math.max(0, Math.round(Number(parsed.overallScore) || 80))),
    postureScore: Math.min(100, Math.max(0, Math.round(Number(parsed.postureScore) || 80))),
    breathingScore: Math.min(100, Math.max(0, Math.round(Number(parsed.breathingScore) || 78))),
    cues: Array.isArray(parsed.cues) && parsed.cues.length > 0 ? parsed.cues : [],
    breathingGuide:
      parsed.breathingGuide?.trim() ||
      '하강 전 복압 브레이싱 → 전환점 유지 → 상승 후반부 날숨',
    bodyTailoredTips: Array.isArray(parsed.bodyTailoredTips)
      ? parsed.bodyTailoredTips.filter(Boolean)
      : [],
    coachSummary: parsed.coachSummary?.trim() || '좋은 시도였습니다!',
    thumbnailUri: extractedThumbnail,
    analyzedWith: `${res.providerLabel} · ${modeLabel}`,
    isDemo: false,
  };
}

export async function pivotTodayWorkoutWithAI(params: {
  config: AIProviderConfig;
  state: MuscleMemoryState;
  persona: TrainerPersona;
  todayMuscleGroup: string;
  conditionNote: string;
}): Promise<{
  muscleGroup: string;
  coachMessage: string;
  exercises: PlannedExercise[];
  isDemo: boolean;
}> {
  if (params.config.demoMode || !isAIConfigured(params.config)) {
    const demo = buildDemoPivotWorkout({
      muscleGroup: params.todayMuscleGroup,
      condition: params.conditionNote,
      persona: params.persona,
    });
    return { ...demo, isDemo: true };
  }

  const memory = buildMuscleMemoryContext(params.state);
  const systemPrompt = `${params.persona.systemPrompt}

${memory}

사용자의 오늘 컨디션/통증에 맞춰 부상 없이 수행할 수 있도록 오늘 루틴을 안전하게 조절하세요.
반드시 아래 JSON 형식으로만 응답하세요:
{
  "muscleGroup": "조절된 오늘 부위 제목",
  "coachMessage": "캐릭터 말투로 컨디션 공감 + 조절 이유 2문장",
  "exercises": [
    {
      "name": "운동명",
      "sets": 3,
      "reps": "10~12회",
      "breathingTip": "호흡 팁 1줄"
    }
  ]
}`;

  const res = await runAICompletion(params.config, {
    systemPrompt,
    userPrompt: `원래 오늘 예정 부위: ${params.todayMuscleGroup}\n오늘 컨디션/통증: ${params.conditionNote}\n안전하고 현실적인 3~4개 종목으로 대체 루틴을 짜주세요.`,
    expectJson: true,
    maxTokens: 900,
  });

  const parsed = extractJsonObject<{
    muscleGroup?: string;
    coachMessage?: string;
    exercises?: Array<{ name: string; sets: number; reps: string; breathingTip: string }>;
  }>(res.text);

  if (!parsed || !Array.isArray(parsed.exercises) || parsed.exercises.length === 0) {
    const fallback = buildDemoPivotWorkout({
      muscleGroup: params.todayMuscleGroup,
      condition: params.conditionNote,
      persona: params.persona,
    });
    return {
      ...fallback,
      coachMessage: parsed?.coachMessage || res.text || fallback.coachMessage,
      isDemo: false,
    };
  }

  return {
    muscleGroup: parsed.muscleGroup || `${params.todayMuscleGroup} (컨디션 조절)`,
    coachMessage: parsed.coachMessage || '컨디션에 맞게 안전하게 조절했어요!',
    exercises: parsed.exercises.map((ex, i) => ({
      id: createId(`piv_${i}`),
      name: ex.name,
      sets: Number(ex.sets) || 3,
      reps: ex.reps || '10회',
      breathingTip: ex.breathingTip || '힘 쓸 때 날숨, 내릴 때 들숨',
      completed: false,
    })),
    isDemo: false,
  };
}

export async function generateDailyCheerWithAI(params: {
  config: AIProviderConfig;
  state: MuscleMemoryState;
  persona: TrainerPersona;
}): Promise<{ text: string; isDemo: boolean }> {
  const todayKey = formatDateKey();
  const todayDow = getDayOfWeek(todayKey);
  const plan = params.state.schedule.plansByDay[todayDow];
  const muscle = plan?.muscleGroup ?? '회복 & 스트레칭';

  if (params.config.demoMode || !isAIConfigured(params.config)) {
    const templates = params.persona.morningCheerTemplates;
    const raw = templates[Math.floor(Math.random() * templates.length)] ?? params.persona.catchphrase;
    return {
      text: raw.replace(/\{muscle\}/g, muscle),
      isDemo: true,
    };
  }

  const memory = buildMuscleMemoryContext(params.state, todayKey);
  const res = await runAICompletion(params.config, {
    systemPrompt: `${params.persona.systemPrompt}\n\n${memory}`,
    userPrompt: `오늘(${muscle}) 운동과 식단에 대한 짧고 강렬한 2문장 응원과 오늘의 핵심 팁 1가지를 캐릭터 말투로 말해주세요.`,
    maxTokens: 280,
    temperature: 0.85,
  });

  return { text: res.text, isDemo: false };
}

export async function generateWeeklyReportWithAI(params: {
  config: AIProviderConfig;
  state: MuscleMemoryState;
  persona: TrainerPersona;
  anchorDateKey?: string;
}): Promise<WeeklyReport> {
  const anchorKey = params.anchorDateKey ?? formatDateKey();
  const { start, end, dates } = getCurrentWeekRange(anchorKey);

  const weekWorkouts = params.state.workoutLogs.filter(
    (l) => l.completed && dates.includes(l.date)
  );
  const workoutRate = Math.min(
    100,
    Math.round((weekWorkouts.length / Math.max(1, params.state.schedule.weeklyTargetCount)) * 100)
  );

  const weekMeals = params.state.meals.filter((m) => dates.includes(m.date));
  const mealDays = new Set(weekMeals.map((m) => m.date)).size;
  const totalMacros = sumMacros(weekMeals);
  const avgCalories = mealDays > 0 ? Math.round(totalMacros.calories / mealDays) : 0;
  const avgProtein = mealDays > 0 ? Math.round(totalMacros.protein / mealDays) : 0;

  const weekForms = params.state.formAnalyses.filter((f) => dates.includes(f.date));
  const avgFormScore =
    weekForms.length > 0
      ? Math.round(weekForms.reduce((sum, f) => sum + f.overallScore, 0) / weekForms.length)
      : null;

  if (params.config.demoMode || !isAIConfigured(params.config)) {
    return {
      id: createId('wk'),
      weekStart: start,
      weekEnd: end,
      workoutRate,
      avgProtein,
      avgCalories,
      avgFormScore,
      summary: `${params.persona.emoji} 이번 주 운동 출석률 ${workoutRate}% (${weekWorkouts.length}/${params.state.schedule.weeklyTargetCount}회), 일 평균 단백질 ${avgProtein}g을 기록했습니다! 꾸준히 기록하는 습관 자체가 이미 상위 10%입니다.`,
      highlights: [
        `주간 운동 달성률 ${workoutRate}%`,
        `식단 기록 ${weekMeals.length}끼 / 평균 단백질 ${avgProtein}g`,
        avgFormScore !== null
          ? `영상 자세 평균 ${avgFormScore}점`
          : '다음 주엔 주력 운동 1종목 영상을 올려 자세·호흡 점검을 받아보세요!',
      ],
      nextWeekAction: '운동 예정일 전날 밤 가방 챙겨두고, 아침 단백질 30g부터 채워봅시다!',
      createdAt: new Date().toISOString(),
      personaId: params.persona.id,
      isDemo: true,
    };
  }

  const memory = buildMuscleMemoryContext(params.state, anchorKey);
  const res = await runAICompletion(params.config, {
    systemPrompt: `${params.persona.systemPrompt}\n\n${memory}\n\n반드시 아래 JSON으로만 응답하세요:\n{"summary":"주간 총평 2~3문장","highlights":["잘한 점/지표 1","잘한 점/지표 2"],"nextWeekAction":"다음 주 최우선 실행 과제 1문장"}`,
    userPrompt: `주간(${start}~${end}) 결산 데이터: 운동 달성률 ${workoutRate}% (${weekWorkouts.length}/${params.state.schedule.weeklyTargetCount}회), 기록된 식단 ${weekMeals.length}끼(${mealDays}일) 일평균 ${avgCalories}kcal / 단백질 ${avgProtein}g, 영상 자세 평균 ${avgFormScore ?? '미측정'}. 주간 리포트를 작성해주세요.`,
    expectJson: true,
    maxTokens: 700,
  });

  const parsed = extractJsonObject<{
    summary?: string;
    highlights?: string[];
    nextWeekAction?: string;
  }>(res.text);

  return {
    id: createId('wk'),
    weekStart: start,
    weekEnd: end,
    workoutRate,
    avgProtein,
    avgCalories,
    avgFormScore,
    summary: parsed?.summary?.trim() || res.text,
    highlights:
      Array.isArray(parsed?.highlights) && parsed.highlights.length > 0
        ? parsed.highlights
        : [`운동 달성률 ${workoutRate}%`, `평균 단백질 ${avgProtein}g`],
    nextWeekAction:
      parsed?.nextWeekAction?.trim() || '다음 주도 예정된 요일에 흔들림 없이 출석하세요!',
    createdAt: new Date().toISOString(),
    personaId: params.persona.id,
    isDemo: false,
  };
}

export async function sendCoachChatWithAI(params: {
  config: AIProviderConfig;
  state: MuscleMemoryState;
  persona: TrainerPersona;
  /** Prior messages, NOT including the message being sent now */
  priorMessages: ChatMessage[];
  personaNameById: (id: string) => string | undefined;
  userMessage: string;
  imageUri?: string;
  /** Streaming callback (web only) with the visible text so far */
  onDelta?: (visibleText: string) => void;
}): Promise<ParsedCoachReply & { isDemo: boolean; streamed: boolean }> {
  const todayKey = formatDateKey();
  const todayDow = getDayOfWeek(todayKey);
  const todayMuscle = params.state.schedule.plansByDay[todayDow]?.muscleGroup ?? '회복일';

  if (params.config.demoMode || !isAIConfigured(params.config)) {
    return {
      text: buildDemoChatReply({
        userMessage: params.userMessage,
        persona: params.persona,
        todayMuscle,
      }),
      actions: [],
      suggestions: ['오늘 루틴 알려줘', '단백질 뭐 먹지?', '설정은 어디서 해?'],
      isDemo: true,
      streamed: false,
    };
  }

  const memory = buildMuscleMemoryContext(params.state, todayKey);
  const history = buildChatHistory(
    params.priorMessages,
    params.persona,
    params.personaNameById
  );
  const now = new Date();
  const timeLine = `현재 시각: ${todayKey} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;

  const attachments: MediaAttachment[] = [];
  if (params.imageUri) {
    const encoded = await readUriAsBase64(params.imageUri);
    attachments.push({
      kind: 'image',
      mimeType: encoded.mimeType.startsWith('image/') ? encoded.mimeType : 'image/jpeg',
      base64: encoded.base64,
      label: '사용자가 보낸 사진',
    });
  }
  let streamed = false;

  const res = await runAICompletion(params.config, {
    systemPrompt: `${params.persona.systemPrompt}

${memory}
${timeLine}

사용자의 몸 상태, 식단, 운동 일정을 기억하고 있는 전담 퍼스널 트레이너로서 캐릭터를 유지하며 대화하세요. 자세·호흡 질문에는 실행 가능한 구체적인 큐잉을 주세요.

${buildCoachActionInstructions()}`,
    history,
    userPrompt:
      params.userMessage ||
      (params.imageUri ? '이 사진 좀 봐줘. 음식이면 영양 분석, 운동 자세면 자세·호흡 피드백 부탁해.' : ''),
    attachments,
    maxTokens: 2048,
    temperature: 0.8,
    onDelta: params.onDelta
      ? (full) => {
          streamed = true;
          params.onDelta?.(visibleStreamText(full));
        }
      : undefined,
  });

  return { ...parseCoachReply(res.text), isDemo: false, streamed };
}
