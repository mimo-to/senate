import axios from 'axios';
import { ProviderAdapter, ChatParams } from './index';

export class AnthropicProvider implements ProviderAdapter {
    id = 'anthropic';
    label = 'Anthropic Claude';
    requiresKey = true;

    async getModels(apiKey: string): Promise<{ id: string; label: string }[]> {
        // Anthropic doesn't have a public models endpoint that is easily CORS/Auth accessible in same way
        // Returning static list for stability as per phase requirements often seen
        return [
            { id: 'claude-3-5-sonnet-20240620', label: 'Claude 3.5 Sonnet' },
            { id: 'claude-3-opus-20240229', label: 'Claude 3 Opus' },
            { id: 'claude-3-sonnet-20240229', label: 'Claude 3 Sonnet' },
            { id: 'claude-3-haiku-20240307', label: 'Claude 3 Haiku' }
        ];
    }

    async chat(params: ChatParams): Promise<string> {
        const { apiKey, model, prompt, mode, maxTokens, temperature } = params;

        try {
            const response = await axios.post(
                'https://api.anthropic.com/v1/messages',
                {
                    model: model,
                    messages: [{ role: 'user', content: prompt }],
                    max_tokens: maxTokens || 4096,
                    temperature: temperature
                },
                {
                    headers: {
                        'x-api-key': apiKey,
                        'anthropic-version': '2023-06-01',
                        'content-type': 'application/json'
                    },
                    timeout: 45000
                }
            );

            return response.data.content[0]?.text || '';
        } catch (error: any) {
            if (error.response) {
                const status = error.response.status;
                if (status === 401) throw { code: 'UNAUTHORIZED', message: 'Invalid Anthropic API Key.' };
                if (status === 404) throw { code: 'MODEL_NOT_FOUND', message: 'Model unavailable on Anthropic.' };
                if (status === 400) throw { code: 'PROVIDER_ERROR', message: error.response.data?.error?.message || 'Bad Request' };
            }
            throw { code: 'NETWORK_ERROR', message: 'Failed to connect to Anthropic.' };
        }
    }
}
