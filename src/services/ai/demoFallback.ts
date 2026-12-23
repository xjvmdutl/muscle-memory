import {
  FormCue,
  Macros,
  MealSlot,
  PlannedExercise,
  TrainerPersona,
} from '../../types';

const SLOT_KO: Record<MealSlot, string> = {
  breakfast: '아침',
  lunch: '점심',
  dinner: '저녁',
  snack: '간식',
};

function personaPrefix(persona: TrainerPersona): string {
  switch (persona.id) {
    case 'iron_kim':
      return '회원님!!';
    case 'gentle_dajeong':
      return '회원님, 정말 잘 챙기고 계세요!';
    case 'dr_form':
      return '[영양·생체역학 분석 결과]';
    case 'sergeant_kang':
      return '악! 훈련병 보고 확인했다!';
    case 'buddy_jinho':
      return '야 이거 봤는데ㅋㅋ';
    default:
      return `${persona.name}:`;
  }
}

export function buildDemoMealAnalysis(params: {
  slot: MealSlot;
  description: string;
  hasPhoto: boolean;
  hasAfterPhoto?: boolean;
  persona: TrainerPersona;
}): { title: string; macros: Macros; coachFeedback: string } {
  const desc =
    params.description.trim() ||
    (params.hasPhoto && params.hasAfterPhoto
      ? '전·후 비교 식단'
      : params.hasPhoto || params.hasAfterPhoto
        ? '사진 식단'
        : `${SLOT_KO[params.slot]} 식사`);
  const lower = desc.toLowerCase();

  let macros: Macros = { calories: 560, protein: 34, carbs: 62, fat: 16 };
  if (lower.includes('닭가슴살') || lower.includes('프로틴') || lower.includes('계란') || lower.includes('샐러드')) {
    macros = { calories: 440, protein: 46, carbs: 36, fat: 11 };
  } else if (lower.includes('라면') || lower.includes('치킨') || lower.includes('피자') || lower.includes('버거')) {
    macros = { calories: 790, protein: 26, carbs: 84, fat: 36 };
  } else if (lower.includes('국밥') || lower.includes('김치찌개') || lower.includes('제육')) {
    macros = { calories: 680, protein: 32, carbs: 74, fat: 24 };
  }

  // Simulate leftover deduction in demo when both before & after photos are attached
  const portionNote =
    params.hasPhoto && params.hasAfterPhoto
      ? ' (먹기 전·후 비교 약 80% 섭취 반영)'
      : '';
  if (params.hasPhoto && params.hasAfterPhoto) {
    macros = {
      calories: Math.round(macros.calories * 0.8),
      protein: Math.round(macros.protein * 0.85),
      carbs: Math.round(macros.carbs * 0.75),
      fat: Math.round(macros.fat * 0.8),
    };
  }

  const prefix = personaPrefix(params.persona);
  const lowProtein = macros.protein < 30;
  const feedback =
    params.persona.id === 'iron_kim'
      ? lowProtein
        ? `${prefix} ${SLOT_KO[params.slot]} 단백질 ${macros.protein}g이면 근손실 비상입니다!!${portionNote} 다음 끼니에 닭가슴살 150g이나 계란 3개 무조건 추가하세요!!`
        : `${prefix} ${SLOT_KO[params.slot]} 단백질 ${macros.protein}g 깔끔합니다!${portionNote} 이 페이스 유지해서 오늘 운동 때 찢어버립시다!!`
      : params.persona.id === 'gentle_dajeong'
        ? `${prefix} ${SLOT_KO[params.slot]}을 ${desc}(으)로 챙겨 드셨네요.${portionNote} 단백질은 약 ${macros.protein}g 정도예요. 다음 식사에 채소와 단백질 한 가지만 더 곁들이면 완벽해요!`
        : params.persona.id === 'dr_form'
          ? `${prefix} 추정 열량 ${macros.calories}kcal (P ${macros.protein}g / C ${macros.carbs}g / F ${macros.fat}g)${portionNote}. 근단백 합성 최적화를 위해 끼니당 최소 30g 이상 단백질 확보를 권장합니다.`
          : params.persona.id === 'sergeant_kang'
            ? `${prefix} ${SLOT_KO[params.slot]} 보급 확인(${macros.calories}kcal, 단백질 ${macros.protein}g)${portionNote}. 물 500ml 추가 섭취하고 다음 전투(운동) 대비하라!`
            : `${prefix} ${desc} 맛있겠네!${portionNote} 대충 ${macros.calories}kcal에 단백질 ${macros.protein}g 정도 각인데, 다음 끼니에 단백질만 조금 더 채워주면 딱이다~`;

  return {
    title: desc,
    macros,
    coachFeedback: feedback,
  };
}

