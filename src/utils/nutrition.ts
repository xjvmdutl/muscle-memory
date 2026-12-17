import { BodyProfile, FitnessGoal, Macros, MealEntry } from '../types';

export const GOAL_LABELS: Record<FitnessGoal, string> = {
  bulk: '벌크업 (근매스 극대화)',
  lean_bulk: '린매스업 (체지방 최소 증량)',
  cut: '다이어트 (체지방 감량)',
  maintain: '유지 & 체력 향상',
};

/**
 * Computes daily calorie and macro targets using Mifflin-St Jeor + goal offsets.
 */
export function calculateMacroTargets(
  profile: BodyProfile,
  weeklyWorkoutCount: number = 4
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

  const calories =
    profile.customCalorieTarget && profile.customCalorieTarget > 800
      ? Math.round(profile.customCalorieTarget)
      : Math.max(1300, Math.round((tdee + goalAdjustment[profile.goal]) / 10) * 10);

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
