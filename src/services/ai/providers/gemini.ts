import { AIProviderConfig } from '../../../types';
import { AICompletionRequest, AICompletionResponse } from '../types';
import { canStream, readSSE, safeJson } from './sse';
import { migrateGeminiModel } from '../../storage/secureStorage';

interface GeminiPart {
  text?: string;
  inline_data?: {
    mime_type: string;
    data: string;
  };
}

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export async function callGemini(
  config: AIProviderConfig,
  req: AICompletionRequest
): Promise<AICompletionResponse> {
  const cleanKey = config.apiKey
    .replace(/^Bearer\s+/i, '')
    .replace(/[^\x21-\x7E]/g, '')
    .replace(/["'`]/g, '');

  if (!cleanKey) {
    throw new Error('Gemini API 키가 입력되지 않았습니다. 설정에서 키를 입력해주세요.');
  }

  const model = migrateGeminiModel(config.model) || 'gemini-3.5-flash-lite';
  const stream = canStream(req);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:${stream ? 'streamGenerateContent?alt=sse&' : 'generateContent?'}key=${encodeURIComponent(
    cleanKey
  )}`;

  const contents: GeminiContent[] = [];

  if (req.history && req.history.length > 0) {
    for (const turn of req.history) {
      contents.push({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.content }],
      });
    }
  }

  const userParts: GeminiPart[] = [];
  if (req.attachments && req.attachments.length > 0) {
    for (const att of req.attachments) {
      if (att.label) {
        userParts.push({ text: `[첨부 미디어: ${att.label}]` });
      }
      userParts.push({
        inline_data: {
          mime_type: att.mimeType,
          data: att.base64,
        },
      });
    }
  }
  userParts.push({ text: req.userPrompt });

  contents.push({
    role: 'user',
    parts: userParts,
  });

  const body: Record<string, unknown> = {
    system_instruction: {
      parts: [{ text: req.systemPrompt }],
    },
    contents,
    generationConfig: {
      temperature: req.temperature ?? 0.6,
      maxOutputTokens: req.maxTokens ?? 1400,
      ...(req.expectJson ? { responseMimeType: 'application/json' } : {}),
    },
  };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (stream && response.ok) {
    let full = '';
    await readSSE(response, (payload) => {
      const chunk = safeJson<{ candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> }>(payload);
      const piece =
        chunk?.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought)
          .map((p) => p.text ?? '')
          .join('') ?? '';
      if (piece) {
        full += piece;
        req.onDelta?.(full);
      }
    });
    if (!full.trim()) throw new Error('Gemini 응답이 비어 있습니다.');
    return { text: full.trim(), providerLabel: `Gemini (${model})` };
  }

  const data = (await response.json().catch(() => ({}))) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    const rawMsg = data.error?.message || '요청 처리에 실패했습니다.';
    const isInvalidKey = /api key not valid|invalid api key/i.test(rawMsg);
    const keyHint = isInvalidKey
      ? `\n(입력된 키 앞 6자리: "${cleanKey.slice(0, 6)}...", 길이 ${cleanKey.length}자 — Google AI Studio의 "AIza..." 키인지, 리퍼러 제한이 없는지 확인해주세요!)`
      : '';
    throw new Error(`Gemini API 오류 (${response.status}): ${rawMsg}${keyHint}`);
  }

  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim() ?? '';

  if (!text) {
    throw new Error('Gemini 응답이 비어 있습니다.');
  }

  return {
    text,
    providerLabel: `Gemini (${model})`,
  };
}
