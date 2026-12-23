import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import {
  buildExternalPrompt,
  ExternalAITarget,
  launchExternalAI,
} from '../services/handoff/externalAiHandoff';
import { useApp } from '../store/AppContext';
import { Icon } from './ui/Icons';

interface ExternalAIHandoffBarProps {
  taskTitle: string;
  taskInstruction: string;
  hint?: string;
}

/**
 * Collapsible minimal trigger for sending context to external ChatGPT / Gemini / Claude apps.
 * Stays quietly out of the way until tapped so primary screens stay Instagram-clean.
 */
export const ExternalAIHandoffBar: React.FC<ExternalAIHandoffBarProps> = ({
  taskTitle,
  taskInstruction,
}) => {
  const { state, activePersona } = useApp();
  const [expanded, setExpanded] = useState(false);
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
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        style={styles.toggleRow}
      >
        <Text style={styles.toggleText}>API 키 없이 외부 AI 앱으로 보내기</Text>
        <Icon
          name={expanded ? 'chevronUp' : 'chevronDown'}
          size={15}
          color={colors.textMuted}
        />
      </Pressable>

      {expanded ? (
        <View style={styles.body}>
          <View style={styles.row}>
            <Pressable style={styles.btn} onPress={() => handleOpen('chatgpt')}>
              <Text style={styles.btnText}>ChatGPT</Text>
            </Pressable>
            <Pressable style={styles.btn} onPress={() => handleOpen('gemini')}>
              <Text style={styles.btnText}>Gemini</Text>
            </Pressable>
            <Pressable style={styles.btn} onPress={() => handleOpen('claude')}>
              <Text style={styles.btnText}>Claude</Text>
            </Pressable>
          </View>
          {status ? <Text style={styles.status}>{status}</Text> : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    marginTop: spacing.md,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
  },
  toggleText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  body: {
    marginTop: 6,
    gap: 6,
  },
  row: { flexDirection: 'row', gap: 6 },
  btn: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.sm,
    paddingVertical: 8,
    alignItems: 'center',
  },
  btnText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  status: { color: colors.primary, fontSize: 11, textAlign: 'center', lineHeight: 16 },
});
