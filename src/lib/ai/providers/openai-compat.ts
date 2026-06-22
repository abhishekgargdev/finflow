import { getEnv } from '@/config/env';
import { AI_PROVIDER_MODELS } from '@/constants/advisor';
import { logger } from '@/lib/logger';
import { extractJsonString } from '../pii';
import type {
  AiGenerateRequest,
  AiGenerateResponse,
  AiJsonRequest,
  AiJsonResponse,
  AIProvider,
  AiProviderName,
  AiStreamChunk,
} from '../types';

interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function buildMessages(request: AiGenerateRequest): OpenAiMessage[] {
  const messages: OpenAiMessage[] = [{ role: 'system', content: request.systemInstruction }];
  if (request.history) {
    for (const item of request.history) {
      messages.push({ role: item.role, content: item.content });
    }
  }
  messages.push({ role: 'user', content: request.userPrompt });
  return messages;
}

/**
 * Base provider for OpenAI-compatible chat completions APIs (xAI Grok and NVIDIA NIM).
 */
abstract class OpenAiCompatibleProvider implements AIProvider {
  public abstract readonly name: AiProviderName;
  public abstract readonly defaultModel: string;
  protected abstract readonly endpoint: string;
  protected abstract getApiKey(): string | undefined;

  public isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  public async generate(request: AiGenerateRequest): Promise<AiGenerateResponse> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error(`${this.name} API key is not configured`);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: this.defaultModel,
          messages: buildMessages(request),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        logger.warn('OpenAI-compatible AI provider returned non-OK status', {
          provider: this.name,
          status: response.status,
        });
        throw new Error(`${this.name} request failed with HTTP ${response.status}`);
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = payload.choices?.[0]?.message?.content?.trim();
      if (!text) {
        throw new Error(`Empty response from ${this.name}`);
      }

      return {
        text,
        provider: this.name,
        model: this.defaultModel,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public async *stream(
    request: AiGenerateRequest,
  ): AsyncGenerator<AiStreamChunk, void, unknown> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error(`${this.name} API key is not configured`);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45_000);

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: this.defaultModel,
          stream: true,
          messages: buildMessages(request),
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`${this.name} stream failed with HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let emittedAny = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (data === '[DONE]') {
            yield {
              delta: '',
              provider: this.name,
              model: this.defaultModel,
              done: true,
            };
            return;
          }
          try {
            const parsed = JSON.parse(data) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta?.content ?? '';
            if (delta.length > 0) {
              emittedAny = true;
              yield {
                delta,
                provider: this.name,
                model: this.defaultModel,
                done: false,
              };
            }
          } catch {
            // Ignore partial SSE lines that are not JSON frames
          }
        }
      }

      if (!emittedAny) {
        throw new Error(`Empty stream from ${this.name}`);
      }

      yield {
        delta: '',
        provider: this.name,
        model: this.defaultModel,
        done: true,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public async generateJSON<T>(request: AiJsonRequest<T>): Promise<AiJsonResponse<T>> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error(`${this.name} API key is not configured`);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: this.defaultModel,
          response_format: { type: 'json_object' },
          messages: buildMessages(request),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`${this.name} JSON request failed with HTTP ${response.status}`);
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawText = payload.choices?.[0]?.message?.content?.trim();
      if (!rawText) {
        throw new Error(`Empty JSON response from ${this.name}`);
      }

      const parsed: unknown = JSON.parse(extractJsonString(rawText));
      const validated = request.schema.parse(parsed);

      return {
        data: validated,
        rawText,
        provider: this.name,
        model: this.defaultModel,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export class GrokProvider extends OpenAiCompatibleProvider {
  public readonly name = 'grok' as const;
  public readonly defaultModel = AI_PROVIDER_MODELS.grok;
  protected readonly endpoint = 'https://api.x.ai/v1/chat/completions';

  protected getApiKey(): string | undefined {
    return getEnv().GROK_API_KEY;
  }
}

export class NvidiaProvider extends OpenAiCompatibleProvider {
  public readonly name = 'nvidia' as const;
  public readonly defaultModel = AI_PROVIDER_MODELS.nvidia;
  protected readonly endpoint = 'https://integrate.api.nvidia.com/v1/chat/completions';

  protected getApiKey(): string | undefined {
    return getEnv().NVIDIA_API_KEY;
  }
}
