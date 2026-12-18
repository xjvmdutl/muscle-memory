import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import { Badge, PersonaAvatar } from '../components/ui/Primitives';
import { ExternalAIHandoffBar } from '../components/ExternalAIHandoffBar';
import { sendCoachChatWithAI } from '../services/ai/client';
import { createId, formatDateKey, getDayOfWeek } from '../utils/date';
import {
  buildCoachCheckIn,
  CoachAction,
  CoachExercise,
  hasMessageOnDate,
  MEAL_SLOT_LABEL,
} from '../utils/coachChat';
import { updateDayPlanInSchedule } from '../utils/splits';
import { DAY_LABELS_KO } from '../utils/date';
import {
  describeSpeechInputError,
  isSpeechInputSupported,
  speakAsTrainer,
  startListening,
  stopSpeaking,
  unlockWebSpeech,
} from '../services/voice/voice';
import { ChatAppliedAction, ChatMessage, PlannedExercise, WorkoutLog } from '../types';

function toPlanned(exercises: CoachExercise[], prefix: string): PlannedExercise[] {
  return exercises.map((ex, i) => ({
    id: createId(`${prefix}_${i}`),
    name: ex.name,
    sets: ex.sets,
    reps: ex.reps,
    breathingTip: ex.breathingTip,
    completed: false,
  }));
}

/** Plays a typewriter reveal for replies that arrived in one piece (native, no streaming). */
function typewriter(text: string, onFrame: (shown: string) => void): Promise<void> {
  return new Promise((resolve) => {
    const total = text.length;
    if (total === 0) return resolve();
    const frames = Math.min(60, Math.max(8, Math.ceil(total / 6)));
    const step = Math.ceil(total / frames);
    let shown = 0;
    const timer = setInterval(() => {
      shown = Math.min(total, shown + step);
      onFrame(text.slice(0, shown));
      if (shown >= total) {
        clearInterval(timer);
        resolve();
      }
    }, 25);
  });
}

/** Renders **bold** segments; everything else as plain text. */
const RichText: React.FC<{ text: string; style: object | object[] }> = ({ text, style }) => {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={style}>
      {parts.map((part, i) =>
        part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
          <Text key={i} style={{ fontWeight: '800' }}>
            {part.slice(2, -2)}
          </Text>
        ) : (
          part
        )
      )}
    </Text>
  );
};

const TypingDots: React.FC = () => {
  const [n, setN] = useState(1);
  useEffect(() => {
    const t = setInterval(() => setN((v) => (v % 3) + 1), 400);
    return () => clearInterval(t);
  }, []);
  return <Text style={styles.typingDots}>{'●'.repeat(n)}{'○'.repeat(3 - n)}</Text>;
};

const QUICK_PROMPTS = [
  '스쿼트할 때 허리가 살짝 아픈데 호흡 어떻게 잡아?',
  '오늘 야근해서 피곤한데 30분 컷 루틴 짜줘',
  '저녁에 편의점에서 단백질 35g 채울 메뉴 추천!',
  '운동하기 싫은데 팩폭 좀 날려줘',
];

