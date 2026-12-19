export type DomainChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string; detail?: 'auto' | 'low' | 'high' } };

export type DomainChatMessageParam =
  | { role: 'system'; content: string; name?: string }
  | { role: 'user'; content: string | DomainChatContentPart[]; name?: string }
  | { role: 'assistant'; content?: string | null; name?: string };
