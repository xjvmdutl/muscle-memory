import React, { useRef, useState } from 'react';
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
import { createId } from '../utils/date';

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
  } = useApp();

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
        state: {
          ...state,
          chatMessages: [...state.chatMessages, userMsg],
        },
        persona: activePersona,
        userMessage: text,
      });

      addChatMessage({
        id: createId('msg'),
        role: 'assistant',
        content: reply.text,
        personaId: activePersona.id,
        createdAt: new Date().toISOString(),
        isDemo: reply.isDemo,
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <PersonaAvatar persona={activePersona} size={38} />
            <View>
              <Text style={styles.headerName}>
                {activePersona.name} · {activePersona.title}
              </Text>
              <Text style={styles.headerSub}>
                🧠 MuscleMemory 연동됨 (체형·식단·일정 자동 기억)
              </Text>
            </View>
          </View>
          {state.chatMessages.length > 0 ? (
            <Pressable onPress={clearChat}>
              <Text style={styles.clearBtn}>초기화</Text>
            </Pressable>
          ) : null}
        </View>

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
            return (
              <View
                key={msg.id}
                style={[
                  styles.bubbleRow,
                  isUser ? styles.bubbleRowUser : styles.bubbleRowBot,
                ]}
              >
                <View
                  style={[
                    styles.bubble,
                    isUser ? styles.bubbleUser : styles.bubbleBot,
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
                  <Text
                    style={[
                      styles.bubbleText,
                      isUser && { color: colors.bg, fontWeight: '600' },
                    ]}
                  >
                    {msg.content}
                  </Text>
                </View>
              </View>
            );
          })
        )}

        {sending ? (
          <View style={[styles.bubbleRow, styles.bubbleRowBot]}>
            <View style={[styles.bubble, styles.bubbleBot]}>
              <Text style={styles.typingText}>
                {activePersona.emoji} {activePersona.name}이(가) 코칭 작성 중...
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
