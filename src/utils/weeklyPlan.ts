import { CoachingIntensity, Macros, MuscleMemoryState } from '../types';
import { formatDateKey } from './date';
import { calculateGoalPlan, calculateMacroTargets } from './nutrition';
import { computeWeeklySnapshot } from './weeklyReport';

export type CheckInVerdict = 'on_track' | 'push_harder' | 'adjust_down' | 'adjust_up';

export interface IntensityConfig {
  id: CoachingIntensity;
  label: string;
  desc: string;
  adherenceThreshold: number;
  catchupKcal: number;
  catchupExtraSessions: number;
  paceKcal: number;
  maxOffset: number;
  aiDirective: string;
}

export const COACHING_INTENSITIES: Record<CoachingIntensity, IntensityConfig> = {
  gentle: {
    id: 'gentle',
    label: '순한맛',
    desc: '무리 없는 페이스 · 덜 지켜도 칼로리 유지',
    adherenceThreshold: 50,
    catchupKcal: 0,
    catchupExtraSessions: 0,
    paceKcal: 50,
    maxOffset: 250,
    aiDirective: '부담 없이 지속할 수 있도록 부드럽게 격려하고, 무리한 감량이나 과도한 보충 운동은 피하세요.',
  },
  standard: {
    id: 'standard',
    label: '표준 PT',
    desc: '안 지키면 -150kcal · 보충 운동 +1회',
    adherenceThreshold: 65,
    catchupKcal: 150,
    catchupExtraSessions: 1,
    paceKcal: 100,
    maxOffset: 400,
    aiDirective: '현실적인 PT처럼 계획을 안 지켰을 땐 단호하게 짚고, 칼로리 조정과 보충 운동으로 만회하도록 이끄세요.',
  },
  hardcore: {
    id: 'hardcore',
    label: '지옥 PT',
    desc: '안 지키면 -250kcal · 보충 운동 +2회 빡센 만회',
    adherenceThreshold: 75,
    catchupKcal: 250,
    catchupExtraSessions: 2,
    paceKcal: 150,
    maxOffset: 500,
    aiDirective: '지옥 PT 난이도입니다. 준수율 75% 미만이면 타협 없이 강하게 몰아붙이고, 칼로리 타이트닝과 보충 운동·유산소 30분을 강력하게 처방하세요.',
  },
};

export const ORDERED_INTENSITIES: CoachingIntensity[] = ['gentle', 'standard', 'hardcore'];

