import {
  DayOfWeek,
  DayWorkoutPlan,
  PlannedExercise,
  SplitPresetId,
  WorkoutSchedule,
} from '../types';

export interface SplitTemplate {
  id: SplitPresetId;
  label: string;
  description: string;
  recommendedDays: number;
  cycle: Array<{
    muscleGroup: string;
    exercises: Omit<PlannedExercise, 'id'>[];
  }>;
}

export const SPLIT_TEMPLATES: SplitTemplate[] = [
  {
    id: 'full_body',
    label: '무분할 (전신)',
    description: '주 2~3회 입문자·바쁜 직장인 최적',
    recommendedDays: 3,
    cycle: [
      {
        muscleGroup: '전신 A (하체·밀기·등)',
        exercises: [
          {
            name: '고블릿 스쿼트 (또는 바벨 스쿼트)',
            sets: 4,
            reps: '8~10회',
            breathingTip: '내려가기 전 코로 복압 채우고, 올라올 때 스티킹 포인트 지나며 날숨',
          },
          {
            name: '덤벨 벤치프레스',
            sets: 3,
            reps: '10회',
            breathingTip: '내릴 때 들숨·견갑 고정, 밀어 올리며 힘차게 날숨',
          },
          {
            name: '랫풀다운',
            sets: 3,
            reps: '10~12회',
            breathingTip: '바를 당기며 날숨, 천천히 이완하며 들숨',
          },
          {
            name: '플랭크',
            sets: 3,
            reps: '45초',
            breathingTip: '숨 참지 말고 짧고 규칙적으로 복압 유지 호흡',
          },
        ],
      },
      {
        muscleGroup: '전신 B (힙힌지·어깨·등)',
        exercises: [
          {
            name: '루마니안 데드리프트',
            sets: 4,
            reps: '8~10회',
            breathingTip: '상단에서 들숨 브레이싱, 엉덩이 밀며 올라올 때 날숨',
          },
          {
            name: '오버헤드 덤벨 프레스',
            sets: 3,
            reps: '10회',
            breathingTip: '갈비뼈 들리지 않게 복압 잡고 밀어 올리며 날숨',
          },
          {
            name: '시티드 케이블 로우',
            sets: 3,
            reps: '12회',
            breathingTip: '팔꿈치 뒤로 당길 때 날숨, 가슴 열며 컨트롤',
          },
          {
            name: '워킹 런지',
            sets: 3,
            reps: '각 10회',
            breathingTip: '하강 시 들숨, 앞발 뒤꿈치로 지면 밀며 날숨',
          },
        ],
      },
    ],
  },
  {
    id: 'upper_lower',
    label: '2분할 (상체 / 하체)',
    description: '주 4회 균형 잡힌 근비대 & 회복',
    recommendedDays: 4,
    cycle: [
      {
        muscleGroup: '상체 (가슴·등·어깨)',
        exercises: [
          {
            name: '인클라인 덤벨 프레스',
            sets: 4,
            reps: '8~10회',
            breathingTip: '하강 시 천천히 들숨, 수축 시 날숨으로 흉근 집중',
          },
          {
            name: '바벨 로우 (또는 렛풀다운)',
            sets: 4,
            reps: '8~10회',
            breathingTip: '복압 유지한 채 당길 때 날숨, 허리 말림 주의',
          },
          {
            name: '사이드 레터럴 레이즈',
            sets: 4,
            reps: '15회',
            breathingTip: '승모근 힘 빼고 들어 올릴 때 가볍게 날숨',
          },
          {
            name: '케이블 트라이셉스 푸시다운',
            sets: 3,
            reps: '12회',
            breathingTip: '팔꿈치 고정, 아래로 펼치며 날숨',
          },
        ],
      },
      {
        muscleGroup: '하체 & 코어',
        exercises: [
          {
            name: '바벨 백 스쿼트',
            sets: 4,
            reps: '6~8회',
            breathingTip: '상단 발살바 복압 세팅 → 하강 → 상승 후반부 날숨',
          },
          {
            name: '루마니안 데드리프트',
            sets: 4,
            reps: '8~10회',
            breathingTip: '햄스트링 텐션 느끼며 들숨 유지, 힙 락아웃 시 날숨',
          },
          {
            name: '불가리안 스플릿 스쿼트',
            sets: 3,
            reps: '각 10회',
            breathingTip: '균형 유지하며 내려갈 때 들숨, 올라올 때 날숨',
          },
          {
            name: '행잉 레그 레이즈',
            sets: 3,
            reps: '12회',
            breathingTip: '골반 말아 올리며 길게 날숨',
          },
        ],
      },
    ],
  },
  {
    id: 'ppl',
    label: '3분할 (밀기 / 당기기 / 하체)',
    description: '주 3~6회 가장 검증된 PPL 루틴',
    recommendedDays: 3,
    cycle: [
      {
        muscleGroup: '밀기 (가슴·어깨·삼두)',
        exercises: [
          {
            name: '바벨 벤치프레스',
            sets: 4,
            reps: '6~8회',
            breathingTip: '가슴 터치까지 복압 유지, 밀어 올리며 힘차게 날숨',
          },
          {
            name: '오버헤드 프레스',
            sets: 4,
            reps: '8~10회',
            breathingTip: '둔근·복부 조인 상태로 머리 위로 밀며 날숨',
          },
          {
            name: '인클라인 덤벨 프레스',
            sets: 3,
            reps: '10~12회',
            breathingTip: '견갑 후인 하강 유지, 2초 하강 들숨 / 1초 상승 날숨',
          },
          {
            name: '사이드 레터럴 레이즈',
            sets: 4,
            reps: '15회',
            breathingTip: '반동 없이 올리며 짧게 날숨',
          },
        ],
      },
      {
        muscleGroup: '당기기 (등·후면어깨·이두)',
        exercises: [
          {
            name: '풀업 (또는 어시스트 풀업)',
            sets: 4,
            reps: '6~10회',
            breathingTip: '흉추 열며 올라갈 때 날숨, 완전히 내려오며 들숨',
          },
          {
            name: '바벨 로우',
            sets: 4,
            reps: '8~10회',
            breathingTip: '코어 브레이싱 고정 후 배꼽 방향으로 당기며 날숨',
          },
          {
            name: '페이스 풀',
            sets: 3,
            reps: '15회',
            breathingTip: '어깨 외회전하며 날숨, 후면 삼각근 자극 집중',
          },
          {
            name: '덤벨 바이셉스 컬',
            sets: 3,
            reps: '12회',
            breathingTip: '팔꿈치 흔들림 없이 수축 시 날숨',
          },
        ],
      },
      {
        muscleGroup: '하체 (대퇴사두·둔근·햄스트링)',
        exercises: [
          {
            name: '바벨 스쿼트',
            sets: 4,
            reps: '6~8회',
            breathingTip: '360도 복압 브레이싱 후 하강, 상승 중반 이후 날숨',
          },
          {
            name: '레그 프레스',
            sets: 4,
            reps: '10~12회',
            breathingTip: '허리 뜨지 않게 고정, 밀어내며 날숨',
          },
          {
            name: '라잉 레그 컬',
            sets: 3,
            reps: '12회',
            breathingTip: '골반 패드에 밀착, 당기며 날숨',
          },
          {
            name: '카프 레이즈',
            sets: 3,
            reps: '15회',
            breathingTip: '최고점 1초 정지하며 날숨',
          },
        ],
      },
    ],
  },
  {
    id: 'four_day',
    label: '4분할 (가슴 / 등 / 어깨 / 하체)',
    description: '주 4~5회 부위별 고볼륨 집중 타격',
    recommendedDays: 4,
    cycle: [
      {
        muscleGroup: '가슴 & 삼두',
        exercises: [
          {
            name: '바벨 벤치프레스',
            sets: 4,
            reps: '6~8회',
            breathingTip: '하강 들숨·복압, 밀어내며 날숨',
          },
          {
            name: '인클라인 덤벨 프레스',
            sets: 4,
            reps: '10회',
            breathingTip: '가슴 스트레치 느끼며 들숨, 수축 시 날숨',
          },
          {
            name: '딥스 (또는 케이블 플라이)',
            sets: 3,
            reps: '12회',
            breathingTip: '어깨 과신전 주의, 밀어 올리며 날숨',
          },
        ],
      },
      {
        muscleGroup: '등 & 이두',
        exercises: [
          {
            name: '컨벤셔널 데드리프트 (또는 랙풀)',
            sets: 4,
            reps: '5~6회',
            breathingTip: '지면에서 들숨 복압 최대화, 락아웃 시 날숨',
          },
          {
            name: '랫풀다운',
            sets: 4,
            reps: '10회',
            breathingTip: '광배근 수축하며 날숨',
          },
          {
            name: '원암 덤벨 로우',
            sets: 3,
            reps: '각 10회',
            breathingTip: '골반 방향 당기며 날숨',
          },
        ],
      },
      {
        muscleGroup: '어깨 & 복근',
        exercises: [
          {
            name: '밀리터리 프레스',
            sets: 4,
            reps: '8회',
            breathingTip: '코어 잠그고 수직으로 밀며 날숨',
          },
          {
            name: '사이드 레터럴 레이즈',
            sets: 5,
            reps: '15회',
            breathingTip: '올릴 때 날숨, 내릴 때 컨트롤 들숨',
          },
          {
            name: '리어 델트 플라이',
            sets: 4,
            reps: '15회',
            breathingTip: '견갑 과도한 모임 없이 후면 집중 날숨',
          },
        ],
      },
      {
        muscleGroup: '하체 집중',
        exercises: [
          {
            name: '바벨 스쿼트',
            sets: 4,
            reps: '6~8회',
            breathingTip: '복압 유지 후 상승 후반부 날숨',
          },
          {
            name: '루마니안 데드리프트',
            sets: 4,
            reps: '10회',
            breathingTip: '힙 힌지 유지, 수축 시 날숨',
          },
          {
            name: '레그 익스텐션',
            sets: 3,
            reps: '12~15회',
            breathingTip: '무릎 펼치며 1초 수축 날숨',
          },
        ],
      },
    ],
  },
];

