import { Macros, MuscleMemoryState } from '../types';
import { formatDateKey } from './date';
import { calculateGoalPlan, calculateMacroTargets } from './nutrition';
import { computeWeeklySnapshot } from './weeklyReport';

export type CheckInVerdict = 'on_track' | 'push_harder' | 'adjust_down' | 'adjust_up';

export interface WeeklyCheckInEvaluation {
  weekStart: string;
  previousWeightKg: number;
  newWeightKg: number;
  weightChangeKg: number;
  expectedChangeKg: number;
  workoutRate: number;
  mealAdherenceRate: number | null;
  adherenceRate: number;
  recommendedCalorieDelta: number;
  recommendedExtraSessions: number;
  nextAdaptiveOffset: number;
  currentTargets: Macros;
  nextTargets: Macros;
  verdict: CheckInVerdict;
  pushNote: string;
  reason: string;
}

const DEFAULT_WEEKLY_PACE: Record<string, number> = {
  cut: -0.36,
  lean_bulk: 0.16,
  bulk: 0.32,
  maintain: 0,
};

/**
 * Evaluates a weekly weigh-in & adherence like a real PT:
 * - Slacked off last week -> tighter calories + catch-up workout prescription this week.
 * - Stuck to plan but slower progress -> calibrate calories by -/+100 kcal.
 * - Dropping too fast -> ease calories up +100 kcal to protect muscle.
 */
