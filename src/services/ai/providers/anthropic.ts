import { AIProviderConfig } from '../../../types';
import { AICompletionRequest, AICompletionResponse } from '../types';
import { canStream, readSSE, safeJson } from './sse';
import { migrateModelId } from '../../storage/secureStorage';

type ClaudeBlock =
  | { type: 'text'; text: string }
  | {
      type: 'image';
      source: {
        type: 'base64';
        media_type: string;
        data: string;
      };
    };

export async function callAnthropic(
  config: AIProviderConfig,
  req: AICompletionRequest
): Promise<AICompletionResponse> {
  const cleanKey = config.apiKey.replace(/^Bearer\s+/i, '').replace(/[^\x21-\x7E]/g, '').replace(/["'`]/g, '');
  if (!cleanKey) {
    throw new Error('Anthropic API 키가 입력되지 않았습니다. 설정에서 키를 입력해주세요.');
  }

  const model = migrateModelId(config.model) || 'claude-sonnet-5-5';
  const messages: Array<{
    role: 'user' | 'assistant';
    content: string | ClaudeBlock[];
  }> = [];

  if (req.history) {
    for (const turn of req.history) {
      messages.push({ role: turn.role, content: turn.content });
    }
  }

  const imageAttachments = (req.attachments ?? []).filter((a) => a.kind === 'image');
  if (imageAttachments.length > 0) {
    const blocks: ClaudeBlock[] = [];
    for (const img of imageAttachments) {
      if (img.label) {
        blocks.push({ type: 'text', text: `[프레임: ${img.label}]` });
      }
      blocks.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: img.mimeType,
          data: img.base64,
        },
      });
    }
    blocks.push({ type: 'text', text: req.userPrompt });
    messages.push({ role: 'user', content: blocks });
  } else {
    messages.push({ role: 'user', content: req.userPrompt });
  }

  const stream = canStream(req);
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': cleanKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      // Current Claude models think adaptively; leave headroom so thinking never truncates the reply.
      max_tokens: Math.max(req.maxTokens ?? 1400, 8000),
      // Sampling params (temperature) are rejected by current Claude models, so they are not sent.
      // Low effort keeps chat snappy; media analysis gets a bit more thinking.
      output_config: { effort: imageAttachments.length > 0 ? 'medium' : 'low' },
      system: req.systemPrompt,
      messages,
      ...(stream ? { stream: true } : {}),
    }),
  });

  if (stream && response.ok) {
    let full = '';
    await readSSE(response, (payload) => {
      const ev = safeJson<{ type?: string; delta?: { type?: string; text?: string } }>(payload);
      if (ev?.type === 'content_block_delta' && ev.delta?.type === 'text_delta' && ev.delta.text) {
        full += ev.delta.text;
        req.onDelta?.(full);
      }
    });
    if (!full.trim()) throw new Error('Claude 응답이 비어 있습니다.');
    return { text: full.trim(), providerLabel: `Claude (${model})` };
  }

  const data = (await response.json().catch(() => ({}))) as {
    content?: Array<{ type: string; text?: string }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(
      `Anthropic API 오류 (${response.status}): ${data.error?.message || '요청 처리에 실패했습니다.'}`
    );
  }

  const text =
    data.content
      ?.filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('')
      .trim() ?? '';

  if (!text) {
    throw new Error('Claude 응답이 비어 있습니다.');
  }

  return {
    text,
    providerLabel: `Claude (${model})`,
  };
}
