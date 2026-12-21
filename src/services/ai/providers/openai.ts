import { AIProviderConfig } from '../../../types';
import { AICompletionRequest, AICompletionResponse } from '../types';
import { canStream, readSSE, safeJson } from './sse';
import { migrateModelId } from '../../storage/secureStorage';

type OpenAIContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string; detail?: 'low' | 'high' | 'auto' } };

export async function callOpenAI(
  config: AIProviderConfig,
  req: AICompletionRequest
): Promise<AICompletionResponse> {
  const cleanKey = config.apiKey.replace(/^Bearer\s+/i, '').replace(/[^\x21-\x7E]/g, '').replace(/["'`]/g, '');
  if (!cleanKey) {
    throw new Error('OpenAI API 키가 입력되지 않았습니다. 설정에서 키를 입력해주세요.');
  }

  const model = migrateModelId(config.model) || 'gpt-6-luna';
  // GPT-5+/GPT-6 and o-series are reasoning models: no custom temperature, token cap via max_completion_tokens.
  const isReasoningModel = /^(gpt-[5-9]|o\d)/.test(model);
  const messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string | OpenAIContentPart[];
  }> = [{ role: 'system', content: req.systemPrompt }];

  if (req.history) {
    for (const turn of req.history) {
      messages.push({ role: turn.role, content: turn.content });
    }
  }

  const imageAttachments = (req.attachments ?? []).filter((a) => a.kind === 'image');
  if (imageAttachments.length > 0) {
    const parts: OpenAIContentPart[] = [{ type: 'text', text: req.userPrompt }];
    for (const img of imageAttachments) {
      if (img.label) {
        parts.push({ type: 'text', text: `[프레임: ${img.label}]` });
      }
      parts.push({
        type: 'image_url',
        image_url: {
          url: `data:${img.mimeType};base64,${img.base64}`,
          detail: 'low',
        },
      });
    }
    messages.push({ role: 'user', content: parts });
  } else {
    messages.push({ role: 'user', content: req.userPrompt });
  }

  const payload: Record<string, unknown> = {
    model,
    messages,
    ...(isReasoningModel
      ? { reasoning_effort: imageAttachments.length > 0 ? 'medium' : 'low' }
      : { temperature: req.temperature ?? 0.6 }),
    // Reasoning tokens count toward this cap, so leave headroom for the visible reply.
    max_completion_tokens: isReasoningModel
      ? Math.max(req.maxTokens ?? 1400, 8000)
      : req.maxTokens ?? 1400,
    ...(req.expectJson ? { response_format: { type: 'json_object' } } : {}),
  };
  const stream = canStream(req);
  if (stream) payload.stream = true;

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cleanKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (stream && response.ok) {
    let full = '';
    await readSSE(response, (payload) => {
      if (payload === '[DONE]') return;
      const chunk = safeJson<{ choices?: Array<{ delta?: { content?: string } }> }>(payload);
      const piece = chunk?.choices?.[0]?.delta?.content ?? '';
      if (piece) {
        full += piece;
        req.onDelta?.(full);
      }
    });
    if (!full.trim()) throw new Error('OpenAI 응답이 비어 있습니다.');
    return { text: full.trim(), providerLabel: `OpenAI (${model})` };
  }

  const data = (await response.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(
      `OpenAI API 오류 (${response.status}): ${data.error?.message || '요청 처리에 실패했습니다.'}`
    );
  }

  const text = data.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) {
    throw new Error('OpenAI 응답이 비어 있습니다.');
  }

  return {
    text,
    providerLabel: `OpenAI (${model})`,
  };
}
