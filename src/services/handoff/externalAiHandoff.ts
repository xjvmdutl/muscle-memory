import { Linking, Platform, Share } from 'react-native';
import { MuscleMemoryState, TrainerPersona } from '../../types';
import { buildMuscleMemoryContext } from '../../utils/memoryBuilder';

export type ExternalAITarget = 'chatgpt' | 'gemini' | 'claude';

export interface HandoffResult {
  copied: boolean;
  opened: boolean;
  message: string;
}

/**
 * Compiles a complete, ready-to-paste prompt with the active trainer persona
 * and the user's MuscleMemory context so everyday users WITHOUT an API key can
 * use their existing free/subscribed ChatGPT, Gemini, or Claude app for free!
 */
export function buildExternalPrompt(params: {
  persona: TrainerPersona;
  state: MuscleMemoryState;
  taskTitle: string;
  taskInstruction: string;
}): string {
  const memory = buildMuscleMemoryContext(params.state);
  return [
    `[MuscleMemory AI 트레이너 요청 · ${params.taskTitle}]`,
    '',
    `### 트레이너 캐릭터 설정 (${params.persona.emoji} ${params.persona.name} - ${params.persona.title})`,
    params.persona.systemPrompt,
    '',
    memory,
    '',
    '### 이번 요청',
    params.taskInstruction,
  ].join('\n');
}

async function copyToClipboardIfWeb(text: string): Promise<boolean> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

function getTargetUrl(target: ExternalAITarget, prompt: string): string {
  // ChatGPT and Claude support prefilled query param for concise prompts
  const encoded = encodeURIComponent(prompt.slice(0, 1800));
  switch (target) {
    case 'chatgpt':
      return `https://chatgpt.com/?q=${encoded}`;
    case 'claude':
      return `https://claude.ai/new?q=${encoded}`;
    case 'gemini':
      return 'https://gemini.google.com/app';
  }
}

export async function launchExternalAI(
  target: ExternalAITarget,
  prompt: string
): Promise<HandoffResult> {
  const targetName =
    target === 'chatgpt' ? 'ChatGPT' : target === 'claude' ? 'Claude' : 'Gemini';

  if (Platform.OS !== 'web') {
    // On mobile, open native Share sheet first so user can copy or send straight to their AI app,
    // or open the target web/app URL directly for ChatGPT/Claude with pre-filled prompt.
    if (target === 'chatgpt' || target === 'claude') {
      try {
        await Linking.openURL(getTargetUrl(target, prompt));
        return {
          copied: false,
          opened: true,
          message: `${targetName}에 내 체형·캐릭터 프롬프트를 담아 열었습니다!`,
        };
      } catch {
        // Fallback to native Share sheet
      }
    }
    try {
      await Share.share({
        title: `MuscleMemory → ${targetName}`,
        message: prompt,
      });
      return {
        copied: true,
        opened: true,
        message: `공유 시트가 열렸습니다! 복사 후 ${targetName}에 붙여넣기(영상/사진 함께 첨부) 하세요.`,
      };
    } catch {
      return {
        copied: false,
        opened: false,
        message: `${targetName} 실행을 취소했습니다.`,
      };
    }
  }

  // Web: copy full prompt to clipboard + open target in new tab
  const copied = await copyToClipboardIfWeb(prompt);
  let opened = false;
  try {
    await Linking.openURL(getTargetUrl(target, prompt));
    opened = true;
  } catch {
    opened = false;
  }

  return {
    copied,
    opened,
    message: copied
      ? `프롬프트를 복사하고 ${targetName}을(를) 열었습니다! (사진/영상 분석은 ${targetName} 창에 첨부 후 붙여넣기)`
      : `${targetName}을(를) 열었습니다!`,
  };
}
