export interface MediaAttachment {
  kind: 'image' | 'video';
  mimeType: string;
  base64: string;
  label?: string;
}

export interface AIConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AICompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  history?: AIConversationTurn[];
  attachments?: MediaAttachment[];
  temperature?: number;
  maxTokens?: number;
  expectJson?: boolean;
  /** When set (web only), the provider streams and calls this with the full text so far. */
  onDelta?: (textSoFar: string) => void;
}

export interface AICompletionResponse {
  text: string;
  providerLabel: string;
  isDemo?: boolean;
}