export const COMMON_EXERCISES = [
  '바벨 스쿼트',
  '루마니안 데드리프트',
  '컨벤셔널 데드리프트',
  '바벨 벤치프레스',
  '오버헤드 프레스',
  '풀업 / 턱걸이',
  '바벨 로우',
  '불가리안 스플릿 스쿼트',
  '푸시업',
  '플랭크',
];

const DEFAULT_DAYS_BY_COUNT: Record<number, DayOfWeek[]> = {
  2: [2, 5],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
  6: [1, 2, 3, 4, 5, 6],
  7: [1, 2, 3, 4, 5, 6, 0],
};

export function getSuggestedDays(weeklyCount: number): DayOfWeek[] {
  const clamped = Math.min(7, Math.max(2, Math.round(weeklyCount)));
  return DEFAULT_DAYS_BY_COUNT[clamped] ?? [1, 3, 5];
}

export function buildPlansFromPreset(
  preset: SplitPresetId,
  activeDays: DayOfWeek[]
): Record<number, DayWorkoutPlan> {
  const template =
    SPLIT_TEMPLATES.find((t) => t.id === preset) ?? SPLIT_TEMPLATES[2];
  const sortedDays = [...activeDays].sort((a, b) => {
    const orderA = a === 0 ? 7 : a;
    const orderB = b === 0 ? 7 : b;
    return orderA - orderB;
  });

  const plans: Record<number, DayWorkoutPlan> = {};
  sortedDays.forEach((day, idx) => {
    const slot = template.cycle[idx % template.cycle.length];
    plans[day] = {
      day,
      muscleGroup: slot.muscleGroup,
      exercises: slot.exercises.map((ex, exIdx) => ({
        ...ex,
        id: `ex_${day}_${exIdx}`,
        completed: false,
      })),
    };
  });

  return plans;
}

