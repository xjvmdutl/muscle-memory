import { MuscleMemoryState } from '../types';
import { DAY_LABELS_KO, formatDateKey, getCurrentWeekRange, getDayOfWeek } from './date';
import { calculateGoalPlan, calculateMacroTargets, GOAL_LABELS, sumMacros } from './nutrition';
import { COACHING_INTENSITIES } from './weeklyPlan';
import { buildCoachMemoryLines } from './coachChat';

/**
 * Compiles the user's "MuscleMemory" — a compact, structured context snapshot
 * injected into every AI coaching call so the agent truly remembers body traits,
 * injuries, nutrition adherence, schedule, and recent form checks.
 */
export function buildMuscleMemoryContext(
  state: MuscleMemoryState,
  todayKey: string = formatDateKey()
): string {
  const { profile, schedule, meals, formAnalyses, workoutLogs } = state;
  const targets = calculateMacroTargets(profile, schedule.weeklyTargetCount);
  const todayMeals = meals.filter((m) => m.date === todayKey);
  const consumed = sumMacros(todayMeals);
  const todayDow = getDayOfWeek(todayKey);
  const todayPlan = schedule.plansByDay[todayDow];
  const todayLog = workoutLogs.find((l) => l.date === todayKey);

  const weekRange = getCurrentWeekRange(todayKey);
  const weekLogs = workoutLogs.filter(
    (l) => l.completed && weekRange.dates.includes(l.date)
  );

  const recentForms = formAnalyses.slice(0, 3);
  const scheduleSummary = schedule.activeDays
    .map((d) => `${DAY_LABELS_KO[d]}(${schedule.plansByDay[d]?.muscleGroup ?? '운동'})`)
    .join(', ');

  const plan = calculateGoalPlan(profile, todayKey);
  const recentWeights = (state.weightLogs ?? []).slice(0, 4);
  const intensityCfg = COACHING_INTENSITIES[profile.coachingIntensity ?? 'standard'];

  const lines: string[] = [
    '=== [MuscleMemory 사용자 컨텍스트] ===',
    `닉네임: ${profile.nickname || '회원님'} | 신장/체중/나이: ${profile.heightCm}cm / ${profile.weightKg}kg / ${profile.age}세`,
    `목표: ${GOAL_LABELS[profile.goal]} | 운동 경력: ${profile.experience} | PT 난이도: ${intensityCfg.label} (${intensityCfg.aiDirective})`,
  ];

  if (plan) {
    lines.push(
      `감량/증량 플랜: ${plan.startWeightKg}kg → 목표 ${plan.targetWeightKg}kg (${plan.planWeeks}주, ${plan.targetDate}까지 D-${plan.daysLeft}, 권장 페이스 ${plan.plannedWeeklyKg > 0 ? '+' : ''}${plan.plannedWeeklyKg}kg/주)`
    );
  }
  if (profile.adaptiveCalorieOffset || profile.weeklyPushNote) {
    lines.push(
      `주간 PT 보정 상태: ${profile.weeklyPushNote || `칼로리 보정 ${profile.adaptiveCalorieOffset && profile.adaptiveCalorieOffset > 0 ? '+' : ''}${profile.adaptiveCalorieOffset ?? 0}kcal`}${profile.weeklyExtraSessions ? ` (이번 주 보충 운동 +${profile.weeklyExtraSessions}회 처방됨 — 실제 PT처럼 빡세게 독려하세요!)` : ''}`
    );
  }
  if (recentWeights.length > 0) {
    lines.push(
      `최근 주간 체중 기록: ${recentWeights.map((w) => `${w.date}:${w.weightKg}kg(준수율${w.adherenceRate ?? '-'}%)`).join(', ')}`
    );
  }

  lines.push(
    `체형·가동성 특징: ${profile.bodyNotes || '특이사항 미기재'}`,
    `부상·통증 이력: ${profile.injuries || '없음'}`,
    `주간 목표: 주 ${schedule.weeklyTargetCount}회 (${scheduleSummary || '미설정'})`,
    `이번 주 완료: ${weekLogs.length}/${schedule.weeklyTargetCount}회`,
    `오늘(${todayKey}, ${DAY_LABELS_KO[todayDow]}요일) 계획: ${
      todayPlan ? todayPlan.muscleGroup : '휴식/회복일'
    } | 완료 여부: ${todayLog?.completed ? '완료' : '미완료'}`,
    `오늘 섭취 현황: ${consumed.calories}/${targets.calories}kcal | 단백질 ${consumed.protein}/${targets.protein}g | 탄수 ${consumed.carbs}/${targets.carbs}g | 지방 ${consumed.fat}/${targets.fat}g`
  );

  if (todayMeals.length > 0) {
    const mealSummary = todayMeals
      .map((m) => `${m.slot}:${m.title}(${m.macros.calories}kcal, P${m.macros.protein}g)`)
      .join(' / ');
    lines.push(`오늘 식단 기록: ${mealSummary}`);
  } else {
    lines.push('오늘 식단 기록: 아직 없음');
  }

  if (recentForms.length > 0) {
    const formSummary = recentForms
      .map(
        (f) =>
          `${f.date} ${f.exerciseName}(자세 ${f.postureScore}/호흡 ${f.breathingScore})`
      )
      .join(' | ');
    lines.push(`최근 영상 자세 분석: ${formSummary}`);
  }

  const memoryLines = buildCoachMemoryLines(state.coachMemories);
  if (memoryLines) lines.push(memoryLines);

  lines.push('=====================================');
  return lines.join('\n');
}
