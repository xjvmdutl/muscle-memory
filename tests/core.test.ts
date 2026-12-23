import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateGoalPlan, calculateMacroTargets, remainingMacros, sumMacros } from '../src/utils/nutrition';
import {
  buildPlansFromPreset,
  COMMON_EXERCISES,
  createDefaultSchedule,
  getSuggestedDays,
  SPLIT_TEMPLATES,
  updateDayPlanInSchedule,
} from '../src/utils/splits';
import { EXERCISE_VIDEOS, findExerciseVideo } from '../src/data/exerciseVideos';
import { extractJsonObject } from '../src/utils/jsonParser';
import { buildMuscleMemoryContext } from '../src/utils/memoryBuilder';
import { BUILT_IN_PERSONAS, formatPersonaTemplate, getPersonaById } from '../src/personas/builtInPersonas';
import { getGrassGridDates } from '../src/utils/date';
import {
  buildProactiveMealRecommendation,
  learnMealTimePatterns,
} from '../src/utils/mealPattern';
import type { BodyProfile, MealEntry, MuscleMemoryState } from '../src/types';
import { computeWeeklySnapshot } from '../src/utils/weeklyReport';
import { evaluateWeeklyCheckIn } from '../src/utils/weeklyPlan';

test('calculateMacroTargets computes sensible calorie & protein goals for cut vs bulk', () => {
  const baseProfile: BodyProfile = {
    nickname: '테스터',
    heightCm: 175,
    weightKg: 75,
    age: 30,
    sex: 'male',
    goal: 'cut',
    experience: 'intermediate',
    bodyNotes: '',
    injuries: '',
  };

  const cut = calculateMacroTargets(baseProfile, 4);
  const bulk = calculateMacroTargets({ ...baseProfile, goal: 'bulk' }, 4);

  assert.ok(bulk.calories > cut.calories, 'bulk calories should exceed cut calories');
  assert.ok(cut.protein >= 150, 'cut protein should scale ~2.2g/kg');
  assert.ok(cut.carbs > 0 && cut.fat > 0);
});

test('sumMacros and remainingMacros never return negative remaining values', () => {
  const consumed = sumMacros([
    {
      id: 'm1',
      date: '2026-12-17',
      slot: 'breakfast',
      title: '닭가슴살 샐러드',
      macros: { calories: 500, protein: 45, carbs: 40, fat: 12 },
      coachFeedback: '좋아요!',
      createdAt: '2026-12-17T08:00:00Z',
    },
  ]);

  assert.equal(consumed.calories, 500);
  assert.equal(consumed.protein, 45);

  const rem = remainingMacros(
    { calories: 400, protein: 140, carbs: 200, fat: 60 },
    consumed
  );
  assert.equal(rem.calories, 0);
  assert.equal(rem.protein, 95);
});

test('split schedule builder maps weekly frequencies and presets cleanly', () => {
  const days = getSuggestedDays(4);
  assert.equal(days.length, 4);

  const plans = buildPlansFromPreset('upper_lower', days);
  assert.equal(Object.keys(plans).length, 4);
  assert.ok(plans[days[0]].exercises.length >= 3);
  assert.ok(plans[days[0]].exercises[0].breathingTip.length > 0);
});

test('extractJsonObject parses plain JSON, fenced JSON, and surrounding prose', () => {
  const fenced = '여기 결과입니다!\n```json\n{"calories": 620, "protein": 42}\n```\n화이팅!';
  const parsed = extractJsonObject<{ calories: number; protein: number }>(fenced);
  assert.deepEqual(parsed, { calories: 620, protein: 42 });

  const inline = '분석 결과: {"overallScore": 88, "breathingScore": 82} 끝.';
  const parsedInline = extractJsonObject<{ overallScore: number; breathingScore: number }>(inline);
  assert.deepEqual(parsedInline, { overallScore: 88, breathingScore: 82 });
});

test('buildMuscleMemoryContext injects injuries, body notes, and schedule', () => {
  const state: MuscleMemoryState = {
    profile: {
      nickname: '준호',
      heightCm: 178,
      weightKg: 76,
      age: 30,
      sex: 'male',
      goal: 'lean_bulk',
      experience: 'intermediate',
      bodyNotes: '대퇴골 길음',
      injuries: '오른쪽 어깨 주의',
    },
    selectedPersonaId: 'iron_kim',
    customPersonas: [],
    schedule: createDefaultSchedule(),
    meals: [],
    formAnalyses: [],
    workoutLogs: [],
    chatMessages: [],
    coachMemories: [{ id: 'm1', fact: '우유 마시면 배가 아픔', createdAt: '2026-01-01' }],
    weeklyReports: [],
    hasCompletedOnboarding: true,
  };

  const ctx = buildMuscleMemoryContext(state, '2026-12-17');
  assert.ok(ctx.includes('준호'));
  assert.ok(ctx.includes('대퇴골 길음'));
  assert.ok(ctx.includes('오른쪽 어깨 주의'));
  assert.ok(ctx.includes('주 3회'));
  assert.ok(ctx.includes('우유 마시면 배가 아픔'));
});