export interface DayMusclePreset {
  id: string;
  label: string;
  muscleGroup: string;
  exercises: Omit<PlannedExercise, 'id'>[];
}

/** Quick 1-tap day presets for per-day schedule customization */
export const DAY_MUSCLE_PRESETS: DayMusclePreset[] = [
  {
    id: 'push',
    label: '밀기 (가슴·어깨·삼두)',
    muscleGroup: '밀기 (가슴·어깨·삼두)',
    exercises: SPLIT_TEMPLATES[2].cycle[0].exercises,
  },
  {
    id: 'pull',
    label: '당기기 (등·이두)',
    muscleGroup: '당기기 (등·후면어깨·이두)',
    exercises: SPLIT_TEMPLATES[2].cycle[1].exercises,
  },
  {
    id: 'legs',
    label: '하체 집중',
    muscleGroup: '하체 (대퇴사두·둔근·햄스트링)',
    exercises: SPLIT_TEMPLATES[2].cycle[2].exercises,
  },
  {
    id: 'upper',
    label: '상체 전체',
    muscleGroup: '상체 (가슴·등·어깨)',
    exercises: SPLIT_TEMPLATES[1].cycle[0].exercises,
  },
  {
    id: 'chest',
    label: '가슴 & 삼두',
    muscleGroup: '가슴 & 삼두',
    exercises: SPLIT_TEMPLATES[3].cycle[0].exercises,
  },
  {
    id: 'back',
    label: '등 & 이두',
    muscleGroup: '등 & 이두',
    exercises: SPLIT_TEMPLATES[3].cycle[1].exercises,
  },
  {
    id: 'shoulders',
    label: '어깨 & 복근',
    muscleGroup: '어깨 & 복근',
    exercises: SPLIT_TEMPLATES[3].cycle[2].exercises,
  },
  {
    id: 'full_body',
    label: '전신 운동',
    muscleGroup: '전신 (하체·밀기·등)',
    exercises: SPLIT_TEMPLATES[0].cycle[0].exercises,
  },
];

