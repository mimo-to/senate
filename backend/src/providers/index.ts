import { OpenAIProvider } from './openai';
import { OpenRouterProvider } from './openrouter';
import { MockProvider } from './mock';
import { AnthropicProvider } from './anthropic';
import { GroqProvider } from './groq';
import { OllamaProvider } from './ollama';

export interface ChatParams {
    apiKey?: string; // Optional for Ollama/Mock
    model: string;
    prompt: string;
    maxTokens?: number;
    temperature: number;
    top_p?: number;
    mode: 'reasoning' | 'evaluation' | 'synthesis'; // Explicit Mode
}

// This interface is stable and must not be modified across phases.
export interface ProviderAdapter {
    id: string;
    label: string;
    requiresKey: boolean;
    getModels(apiKey?: string): Promise<{ id: string; label: string }[]>;
    chat(params: ChatParams): Promise<string>;
}

export const PROVIDERS: Record<string, ProviderAdapter> = {
    openai: new OpenAIProvider(),
    openrouter: new OpenRouterProvider(),
    anthropic: new AnthropicProvider(),
    groq: new GroqProvider(),
    ollama: new OllamaProvider(),
    mock: new MockProvider(),
};

export function getProvider(id: string): ProviderAdapter {
    const provider = PROVIDERS[id];
    if (!provider) {
        throw { code: 'INVALID_PROVIDER', message: `Provider '${id}' is not supported.` };
    }
    return provider;
}
