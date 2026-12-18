import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
  hasMessageOnDate,
  MEAL_SLOT_LABEL,
} from '../utils/coachChat';
import { ChatAppliedAction, ChatMessage } from '../types';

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
    isHydrated,
  } = useApp();
  const [showMemories, setShowMemories] = useState(false);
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
      }
    }
    return applied;
  };

  const undoAction = (msg: ChatMessage, index: number) => {
    const action = msg.actions?.[index];
    if (!action || action.undone || !action.refId) return;
    if (action.kind === 'meal') deleteMeal(action.refId);
    if (action.kind === 'memory') deleteCoachMemory(action.refId);
    updateChatMessage(msg.id, {
      actions: msg.actions?.map((a, i) => (i === index ? { ...a, undone: true } : a)),
    });
  };

  const lastAssistantId = [...state.chatMessages].reverse().find((m) => m.role === 'assistant')?.id;
  const lastMessage = state.chatMessages[state.chatMessages.length - 1];

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const handleSend = async (customText?: string) => {
    const text = (customText ?? input).trim();
    if (!text || sending) return;

    setInput('');
    const userMsg = {
      id: createId('msg'),
      role: 'user' as const,
      content: text,
      personaId: activePersona.id,
      createdAt: new Date().toISOString(),
    };
    addChatMessage(userMsg);
    setSending(true);

    try {
      const reply = await sendCoachChatWithAI({
        config: aiConfig,
        state,
        persona: activePersona,
        priorMessages: state.chatMessages,
        personaNameById: (id) => personaById.get(id)?.name,
        userMessage: text,
      });

      const applied = applyActions(reply.actions, reply.isDemo);
      addChatMessage({
        id: createId('msg'),
        role: 'assistant',
        content: reply.text,
        personaId: activePersona.id,
        createdAt: new Date().toISOString(),
        isDemo: reply.isDemo,
        actions: applied.length > 0 ? applied : undefined,
        suggestions: reply.suggestions,
      });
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
                    <RichText
                      text={msg.content}
                      style={[
                        styles.bubbleText,
                        isUser && { color: colors.bg, fontWeight: '600' },
                      ]}
                    />
                  </View>
                </View>

                {msg.actions?.map((a, i) => (
                  <View key={`${msg.id}_a${i}`} style={[styles.actionCard, a.undone && { opacity: 0.45 }]}>
                    <Text style={[styles.actionText, a.undone && styles.actionUndone]}>
                      {a.label}
                    </Text>
                    {a.refId && !a.undone ? (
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
          <View style={[styles.bubbleRow, styles.bubbleRowBot]}>
            <View style={[styles.bubble, styles.bubbleBot]}>
              <Text style={styles.typingText}>
                {activePersona.emoji} {activePersona.name} 입력 중 <TypingDots />
              </Text>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Input Bar */}
      <View style={styles.inputBar}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={`${activePersona.name}에게 질문하거나 컨디션을 알려주세요...`}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          multiline
          maxLength={600}
          onSubmitEditing={() => handleSend()}
        />
        <Pressable
          onPress={() => handleSend()}
          disabled={!input.trim() || sending}
          style={[
            styles.sendBtn,
            (!input.trim() || sending) && { opacity: 0.45 },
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