export function updateDayPlanInSchedule(
  schedule: WorkoutSchedule,
  day: DayOfWeek,
  nextPlan: DayWorkoutPlan | null
): WorkoutSchedule {
  const nextPlans: Record<number, DayWorkoutPlan> = { ...schedule.plansByDay };
  let nextActiveDays = [...schedule.activeDays];

  if (nextPlan === null) {
    delete nextPlans[day];
    nextActiveDays = nextActiveDays.filter((d) => d !== day);
  } else {
    nextPlans[day] = { ...nextPlan, day };
    if (!nextActiveDays.includes(day)) {
      nextActiveDays.push(day);
    }
  }

  nextActiveDays.sort((a, b) => {
    const orderA = a === 0 ? 7 : a;
    const orderB = b === 0 ? 7 : b;
    return orderA - orderB;
  });

  return {
    ...schedule,
    preset: 'custom',
    activeDays: nextActiveDays,
    weeklyTargetCount: nextActiveDays.length,
    plansByDay: nextPlans,
  };
}

export function createDefaultSchedule(): WorkoutSchedule {
  const activeDays: DayOfWeek[] = [1, 3, 5];
  return {
    weeklyTargetCount: 3,
    preset: 'ppl',
    activeDays,
    plansByDay: buildPlansFromPreset('ppl', activeDays),
    reminderEnabled: false,
    reminderHour: 8,
    reminderMinute: 30,
    mealReminderEnabled: false,
  };
}