export const ChatScreen: React.FC = () => {
  const {
    state,
    aiConfig,
    activePersona,
    allPersonas,
    selectPersona,
    addChatMessage,
    clearChat,
    updateChatMessage,
    addMeal,
    deleteMeal,
    upsertWorkoutLog,
    addCoachMemory,
    deleteCoachMemory,
    updateSchedule,
    isHydrated,
  } = useApp();
  const [showMemories, setShowMemories] = useState(false);
  // Latest schedule, so several schedule actions in one reply build on each other.
  const scheduleRef = useRef(state.schedule);
  useEffect(() => {
    scheduleRef.current = state.schedule;
  }, [state.schedule]);

  // ---- Photo attachment ----
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  /** Images live only for this session (not persisted, to keep storage small). */
  const [sessionImages, setSessionImages] = useState<Record<string, string>>({});

  const pickImage = async (useCamera: boolean) => {
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setVoiceNotice('사진을 보내려면 카메라/앨범 권한을 허용해주세요.');
        return;
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5 };
      const result = useCamera
        ? await ImagePicker.launchCameraAsync(opts)
        : await ImagePicker.launchImageLibraryAsync(opts);
      if (!result.canceled && result.assets[0]?.uri) {
        setPendingImage(result.assets[0].uri);
      }
    } catch (err) {
      setVoiceNotice(err instanceof Error ? err.message : '사진을 불러오지 못했어요.');
    }
  };

  const handleAttachPress = () => {
    if (Platform.OS === 'web') {
      // iOS Safari's file picker already offers "사진 찍기" / "사진 보관함".
      void pickImage(false);
      return;
    }
    Alert.alert('사진 보내기', '음식이나 운동 자세 사진을 보내면 바로 분석해요.', [
      { text: '카메라로 찍기', onPress: () => void pickImage(true) },
      { text: '앨범에서 선택', onPress: () => void pickImage(false) },
      { text: '취소', style: 'cancel' },
    ]);
  };

  // ---- Voice ----
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const stopListeningRef = useRef<(() => void) | null>(null);
  const speechInputSupported = useMemo(() => isSpeechInputSupported(), []);

  useEffect(() => () => stopSpeaking(), []);

  const toggleSpeak = (msg: ChatMessage) => {
    unlockWebSpeech();
    if (speakingId === msg.id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    const speaker = personaById.get(msg.personaId) ?? activePersona;
    setSpeakingId(msg.id);
    speakAsTrainer(msg.content, speaker, { onDone: () => setSpeakingId((cur) => (cur === msg.id ? null : cur)) });
  };

  const handleMicPress = () => {
    setVoiceNotice(null);
    if (listening) {
      stopListeningRef.current?.();
      return;
    }
    if (!speechInputSupported) {
      setVoiceNotice(
        Platform.OS === 'web'
          ? describeSpeechInputError('unsupported')
          : '입력칸을 누른 뒤 키보드의 🎤 버튼을 누르면 말로 입력할 수 있어요.'
      );
      return;
    }
    unlockWebSpeech();
    stopSpeaking();
    const base = input.trim();
    setListening(true);
    stopListeningRef.current = startListening({
      onText: (t) => setInput(base ? `${base} ${t}` : t),
      onEnd: (error) => {
        setListening(false);
        stopListeningRef.current = null;
        if (error && error !== 'aborted') setVoiceNotice(describeSpeechInputError(error));
      },
    });
  };
  const memories = state.coachMemories ?? [];

  const personaById = useMemo(
    () => new Map(allPersonas.map((p) => [p.id, p])),
    [allPersonas]
  );

  // Trainer speaks first: one local check-in the first time the chat is opened each day.
  const checkInDoneRef = useRef(false);
  useEffect(() => {
    if (!isHydrated || checkInDoneRef.current) return;
    checkInDoneRef.current = true;
    if (hasMessageOnDate(state.chatMessages, formatDateKey())) return;
    const checkIn = buildCoachCheckIn(state, activePersona);
    addChatMessage({
      id: createId('msg'),
      role: 'assistant',
      content: checkIn.text,
      personaId: activePersona.id,
      createdAt: new Date().toISOString(),
      isCheckIn: true,
      suggestions: checkIn.suggestions,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated]);

  const applyActions = (actions: CoachAction[], isDemo: boolean): ChatAppliedAction[] => {
    const todayKey = formatDateKey();
    const applied: ChatAppliedAction[] = [];
    for (const action of actions) {
      if (action.type === 'log_meal') {
        const mealId = createId('meal');
        addMeal({
          id: mealId,
          date: todayKey,
          slot: action.slot,
          title: action.title,
          macros: {
            calories: action.calories,
            protein: action.protein,
            carbs: action.carbs,
            fat: action.fat,
          },
          coachFeedback: `${activePersona.name}와(과) 대화 중 기록`,
          createdAt: new Date().toISOString(),
          isDemo,
        });
        applied.push({
          kind: 'meal',
          refId: mealId,
          label: `🍽️ ${MEAL_SLOT_LABEL[action.slot]} 기록: ${action.title} · ${action.calories}kcal · 단백질 ${action.protein}g`,
        });
      } else if (action.type === 'complete_workout') {
        const existing = state.workoutLogs.find((l) => l.date === todayKey);
        if (existing?.completed) continue;
        const plan = state.schedule.plansByDay[getDayOfWeek(todayKey)];
        const muscle = existing?.muscleGroup ?? plan?.muscleGroup ?? '자율 운동';
        upsertWorkoutLog({
          id: existing?.id ?? `wlog_${todayKey}`,
          date: todayKey,
          muscleGroup: muscle,
          exercises: (existing?.exercises ?? plan?.exercises ?? []).map((ex) => ({
            ...ex,
            completed: true,
          })),
          completed: true,
          conditionNote: existing?.conditionNote,
          wasPivoted: existing?.wasPivoted,
          coachCheer: existing?.coachCheer,
          completedAt: new Date().toISOString(),
        });
        applied.push({ kind: 'workout', label: `🔥 오늘 ${muscle} 운동 완료 체크` });
      } else if (action.type === 'remember') {
        const memId = createId('mem');
        addCoachMemory({ id: memId, fact: action.fact, createdAt: new Date().toISOString() });
        applied.push({ kind: 'memory', refId: memId, label: `🧠 기억함: ${action.fact}` });
      } else if (action.type === 'change_today_workout') {
        const existing = state.workoutLogs.find((l) => l.date === todayKey);
        upsertWorkoutLog({
          id: existing?.id ?? `wlog_${todayKey}`,
          date: todayKey,
          muscleGroup: action.muscleGroup,
          exercises: toPlanned(action.exercises, 'chat'),
          completed: false,
          conditionNote: existing?.conditionNote,
          wasPivoted: true,
          coachCheer: existing?.coachCheer,
        });
        applied.push({
          kind: 'today_plan',
          undoData: JSON.stringify({ previous: existing ?? null }),
          label: `🔄 오늘 루틴 변경: ${action.muscleGroup} (${action.exercises
            .map((e) => e.name)
            .join(', ')})`,
        });
      } else if (action.type === 'set_weekly_day') {
        const previousSchedule = scheduleRef.current;
        const existingPlan = previousSchedule.plansByDay[action.day];
        const nextSchedule = updateDayPlanInSchedule(
          previousSchedule,
          action.day,
          action.rest
            ? null
            : {
                day: action.day,
                muscleGroup: action.muscleGroup,
                exercises:
                  action.exercises.length > 0
                    ? toPlanned(action.exercises, 'wk')
                    : existingPlan?.exercises ?? [],
              }
        );
        scheduleRef.current = nextSchedule;
        updateSchedule(nextSchedule);
        applied.push({
          kind: 'weekly_plan',
          undoData: JSON.stringify({ schedule: previousSchedule }),
          label: action.rest
            ? `📅 매주 ${DAY_LABELS_KO[action.day]}요일 → 휴식일`
            : `📅 매주 ${DAY_LABELS_KO[action.day]}요일 → ${action.muscleGroup}`,
        });
      }
    }
    return applied;
  };

  const undoAction = (msg: ChatMessage, index: number) => {
    const action = msg.actions?.[index];
    if (!action || action.undone || (!action.refId && !action.undoData)) return;
    if (action.kind === 'meal' && action.refId) deleteMeal(action.refId);
    if (action.kind === 'memory' && action.refId) deleteCoachMemory(action.refId);
    if (action.kind === 'weekly_plan' && action.undoData) {
      const { schedule } = JSON.parse(action.undoData);
      scheduleRef.current = schedule;
      updateSchedule(schedule);
    }
    if (action.kind === 'today_plan' && action.undoData) {
      const { previous } = JSON.parse(action.undoData) as { previous: WorkoutLog | null };
      const todayKey = formatDateKey();
      const plan = state.schedule.plansByDay[getDayOfWeek(todayKey)];
      upsertWorkoutLog(
        previous ?? {
          id: `wlog_${todayKey}`,
          date: todayKey,
          muscleGroup: plan?.muscleGroup ?? '회복일',
          exercises: (plan?.exercises ?? []).map((e) => ({ ...e, completed: false })),
          completed: false,
          wasPivoted: false,
        }
      );
    }
    updateChatMessage(msg.id, {
      actions: msg.actions?.map((a, i) => (i === index ? { ...a, undone: true } : a)),
    });
  };

  const lastAssistantId = [...state.chatMessages].reverse().find((m) => m.role === 'assistant')?.id;
  const lastMessage = state.chatMessages[state.chatMessages.length - 1];

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  /** Text of the reply currently being streamed / typed out (null when idle). */
  const [streamText, setStreamText] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lastUserMsg = [...state.chatMessages].reverse().find((m) => m.role === 'user');
  const pendingImageNote = `${activePersona.emoji} ${activePersona.name}${
    sending && lastUserMsg?.hasImage ? ' 사진 보는 중 ·' : ''
  }`;

  const handleSend = async (customText?: string) => {
    const text = (customText ?? input).trim();
    const image = customText === undefined ? pendingImage : null;
    if ((!text && !image) || sending) return;

    if (listening) stopListeningRef.current?.();
    stopSpeaking();
    setSpeakingId(null);
    if (autoSpeak) unlockWebSpeech();
    setVoiceNotice(null);
    setInput('');
    setPendingImage(null);
    const userMsg: ChatMessage = {
      id: createId('msg'),
      role: 'user',
      content: text || '📷 사진을 보냈어요',
      personaId: activePersona.id,
      createdAt: new Date().toISOString(),
      hasImage: Boolean(image),
    };
    if (image) setSessionImages((prev) => ({ ...prev, [userMsg.id]: image }));
    addChatMessage(userMsg);
    setSending(true);
    setStreamText('');

    try {
      const reply = await sendCoachChatWithAI({
        config: aiConfig,
        state,
        persona: activePersona,
        priorMessages: state.chatMessages,
        personaNameById: (id) => personaById.get(id)?.name,
        userMessage: text,
        imageUri: image ?? undefined,
        onDelta: (visible) => setStreamText(visible),
      });

      if (!reply.streamed) {
        await typewriter(reply.text, (shown) => setStreamText(shown));
      }

      const applied = applyActions(reply.actions, reply.isDemo);
      const replyId = createId('msg');
      addChatMessage({
        id: replyId,
        role: 'assistant',
        content: reply.text,
        personaId: activePersona.id,
        createdAt: new Date().toISOString(),
        isDemo: reply.isDemo,
        actions: applied.length > 0 ? applied : undefined,
        suggestions: reply.suggestions,
      });
      if (autoSpeak) {
        setSpeakingId(replyId);
        speakAsTrainer(reply.text, activePersona, {
          onDone: () => setSpeakingId((cur) => (cur === replyId ? null : cur)),
        });
      }
    } catch (err) {
      addChatMessage({
        id: createId('msg'),
        role: 'assistant',
        content: `⚠️ AI 호출에 실패했습니다: ${
          err instanceof Error ? err.message : '설정에서 키/연결을 확인해주세요.'
        }`,
        personaId: activePersona.id,
        createdAt: new Date().toISOString(),
        isError: true,
      });
    } finally {
      setSending(false);
      setStreamText(null);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={80}
    >
      {/* Persona Switcher Strip */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
            <PersonaAvatar persona={activePersona} size={38} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.headerName} numberOfLines={1}>
                {activePersona.name} · {activePersona.title}
              </Text>
              <Text style={styles.headerSub} numberOfLines={1}>
                🧠 MuscleMemory 연동됨 (체형·식단·일정 자동 기억)
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 8 }}>
            <Pressable
              onPress={() => {
                unlockWebSpeech();
                if (autoSpeak) {
                  stopSpeaking();
                  setSpeakingId(null);
                }
                setAutoSpeak((v) => !v);
              }}
              hitSlop={6}
            >
              <Text style={[styles.memoryBtn, !autoSpeak && { color: colors.textMuted }]}>
                {autoSpeak ? '🔊 음성' : '🔇 음성'}
              </Text>
            </Pressable>
            <Pressable onPress={() => setShowMemories((v) => !v)}>
              <Text style={styles.memoryBtn}>🧠 기억 {memories.length}</Text>
            </Pressable>
            {state.chatMessages.length > 0 ? (
              <Pressable onPress={clearChat}>
                <Text style={styles.clearBtn}>초기화</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {showMemories ? (
          <View style={styles.memoryPanel}>
            <Text style={styles.memoryPanelTitle}>
              대화에서 트레이너가 기억해 둔 것 (모든 트레이너가 같이 봐요)
            </Text>
            {memories.length === 0 ? (
              <Text style={styles.memoryEmpty}>
                아직 없어요. “나 무릎이 안 좋아”, “우유 마시면 배 아파”처럼 말하면 알아서 기억해요.
              </Text>
            ) : (
              memories.map((m) => (
                <View key={m.id} style={styles.memoryRow}>
                  <Text style={styles.memoryFact}>• {m.fact}</Text>
                  <Pressable onPress={() => deleteCoachMemory(m.id)} hitSlop={8}>
                    <Text style={styles.memoryDelete}>삭제</Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.personaChips}
        >
          {allPersonas.map((p) => {
            const active = p.id === activePersona.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => selectPersona(p.id)}
                style={[
                  styles.personaChip,
                  active && {
                    borderColor: p.accentColor,
                    backgroundColor: colors.surfaceElevated,
                  },
                ]}
              >
                <Text style={{ fontSize: 14 }}>{p.emoji}</Text>
                <Text
                  style={[
                    styles.personaChipText,
                    active && { color: colors.text, fontWeight: '700' },
                  ]}
                >
                  {p.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Message List */}
      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={styles.messagesContent}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {state.chatMessages.length === 0 ? (
          <View style={styles.emptyBox}>
            <PersonaAvatar persona={activePersona} size={92} rounded={false} />
            <Text style={styles.emptyTitle}>“{activePersona.catchphrase}”</Text>
            <Text style={styles.emptySub}>
              오늘 식단, 운동 루틴, 자세·호흡, 부상 걱정 무엇이든 물어보세요.
            </Text>

            <View style={styles.quickList}>
              {QUICK_PROMPTS.map((q) => (
                <Pressable
                  key={q}
                  style={styles.quickChip}
                  onPress={() => handleSend(q)}
                >
                  <Text style={styles.quickChipText}>💬 {q}</Text>
                </Pressable>
              ))}
            </View>

            <View style={{ width: '100%' }}>
              <ExternalAIHandoffBar
                taskTitle="전담 트레이너 상담"
                taskInstruction={
                  input.trim() ||
                  '오늘 내 운동 일정과 식단 상태를 보고 지금 제일 먼저 챙겨야 할 조언과 응원을 해주세요!'
                }
              />
            </View>
          </View>
        ) : (
          state.chatMessages.map((msg) => {
            const isUser = msg.role === 'user';
            const speaker = isUser ? null : personaById.get(msg.personaId);
            const showSuggestions =
              !isUser && !sending && msg.id === lastAssistantId && lastMessage?.id === msg.id;
            return (
              <View key={msg.id} style={{ gap: 6 }}>
                {!isUser && speaker ? (
                  <Text style={[styles.speakerLabel, { color: speaker.accentColor }]}>
                    {speaker.emoji} {speaker.name}
                  </Text>
                ) : null}
                <View
                  style={[
                    styles.bubbleRow,
                    isUser ? styles.bubbleRowUser : styles.bubbleRowBot,
                  ]}
                >
                  <View
                    style={[
                      styles.bubble,
                      isUser ? styles.bubbleUser : styles.bubbleBot,
                      msg.isError && styles.bubbleError,
                    ]}
                  >
                    {!isUser && msg.isDemo ? (
                      <View style={{ marginBottom: 6 }}>
                        <Badge
                          label="DEMO 응답"
                          color={colors.warning}
                          bg={colors.warningSoft}
                        />
                      </View>
                    ) : null}
                    {isUser && msg.hasImage ? (
                      sessionImages[msg.id] ? (
                        <Image source={{ uri: sessionImages[msg.id] }} style={styles.bubbleImage} />
                      ) : null
                    ) : null}
                    <RichText
                      text={msg.content}
                      style={[
                        styles.bubbleText,
                        isUser && { color: colors.bg, fontWeight: '600' },
                      ]}
                    />
                    {!isUser && !msg.isError ? (
                      <Pressable onPress={() => toggleSpeak(msg)} hitSlop={6} style={styles.listenBtn}>
                        <Text style={styles.listenText}>
                          {speakingId === msg.id ? '⏹ 그만 듣기' : '🔈 듣기'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                {msg.actions?.map((a, i) => (
                  <View key={`${msg.id}_a${i}`} style={[styles.actionCard, a.undone && { opacity: 0.45 }]}>
                    <Text style={[styles.actionText, a.undone && styles.actionUndone]}>
                      {a.label}
                    </Text>
                    {(a.refId || a.undoData) && !a.undone ? (
                      <Pressable onPress={() => undoAction(msg, i)} hitSlop={8}>
                        <Text style={styles.undoText}>되돌리기</Text>
                      </Pressable>
                    ) : a.undone ? (
                      <Text style={styles.undoneLabel}>취소됨</Text>
                    ) : null}
                  </View>
                ))}

                {showSuggestions && msg.suggestions && msg.suggestions.length > 0 ? (
                  <View style={styles.suggestRow}>
                    {msg.suggestions.map((sug) => (
                      <Pressable
                        key={sug}
                        style={[styles.suggestChip, { borderColor: activePersona.accentColor }]}
                        onPress={() => handleSend(sug)}
                      >
                        <Text style={styles.suggestText}>{sug}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })
        )}

        {sending ? (
          <View style={{ gap: 6 }}>
            <Text style={[styles.speakerLabel, { color: activePersona.accentColor }]}>
              {activePersona.emoji} {activePersona.name}
            </Text>
            <View style={[styles.bubbleRow, styles.bubbleRowBot]}>
              <View style={[styles.bubble, styles.bubbleBot]}>
                {streamText ? (
                  <RichText text={`${streamText}▍`} style={styles.bubbleText} />
                ) : (
                  <Text style={styles.typingText}>
                    {pendingImageNote} 입력 중 <TypingDots />
                  </Text>
                )}
              </View>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {voiceNotice ? (
        <Pressable onPress={() => setVoiceNotice(null)} style={styles.noticeBar}>
          <Text style={styles.noticeText}>{voiceNotice}  ✕</Text>
        </Pressable>
      ) : null}

      {pendingImage ? (
        <View style={styles.attachPreview}>
          <Image source={{ uri: pendingImage }} style={styles.attachThumb} />
          <Text style={styles.attachHint}>
            음식이면 영양 분석, 운동 자세면 자세·호흡 피드백을 받아요. 설명을 같이 적어도 좋아요.
          </Text>
          <Pressable onPress={() => setPendingImage(null)} hitSlop={8}>
            <Text style={styles.attachRemove}>✕</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Input Bar */}
      <View style={styles.inputBar}>
        <Pressable onPress={handleAttachPress} disabled={sending} style={styles.iconBtn} hitSlop={4}>
          <Text style={styles.iconText}>📷</Text>
        </Pressable>
        <Pressable
          onPress={handleMicPress}
          disabled={sending}
          style={[styles.iconBtn, listening && styles.iconBtnActive]}
          hitSlop={4}
        >
          <Text style={styles.iconText}>{listening ? '⏹' : '🎙️'}</Text>
        </Pressable>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={
            listening ? '듣고 있어요... 말씀하세요' : `${activePersona.name}에게 말 걸기...`
          }
          placeholderTextColor={listening ? colors.primary : colors.textMuted}
          style={styles.input}
          multiline
          maxLength={600}
          onSubmitEditing={() => handleSend()}
        />
        <Pressable
          onPress={() => handleSend()}
          disabled={(!input.trim() && !pendingImage) || sending}
          style={[
            styles.sendBtn,
            ((!input.trim() && !pendingImage) || sending) && { opacity: 0.45 },
          ]}
        >
          <Text style={styles.sendText}>전송</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceBorder,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerName: { color: colors.text, fontSize: 15, fontWeight: '800' },
  headerSub: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  clearBtn: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  personaChips: {
    gap: 8,
    paddingTop: spacing.sm,
    paddingBottom: 2,
  },
  personaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.bg,
  },
  personaChipText: { color: colors.textSecondary, fontSize: 12 },
  messages: { flex: 1 },
  messagesContent: { padding: spacing.lg, gap: spacing.md, paddingBottom: 24 },
  emptyBox: { alignItems: 'center', paddingTop: 20, gap: 8 },
  emptyEmoji: { fontSize: 44 },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  emptySub: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  quickList: { width: '100%', gap: 8 },
  quickChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  quickChipText: { color: colors.text, fontSize: 13 },
  bubbleRow: { flexDirection: 'row' },
  bubbleRowUser: { justifyContent: 'flex-end' },
  bubbleRowBot: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '84%',
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  bubbleUser: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  bubbleBot: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderBottomLeftRadius: 4,
  },
  bubbleText: { color: colors.text, fontSize: 14, lineHeight: 21 },
  bubbleImage: {
    width: 180,
    height: 180,
    borderRadius: radii.md,
    marginBottom: 8,
    backgroundColor: colors.surfaceElevated,
  },
  listenBtn: { alignSelf: 'flex-start', marginTop: 8 },
  listenText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  iconBtn: {
    width: 40,
    height: 42,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  iconBtnActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  iconText: { fontSize: 18 },
  noticeBar: {
    backgroundColor: colors.warningSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  noticeText: { color: colors.warning, fontSize: 12, fontWeight: '600', lineHeight: 17 },
  attachPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  attachThumb: { width: 52, height: 52, borderRadius: radii.sm },
  attachHint: { flex: 1, color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  attachRemove: { color: colors.danger, fontSize: 18, fontWeight: '800', paddingHorizontal: 4 },
  typingDots: { color: colors.textMuted, fontSize: 10, letterSpacing: 2 },
  speakerLabel: { fontSize: 11, fontWeight: '700', marginLeft: 4 },
  bubbleError: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    maxWidth: '84%',
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionText: { color: colors.text, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  actionUndone: { textDecorationLine: 'line-through' },
  undoText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  undoneLabel: { color: colors.textMuted, fontSize: 11 },
  suggestRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  suggestChip: {
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: colors.surface,
  },
  suggestText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  memoryBtn: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  memoryPanel: {
    marginTop: spacing.sm,
    backgroundColor: colors.bg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    padding: spacing.md,
    gap: 6,
  },
  memoryPanelTitle: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
  memoryEmpty: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  memoryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  memoryFact: { color: colors.text, fontSize: 13, flex: 1, lineHeight: 19 },
  memoryDelete: { color: colors.danger, fontSize: 12, fontWeight: '700' },
  typingText: { color: colors.textSecondary, fontSize: 13, fontStyle: 'italic' },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    color: colors.text,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  sendBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  sendText: { color: colors.bg, fontSize: 14, fontWeight: '800' },
});
