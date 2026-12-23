import { MuscleMemoryState } from '../types';
import { addDays, DAY_LABELS_KO, formatDateKey, getCurrentWeekRange, getDayOfWeek } from './date';
import { calculateMacroTargets, sumMacros } from './nutrition';

export interface WeeklyDayStat {
  date: string;
  dayLabel: string;
  workedOut: boolean;
  calories: number;
  protein: number;
  mealCount: number;
  formCount: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface WeeklySnapshot {
  weekOffset: number;
  weekStart: string;
  weekEnd: string;
  rangeLabel: string;
  titleLabel: string;
  workoutCompleted: number;
  workoutTarget: number;
  workoutRate: number;
  avgCalories: number;
  avgProtein: number;
  targetCalories: number;
  targetProtein: number;
  mealCount: number;
  mealDays: number;
  formCount: number;
  avgFormScore: number | null;
  days: WeeklyDayStat[];
}

function formatShortMD(dateKey: string): string {
  const [, m, d] = dateKey.split('-').map(Number);
  return `${m}.${d}`;
}

/**
 * Returns an anchor dateKey shifted by `weekOffset` weeks (0 = this week, -1 = last week).
 */
export function getWeekAnchorDate(
  weekOffset: number = 0,
  todayKey: string = formatDateKey()
): string {
  return addDays(todayKey, weekOffset * 7);
}

/**
 * Computes real-time weekly metrics and Mon–Sun daily breakdown for any week.
 */
export function computeWeeklySnapshot(
  state: MuscleMemoryState,
  weekOffset: number = 0,
  todayKey: string = formatDateKey()
): WeeklySnapshot {
  const anchor = getWeekAnchorDate(weekOffset, todayKey);
  const { start, end, dates } = getCurrentWeekRange(anchor);

  const targets = calculateMacroTargets(
    state.profile,
    state.schedule.weeklyTargetCount
  );

  const completedWorkoutDates = new Set(
    state.workoutLogs
      .filter((l) => l.completed && dates.includes(l.date))
      .map((l) => l.date)
  );

  const weekMeals = state.meals.filter((m) => dates.includes(m.date));
  const weekForms = state.formAnalyses.filter((f) => dates.includes(f.date));

  const days: WeeklyDayStat[] = dates.map((date) => {
    const dayMeals = weekMeals.filter((m) => m.date === date);
    const macros = sumMacros(dayMeals);
    const dayForms = weekForms.filter((f) => f.date === date);
    return {
      date,
      dayLabel: DAY_LABELS_KO[getDayOfWeek(date)],
      workedOut: completedWorkoutDates.has(date),
      calories: macros.calories,
      protein: macros.protein,
      mealCount: dayMeals.length,
      formCount: dayForms.length,
      isToday: date === todayKey,
      isFuture: date > todayKey,
    };
  });

  const workoutCompleted = completedWorkoutDates.size;
  const workoutTarget = Math.max(1, state.schedule.weeklyTargetCount);
  const workoutRate = Math.min(
    100,
    Math.round((workoutCompleted / workoutTarget) * 100)
  );

  const mealDays = new Set(weekMeals.map((m) => m.date)).size;
  const totalMacros = sumMacros(weekMeals);
  const avgCalories = mealDays > 0 ? Math.round(totalMacros.calories / mealDays) : 0;
  const avgProtein = mealDays > 0 ? Math.round(totalMacros.protein / mealDays) : 0;

  const avgFormScore =
    weekForms.length > 0
      ? Math.round(
          weekForms.reduce((sum, f) => sum + f.overallScore, 0) / weekForms.length
        )
      : null;

  const rangeLabel = `${formatShortMD(start)} ~ ${formatShortMD(end)}`;
  const titleLabel =
    weekOffset === 0
      ? '이번 주'
      : weekOffset === -1
        ? '지난 주'
        : `${Math.abs(weekOffset)}주 전`;

  return {
    weekOffset,
    weekStart: start,
    weekEnd: end,
    rangeLabel,
    titleLabel,
    workoutCompleted,
    workoutTarget,
    workoutRate,
    avgCalories,
    avgProtein,
    targetCalories: targets.calories,
    targetProtein: targets.protein,
    mealCount: weekMeals.length,
    mealDays,
    formCount: weekForms.length,
    avgFormScore,
    days,
  };
}
