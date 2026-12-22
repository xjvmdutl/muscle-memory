import {
  ChatMessage,
  CoachMemory,
  DayOfWeek,
  MealSlot,
  MuscleMemoryState,
  TrainerPersona,
} from '../types';
import { formatDateKey, getDayOfWeek } from './date';
import { calculateMacroTargets, sumMacros } from './nutrition';

/** Marker the model appends before its machine-readable meta JSON. */
export const COACH_META_MARKER = '[[MM_META]]';

export type CoachAction =
  | {
      type: 'log_meal';
      slot: MealSlot;
      title: string;
      calories: number;
      protein: number;
      carbs: number;
      fat: number;
    }
  | { type: 'complete_workout' }
  | { type: 'remember'; fact: string }
  | { type: 'change_today_workout'; muscleGroup: string; exercises: CoachExercise[] }
  | {
      type: 'set_weekly_day';
      day: DayOfWeek;
      rest: boolean;
      muscleGroup: string;
      exercises: CoachExercise[];
    };

export interface CoachExercise {
  name: string;
  sets: number;
  reps: string;
  breathingTip: string;
}

function sanitizeExercises(raw: unknown): CoachExercise[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((e) => {
      const ex = (e ?? {}) as Record<string, unknown>;
      const name = String(ex.name ?? '').trim().slice(0, 40);
      if (!name) return null;
      const sets = Math.round(Number(ex.sets));
      return {
        name,
        sets: Number.isFinite(sets) && sets > 0 ? Math.min(sets, 10) : 3,
        reps: String(ex.reps ?? '10회').trim().slice(0, 20) || '10회',
        breathingTip:
          String(ex.breathingTip ?? '').trim().slice(0, 80) || '힘 쓸 때 날숨, 내릴 때 들숨',
      };
    })
    .filter((e): e is CoachExercise => e !== null)
    .slice(0, 8);
}

export interface ParsedCoachReply {
  text: string;
  actions: CoachAction[];
  suggestions: string[];
}

const MEAL_SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

function toNum(v: unknown): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 5000) : 0;
}

function sanitizeAction(raw: unknown): CoachAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  switch (a.type) {
    case 'log_meal': {
      const slot = MEAL_SLOTS.includes(a.slot as MealSlot) ? (a.slot as MealSlot) : 'snack';
      const title = String(a.title ?? '').trim().slice(0, 40);
      if (!title) return null;
      return {
        type: 'log_meal',
        slot,
        title,
        calories: toNum(a.calories),
        protein: toNum(a.protein),
        carbs: toNum(a.carbs),
        fat: toNum(a.fat),
      };
    }
    case 'complete_workout':
      return { type: 'complete_workout' };
    case 'remember': {
      const fact = String(a.fact ?? '').trim().slice(0, 120);
      return fact ? { type: 'remember', fact } : null;
    }
    case 'change_today_workout': {
      const muscleGroup = String(a.muscleGroup ?? '').trim().slice(0, 40);
      const exercises = sanitizeExercises(a.exercises);
      if (!muscleGroup || exercises.length === 0) return null;
      return { type: 'change_today_workout', muscleGroup, exercises };
    }
    case 'set_weekly_day': {
      const day = Math.round(Number(a.day));
      if (!Number.isInteger(day) || day < 0 || day > 6) return null;
      const rest = a.rest === true;
      const muscleGroup = String(a.muscleGroup ?? '').trim().slice(0, 40);
      if (!rest && !muscleGroup) return null;
      return {
        type: 'set_weekly_day',
        day: day as DayOfWeek,
        rest,
        muscleGroup,
        exercises: rest ? [] : sanitizeExercises(a.exercises),
      };
    }
    default:
      return null;
  }
}

/**
 * Splits a raw model reply into the visible text and the trailing meta block
 * (actions the trainer wants to perform + follow-up reply suggestions).
 * Never throws: a missing or malformed meta block simply yields no actions.
 */
