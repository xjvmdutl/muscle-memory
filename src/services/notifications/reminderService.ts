import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Macros, MealEntry, TrainerPersona, WorkoutSchedule } from '../../types';
import { formatPersonaTemplate } from '../../personas/builtInPersonas';
import {
  formatHourMinute,
  learnMealTimePatterns,
} from '../../utils/mealPattern';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export interface ReminderSyncResult {
  scheduledCount: number;
  message: string;
}

/**
 * Schedules on-device weekly workout reminders + learned meal-time proactive
 * food recommendation notifications — 100% on-device with zero server cost!
 */
export async function syncAllReminders(params: {
  schedule: WorkoutSchedule;
  persona: TrainerPersona;
  meals?: MealEntry[];
  macroTargets?: Macros;
}): Promise<ReminderSyncResult> {
  const { schedule, persona, meals = [], macroTargets } = params;

  if (Platform.OS === 'web') {
    return {
      scheduledCount: 0,
      message:
        '웹 브라우저에서는 백그라운드 푸시가 제한됩니다. iOS/Android 앱(Expo Go 또는 빌드 앱)에서 운동 요일 + 식사 시간 맞춤 알림이 자동 예약됩니다.',
    };
  }

  await Notifications.cancelAllScheduledNotificationsAsync();

  const wantsWorkout = Boolean(schedule.reminderEnabled);
  const wantsMeals = Boolean(schedule.mealReminderEnabled);

  if (!wantsWorkout && !wantsMeals) {
    return {
      scheduledCount: 0,
      message: '모든 로컬 알림이 꺼졌습니다.',
    };
  }

  const perms = await Notifications.getPermissionsAsync();
  let status = perms.status;
  if (status !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }

  if (status !== 'granted') {
    return {
      scheduledCount: 0,
      message: '알림 권한이 허용되지 않았습니다. 기기 설정에서 알림을 켜주세요.',
    };
  }

  let workoutCount = 0;
  if (wantsWorkout) {
    for (let i = 0; i < schedule.activeDays.length; i++) {
      const day = schedule.activeDays[i];
      const plan = schedule.plansByDay[day];
      const muscleGroup = plan?.muscleGroup ?? '오늘의 운동';
      const template =
        persona.morningCheerTemplates[i % persona.morningCheerTemplates.length] ??
        persona.catchphrase;
      const body = formatPersonaTemplate(template, muscleGroup);

      // Expo weekday trigger: 1 = Sunday, 2 = Monday, ..., 7 = Saturday
      const expoWeekday = day + 1;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: `${persona.emoji} ${persona.name} · 오늘의 운동 알림`,
          body,
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: expoWeekday,
          hour: schedule.reminderHour,
          minute: schedule.reminderMinute,
        },
      });
      workoutCount++;
    }
  }

  let mealCount = 0;
  if (wantsMeals) {
    const patterns = learnMealTimePatterns(meals);
    const perMealProtein = Math.max(
      25,
      Math.round((macroTargets?.protein ?? 140) / 3)
    );
    const chickenGrams = Math.min(
      220,
      Math.max(100, Math.round(((perMealProtein / 23) * 100) / 10) * 10)
    );

    for (const slot of patterns) {
      const timeStr = formatHourMinute(slot.hour, slot.minute);
      const menuHint =
        slot.slot === 'breakfast'
          ? `계란 2~3개 + 그릭요거트(또는 닭가슴살 100g) + 밥 반 공기`
          : `닭가슴살 ${chickenGrams}g + 햇반 1개 + 채소`;

      const body =
        persona.id === 'iron_kim'
          ? `회원님! 평소 ${slot.label} 시간(${timeStr})입니다! 오늘은 [${menuHint}] 챙겨 먹고 근손실 막읍시다!!`
          : persona.id === 'gentle_dajeong'
            ? `${timeStr} ${slot.label} 먹을 시간이에요! 오늘은 [${menuHint}]로 든든하게 채워볼까요?`
            : persona.id === 'dr_form'
              ? `[${timeStr} ${slot.label}] 목표 단백질 ${perMealProtein}g 확보 권장: ${menuHint}`
              : persona.id === 'sergeant_kang'
                ? `악! ${timeStr} ${slot.label} 보급 시간이다! [${menuHint}] 즉시 섭취 실시!`
                : `야 ${timeStr}이다! ${slot.label} 먹을 때 됐어ㅋㅋ 오늘은 [${menuHint}] 어때?`;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: `${persona.emoji} ${persona.name} · ${slot.label} 식사 시간 추천`,
          body,
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: slot.hour,
          minute: slot.minute,
        },
      });
      mealCount++;
    }
  }

  return {
    scheduledCount: workoutCount + mealCount,
    message: `로컬 알림 예약 완료! (운동 주 ${workoutCount}회 · 식사 시간 역추천 매일 ${mealCount}회 · 서버비 0원)`,
  };
}

/** Backwards-compatible wrapper used by existing screens */
export async function syncWorkoutReminders(
  schedule: WorkoutSchedule,
  persona: TrainerPersona,
  meals: MealEntry[] = [],
  macroTargets?: Macros
): Promise<ReminderSyncResult> {
  return syncAllReminders({ schedule, persona, meals, macroTargets });
}
