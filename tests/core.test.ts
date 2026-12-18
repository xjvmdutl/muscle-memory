import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMacroTargets, remainingMacros, sumMacros } from '../src/utils/nutrition';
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
    weeklyReports: [],
    hasCompletedOnboarding: true,
  };

  const ctx = buildMuscleMemoryContext(state, '2026-12-17');
  assert.ok(ctx.includes('준호'));
  assert.ok(ctx.includes('대퇴골 길음'));
  assert.ok(ctx.includes('오른쪽 어깨 주의'));
  assert.ok(ctx.includes('주 3회'));
});

test('built-in personas include extreme gym coach + templates + 12-week grass grid', () => {
  assert.ok(BUILT_IN_PERSONAS.length >= 5);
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