export function parseCoachReply(raw: string): ParsedCoachReply {
  const idx = raw.indexOf(COACH_META_MARKER);
  if (idx === -1) {
    return { text: raw.trim(), actions: [], suggestions: [] };
  }

  const text = raw.slice(0, idx).trim();
  const metaRaw = raw
    .slice(idx + COACH_META_MARKER.length)
    .replace(/```(?:json)?/gi, '')
    .trim();

  let meta: { actions?: unknown; suggestions?: unknown } = {};
  const start = metaRaw.indexOf('{');
  const end = metaRaw.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      meta = JSON.parse(metaRaw.slice(start, end + 1));
    } catch {
      meta = {};
    }
  }

  const actions = Array.isArray(meta.actions)
    ? meta.actions.map(sanitizeAction).filter((a): a is CoachAction => a !== null).slice(0, 6)
    : [];

  const suggestions = Array.isArray(meta.suggestions)
    ? meta.suggestions
        .map((s) => String(s ?? '').trim())
        .filter((s) => s.length > 0 && s.length <= 60)
        .slice(0, 3)
    : [];

  return { text: text || '(응답이 비어 있어요)', actions, suggestions };
}

/** Instructions appended to the chat system prompt so any provider can trigger in-app actions. */
export function buildCoachActionInstructions(): string {
  return `[대화 규칙]
- 메신저처럼 짧고 자연스럽게 대화하세요. 보통 2~5문장, 필요할 때만 목록을 쓰세요.
- 필요하면 한 번에 질문 하나만 되물어 사용자의 상태를 더 파악하세요.
- 앱의 기록·기억을 근거로 구체적으로 말하세요(예: "어제 하체 했으니 오늘은...").

[앱 동작 실행]
- 사용자가 먹은 음식을 말하면 log_meal
- 오늘 운동을 끝냈다고 말하면 complete_workout
- 앞으로 계속 기억할 만한 개인 정보(통증, 선호 음식, 일정, 목표 등)를 말하면 remember
- "오늘 하체 말고 상체로", "오늘 피곤하니 가볍게"처럼 오늘 루틴만 바꿔 달라면 change_today_workout (3~5종목)
- "앞으로 수요일은 쉬자", "금요일을 등 운동으로"처럼 매주 반복 일정을 바꿔 달라면 set_weekly_day
  (day: 0=일 1=월 2=화 3=수 4=목 5=금 6=토, 쉬는 날이면 rest:true)
사용자가 실제로 그렇게 했다고/해달라고 말한 경우에만 실행하세요. 추측으로 기록하거나 바꾸지 마세요.
오늘만인지 매주인지 애매하면 실행하지 말고 먼저 물어보세요.

[사진]
사용자가 사진을 보내면 먼저 무엇인지 판단하세요.
- 음식 사진: 메뉴와 양을 추정해 칼로리·탄단지를 말하고, 사용자가 먹었다/먹을 거라고 하면 log_meal 로 기록
- 운동 자세 사진: 관절 정렬, 척추 중립, 무게중심, 호흡/브레이싱 관점에서 잘된 점 1개와 고칠 점 1~2개를 구체적인 큐로
- 그 밖의 사진: 트레이닝과 연결해 짧게 반응

답변 본문이 끝나면 반드시 마지막 줄에 아래 형식을 그대로 붙이세요(본문에서 이 블록을 언급하지 마세요):
${COACH_META_MARKER}{"actions":[],"suggestions":["사용자가 다음에 보낼 법한 짧은 답장1","답장2","답장3"]}

actions 항목 형식:
{"type":"log_meal","slot":"breakfast|lunch|dinner|snack","title":"음식 요약","calories":숫자,"protein":숫자,"carbs":숫자,"fat":숫자}
{"type":"complete_workout"}
{"type":"remember","fact":"기억할 사실 한 문장"}
{"type":"change_today_workout","muscleGroup":"오늘 부위 제목","exercises":[{"name":"운동명","sets":3,"reps":"10~12회","breathingTip":"호흡 팁"}]}
{"type":"set_weekly_day","day":3,"rest":false,"muscleGroup":"부위 제목","exercises":[{"name":"운동명","sets":3,"reps":"10회","breathingTip":"호흡 팁"}]}
suggestions 는 사용자 입장의 1인칭 짧은 답장(각 20자 안팎) 3개입니다.`;
}

export function buildCoachMemoryLines(memories: CoachMemory[] | undefined): string {
  if (!memories || memories.length === 0) return '';
  const items = memories
    .slice(0, 20)
    .map((m) => `- ${m.fact}`)
    .join('\n');
  return `[트레이너가 대화에서 기억해 둔 사실]\n${items}`;
}

/**
 * Converts stored chat messages into provider history turns:
 * drops error/system bubbles, labels other trainers' replies,
 * merges consecutive same-role turns and guarantees the first turn is the user's
 * (Anthropic requires it).
 */
export function buildChatHistory(
  messages: ChatMessage[],
  activePersona: TrainerPersona,
  personaNameById: (id: string) => string | undefined,
  limit = 20
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const turns: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  for (const m of messages.filter((msg) => !msg.isError).slice(-limit)) {
    let content = m.hasImage ? `${m.content}\n(사진을 함께 보냄)` : m.content;
    if (m.role === 'assistant' && m.personaId !== activePersona.id) {
      const name = personaNameById(m.personaId) ?? '다른 트레이너';
      content = `(이전 트레이너 ${name}의 답변) ${content}`;
    }
    const last = turns[turns.length - 1];
    if (last && last.role === m.role) {
      last.content = `${last.content}\n\n${content}`;
    } else {
      turns.push({ role: m.role, content });
    }
  }

  if (turns.length > 0 && turns[0].role === 'assistant') {
    turns.unshift({ role: 'user', content: '(채팅방에 들어왔어요)' });
  }
  // The current user message is sent separately as userPrompt, so history must end on the assistant.
  if (turns.length > 0 && turns[turns.length - 1].role === 'user') {
    turns.pop();
  }
  return turns;
}

function timeBand(hour: number): 'morning' | 'afternoon' | 'evening' | 'night' {
  if (hour < 11) return 'morning';
  if (hour < 17) return 'afternoon';
  if (hour < 22) return 'evening';
  return 'night';
}

/**
 * Builds a local (no API call) proactive check-in the trainer sends when the user
 * opens the chat for the first time today, plus context-aware quick replies.
 */
export function buildCoachCheckIn(
  state: MuscleMemoryState,
  persona: TrainerPersona,
  now: Date = new Date()
): { text: string; suggestions: string[] } {
  const todayKey = formatDateKey(now);
  const plan = state.schedule.plansByDay[getDayOfWeek(todayKey)];
  const muscle = plan?.muscleGroup;
  const done = state.workoutLogs.some((l) => l.date === todayKey && l.completed);
  const todayMeals = state.meals.filter((m) => m.date === todayKey);
  const consumed = sumMacros(todayMeals);
  const targets = calculateMacroTargets(state.profile, state.schedule.weeklyTargetCount);
  const proteinLeft = Math.max(0, targets.protein - consumed.protein);
  const name = state.profile.nickname || '회원님';
  const band = timeBand(now.getHours());

  const greet: Record<typeof band, string> = {
    morning: `${name}, 좋은 아침!`,
    afternoon: `${name}, 점심은 챙겼어요?`,
    evening: `${name}, 오늘 하루 어땠어요?`,
    night: `${name}, 늦은 시간까지 고생 많았어요.`,
  };

  const lines: string[] = [`${persona.emoji} ${greet[band]}`];

  if (!muscle) {
    lines.push('오늘은 회복일이에요. 스트레칭이랑 수면만 잘 챙기면 돼요.');
  } else if (done) {
    lines.push(`오늘 ${muscle} 이미 끝냈네요! 진짜 잘했어요.`);
  } else if (band === 'night') {
    lines.push(`오늘 ${muscle} 날인데 아직 기록이 없어요. 10분짜리 짧은 버전이라도 할까요?`);
  } else {
    lines.push(`오늘은 ${muscle} 하는 날이에요. 컨디션은 몇 점이에요? (10점 만점)`);
  }

  if (todayMeals.length === 0 && band !== 'morning') {
    lines.push('그리고 오늘 먹은 게 아직 하나도 기록이 안 됐어요. 뭐 먹었는지 말만 해주면 제가 바로 적어둘게요.');
  } else if (todayMeals.length > 0 && proteinLeft > 30 && band !== 'morning') {
    lines.push(`단백질이 ${proteinLeft}g 남았어요. 다음 끼니에서 채워봐요.`);
  }

  const suggestions: string[] = [];
  if (muscle && !done) {
    suggestions.push('컨디션 7점이에요');
    suggestions.push('오늘 너무 피곤해요');
  }
  if (muscle && done) suggestions.push('오늘 운동 피드백 해줘');
  if (todayMeals.length === 0) {
    suggestions.push(band === 'morning' ? '아침 아직 안 먹었어' : '점심에 제육볶음 먹었어');
  } else {
    suggestions.push('다음 끼니 뭐 먹지?');
  }
  if (!muscle) suggestions.push('가벼운 스트레칭 알려줘');

  return { text: lines.join('\n'), suggestions: suggestions.slice(0, 3) };
}

export function hasMessageOnDate(messages: ChatMessage[], dateKey: string): boolean {
  return messages.some((m) => formatDateKey(new Date(m.createdAt)) === dateKey);
}

export const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: '아침',
  lunch: '점심',
  dinner: '저녁',
  snack: '간식',
};

/**
 * Text that is safe to show while a reply is still streaming: everything before the
 * meta marker, with any half-received marker prefix at the end removed.
 */
export function visibleStreamText(textSoFar: string): string {
  const idx = textSoFar.indexOf(COACH_META_MARKER);
  if (idx !== -1) return textSoFar.slice(0, idx).trimEnd();
  for (let len = Math.min(COACH_META_MARKER.length - 1, textSoFar.length); len > 0; len--) {
    if (textSoFar.endsWith(COACH_META_MARKER.slice(0, len))) {
      return textSoFar.slice(0, -len).trimEnd();
    }
  }
  return textSoFar;
}

// Built at runtime so engines without Unicode property escapes fall back instead of failing to parse.
export const EMOJI_RE: RegExp = (() => {
  try {
    return new RegExp('\\p{Extended_Pictographic}|\\uFE0F|\\u200D', 'gu');
  } catch {
    return /[\u2600-\u27BF\uFE0F\u200D]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/g;
  }
})();

/** Strips emoji, markdown and symbols so text-to-speech reads naturally. */
export function cleanTextForSpeech(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#`>~]/g, '')
    .replace(EMOJI_RE, '')
    .replace(/[•·]/g, ', ')
    .replace(/\s+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
