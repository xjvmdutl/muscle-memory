import { Macros, MealEntry, MealSlot, TrainerPersona } from '../types';
import { remainingMacros, sumMacros } from './nutrition';

export interface LearnedMealSlotTime {
  slot: Exclude<MealSlot, 'snack'>;
  label: string;
  hour: number;
  minute: number;
  sampleCount: number;
  isLearned: boolean;
}

export interface ProactiveMealRecommendation {
  targetSlot: Exclude<MealSlot, 'snack'>;
  slotLabel: string;
  scheduledTimeText: string;
  sampleCount: number;
  frequentFoods: string[];
  concreteMenu: string;
  personaPitch: string;
  remaining: Macros;
}

const DEFAULT_MEAL_TIMES: Record<
  Exclude<MealSlot, 'snack'>,
  { label: string; hour: number; minute: number }
> = {
  breakfast: { label: '아침', hour: 8, minute: 0 },
  lunch: { label: '점심', hour: 12, minute: 20 },
  dinner: { label: '저녁', hour: 19, minute: 0 },
};

const CORE_SLOTS: Array<Exclude<MealSlot, 'snack'>> = [
  'breakfast',
  'lunch',
  'dinner',
];

export function formatHourMinute(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * Learns the user's average eating time per meal slot from accumulated meal logs.
 * Falls back to sensible defaults when fewer than 1 sample exists for a slot.
 */
export function learnMealTimePatterns(
  meals: MealEntry[]
): LearnedMealSlotTime[] {
  return CORE_SLOTS.map((slot) => {
    const defaults = DEFAULT_MEAL_TIMES[slot];
    const samples = meals
      .filter((m) => m.slot === slot && Boolean(m.createdAt))
      .map((m) => {
        const d = new Date(m.createdAt);
        if (Number.isNaN(d.getTime())) return null;
        return d.getHours() * 60 + d.getMinutes();
      })
      .filter((v): v is number => v !== null);

    if (samples.length === 0) {
      return {
        slot,
        label: defaults.label,
        hour: defaults.hour,
        minute: defaults.minute,
        sampleCount: 0,
        isLearned: false,
      };
    }

    const avgMinutes = Math.round(
      samples.reduce((sum, mins) => sum + mins, 0) / samples.length
    );
    const hour = Math.floor(avgMinutes / 60) % 24;
    const minute = avgMinutes % 60;

    return {
      slot,
      label: defaults.label,
      hour,
      minute,
      sampleCount: samples.length,
      isLearned: true,
    };
  });
}

export function extractFrequentFoods(meals: MealEntry[], limit: number = 4): string[] {
  const counts = new Map<string, number>();
  for (const m of meals) {
    const key = m.title.trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([food]) => food);
}

/**
 * Picks the next relevant meal slot for the current clock time and crafts
 * a concrete portion recommendation (e.g., "닭가슴살 150g + 햇반 1개") based on
 * remaining macros and accumulated eating history.
 */
export function buildProactiveMealRecommendation(params: {
  allMeals: MealEntry[];
  todayMeals: MealEntry[];
  targets: Macros;
  persona: TrainerPersona;
  now?: Date;
}): ProactiveMealRecommendation {
  const now = params.now ?? new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const patterns = learnMealTimePatterns(params.allMeals);
  const consumed = sumMacros(params.todayMeals);
  const rem = remainingMacros(params.targets, consumed);
  const eatenSlots = new Set(params.todayMeals.map((m) => m.slot));

  // Find the next unlogged meal slot near or after current time (within 90min grace)
  let chosen =
    patterns.find(
      (p) => !eatenSlots.has(p.slot) && p.hour * 60 + p.minute >= nowMinutes - 90
    ) ??
    patterns.find((p) => !eatenSlots.has(p.slot)) ??
    patterns[patterns.length - 1];

  const remainingCoreSlots = Math.max(
    1,
    CORE_SLOTS.filter((s) => !eatenSlots.has(s)).length
  );

  // Per-meal target slice from remaining macros
  const mealProteinGoal = Math.max(20, Math.round(rem.protein / remainingCoreSlots));
  const mealCarbGoal = Math.max(25, Math.round(rem.carbs / remainingCoreSlots));

  // Translate protein grams into realistic Korean staples (닭가슴살 ~23g protein per 100g)
  const chickenGrams = Math.min(250, Math.max(100, Math.round((mealProteinGoal / 23) * 100 / 10) * 10));
  const ricePortion =
    mealCarbGoal >= 60 ? '햇반 1개(210g)' : mealCarbGoal >= 35 ? '햇반 반 공기~2/3공기' : '고구마 100g';

  const concreteMenu =
    chosen.slot === 'breakfast'
      ? `계란 2~3개 + 그릭요거트(또는 닭가슴살 ${Math.min(120, chickenGrams)}g) + ${ricePortion}`
      : `닭가슴살 ${chickenGrams}g + ${ricePortion} + 채소 한 줌`;

  const timeText = formatHourMinute(chosen.hour, chosen.minute);
  const frequentFoods = extractFrequentFoods(params.allMeals, 4);

  const personaPitch =
    params.persona.id === 'iron_kim'
      ? `회원님!! ${timeText} ${chosen.label} 먹을 시간입니다!! 남은 단백질 ${rem.protein}g 채우려면 지금 바로 [${concreteMenu}] 들어갑시다!!`
      : params.persona.id === 'gentle_dajeong'
        ? `${timeText}쯤 ${chosen.label} 챙겨 드실 시간이에요! 오늘 남은 단백질(${rem.protein}g)에 맞춰 [${concreteMenu}] 가볍게 드셔볼까요?`
        : params.persona.id === 'dr_form'
          ? `[${timeText} ${chosen.label} 영양 가이드] 잔여 목표 P ${rem.protein}g / C ${rem.carbs}g. 권장 조합: ${concreteMenu}.`
          : params.persona.id === 'sergeant_kang'
            ? `악! ${timeText} ${chosen.label} 보급 시간이다! 지금 즉시 [${concreteMenu}] 섭취 실시!`
            : `야 벌써 ${timeText}이다ㅋㅋ ${chosen.label} 먹을 때 됐어! 오늘은 [${concreteMenu}] 딱 먹어주면 단백질 완벽함~`;

  return {
    targetSlot: chosen.slot,
    slotLabel: chosen.label,
    scheduledTimeText: timeText,
    sampleCount: chosen.sampleCount,
    frequentFoods,
    concreteMenu,
    personaPitch,
    remaining: rem,
  };
}