export function evaluateWeeklyCheckIn(params: {
  state: MuscleMemoryState;
  newWeightKg: number;
  weekOffset?: number;
  todayKey?: string;
}): WeeklyCheckInEvaluation {
  const { state, newWeightKg } = params;
  const weekOffset = params.weekOffset ?? 0;
  const todayKey = params.todayKey ?? formatDateKey();

  const snapshot = computeWeeklySnapshot(state, weekOffset, todayKey);
  const currentTargets = calculateMacroTargets(
    state.profile,
    state.schedule.weeklyTargetCount,
    todayKey
  );

  const priorLog = (state.weightLogs ?? []).find(
    (w) => w.weekStart < snapshot.weekStart
  );
  const previousWeightKg = priorLog?.weightKg ?? state.profile.weightKg;
  const weightChangeKg = Number((newWeightKg - previousWeightKg).toFixed(2));

  const plan = calculateGoalPlan(state.profile, todayKey);
  const expectedChangeKg =
    plan && state.profile.goal !== 'maintain'
      ? plan.plannedWeeklyKg
      : DEFAULT_WEEKLY_PACE[state.profile.goal] ?? 0;

  let mealAdherenceRate: number | null = null;
  if (snapshot.mealDays > 0 && currentTargets.calories > 0) {
    const calDiffRatio =
      Math.abs(snapshot.avgCalories - currentTargets.calories) /
      currentTargets.calories;
    const calScore = Math.max(0, Math.round((1 - calDiffRatio) * 100));
    const proteinScore = Math.min(
      100,
      Math.round((snapshot.avgProtein / Math.max(1, currentTargets.protein)) * 100)
    );
    const dayCoverage = Math.min(100, Math.round((snapshot.mealDays / 5) * 100));
    mealAdherenceRate = Math.round(
      calScore * 0.45 + proteinScore * 0.35 + dayCoverage * 0.2
    );
  }

  const adherenceRate =
    mealAdherenceRate !== null
      ? Math.round(snapshot.workoutRate * 0.5 + mealAdherenceRate * 0.5)
      : snapshot.workoutRate;

  const isLosingGoal =
    state.profile.goal === 'cut' ||
    (plan !== null && plan.remainingKg < -0.2);
  const isGainingGoal =
    !isLosingGoal &&
    (state.profile.goal === 'bulk' ||
      state.profile.goal === 'lean_bulk' ||
      (plan !== null && plan.remainingKg > 0.2));

  let recommendedCalorieDelta = 0;
  let recommendedExtraSessions = 0;
  let verdict: CheckInVerdict = 'on_track';
  let pushNote = '';
  let reason = '목표 페이스대로 잘 가고 있어요. 현재 목표를 유지할게요.';

  const slacked = adherenceRate < 65;

  if (slacked) {
    // Real PT catch-up mode: missed last week -> push harder this week!
    verdict = 'push_harder';
    recommendedExtraSessions = snapshot.workoutRate < 80 ? 1 : 0;

    if (isLosingGoal) {
      recommendedCalorieDelta = -150;
      pushNote = `저번 주 준수율 ${adherenceRate}% → 이번 주 -150kcal${
        recommendedExtraSessions ? ' · 보충 운동 +1회' : ' · 유산소 20분 추가'
      } 빡센 만회 모드`;
      reason = `저번 주 계획 준수율이 ${adherenceRate}%로 아쉬웠어요. 이번 주는 하루 150kcal 더 조이고${
        recommendedExtraSessions ? ' 보충 운동 1회 추가로' : ' 유산소 20분 추가로'
      } 만회 들어갑니다!`;
    } else if (isGainingGoal) {
      recommendedCalorieDelta = 150;
      pushNote = `저번 주 준수율 ${adherenceRate}% → 이번 주 +150kcal${
        recommendedExtraSessions ? ' · 보충 운동 +1회' : ' · 고강도 증량'
      } 집중 모드`;
      reason = `저번 주 준수율이 ${adherenceRate}%였어요. 이번 주는 +150kcal 더 챙겨 먹고${
        recommendedExtraSessions ? ' 빠진 운동 1회 보충해서' : ' 중량 집중해서'
      } 빡세게 채웁시다!`;
    } else {
      recommendedCalorieDelta = weightChangeKg > 0.2 ? -100 : 0;
      pushNote = `저번 주 준수율 ${adherenceRate}% → 이번 주 출석·식단 집중 만회 모드`;
      reason = `저번 주 준수율이 ${adherenceRate}%였어요. 이번 주는 빠진 운동 1회 보충하고 식단 기록부터 빡세게 챙깁시다!`;
    }
  } else if (isLosingGoal) {
    if (weightChangeKg > expectedChangeKg + 0.15) {
      verdict = 'adjust_down';
      recommendedCalorieDelta = -100;
      pushNote = `감량 정체 보정 → 이번 주 -100kcal 하향`;
      reason = `계획(${expectedChangeKg}kg)보다 덜 감량(${
        weightChangeKg > 0 ? `+${weightChangeKg}` : weightChangeKg
      }kg)돼서 하루 100kcal 더 조였어요.`;
    } else if (weightChangeKg < expectedChangeKg - 0.35 || weightChangeKg < -1.0) {
      verdict = 'adjust_up';
      recommendedCalorieDelta = 100;
      pushNote = `급감량 근손실 방지 → 이번 주 +100kcal 상향`;
      reason = `계획보다 빠르게 빠져(${weightChangeKg}kg) 근손실 방지를 위해 하루 100kcal 올렸어요.`;
    } else {
      verdict = 'on_track';
      recommendedCalorieDelta = 0;
      pushNote = `정상 페이스 유지 (${expectedChangeKg}kg/주)`;
      reason = `준수율 ${adherenceRate}% · 딱 목표 페이스(${expectedChangeKg}kg/주)대로 감량 중이에요!`;
    }
  } else if (isGainingGoal) {
    if (weightChangeKg < expectedChangeKg - 0.15) {
      verdict = 'adjust_up';
      recommendedCalorieDelta = 100;
      pushNote = `증량 보정 → 이번 주 +100kcal 상향`;
      reason = `계획(+${expectedChangeKg}kg)보다 증량이 더뎌서 하루 100kcal 늘렸어요.`;
    } else if (weightChangeKg > expectedChangeKg + 0.3) {
      verdict = 'adjust_down';
      recommendedCalorieDelta = -100;
      pushNote = `과증량 방지 → 이번 주 -100kcal 하향`;
      reason = `체중이 빠르게 늘어(+${weightChangeKg}kg) 체지방 최소화를 위해 하루 100kcal 줄였어요.`;
    } else {
      verdict = 'on_track';
      recommendedCalorieDelta = 0;
      pushNote = `정상 페이스 유지 (+${expectedChangeKg}kg/주)`;
      reason = `준수율 ${adherenceRate}% · 깔끔하게 목표 페이스대로 늘고 있어요!`;
    }
  } else {
    if (weightChangeKg > 0.35) {
      verdict = 'adjust_down';
      recommendedCalorieDelta = -100;
      pushNote = `유지 보정 → 이번 주 -100kcal`;
      reason = `유지 목표 대비 체중이 올라(+${weightChangeKg}kg) 하루 100kcal 줄였어요.`;
    } else if (weightChangeKg < -0.35) {
      verdict = 'adjust_up';
      recommendedCalorieDelta = 100;
      pushNote = `유지 보정 → 이번 주 +100kcal`;
      reason = `유지 목표 대비 체중이 빠져(${weightChangeKg}kg) 하루 100kcal 올렸어요.`;
    } else {
      pushNote = `유지 목표 정상 페이스`;
    }
  }

  const prevOffset = Math.round(state.profile.adaptiveCalorieOffset ?? 0);
  const nextAdaptiveOffset = Math.max(
    -400,
    Math.min(400, prevOffset + recommendedCalorieDelta)
  );

  // Keep baseline workout count for TDEE so catch-up sessions act as true extra deficit/intensity
  const nextTargets = calculateMacroTargets(
    {
      ...state.profile,
      weightKg: newWeightKg,
      adaptiveCalorieOffset: nextAdaptiveOffset,
    },
    state.schedule.weeklyTargetCount,
    todayKey
  );

  return {
    weekStart: snapshot.weekStart,
    previousWeightKg,
    newWeightKg,
    weightChangeKg,
    expectedChangeKg,
    workoutRate: snapshot.workoutRate,
    mealAdherenceRate,
    adherenceRate,
    recommendedCalorieDelta,
    recommendedExtraSessions,
    nextAdaptiveOffset,
    currentTargets,
    nextTargets,
    verdict,
    pushNote,
    reason,
  };
}
