import axios from 'axios';
import { ProviderAdapter, ChatParams } from './index';
import { MAX_TOKENS } from '../config/models';

export class OpenRouterProvider implements ProviderAdapter {
    id = 'openrouter';
    label = 'OpenRouter';
    requiresKey = true;

    async getModels(apiKey: string): Promise<{ id: string; label: string }[]> {
        try {
            const response = await axios.get('https://openrouter.ai/api/v1/models', {
                headers: { 'Authorization': `Bearer ${apiKey}` },
                timeout: 5000
            });
            // Map OpenRouter response to standard format
            return response.data.data.map((m: any) => ({
                id: m.id,
                label: m.name || m.id
            }));
        } catch (error: any) {
            // OpenRouter specific error handling
            if (error.response?.status === 401) {
                throw { code: 'UNAUTHORIZED', message: 'Invalid OpenRouter API Key.' };
            }
            throw { code: 'PROVIDER_ERROR', message: 'Failed to fetch OpenRouter models.' };
        }
    }

    async chat(params: ChatParams): Promise<string> {
        const { apiKey, model, prompt, mode } = params;

        // Use params.temperature if provided, else default by mode
        const temperature = params.temperature ?? (mode === 'evaluation' ? 0.1 : 0.7);

        try {
            const response = await axios.post(
                'https://openrouter.ai/api/v1/chat/completions',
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
                    timeout: 45000 // Slightly higher timeout for OR aggregation
                }
            );

            return response.data.choices[0]?.message?.content || '';
        } catch (error: any) {
            if (error.response) {
                const status = error.response.status;
                if (status === 401) throw { code: 'UNAUTHORIZED', message: 'Invalid OpenRouter API Key.' };
                if (status === 404 || status === 400) throw { code: 'MODEL_NOT_FOUND', message: 'Model unavailable on OpenRouter.' };
                throw { code: 'PROVIDER_ERROR', message: error.response.data?.error?.message || 'OpenRouter Error' };
            }
            throw { code: 'NETWORK_ERROR', message: 'Failed to connect to OpenRouter.' };
        }
    }
}
