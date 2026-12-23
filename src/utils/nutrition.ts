import { BodyProfile, FitnessGoal, Macros, MealEntry } from '../types';
import { addDays, formatDateKey, parseDateKey } from './date';

export const GOAL_LABELS: Record<FitnessGoal, string> = {
  bulk: '벌크업 (근매스 극대화)',
  lean_bulk: '린매스업 (체지방 최소 증량)',
  cut: '다이어트 (체지방 감량)',
  maintain: '유지 & 체력 향상',
};

export interface GoalPlanSummary {
  hasPlan: boolean;
  startWeightKg: number;
  currentWeightKg: number;
  targetWeightKg: number;
  remainingKg: number;
  planWeeks: number;
  startDate: string;
  targetDate: string;
  daysLeft: number;
  weeksLeft: number;
  /** Raw weekly kg needed to hit target on schedule */
  rawWeeklyKg: number;
  /** Safely clamped weekly kg used for calorie calculation */
  plannedWeeklyKg: number;
  /** Daily calorie adjustment vs TDEE derived from plan */
  dailyCalorieDelta: number;
  progressPct: number;
  isAggressive: boolean;
}

const KCAL_PER_KG = 7700;

/**
 * Derives timeline, weekly pace, and safe daily calorie delta from target weight & duration.
 */
export function calculateGoalPlan(
  profile: BodyProfile,
  todayKey: string = formatDateKey()
): GoalPlanSummary | null {
  const targetWeight = profile.targetWeightKg;
  const planWeeks = profile.planWeeks;
  if (
    !targetWeight ||
    targetWeight < 35 ||
    targetWeight > 220 ||
    !planWeeks ||
    planWeeks < 1
  ) {
    return null;
  }

  const currentWeight = Math.max(35, profile.weightKg || 70);
  const startWeight = Math.max(35, profile.planStartWeightKg || currentWeight);
  const startDate = profile.planStartDate || todayKey;
  const totalDays = Math.round(planWeeks * 7);
  const targetDate = addDays(startDate, totalDays);

  const msPerDay = 24 * 3600 * 1000;
  const elapsedDays = Math.max(
    0,
    Math.round(
      (parseDateKey(todayKey).getTime() - parseDateKey(startDate).getTime()) /
        msPerDay
    )
  );
  const daysLeft = Math.max(0, totalDays - elapsedDays);
  const weeksLeft = Math.max(1, daysLeft / 7);

  const remainingKg = Number((targetWeight - currentWeight).toFixed(1));
  const rawWeeklyKg = Number((remainingKg / weeksLeft).toFixed(2));

  // Clamp healthy weekly rate according to coaching intensity
  const maxLoss =
    profile.coachingIntensity === 'gentle'
      ? -0.5
      : profile.coachingIntensity === 'hardcore'
        ? -1.0
        : -0.8;
  const maxGain = profile.coachingIntensity === 'hardcore' ? 0.55 : 0.45;
  const plannedWeeklyKg = Number(
    Math.max(maxLoss, Math.min(maxGain, rawWeeklyKg)).toFixed(2)
  );
  const isAggressive = rawWeeklyKg < maxLoss || rawWeeklyKg > maxGain + 0.05;

  const rawDailyDelta = Math.round((plannedWeeklyKg * KCAL_PER_KG) / 7);
  const dailyCalorieDelta = Math.max(-750, Math.min(450, rawDailyDelta));

  const totalToChange = targetWeight - startWeight;
  let progressPct = 0;
  if (Math.abs(totalToChange) < 0.1) {
    progressPct = 100;
  } else {
    const done = currentWeight - startWeight;
    progressPct = Math.max(
      0,
      Math.min(100, Math.round((done / totalToChange) * 100))
    );
  }

  return {
    hasPlan: true,
    startWeightKg: startWeight,
    currentWeightKg: currentWeight,
    targetWeightKg: targetWeight,
    remainingKg,
    planWeeks,
    startDate,
    targetDate,
    daysLeft,
    weeksLeft: Number(weeksLeft.toFixed(1)),
    rawWeeklyKg,
    plannedWeeklyKg,
    dailyCalorieDelta,
    progressPct,
    isAggressive,
  };
}

/**
 * Computes daily calorie and macro targets using Mifflin-St Jeor + goal plan + adaptive weekly offset.
 */
export function calculateMacroTargets(
  profile: BodyProfile,
  weeklyWorkoutCount: number = 4,
  todayKey: string = formatDateKey()
): Macros {
  const weight = Math.max(35, profile.weightKg || 70);
  const height = Math.max(130, profile.heightCm || 173);
  const age = Math.max(15, profile.age || 28);

  const sexOffset = profile.sex === 'female' ? -161 : profile.sex === 'male' ? 5 : -78;
  const bmr = 10 * weight + 6.25 * height - 5 * age + sexOffset;

  const activityFactor =
    weeklyWorkoutCount >= 6
      ? 1.65
      : weeklyWorkoutCount >= 4
        ? 1.52
        : weeklyWorkoutCount >= 2
          ? 1.38
          : 1.25;

  const tdee = bmr * activityFactor;

  const goalAdjustment: Record<FitnessGoal, number> = {
    bulk: 350,
    lean_bulk: 180,
    cut: -400,
    maintain: 0,
  };

  const plan = calculateGoalPlan(profile, todayKey);
  const baseDelta =
    plan && profile.goal !== 'maintain'
      ? plan.dailyCalorieDelta
      : goalAdjustment[profile.goal];

  const adaptiveOffset = Math.max(
    -400,
    Math.min(400, Math.round(profile.adaptiveCalorieOffset ?? 0))
  );

  const calories =
    profile.customCalorieTarget && profile.customCalorieTarget > 800
      ? Math.round(profile.customCalorieTarget)
      : Math.max(
          1300,
          Math.round((tdee + baseDelta + adaptiveOffset) / 10) * 10
        );

  const proteinPerKg: Record<FitnessGoal, number> = {
    bulk: 2.0,
    lean_bulk: 2.1,
    cut: 2.2,
    maintain: 1.8,
  };

  const protein =
    profile.customProteinTarget && profile.customProteinTarget > 30
      ? Math.round(profile.customProteinTarget)
      : Math.round(weight * proteinPerKg[profile.goal]);

  const fat = Math.round((calories * 0.25) / 9);
  const remainingCals = Math.max(120, calories - protein * 4 - fat * 9);
  const carbs = Math.round(remainingCals / 4);

  return { calories, protein, carbs, fat };
}

export function sumMacros(meals: MealEntry[]): Macros {
  return meals.reduce<Macros>(
    (acc, meal) => ({
      calories: acc.calories + (meal.macros.calories || 0),
      protein: acc.protein + (meal.macros.protein || 0),
      carbs: acc.carbs + (meal.macros.carbs || 0),
      fat: acc.fat + (meal.macros.fat || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

export function remainingMacros(targets: Macros, consumed: Macros): Macros {
  return {
    calories: Math.max(0, targets.calories - consumed.calories),
    protein: Math.max(0, targets.protein - consumed.protein),
    carbs: Math.max(0, targets.carbs - consumed.carbs),
    fat: Math.max(0, targets.fat - consumed.fat),
  };
}