export function buildDemoFormAnalysis(params: {
  exerciseName: string;
  bodyNotes: string;
  injuries: string;
  persona: TrainerPersona;
}): {
  overallScore: number;
  postureScore: number;
  breathingScore: number;
  cues: FormCue[];
  breathingGuide: string;
  bodyTailoredTips: string[];
  coachSummary: string;
} {
  const ex = params.exerciseName || '바벨 스쿼트';
  const bodyContext = params.bodyNotes || params.injuries;
  const cues: FormCue[] = [
    {
      timestamp: '0:01',
      severity: 'good',
      focus: 'posture',
      observation: `${ex} 시작 셋업에서 발바닥 3점 지지와 척추 중립 정렬이 안정적입니다.`,
      correction: '현재 셋업 루틴을 매 세트 첫 회 전에 동일하게 유지하세요.',
    },
    {
      timestamp: '0:03',
      severity: 'fix',
      focus: 'breathing',
      observation: '하강(이심성) 구간 진입 직전 복압 세팅이 짧아 최저점에서 상체가 약간 흔들립니다.',
      correction: '내려가기 전 코로 배·옆구리 360도 팽창(브레이싱) 후 1초 잠근 상태로 하강하세요.',
    },
    {
      timestamp: '0:05',
      severity: 'caution',
      focus: 'posture',
      observation: '상승 전환점(스티킹 포인트)에서 무게중심이 살짝 앞쪽으로 이동하는 경향이 보입니다.',
      correction: '발바닥 중앙(미드풋)으로 지면을 수직 밀어내며, 구간 통과 직후 힘차게 날숨하세요.',
    },
  ];

  const breathingGuide = `${ex} 호흡 리듬: [준비] 코로 깊게 들숨하며 360도 복압 세팅 → [하강 & 전환점] 복압 유지(발살바) → [상승 후반 1/3] "후-" 강하게 날숨하며 락아웃.`;

  const bodyTailoredTips = [
    bodyContext
      ? `입력된 체형/부상 메모("${bodyContext}")를 고려해 가동범위 끝단 반동을 줄이고 2초 천천히 하강하는 템포를 권장합니다.`
      : '스탠스 너비를 어깨보다 5~10cm 넓히고 발끝을 15도 바깥으로 열어 고관절 공간을 확보하세요.',
    '본 세트 전 빈 봉 또는 저중량으로 3초 정지(포즈) 워밍업 1세트를 넣으면 호흡과 궤적이 바로 잡힙니다.',
  ];

  const prefix = personaPrefix(params.persona);
  const coachSummary = `${prefix} ${ex} 전체 폼이 나쁘지 않지만, 하강 전 복압 브레이싱 1초만 더 챙기면 무게가 바로 5~10kg 올라갑니다! 다음 세트엔 호흡 타이밍부터 맞춰서 영상 다시 찍어봅시다. (설정에서 API 키를 연결하면 실제 영상 프레임을 분석해드려요!)`;

  return {
    overallScore: 81,
    postureScore: 84,
    breathingScore: 76,
    cues,
    breathingGuide,
    bodyTailoredTips,
    coachSummary,
  };
}

export function buildDemoPivotWorkout(params: {
  muscleGroup: string;
  condition: string;
  persona: TrainerPersona;
}): {
  muscleGroup: string;
  coachMessage: string;
  exercises: PlannedExercise[];
} {
  const prefix = personaPrefix(params.persona);
  return {
    muscleGroup: `${params.muscleGroup} (컨디션 맞춤 경량화)`,
    coachMessage: `${prefix} "${params.condition}" 상태라면 무리한 고중량보다 관절 보호 + 혈류 순환 볼륨으로 전환하는 게 100배 이득입니다. 호흡 길게 가져가면서 딱 35분만 깔끔하게 끝냅시다!`,
    exercises: [
      {
        id: `pivot_${Date.now()}_1`,
        name: '가동성 워밍업 & 밴드 풀 어파트',
        sets: 2,
        reps: '15회',
        breathingTip: '코로 3초 들숨, 입으로 4초 천천히 날숨',
        completed: false,
      },
      {
        id: `pivot_${Date.now()}_2`,
        name: `${params.muscleGroup.split(' ')[0]} 머신 컨트롤 세트 (RPE 6~7)`,
        sets: 3,
        reps: '12회',
        breathingTip: '관절 부담 줄이려 2초 천천히 내리며 들숨, 밀/당길 때 날숨',
        completed: false,
      },
      {
        id: `pivot_${Date.now()}_3`,
        name: '코어 데드버그 & 흉추 스트레칭',
        sets: 3,
        reps: '10회',
        breathingTip: '허리가 바닥에서 뜨지 않게 날숨마다 복부 밀착',
        completed: false,
      },
    ],
  };
}

export function buildDemoChatReply(params: {
  userMessage: string;
  persona: TrainerPersona;
  todayMuscle: string;
}): string {
  const prefix = personaPrefix(params.persona);
  return `${prefix} "${params.userMessage}" 말씀 잘 들었습니다!\n\n오늘 예정된 루틴은 [${params.todayMuscle}]이고, 운동 전 호흡 세팅(복압 360도 유지)과 단백질 챙기기가 핵심입니다.\n\n💡 현재 [데모 모드]로 동작 중이에요. 하단 [설정] 탭에서 Gemini / OpenAI / Claude API 키 또는 본인 에이전트 주소를 입력하면 내 식단·영상·체형을 실시간 AI로 코칭받을 수 있습니다!`;
}