test('built-in personas include extreme gym coach + templates + 12-week grass grid', () => {
  assert.ok(BUILT_IN_PERSONAS.length === 16);
  const uniqueMbti = new Set(BUILT_IN_PERSONAS.map((p) => p.mbti).filter(Boolean));
  assert.equal(uniqueMbti.size, 16);
  const kim = getPersonaById('iron_kim');
  assert.equal(kim.name, '김관장');
  const msg = formatPersonaTemplate(kim.morningCheerTemplates[0], '하체');
  assert.ok(msg.includes('하체'));

  const grid = getGrassGridDates(12, '2026-12-17');
  assert.equal(grid.length, 12);
  assert.equal(grid[0].length, 7);
});

test('mealPattern learns eating times from accumulated logs and builds concrete portion pitch', () => {
  const history: MealEntry[] = [
    {
      id: 'm1',
      date: '2026-12-15',
      slot: 'lunch',
      title: '닭가슴살 도시락',
      macros: { calories: 520, protein: 42, carbs: 58, fat: 10 },
      coachFeedback: '좋음',
      createdAt: new Date(2026, 11, 15, 12, 30).toISOString(),
    },
    {
      id: 'm2',
      date: '2026-12-16',
      slot: 'lunch',
      title: '닭가슴살 도시락',
      macros: { calories: 510, protein: 40, carbs: 56, fat: 11 },
      coachFeedback: '좋음',
      createdAt: new Date(2026, 11, 16, 12, 50).toISOString(),
    },
  ];

  const patterns = learnMealTimePatterns(history);
  const lunch = patterns.find((p) => p.slot === 'lunch')!;
  assert.equal(lunch.isLearned, true);
  assert.equal(lunch.sampleCount, 2);
  assert.equal(lunch.hour, 12);
  assert.equal(lunch.minute, 40);

  const rec = buildProactiveMealRecommendation({
    allMeals: history,
    todayMeals: [],
    targets: { calories: 2300, protein: 150, carbs: 260, fat: 65 },
    persona: getPersonaById('iron_kim'),
    now: new Date(2026, 11, 17, 12, 10),
  });

  assert.equal(rec.targetSlot, 'lunch');
  assert.equal(rec.scheduledTimeText, '12:40');
  assert.ok(rec.concreteMenu.includes('닭가슴살'));
  assert.ok(rec.personaPitch.includes('12:40'));
});

test('all 27 exercise videos are unique and match every exercise across all splits & Form Lab', () => {
  assert.equal(EXERCISE_VIDEOS.length, 27);
  const uniqueIds = new Set(EXERCISE_VIDEOS.map((v) => v.videoId));
  assert.equal(uniqueIds.size, 27);

  for (const tpl of SPLIT_TEMPLATES) {
    for (const day of tpl.cycle) {
      for (const ex of day.exercises) {
        const match = findExerciseVideo(ex.name);
        assert.ok(match, `Missing video match for split exercise: ${ex.name}`);
      }
    }
  }

  for (const exName of COMMON_EXERCISES) {
    const match = findExerciseVideo(exName);
    assert.ok(match, `Missing video match for common exercise: ${exName}`);
  }

  // Verify specific disambiguation
  assert.equal(findExerciseVideo('불가리안 스플릿 스쿼트')?.videoId, 'ms7R7xb7cxw');
  assert.equal(findExerciseVideo('덤벨 벤치프레스')?.videoId, 'EEV3rWVBgnc');
  assert.equal(findExerciseVideo('바벨 벤치프레스')?.videoId, 'TK6Z_5u2wJw');
  assert.equal(findExerciseVideo('루마니안 데드리프트')?.videoId, '7iy2XhMlrFU');
  assert.equal(findExerciseVideo('컨벤셔널 데드리프트 (또는 랙풀)')?.videoId, 'nwUb5pMXKXg');
});

