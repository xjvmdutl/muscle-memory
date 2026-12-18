export type MuscleCategory = 'legs' | 'chest' | 'back' | 'shoulders' | 'arms_core';

export interface ExerciseVideoGuide {
  id: string;
  number: number;
  name: string;
  category: MuscleCategory;
  categoryLabel: string;
  videoId: string;
  url: string;
  aliases: string[];
}

export const MUSCLE_CATEGORIES: Array<{
  id: 'all' | MuscleCategory;
  label: string;
}> = [
  { id: 'all', label: '전체 (27)' },
  { id: 'legs', label: '🦵 하체' },
  { id: 'chest', label: '🏋️ 가슴' },
  { id: 'back', label: '🦍 등' },
  { id: 'shoulders', label: '🥥 어깨' },
  { id: 'arms_core', label: '💪 팔·코어' },
];

export const EXERCISE_VIDEOS: ExerciseVideoGuide[] = [
  // 🦵 하체 (8종)
  {
    id: 'barbell_squat',
    number: 1,
    name: '바벨 스쿼트',
    category: 'legs',
    categoryLabel: '하체',
    videoId: 'HgDbxDSq8fM',
    url: 'https://youtube.com/shorts/HgDbxDSq8fM',
    aliases: ['바벨 스쿼트', '바벨 백 스쿼트', '고블릿 스쿼트', '백 스쿼트', '스쿼트'],
  },
  {
    id: 'romanian_deadlift',
    number: 2,
    name: '루마니안 데드리프트',
    category: 'legs',
    categoryLabel: '하체',
    videoId: '7iy2XhMlrFU',
    url: 'https://youtube.com/shorts/7iy2XhMlrFU',
    aliases: ['루마니안 데드리프트', 'rdl'],
  },
  {
    id: 'bulgarian_split_squat',
    number: 3,
    name: '불가리안 스플릿 스쿼트',
    category: 'legs',
    categoryLabel: '하체',
    videoId: 'ms7R7xb7cxw',
    url: 'https://youtube.com/shorts/ms7R7xb7cxw',
    aliases: ['불가리안 스플릿 스쿼트', '스플릿 스쿼트'],
  },
  {
    id: 'walking_lunge',
    number: 4,
    name: '워킹 런지',
    category: 'legs',
    categoryLabel: '하체',
    videoId: '_4CYf9nsPBY',
    url: 'https://youtube.com/shorts/_4CYf9nsPBY',
    aliases: ['워킹 런지', '런지'],
  },
  {
    id: 'leg_press',
    number: 5,
    name: '레그 프레스',
    category: 'legs',
    categoryLabel: '하체',
    videoId: 'GyKXXWrU-AI',
    url: 'https://youtube.com/shorts/GyKXXWrU-AI',
    aliases: ['레그 프레스', '레그프레스'],
  },
  {
    id: 'leg_extension',
    number: 6,
    name: '레그 익스텐션',
    category: 'legs',
    categoryLabel: '하체',
    videoId: '5zA0KbnF_e4',
    url: 'https://youtube.com/shorts/5zA0KbnF_e4',
    aliases: ['레그 익스텐션', '레그익스텐션'],
  },
  {
    id: 'lying_leg_curl',
    number: 7,
    name: '라잉 레그 컬',
    category: 'legs',
    categoryLabel: '하체',
    videoId: 'wM6H89sUaB0',
    url: 'https://youtube.com/shorts/wM6H89sUaB0',
    aliases: ['라잉 레그 컬', '레그 컬', '레그컬'],
  },
  {
    id: 'calf_raise',
    number: 8,
    name: '카프 레이즈',
    category: 'legs',
    categoryLabel: '하체',
    videoId: 'gd45xEvxGdc',
    url: 'https://youtube.com/shorts/gd45xEvxGdc',
    aliases: ['카프 레이즈', '카프레이즈'],
  },

  // 🏋️ 가슴 (5종)
  {
    id: 'barbell_bench_press',
    number: 9,
    name: '바벨 벤치프레스',
    category: 'chest',
    categoryLabel: '가슴',
    videoId: 'TK6Z_5u2wJw',
    url: 'https://youtube.com/shorts/TK6Z_5u2wJw',
    aliases: ['바벨 벤치프레스', '벤치프레스', '벤치 프레스'],
  },
  {
    id: 'dumbbell_bench_press',
    number: 10,
    name: '덤벨 벤치프레스',
    category: 'chest',
    categoryLabel: '가슴',
    videoId: 'EEV3rWVBgnc',
    url: 'https://youtube.com/shorts/EEV3rWVBgnc',
    aliases: ['덤벨 벤치프레스', '덤벨 벤치 프레스'],
  },
  {
    id: 'incline_dumbbell_press',
    number: 11,
    name: '인클라인 덤벨 프레스',
    category: 'chest',
    categoryLabel: '가슴',
    videoId: 'ghb1FsBKF4s',
    url: 'https://youtube.com/shorts/ghb1FsBKF4s',
    aliases: ['인클라인 덤벨 프레스', '인클라인 프레스'],
  },
  {
    id: 'dips',
    number: 12,
    name: '딥스',
    category: 'chest',
    categoryLabel: '가슴',
    videoId: 'UC7j4_uKl3c',
    url: 'https://youtube.com/shorts/UC7j4_uKl3c',
    aliases: ['딥스', '케이블 플라이'],
  },
  {
    id: 'push_up',
    number: 13,
    name: '푸시업',
    category: 'chest',
    categoryLabel: '가슴',
    videoId: 'F0USSkPiV9k',
    url: 'https://youtube.com/shorts/F0USSkPiV9k',
    aliases: ['푸시업', '푸쉬업', '팔굽혀펴기'],
  },

  // 🦍 등 (6종)
  {
    id: 'conventional_deadlift',
    number: 14,
    name: '컨벤셔널 데드리프트',
    category: 'back',
    categoryLabel: '등',
    videoId: 'nwUb5pMXKXg',
    url: 'https://youtube.com/shorts/nwUb5pMXKXg',
    aliases: ['컨벤셔널 데드리프트', '랙풀', '데드리프트'],
  },
  {
    id: 'pull_up',
    number: 15,
    name: '풀업(턱걸이)',
    category: 'back',
    categoryLabel: '등',
    videoId: '4JLWCALpinY',
    url: 'https://youtube.com/shorts/4JLWCALpinY',
    aliases: ['풀업(턱걸이)', '풀업', '어시스트 풀업', '턱걸이'],
  },
  {
    id: 'lat_pulldown',
    number: 16,
    name: '랫풀다운',
    category: 'back',
    categoryLabel: '등',
    videoId: 'BQeXqwsFbEI',
    url: 'https://youtube.com/shorts/BQeXqwsFbEI',
    aliases: ['랫풀다운', '렛풀다운', '랫 풀다운'],
  },
  {
    id: 'barbell_row',
    number: 17,
    name: '바벨 로우',
    category: 'back',
    categoryLabel: '등',
    videoId: 'm6_7mdyQjy0',
    url: 'https://youtube.com/shorts/m6_7mdyQjy0',
    aliases: ['바벨 로우', '바벨로우'],
  },
  {
    id: 'seated_cable_row',
    number: 18,
    name: '시티드 케이블 로우',
    category: 'back',
    categoryLabel: '등',
    videoId: 'Clvt4w1xXBw',
    url: 'https://youtube.com/shorts/Clvt4w1xXBw',
    aliases: ['시티드 케이블 로우', '케이블 로우'],
  },
  {
    id: 'one_arm_dumbbell_row',
    number: 19,
    name: '원암 덤벨 로우',
    category: 'back',
    categoryLabel: '등',
    videoId: 'UmOR1AOIarE',
    url: 'https://youtube.com/shorts/UmOR1AOIarE',
    aliases: ['원암 덤벨 로우', '덤벨 로우'],
  },

  // 🥥 어깨 (4종)
  {
    id: 'overhead_press',
    number: 20,
    name: '오버헤드 프레스',
    category: 'shoulders',
    categoryLabel: '어깨',
    videoId: 'PBav0aOmGZE',
    url: 'https://youtube.com/shorts/PBav0aOmGZE',
    aliases: ['오버헤드 프레스', '오버헤드 덤벨 프레스', '밀리터리 프레스', '숄더 프레스'],
  },
  {
    id: 'side_lateral_raise',
    number: 21,
    name: '사이드 레터럴 레이즈',
    category: 'shoulders',
    categoryLabel: '어깨',
    videoId: '5qfZn-ZWyJg',
    url: 'https://youtube.com/shorts/5qfZn-ZWyJg',
    aliases: ['사이드 레터럴 레이즈', '레터럴 레이즈', '사레레'],
  },
  {
    id: 'face_pull',
    number: 22,
    name: '페이스 풀',
    category: 'shoulders',
    categoryLabel: '어깨',
    videoId: 'zSKvq-wWFbI',
    url: 'https://youtube.com/shorts/zSKvq-wWFbI',
    aliases: ['페이스 풀', '페이스풀'],
  },
  {
    id: 'rear_delt_fly',
    number: 23,
    name: '리어 델트 플라이',
    category: 'shoulders',
    categoryLabel: '어깨',
    videoId: '8oPRmsHC0bc',
    url: 'https://youtube.com/shorts/8oPRmsHC0bc',
    aliases: ['리어 델트 플라이', '리어델트'],
  },

  // 💪 팔 & 코어 (4종)
  {
    id: 'dumbbell_biceps_curl',
    number: 24,
    name: '덤벨 바이셉스 컬',
    category: 'arms_core',
    categoryLabel: '팔·코어',
    videoId: 'aQ9tGsMUjSw',
    url: 'https://youtube.com/shorts/aQ9tGsMUjSw',
    aliases: ['덤벨 바이셉스 컬', '바이셉스 컬', '덤벨 컬', '이두 컬'],
  },
  {
    id: 'cable_triceps_pushdown',
    number: 25,
    name: '케이블 트라이셉스 푸시다운',
    category: 'arms_core',
    categoryLabel: '팔·코어',
    videoId: 'VKvzVP4c0Hw',
    url: 'https://youtube.com/shorts/VKvzVP4c0Hw',
    aliases: ['케이블 트라이셉스 푸시다운', '트라이셉스 푸시다운', '푸시다운'],
  },
  {
    id: 'plank',
    number: 26,
    name: '플랭크',
    category: 'arms_core',
    categoryLabel: '팔·코어',
    videoId: '4bM-9-AGtls',
    url: 'https://youtube.com/shorts/4bM-9-AGtls',
    aliases: ['플랭크'],
  },
  {
    id: 'hanging_leg_raise',
    number: 27,
    name: '행잉 레그 레이즈',
    category: 'arms_core',
    categoryLabel: '팔·코어',
    videoId: 'haQptUX-7ko',
    url: 'https://youtube.com/shorts/haQptUX-7ko',
    aliases: ['행잉 레그 레이즈', '레그 레이즈'],
  },
];

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, '');
}

