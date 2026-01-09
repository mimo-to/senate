import axios from 'axios';
import { ProviderAdapter, ChatParams } from './index';
import { OPENAI_WHITELIST, MAX_TOKENS } from '../config/models';

export class OpenAIProvider implements ProviderAdapter {
    id = 'openai';
    label = 'OpenAI';
    requiresKey = true;

    async getModels(apiKey: string): Promise<{ id: string; label: string }[]> {
        // Enforce strict whitelist from config
        try {
            await axios.get('https://api.openai.com/v1/models', {
                headers: { 'Authorization': `Bearer ${apiKey}` },
                timeout: 5000
            });
            // Map whitelist to object structure
            return OPENAI_WHITELIST.map(id => ({ id, label: id }));
        } catch (error: any) {
            this.handleError(error);
            return [];
        }
    }

    async chat(params: ChatParams): Promise<string> {
        const { apiKey, model, prompt, mode } = params;

        // Use params.temperature if provided, else default by mode
        const temperature = params.temperature ?? (mode === 'evaluation' ? 0.1 : 0.7);

        try {
            const response = await axios.post(
                'https://api.openai.com/v1/chat/completions',
                {
                    model: model,
                    messages: [{ role: 'user', content: prompt }],
                    temperature: temperature,
                    max_tokens: MAX_TOKENS,
                    ...(params.top_p !== undefined && { top_p: params.top_p })
                },
                {
                    headers: {
                        'Authorization': `Bearer ${apiKey}`,
                        'Content-Type': 'application/json',
                    },
                    timeout: 30000
                }
            );

            return response.data.choices[0]?.message?.content || '';
        } catch (error: any) {
            throw this.handleError(error);
        }
    }

    private handleError(error: any): never {
        if (error.response) {
            const status = error.response.status;
            const data = error.response.data;

            if (status === 401) {
                throw { code: 'UNAUTHORIZED', message: 'Invalid OpenAI API Key.' };
            }
            if (status === 404) {
                throw { code: 'MODEL_NOT_FOUND', message: 'The selected model is unavailable or does not exist.' };
            }
            throw { code: 'PROVIDER_ERROR', message: data.error?.message || 'OpenAI Provider Error' };
        }
        throw { code: 'NETWORK_ERROR', message: 'Failed to connect to OpenAI.' };
    }
}