test('updateDayPlanInSchedule supports editing individual days to custom workouts or rest days', () => {
  const base = createDefaultSchedule(); // Mon(1), Wed(3), Fri(5)
  // Turn Tuesday(2) from rest day into custom workout
  const addedTue = updateDayPlanInSchedule(base, 2, {
    day: 2,
    muscleGroup: '화요일 등 집중',
    exercises: [
      {
        id: 'tue_1',
        name: '랫풀다운',
        sets: 4,
        reps: '10회',
        breathingTip: '당길 때 날숨',
      },
    ],
  });
  assert.equal(addedTue.preset, 'custom');
  assert.equal(addedTue.weeklyTargetCount, 4);
  assert.equal(addedTue.plansByDay[2]?.muscleGroup, '화요일 등 집중');
  assert.ok(addedTue.activeDays.includes(2));

  // Turn Friday(5) into rest day
  const restFri = updateDayPlanInSchedule(addedTue, 5, null);
  assert.equal(restFri.weeklyTargetCount, 3);
  assert.equal(restFri.plansByDay[5], undefined);
  assert.ok(!restFri.activeDays.includes(5));
  assert.equal(restFri.plansByDay[2]?.muscleGroup, '화요일 등 집중');
});

import {
  buildChatHistory,
  buildCoachCheckIn,
  cleanTextForSpeech,
  COACH_META_MARKER,
  parseCoachReply,
  visibleStreamText,
} from '../src/utils/coachChat';
import type { ChatMessage } from '../src/types';

test('parseCoachReply splits visible text from actions + suggestions and sanitizes them', () => {
  const raw = `좋아요! 닭가슴살 샐러드 기록해둘게요.\n${COACH_META_MARKER}{"actions":[{"type":"log_meal","slot":"lunch","title":"닭가슴살 샐러드","calories":420,"protein":38,"carbs":20,"fat":12},{"type":"remember","fact":"우유 마시면 배가 아픔"},{"type":"hack"}],"suggestions":["저녁 추천해줘","고마워","오늘 하체 맞지?","4번째"]}`;
  const parsed = parseCoachReply(raw);
  assert.equal(parsed.text, '좋아요! 닭가슴살 샐러드 기록해둘게요.');
  assert.equal(parsed.actions.length, 2);
  assert.deepEqual(parsed.actions[0], {
    type: 'log_meal', slot: 'lunch', title: '닭가슴살 샐러드', calories: 420, protein: 38, carbs: 20, fat: 12,
  });
  assert.equal(parsed.suggestions.length, 3);

  const plain = parseCoachReply('그냥 답변');
  assert.equal(plain.text, '그냥 답변');
  assert.equal(plain.actions.length, 0);

  const broken = parseCoachReply(`답변\n${COACH_META_MARKER}{not json`);
  assert.equal(broken.text, '답변');
  assert.equal(broken.actions.length, 0);
});

test('buildChatHistory drops errors, labels other trainers, starts with user and ends on assistant', () => {
  const persona = BUILT_IN_PERSONAS[0];
  const other = BUILT_IN_PERSONAS[1];
  const base = { createdAt: new Date().toISOString() };
  const msgs: ChatMessage[] = [
    { id: '1', role: 'assistant', content: '체크인', personaId: persona.id, ...base },
    { id: '2', role: 'user', content: '안녕', personaId: persona.id, ...base },
    { id: '3', role: 'assistant', content: '⚠️ 실패', personaId: persona.id, isError: true, ...base },
    { id: '4', role: 'user', content: '다시', personaId: persona.id, ...base },
    { id: '5', role: 'assistant', content: '반가워요', personaId: other.id, ...base },
    { id: '6', role: 'user', content: '고마워', personaId: persona.id, ...base },
  ];
  const turns = buildChatHistory(msgs, persona, (id) => (id === other.id ? other.name : undefined));
  assert.equal(turns[0].role, 'user');
  assert.equal(turns[turns.length - 1].role, 'assistant');
  assert.ok(turns.every((t) => !t.content.includes('⚠️')));
  assert.ok(turns.some((t) => t.content.includes(`(이전 트레이너 ${other.name}의 답변)`)));
  for (let i = 1; i < turns.length; i++) assert.ok(turns[i].role !== turns[i - 1].role);
});

test('buildCoachCheckIn produces context-aware greeting and quick replies', () => {
  const state: MuscleMemoryState = {
    profile: { nickname: '준호', heightCm: 178, weightKg: 75, age: 30, sex: 'male', goal: 'cut', experience: 'intermediate', bodyNotes: '', injuries: '' },
    selectedPersonaId: BUILT_IN_PERSONAS[0].id,
    customPersonas: [],
    schedule: createDefaultSchedule(),
    meals: [],
    formAnalyses: [],
    workoutLogs: [],
    chatMessages: [],
    coachMemories: [],
    weeklyReports: [],
    hasCompletedOnboarding: true,
  };
  const persona = BUILT_IN_PERSONAS[0];
  const evening = new Date(2026, 11, 16, 20, 0); // Wednesday evening
  const res = buildCoachCheckIn(state, persona, evening);
  assert.ok(res.text.startsWith(persona.emoji));
  assert.ok(res.text.includes('기록'));
  assert.ok(res.suggestions.length > 0 && res.suggestions.length <= 3);
});