export interface WeeklyCheckInEvaluation {
  weekStart: string;
  intensity: CoachingIntensity;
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
 * Evaluates a weekly weigh-in & adherence according to the chosen PT difficulty:
 * - gentle: protects sustainability, no harsh penalties, small ±50kcal nudges.
 * - standard: real PT accountability (-150kcal + 1 catch-up session if <65%).
 * - hardcore: strict PT push (-250kcal + 2 catch-up sessions if <75%).
 */
export function evaluateWeeklyCheckIn(params: {
  state: MuscleMemoryState;
  newWeightKg: number;
  weekOffset?: number;
  todayKey?: string;
  intensityOverride?: CoachingIntensity;
}): WeeklyCheckInEvaluation {
  const { state, newWeightKg } = params;
  const weekOffset = params.weekOffset ?? 0;
  const todayKey = params.todayKey ?? formatDateKey();
  const intensity: CoachingIntensity =
    params.intensityOverride ?? state.profile.coachingIntensity ?? 'standard';
  const cfg = COACHING_INTENSITIES[intensity];

  const snapshot = computeWeeklySnapshot(state, weekOffset, todayKey);
  const effectiveProfile = { ...state.profile, coachingIntensity: intensity };
  const currentTargets = calculateMacroTargets(
    effectiveProfile,
    state.schedule.weeklyTargetCount,
    todayKey
  );

  const priorLog = (state.weightLogs ?? []).find(
    (w) => w.weekStart < snapshot.weekStart
  );
  const previousWeightKg = priorLog?.weightKg ?? state.profile.weightKg;
  const weightChangeKg = Number((newWeightKg - previousWeightKg).toFixed(2));

  const plan = calculateGoalPlan(effectiveProfile, todayKey);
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

  const slacked = adherenceRate < cfg.adherenceThreshold;

  if (slacked) {
    if (intensity === 'gentle') {
      verdict = 'on_track';
      recommendedCalorieDelta = 0;
      recommendedExtraSessions = 0;
      pushNote = `순한맛 · 준수율 ${adherenceRate}% → 목표 유지하며 천천히 회복`;
      reason = `이번 주 준수율이 ${adherenceRate}%예요. 순한맛 모드라 목표는 그대로 두고, 이번 주부터 부담 없이 다시 챙겨봐요.`;
    } else {
      verdict = 'push_harder';
      recommendedExtraSessions =
        snapshot.workoutRate < 85 ? cfg.catchupExtraSessions : 0;

      if (isLosingGoal) {
        recommendedCalorieDelta = -cfg.catchupKcal;
        const extraLabel = recommendedExtraSessions
          ? `보충 운동 +${recommendedExtraSessions}회`
          : intensity === 'hardcore'
            ? '유산소 30분 추가'
            : '유산소 20분 추가';
        pushNote = `[${cfg.label}] 준수율 ${adherenceRate}% → -${cfg.catchupKcal}kcal · ${extraLabel}`;
        reason = `저번 주 준수율이 ${adherenceRate}%로 아쉬웠어요. ${cfg.label} 기준으로 하루 ${cfg.catchupKcal}kcal 더 조이고 ${extraLabel}로 만회 들어갑니다!`;
      } else if (isGainingGoal) {
        recommendedCalorieDelta = cfg.catchupKcal;
        const extraLabel = recommendedExtraSessions
          ? `보충 운동 +${recommendedExtraSessions}회`
          : '고중량 집중';
        pushNote = `[${cfg.label}] 준수율 ${adherenceRate}% → +${cfg.catchupKcal}kcal · ${extraLabel}`;
        reason = `저번 주 준수율이 ${adherenceRate}%였어요. ${cfg.label} 기준으로 +${cfg.catchupKcal}kcal 더 챙기고 ${extraLabel}로 만회합시다!`;
      } else {
        recommendedCalorieDelta = weightChangeKg > 0.2 ? -cfg.paceKcal : 0;
        pushNote = `[${cfg.label}] 준수율 ${adherenceRate}% → 출석·식단 집중 만회`;
        reason = `저번 주 준수율이 ${adherenceRate}%였어요. 이번 주는 빠진 운동을 채우고 식단 기록부터 확실히 잡읍시다!`;
      }
    }
  } else if (isLosingGoal) {
    if (weightChangeKg > expectedChangeKg + 0.15) {
      verdict = 'adjust_down';
      recommendedCalorieDelta = -cfg.paceKcal;
      pushNote = `[${cfg.label}] 감량 정체 보정 → -${cfg.paceKcal}kcal`;
      reason = `계획(${expectedChangeKg}kg)보다 덜 감량(${
        weightChangeKg > 0 ? `+${weightChangeKg}` : weightChangeKg
      }kg)돼서 하루 ${cfg.paceKcal}kcal 조였어요.`;
    } else if (weightChangeKg < expectedChangeKg - 0.35 || weightChangeKg < -1.0) {
      verdict = 'adjust_up';
      recommendedCalorieDelta = cfg.paceKcal;
      pushNote = `[${cfg.label}] 급감량 근손실 방지 → +${cfg.paceKcal}kcal`;
      reason = `계획보다 빠르게 빠져(${weightChangeKg}kg) 근손실 방지를 위해 하루 ${cfg.paceKcal}kcal 올렸어요.`;
    } else {
      verdict = 'on_track';
      recommendedCalorieDelta = 0;
      pushNote = `[${cfg.label}] 정상 페이스 유지 (${expectedChangeKg}kg/주)`;
      reason = `준수율 ${adherenceRate}% · 딱 목표 페이스(${expectedChangeKg}kg/주)대로 감량 중이에요!`;
    }
  } else if (isGainingGoal) {
    if (weightChangeKg < expectedChangeKg - 0.15) {
      verdict = 'adjust_up';
      recommendedCalorieDelta = cfg.paceKcal;
      pushNote = `[${cfg.label}] 증량 보정 → +${cfg.paceKcal}kcal`;
      reason = `계획(+${expectedChangeKg}kg)보다 증량이 더뎌서 하루 ${cfg.paceKcal}kcal 늘렸어요.`;
    } else if (weightChangeKg > expectedChangeKg + 0.3) {
      verdict = 'adjust_down';
      recommendedCalorieDelta = -cfg.paceKcal;
      pushNote = `[${cfg.label}] 과증량 방지 → -${cfg.paceKcal}kcal`;
      reason = `체중이 빠르게 늘어(+${weightChangeKg}kg) 체지방 최소화를 위해 하루 ${cfg.paceKcal}kcal 줄였어요.`;
    } else {
      verdict = 'on_track';
      recommendedCalorieDelta = 0;
      pushNote = `[${cfg.label}] 정상 페이스 유지 (+${expectedChangeKg}kg/주)`;
      reason = `준수율 ${adherenceRate}% · 깔끔하게 목표 페이스대로 늘고 있어요!`;
    }
  } else {
    if (weightChangeKg > 0.35) {
      verdict = 'adjust_down';
      recommendedCalorieDelta = -cfg.paceKcal;
      pushNote = `[${cfg.label}] 유지 보정 → -${cfg.paceKcal}kcal`;
      reason = `유지 목표 대비 체중이 올라(+${weightChangeKg}kg) 하루 ${cfg.paceKcal}kcal 줄였어요.`;
    } else if (weightChangeKg < -0.35) {
      verdict = 'adjust_up';
      recommendedCalorieDelta = cfg.paceKcal;
      pushNote = `[${cfg.label}] 유지 보정 → +${cfg.paceKcal}kcal`;
      reason = `유지 목표 대비 체중이 빠져(${weightChangeKg}kg) 하루 ${cfg.paceKcal}kcal 올렸어요.`;
    } else {
      pushNote = `[${cfg.label}] 유지 목표 정상 페이스`;
    }
  }

  const prevOffset = Math.round(state.profile.adaptiveCalorieOffset ?? 0);
  const nextAdaptiveOffset = Math.max(
    -cfg.maxOffset,
    Math.min(cfg.maxOffset, prevOffset + recommendedCalorieDelta)
  );

  // Keep baseline workout count for TDEE so catch-up sessions act as true extra deficit/intensity
  const nextTargets = calculateMacroTargets(
    {
      ...effectiveProfile,
      weightKg: newWeightKg,
      adaptiveCalorieOffset: nextAdaptiveOffset,
    },
    state.schedule.weeklyTargetCount,
    todayKey
  );

  return {
    weekStart: snapshot.weekStart,
    intensity,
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
