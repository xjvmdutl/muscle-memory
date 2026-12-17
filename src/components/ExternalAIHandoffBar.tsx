import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import {
  buildExternalPrompt,
  ExternalAITarget,
  launchExternalAI,
} from '../services/handoff/externalAiHandoff';
import { useApp } from '../store/AppContext';

interface ExternalAIHandoffBarProps {
  taskTitle: string;
  taskInstruction: string;
  hint?: string;
}

/**
 * Lets everyday users with ZERO API tokens send their MuscleMemory context +
 * chosen trainer persona straight into their existing ChatGPT / Gemini / Claude app!
 */
export const ExternalAIHandoffBar: React.FC<ExternalAIHandoffBarProps> = ({
  taskTitle,
  taskInstruction,
  hint,
}) => {
  const { state, activePersona } = useApp();
  const [status, setStatus] = useState<string | null>(null);

  const handleOpen = async (target: ExternalAITarget) => {
    const prompt = buildExternalPrompt({
      persona: activePersona,
      state,
      taskTitle,
      taskInstruction,
    });
    const res = await launchExternalAI(target, prompt);
    setStatus(res.message);
  };

  return (
    <View style={styles.box}>
      <Text style={styles.title}>
        🚀 API 토큰 없어도 OK · 내 AI 앱으로 바로 보내기
      </Text>
      <Text style={styles.sub}>
        {hint ||
          '내 체형·부상·식단·캐릭터 말투가 자동 조립됩니다. 원래 쓰던 무료/구독 AI에 붙여넣어 바로 코칭받으세요!'}
      </Text>
      <View style={styles.row}>
        <Pressable style={styles.btn} onPress={() => handleOpen('chatgpt')}>
          <Text style={styles.btnText}>ChatGPT 열기</Text>
        </Pressable>
        <Pressable style={styles.btn} onPress={() => handleOpen('gemini')}>
          <Text style={styles.btnText}>Gemini 열기</Text>
        </Pressable>
        <Pressable style={styles.btn} onPress={() => handleOpen('claude')}>
          <Text style={styles.btnText}>Claude 열기</Text>
        </Pressable>
      </View>
      {status ? <Text style={styles.status}>{status}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    marginTop: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    padding: spacing.md,
    gap: 6,
  },
  title: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  sub: { color: colors.textSecondary, fontSize: 11, lineHeight: 16 },
  row: { flexDirection: 'row', gap: 6, marginTop: 4 },
  btn: {
    flex: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.sm,
    paddingVertical: 8,
    alignItems: 'center',
  },
  btnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  status: { color: colors.primary, fontSize: 11, marginTop: 4, lineHeight: 16 },
});