test('parseCoachReply accepts schedule actions and rejects invalid ones', () => {
  const raw = `바꿨어요!\n${COACH_META_MARKER}${JSON.stringify({
    actions: [
      { type: 'change_today_workout', muscleGroup: '상체', exercises: [{ name: '벤치프레스', sets: 4, reps: '8회', breathingTip: '밀 때 날숨' }, { name: '' }] },
      { type: 'set_weekly_day', day: 3, rest: true },
      { type: 'set_weekly_day', day: 9, muscleGroup: '등' },
      { type: 'set_weekly_day', day: 5, rest: false, muscleGroup: '' },
      { type: 'change_today_workout', muscleGroup: '하체', exercises: [] },
    ],
    suggestions: [],
  })}`;
  const parsed = parseCoachReply(raw);
  assert.equal(parsed.actions.length, 2);
  const today = parsed.actions[0];
  assert.ok(today.type === 'change_today_workout' && today.exercises.length === 1);
  const weekly = parsed.actions[1];
  assert.ok(weekly.type === 'set_weekly_day' && weekly.day === 3 && weekly.rest === true);
});

test('visibleStreamText hides the meta block even when the marker arrives in pieces', () => {
  assert.equal(visibleStreamText('안녕하세요'), '안녕하세요');
  assert.equal(visibleStreamText('안녕하세요\n[[MM'), '안녕하세요');
  assert.equal(visibleStreamText('안녕하세요\n[[MM_META]]{"actions"'), '안녕하세요');
  assert.equal(visibleStreamText('배열 [1]'), '배열 [1]');
});

test('cleanTextForSpeech removes emoji and markdown', () => {
  const out = cleanTextForSpeech('🔥 **오늘은 하체!** 💪 화이팅');
  assert.ok(!out.includes('*'));
  assert.ok(!out.includes('🔥') && !out.includes('💪'));
  assert.ok(out.includes('오늘은 하체!'));
});

test('computeWeeklySnapshot aggregates week-by-week workouts, nutrition, and form scores', () => {
  const state: MuscleMemoryState = {
    profile: { nickname: '준호', heightCm: 175, weightKg: 72, age: 30, sex: 'male', goal: 'lean_bulk', experience: 'intermediate', bodyNotes: '', injuries: '' },
    selectedPersonaId: BUILT_IN_PERSONAS[0].id,
    customPersonas: [],
    schedule: createDefaultSchedule(),
    meals: [
      { id: 'm1', date: '2026-12-21', slot: 'lunch', title: '닭가슴살', macros: { calories: 600, protein: 50, carbs: 60, fat: 12 }, coachFeedback: '좋음', createdAt: '' },
      { id: 'm2', date: '2026-12-22', slot: 'dinner', title: '연어', macros: { calories: 800, protein: 70, carbs: 50, fat: 22 }, coachFeedback: '좋음', createdAt: '' },
      { id: 'm3', date: '2026-12-16', slot: 'lunch', title: '지난주 식단', macros: { calories: 900, protein: 40, carbs: 90, fat: 25 }, coachFeedback: '좋음', createdAt: '' },
    ],
    formAnalyses: [
      { id: 'f1', date: '2026-12-22', exerciseName: '스쿼트', overallScore: 88, postureScore: 86, breathingScore: 90, cues: [], breathingGuide: '복압 유지', bodyTailoredTips: [], coachSummary: '좋음', analyzedWith: 'test', createdAt: '' },
    ],
    workoutLogs: [
      { id: 'w1', date: '2026-12-21', muscleGroup: '밀기', exercises: [], completed: true },
      { id: 'w2', date: '2026-12-23', muscleGroup: '당기기', exercises: [], completed: true },
      { id: 'w3', date: '2026-12-16', muscleGroup: '하체', exercises: [], completed: true },
    ],
    chatMessages: [],
    coachMemories: [],
    weeklyReports: [],
    hasCompletedOnboarding: true,
  };

  const cur = computeWeeklySnapshot(state, 0, '2026-12-23');
  assert.equal(cur.titleLabel, '이번 주');
  assert.equal(cur.workoutCompleted, 2);
  assert.equal(cur.workoutRate, 67);
  assert.equal(cur.avgCalories, 700);
  assert.equal(cur.avgProtein, 60);
  assert.equal(cur.avgFormScore, 88);
  assert.equal(cur.days.length, 7);

  const prev = computeWeeklySnapshot(state, -1, '2026-12-23');
  assert.equal(prev.titleLabel, '지난 주');
  assert.equal(prev.workoutCompleted, 1);
  assert.equal(prev.avgCalories, 900);
  assert.equal(prev.avgProtein, 40);
  assert.equal(prev.avgFormScore, null);
});