/**
 * Matches an exercise name (including parenthetical alternatives like
 * "바벨 로우 (또는 렛풀다운)") to the most specific curated guide video
 * by scoring longest alias matches first.
 */
export function findExerciseVideo(exerciseName: string): ExerciseVideoGuide | null {
  const cleaned = exerciseName.trim();
  if (!cleaned) return null;

  // Prefer the primary exercise name before any "(또는 ...)" suffix
  const primaryPart = cleaned.split('(')[0].trim();
  const primaryNorm = normalize(primaryPart);
  const fullNorm = normalize(cleaned);

  let best: { guide: ExerciseVideoGuide; score: number } | null = null;

  for (const guide of EXERCISE_VIDEOS) {
    for (const alias of guide.aliases) {
      const aliasNorm = normalize(alias);
      if (!aliasNorm) continue;

      if (primaryNorm === aliasNorm) {
        return guide;
      }

      if (primaryNorm.includes(aliasNorm)) {
        const score = 1000 + aliasNorm.length;
        if (!best || score > best.score) best = { guide, score };
      } else if (fullNorm.includes(aliasNorm)) {
        const score = aliasNorm.length;
        if (!best || score > best.score) best = { guide, score };
      }
    }
  }

  return best?.guide ?? null;
}

export function getYouTubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
    videoId
  )}?rel=0&playsinline=1&modestbranding=1`;
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

export function getYouTubeSearchUrl(exerciseName: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${exerciseName} 운동법 자세 호흡`
  )}`;
}
