import { Platform } from 'react-native';
import { AICompletionRequest } from '../types';

/**
 * Token streaming is only used on web/PWA, where fetch exposes a ReadableStream body.
 * React Native's fetch does not stream, so native builds use the normal request and
 * the chat screen plays a typewriter reveal instead.
 */
export function canStream(req: AICompletionRequest): boolean {
  return (
    Boolean(req.onDelta) &&
    Platform.OS === 'web' &&
    typeof ReadableStream !== 'undefined' &&
    typeof TextDecoder !== 'undefined'
  );
}

/** Reads a Server-Sent Events response and calls onData with each `data:` payload. */
export async function readSSE(response: Response, onData: (data: string) => void): Promise<void> {
  const handleLine = (rawLine: string) => {
    const line = rawLine.replace(/\r$/, '');
    if (line.startsWith('data:')) onData(line.slice(5).trim());
  };

  const reader = response.body?.getReader();
  if (!reader) {
    const whole = await response.text();
    whole.split('\n').forEach(handleLine);
    return;
  }

  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx = buffer.indexOf('\n');
    while (idx >= 0) {
      handleLine(buffer.slice(0, idx));
      buffer = buffer.slice(idx + 1);
      idx = buffer.indexOf('\n');
    }
  }
  buffer += decoder.decode();
  if (buffer) buffer.split('\n').forEach(handleLine);
}

export function safeJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
