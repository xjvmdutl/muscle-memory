import { AIProviderConfig } from '../../../types';
import { AICompletionRequest, AICompletionResponse } from '../types';

function resolveEndpoint(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  if (!cleaned) {
    throw new Error('커스텀 에이전트 URL이 비어 있습니다. 설정에서 엔드포인트 주소를 입력해주세요.');
  }
  if (cleaned.endsWith('/chat/completions') || cleaned.endsWith('/completions')) {
    return cleaned;
  }
  return `${cleaned}/chat/completions`;
}

function parseExtraHeaders(jsonStr: string): Record<string, string> {
  if (!jsonStr.trim()) return {};
  try {
    const parsed = JSON.parse(jsonStr);
    if (parsed && typeof parsed === 'object') {
      const result: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') result[k] = v;
      }
      return result;
    }
  } catch {
    // Ignore malformed custom header JSON gracefully
  }
  return {};
}

export async function callCustomAgent(
  config: AIProviderConfig,
  req: AICompletionRequest
): Promise<AICompletionResponse> {
  const endpoint = resolveEndpoint(config.customBaseUrl);
  const model = config.model.trim() || 'default';
  const extraHeaders = parseExtraHeaders(config.customHeadersJson);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  };
  const cleanKey = config.apiKey.replace(/^Bearer\s+/i, '').replace(/[^\x21-\x7E]/g, '').replace(/["'`]/g, '');
  if (cleanKey) {
    headers.Authorization = `Bearer ${cleanKey}`;
  }

  const baseMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: unknown }> = [
    { role: 'system', content: req.systemPrompt },
  ];

  if (req.history) {
    for (const turn of req.history) {
      baseMessages.push({ role: turn.role, content: turn.content });
    }
  }

  const imageAttachments = (req.attachments ?? []).filter((a) => a.kind === 'image');

  const buildPayload = (includeImages: boolean) => {
    const messages = [...baseMessages];
    if (includeImages && imageAttachments.length > 0) {
      const parts: Array<Record<string, unknown>> = [{ type: 'text', text: req.userPrompt }];
      for (const img of imageAttachments) {
        if (img.label) parts.push({ type: 'text', text: `[프레임: ${img.label}]` });
        parts.push({
          type: 'image_url',
          image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
        });
      }
      messages.push({ role: 'user', content: parts });
    } else {
      messages.push({ role: 'user', content: req.userPrompt });
    }
    return {
      model,
      messages,
      temperature: req.temperature ?? 0.6,
      max_tokens: req.maxTokens ?? 1400,
    };
  };

  let response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildPayload(true)),
  });

  // Fallback to text-only if the user's custom agent endpoint doesn't accept vision blocks
  if (!response.ok && imageAttachments.length > 0 && response.status >= 400 && response.status < 500) {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(buildPayload(false)),
    });
  }

  const data = (await response.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string }; text?: string }>;
    reply?: string;
    output?: string;
    content?: string;
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(
      `커스텀 에이전트 오류 (${response.status}): ${
        data.error?.message || '엔드포인트 응답에 실패했습니다.'
      }`
    );
  }

  const text = (
    data.choices?.[0]?.message?.content ??
    data.choices?.[0]?.text ??
    data.reply ??
    data.output ??
    data.content ??
    ''
  ).trim();

  if (!text) {
    throw new Error('커스텀 에이전트 응답이 비어 있습니다.');
  }

  return {
    text,
    providerLabel: `Custom Agent (${model})`,
  };
}