test('calculateGoalPlan and evaluateWeeklyCheckIn push harder when slacking and adjust calories by pace', () => {
  const baseProfile: BodyProfile = {
    nickname: '준호',
    heightCm: 175,
    weightKg: 76,
    age: 30,
    sex: 'male',
    goal: 'cut',
    experience: 'intermediate',
    bodyNotes: '',
    injuries: '',
    targetWeightKg: 70,
    planWeeks: 12,
    planStartDate: '2026-12-23',
    planStartWeightKg: 76,
  };

  const plan = calculateGoalPlan(baseProfile, '2026-12-23');
  assert.ok(plan);
  if (!plan) throw new Error('expected plan');
  assert.equal(plan.plannedWeeklyKg, -0.5);
  assert.equal(plan.daysLeft, 84);
  assert.ok(plan.dailyCalorieDelta < -450 && plan.dailyCalorieDelta > -650);

  // Case 1: Slacked off last week (0/3 workouts, 0% adherence) -> real PT pushes harder!
  const slackingState: MuscleMemoryState = {
    profile: baseProfile,
    selectedPersonaId: BUILT_IN_PERSONAS[0].id,
    customPersonas: [],
    schedule: createDefaultSchedule(),
    meals: [],
    formAnalyses: [],
    workoutLogs: [],
    chatMessages: [],
    coachMemories: [],
    weeklyReports: [],
    weightLogs: [],
    hasCompletedOnboarding: true,
  };
  const pushEval = evaluateWeeklyCheckIn({
    state: slackingState,
    newWeightKg: 76.1,
    todayKey: '2026-12-23',
  });
  assert.equal(pushEval.verdict, 'push_harder');
  assert.equal(pushEval.recommendedCalorieDelta, -150);
  assert.equal(pushEval.recommendedExtraSessions, 1);
  assert.ok(pushEval.nextTargets.calories < pushEval.currentTargets.calories);

  // Case 2: High adherence (3/3 workouts) but weight stalled -> tighten -100 kcal
  const stalledState: MuscleMemoryState = {
    ...slackingState,
    workoutLogs: [
      { id: 'w1', date: '2026-12-21', muscleGroup: '밀기', exercises: [], completed: true },
      { id: 'w2', date: '2026-12-22', muscleGroup: '당기기', exercises: [], completed: true },
      { id: 'w3', date: '2026-12-23', muscleGroup: '하체', exercises: [], completed: true },
    ],
  };
  const stallEval = evaluateWeeklyCheckIn({
    state: stalledState,
    newWeightKg: 76.0,
    todayKey: '2026-12-23',
  });
  assert.equal(stallEval.verdict, 'adjust_down');
  assert.equal(stallEval.recommendedCalorieDelta, -100);
  assert.equal(stallEval.recommendedExtraSessions, 0);

  // Case 3: High adherence and on-track loss (-0.5kg) -> maintain
  const onTrackEval = evaluateWeeklyCheckIn({
    state: stalledState,
    newWeightKg: 75.5,
    todayKey: '2026-12-23',
  });
  assert.equal(onTrackEval.verdict, 'on_track');
  assert.equal(onTrackEval.recommendedCalorieDelta, 0);

  // Case 4: Coaching intensity switches penalty/catch-up strength (gentle vs hardcore)
  const gentleEval = evaluateWeeklyCheckIn({
    state: slackingState,
    newWeightKg: 76.1,
    todayKey: '2026-12-23',
    intensityOverride: 'gentle',
  });
  assert.equal(gentleEval.recommendedCalorieDelta, 0);
  assert.equal(gentleEval.recommendedExtraSessions, 0);

  const hardcoreEval = evaluateWeeklyCheckIn({
    state: slackingState,
    newWeightKg: 76.1,
    todayKey: '2026-12-23',
    intensityOverride: 'hardcore',
  });
  assert.equal(hardcoreEval.verdict, 'push_harder');
  assert.equal(hardcoreEval.recommendedCalorieDelta, -250);
  assert.equal(hardcoreEval.recommendedExtraSessions, 2);
});
