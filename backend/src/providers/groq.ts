import axios from 'axios';
import { ProviderAdapter, ChatParams } from './index';

export class GroqProvider implements ProviderAdapter {
    id = 'groq';
    label = 'Groq';
    requiresKey = true;

    async getModels(apiKey: string): Promise<{ id: string; label: string }[]> {
        try {
            const response = await axios.get('https://api.groq.com/openai/v1/models', {
                headers: { 'Authorization': `Bearer ${apiKey}` },
                timeout: 5000
            });
            return response.data.data.map((m: any) => ({
                id: m.id,
                label: m.id // Groq IDs are readable
            }));
        } catch (error: any) {
            if (error.response?.status === 401) throw { code: 'UNAUTHORIZED', message: 'Invalid Groq API Key.' };
            throw { code: 'PROVIDER_ERROR', message: 'Failed to fetch Groq models.' };
        }
    }

    async chat(params: ChatParams): Promise<string> {
        const { apiKey, model, prompt, temperature, maxTokens } = params;

        try {
            const response = await axios.post(
                'https://api.groq.com/openai/v1/chat/completions',
                {
                    model: model,
                    messages: [{ role: 'user', content: prompt }],
                    temperature: temperature,
                    max_tokens: maxTokens || 4096
                },
                {
                    headers: {
                        'Authorization': `Bearer ${apiKey}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: 15000 // Groq is fast
                }
            );
            return response.data.choices[0]?.message?.content || '';
        } catch (error: any) {
            if (error.response) {
                const status = error.response.status;
                if (status === 401) throw { code: 'UNAUTHORIZED', message: 'Invalid Groq API Key.' };
                if (status === 404) throw { code: 'MODEL_NOT_FOUND', message: 'Model unavailable on Groq.' };
                throw { code: 'PROVIDER_ERROR', message: error.response.data?.error?.message || 'Groq Error' };
            }
            throw { code: 'NETWORK_ERROR', message: 'Failed to connect to Groq.' };
        }
    }
}
