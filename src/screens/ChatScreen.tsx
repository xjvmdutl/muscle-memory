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
import { Icon, StoryRing } from '../components/ui/Icons';
import { ExternalAIHandoffBar } from '../components/ExternalAIHandoffBar';
import { sendCoachChatWithAI } from '../services/ai/client';
import { createId, formatDateKey, getDayOfWeek, DAY_LABELS_KO } from '../utils/date';
import {
  buildCoachCheckIn,
  CoachAction,
  CoachExercise,
  hasMessageOnDate,
  MEAL_SLOT_LABEL,
} from '../utils/coachChat';
import { updateDayPlanInSchedule } from '../utils/splits';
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

const RichText: React.FC<{ text: string; style: object | object[] }> = ({ text, style }) => {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={style}>
      {parts.map((part, i) =>
        part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
          <Text key={i} style={{ fontWeight: '700' }}>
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
  '오늘 피곤한데 30분 컷 루틴 짜줘',
  '저녁에 편의점에서 단백질 35g 채울 메뉴 추천',
  '운동하기 싫은데 한 마디만 해줘',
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
  const scheduleRef = useRef(state.schedule);
  useEffect(() => {
    scheduleRef.current = state.schedule;
  }, [state.schedule]);

  const [pendingImage, setPendingImage] = useState<string | null>(null);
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
      void pickImage(false);
      return;
    }
    Alert.alert('사진 보내기', '음식이나 운동 자세 사진을 보내면 바로 분석해요.', [
      { text: '카메라로 찍기', onPress: () => void pickImage(true) },
      { text: '앨범에서 선택', onPress: () => void pickImage(false) },
      { text: '취소', style: 'cancel' },
    ]);
  };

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
    speakAsTrainer(msg.content, speaker, {
      onDone: () => setSpeakingId((cur) => (cur === msg.id ? null : cur)),
    });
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
          : '입력칸을 누른 뒤 키보드의 마이크 버튼을 이용해보세요.'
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
          label: `${MEAL_SLOT_LABEL[action.slot]} 기록 · ${action.title} (${action.calories}kcal, 단백질 ${action.protein}g)`,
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
        applied.push({ kind: 'workout', label: `오늘 ${muscle} 운동 완료 체크` });
      } else if (action.type === 'remember') {
        const memId = createId('mem');
        addCoachMemory({ id: memId, fact: action.fact, createdAt: new Date().toISOString() });
        applied.push({ kind: 'memory', refId: memId, label: `기억함 · ${action.fact}` });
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
          label: `오늘 루틴 변경 · ${action.muscleGroup}`,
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
            ? `매주 ${DAY_LABELS_KO[action.day]}요일 → 휴식일`
            : `매주 ${DAY_LABELS_KO[action.day]}요일 → ${action.muscleGroup}`,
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
  const [inputHeight, setInputHeight] = useState(34);
  const [sending, setSending] = useState(false);
  const [streamText, setStreamText] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lastUserMsg = [...state.chatMessages].reverse().find((m) => m.role === 'user');
  const canSend = (Boolean(input.trim()) || Boolean(pendingImage)) && !sending;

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
    setInputHeight(34);
    setPendingImage(null);
    const userMsg: ChatMessage = {
      id: createId('msg'),
      role: 'user',
      content: text || '사진을 보냈어요',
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
        content: `AI 호출에 실패했습니다: ${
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
      {/* Instagram DM Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.headerLeft}>
            <PersonaAvatar persona={activePersona} size={34} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.headerName} numberOfLines={1}>
                {activePersona.name}
              </Text>
              <Text style={styles.headerSub} numberOfLines={1}>
                {activePersona.title}
              </Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                unlockWebSpeech();
                if (autoSpeak) {
                  stopSpeaking();
                  setSpeakingId(null);
                }
                setAutoSpeak((v) => !v);
              }}
              hitSlop={8}
              style={styles.headerIconBtn}
            >
              <Icon
                name={autoSpeak ? 'volume' : 'volumeOff'}
                size={20}
                color={autoSpeak ? colors.primary : colors.textSecondary}
              />
            </Pressable>
            <Pressable
              onPress={() => setShowMemories((v) => !v)}
              hitSlop={8}
              style={styles.memoryTrigger}
            >
              <Icon
                name="bookmark"
                size={19}
                color={showMemories ? colors.white : colors.textSecondary}
                filled={showMemories}
              />
              {memories.length > 0 ? (
                <Text style={styles.memoryCount}>{memories.length}</Text>
              ) : null}
            </Pressable>
            {state.chatMessages.length > 0 ? (
              <Pressable onPress={clearChat} hitSlop={8} style={styles.headerIconBtn}>
                <Icon name="trash" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {showMemories ? (
          <View style={styles.memoryPanel}>
            <Text style={styles.memoryPanelTitle}>트레이너 기억</Text>
            {memories.length === 0 ? (
              <Text style={styles.memoryEmpty}>
                무릎 통증이나 식단 취향을 말하면 자동으로 기억해둬요.
              </Text>
            ) : (
              memories.map((m) => (
                <View key={m.id} style={styles.memoryRow}>
                  <Text style={styles.memoryFact}>· {m.fact}</Text>
                  <Pressable onPress={() => deleteCoachMemory(m.id)} hitSlop={8}>
                    <Icon name="close" size={14} color={colors.textMuted} />
                  </Pressable>
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* Slim Trainer Story Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.personaStrip}
        >
          {allPersonas.map((p) => {
            const active = p.id === activePersona.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => selectPersona(p.id)}
                style={styles.personaItem}
              >
                <StoryRing size={36} active={active}>
                  <PersonaAvatar persona={p} size={34} />
                </StoryRing>
                <Text
                  style={[styles.personaLabel, active && styles.personaLabelActive]}
                  numberOfLines={1}
                >
                  {p.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* DM Messages */}
      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={styles.messagesContent}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        showsVerticalScrollIndicator={false}
      >
        {state.chatMessages.length === 0 ? (
          <View style={styles.emptyBox}>
            <StoryRing size={74} active>
              <PersonaAvatar persona={activePersona} size={72} />
            </StoryRing>
            <Text style={styles.emptyName}>{activePersona.name}</Text>
            <Text style={styles.emptyTitle}>“{activePersona.catchphrase}”</Text>

            <View style={styles.quickList}>
              {QUICK_PROMPTS.map((q) => (
                <Pressable
                  key={q}
                  style={styles.quickChip}
                  onPress={() => handleSend(q)}
                >
                  <Text style={styles.quickChipText}>{q}</Text>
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
            const speaker = isUser ? null : personaById.get(msg.personaId) ?? activePersona;
            const showSuggestions =
              !isUser && !sending && msg.id === lastAssistantId && lastMessage?.id === msg.id;

            return (
              <View key={msg.id} style={styles.msgGroup}>
                <View
                  style={[
                    styles.bubbleRow,
                    isUser ? styles.bubbleRowUser : styles.bubbleRowBot,
                  ]}
                >
                  {!isUser && speaker ? (
                    <View style={styles.msgAvatarWrap}>
                      <PersonaAvatar persona={speaker} size={26} />
                    </View>
                  ) : null}

                  <View
                    style={[
                      styles.bubble,
                      isUser ? styles.bubbleUser : styles.bubbleBot,
                      msg.isError && styles.bubbleError,
                    ]}
                  >
                    {!isUser && msg.isDemo ? (
                      <View style={{ marginBottom: 4 }}>
                        <Badge
                          label="DEMO"
                          color={colors.warning}
                          bg={colors.warningSoft}
                        />
                      </View>
                    ) : null}
                    {isUser && msg.hasImage && sessionImages[msg.id] ? (
                      <Image
                        source={{ uri: sessionImages[msg.id] }}
                        style={styles.bubbleImage}
                      />
                    ) : null}
                    <RichText
                      text={msg.content}
                      style={[
                        styles.bubbleText,
                        isUser && styles.bubbleTextUser,
                      ]}
                    />
                  </View>

                  {!isUser && !msg.isError ? (
                    <Pressable
                      onPress={() => toggleSpeak(msg)}
                      hitSlop={8}
                      style={styles.speakIconBtn}
                    >
                      <Icon
                        name={speakingId === msg.id ? 'stop' : 'volume'}
                        size={15}
                        color={speakingId === msg.id ? colors.primary : colors.textMuted}
                      />
                    </Pressable>
                  ) : null}
                </View>

                {msg.actions?.map((a, i) => (
                  <View
                    key={`${msg.id}_a${i}`}
                    style={[styles.actionPill, a.undone && { opacity: 0.45 }]}
                  >
                    <Text
                      style={[styles.actionText, a.undone && styles.actionUndone]}
                      numberOfLines={2}
                    >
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
                        style={styles.suggestChip}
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
          <View style={[styles.bubbleRow, styles.bubbleRowBot]}>
            <View style={styles.msgAvatarWrap}>
              <PersonaAvatar persona={activePersona} size={26} />
            </View>
            <View style={[styles.bubble, styles.bubbleBot]}>
              {streamText ? (
                <RichText text={`${streamText}▍`} style={styles.bubbleText} />
              ) : (
                <Text style={styles.typingText}>
                  {lastUserMsg?.hasImage ? '사진 확인 중 ' : ''}
                  <TypingDots />
                </Text>
              )}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {voiceNotice ? (
        <Pressable onPress={() => setVoiceNotice(null)} style={styles.noticeBar}>
          <Text style={styles.noticeText}>{voiceNotice}</Text>
          <Icon name="close" size={14} color={colors.warning} />
        </Pressable>
      ) : null}

      {pendingImage ? (
        <View style={styles.attachPreview}>
          <Image source={{ uri: pendingImage }} style={styles.attachThumb} />
          <Text style={styles.attachHint} numberOfLines={2}>
            음식 또는 운동 사진이 첨부됐어요.
          </Text>
          <Pressable onPress={() => setPendingImage(null)} hitSlop={8}>
            <Icon name="close" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      {/* Instagram DM Pill Composer */}
      <View style={styles.composerWrap}>
        <View style={styles.composerPill}>
          <Pressable
            onPress={handleAttachPress}
            disabled={sending}
            style={styles.camCircle}
            hitSlop={4}
          >
            <Icon name="camera" size={18} color={colors.white} />
          </Pressable>

          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={
              listening ? '듣고 있어요...' : '메시지 보내기...'
            }
            placeholderTextColor={listening ? colors.primary : colors.textMuted}
            style={[
              styles.input,
              { height: Math.min(96, Math.max(34, inputHeight)) },
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
            ]}
            multiline
            numberOfLines={1}
            maxLength={600}
            onContentSizeChange={(e) => {
              const h = Math.round(e.nativeEvent.contentSize.height);
              setInputHeight(Math.min(96, Math.max(34, h)));
            }}
            onFocus={() => {
              setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 220);
            }}
            onSubmitEditing={() => handleSend()}
          />

          {canSend ? (
            <Pressable onPress={() => handleSend()} style={styles.sendPill} hitSlop={6}>
              <Text style={styles.sendText}>전송</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={handleMicPress}
              disabled={sending}
              style={styles.micBtn}
              hitSlop={6}
            >
              <Icon
                name={listening ? 'stop' : 'mic'}
                size={20}
                color={listening ? colors.danger : colors.text}
              />
            </Pressable>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    backgroundColor: colors.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerName: { color: colors.white, fontSize: 15, fontWeight: '700' },
  headerSub: { color: colors.textMuted, fontSize: 11, marginTop: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 14, marginLeft: 8 },
  headerIconBtn: { padding: 2 },
  memoryTrigger: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  memoryCount: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  memoryPanel: {
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 6,
  },
  memoryPanelTitle: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  memoryEmpty: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  memoryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  memoryFact: { color: colors.text, fontSize: 13, flex: 1, lineHeight: 19 },
  personaStrip: {
    gap: 14,
    paddingTop: spacing.md,
    paddingBottom: 2,
  },
  personaItem: {
    alignItems: 'center',
    width: 48,
    gap: 3,
  },
  personaLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '500' },
  personaLabelActive: { color: colors.white, fontWeight: '600' },
  messages: { flex: 1 },
  messagesContent: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 10 },
  emptyBox: { alignItems: 'center', paddingTop: 24, gap: 8 },
  emptyName: { color: colors.white, fontSize: 17, fontWeight: '700', marginTop: 4 },
  emptyTitle: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  quickList: { width: '100%', gap: 8 },
  quickChip: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  quickChipText: { color: colors.text, fontSize: 13 },
  msgGroup: { gap: 6 },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  bubbleRowUser: { justifyContent: 'flex-end' },
  bubbleRowBot: { justifyContent: 'flex-start' },
  msgAvatarWrap: { marginBottom: 2 },
  bubble: {
    maxWidth: '76%',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleUser: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 6,
  },
  bubbleBot: {
    backgroundColor: colors.surfaceMuted,
    borderBottomLeftRadius: 6,
  },
  bubbleError: { backgroundColor: colors.dangerSoft },
  bubbleText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  bubbleTextUser: { color: colors.white },
  bubbleImage: {
    width: 190,
    height: 190,
    borderRadius: radii.md,
    marginBottom: 6,
    backgroundColor: colors.surfaceElevated,
  },
  speakIconBtn: { paddingBottom: 6 },
  actionPill: {
    marginLeft: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    maxWidth: '78%',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionText: { color: colors.textSecondary, fontSize: 12, flexShrink: 1 },
  actionUndone: { textDecorationLine: 'line-through' },
  undoText: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  undoneLabel: { color: colors.textMuted, fontSize: 11 },
  suggestRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginLeft: 34, marginTop: 2 },
  suggestChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: colors.surfaceSheet,
  },
  suggestText: { color: colors.text, fontSize: 12, fontWeight: '500' },
  typingDots: { color: colors.textMuted, fontSize: 10, letterSpacing: 2 },
  typingText: { color: colors.textSecondary, fontSize: 13 },
  noticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: spacing.lg,
    paddingVertical: 9,
  },
  noticeText: { color: colors.warning, fontSize: 12, flex: 1 },
  attachPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
    backgroundColor: colors.surfaceSheet,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  attachThumb: { width: 44, height: 44, borderRadius: radii.sm },
  attachHint: { flex: 1, color: colors.textSecondary, fontSize: 12 },
  composerWrap: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.bg,
  },
  composerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    paddingLeft: 5,
    paddingRight: 10,
    paddingVertical: 5,
    gap: 8,
  },
  camCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    color: colors.white,
    fontSize: Platform.OS === 'web' ? 16 : 15,
    lineHeight: 20,
    maxHeight: 96,
    paddingVertical: 7,
    paddingHorizontal: 2,
    textAlignVertical: 'center',
  },
  sendPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  sendText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  micBtn: {
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
});
