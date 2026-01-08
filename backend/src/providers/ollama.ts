import axios from 'axios';
import { ProviderAdapter, ChatParams } from './index';

export class OllamaProvider implements ProviderAdapter {
    id = 'ollama';
    label = 'Ollama (Local)';
    requiresKey = false; // Explicitly false

    private baseUrl = 'http://localhost:11434';

    async getModels(apiKey?: string): Promise<{ id: string; label: string }[]> {
        try {
            const response = await axios.get(`${this.baseUrl}/api/tags`, {
                timeout: 2000
            });
            return response.data.models.map((m: any) => ({
                id: m.name,
                label: m.name
            }));
        } catch (error: any) {
            throw { code: 'PROVIDER_ERROR', message: 'Could not connect to Ollama on localhost:11434. Is it running?' };
        }
    }

    async chat(params: ChatParams): Promise<string> {
        const { model, prompt, temperature } = params;

        // Ollama 'chat' endpoint
        try {
            const response = await axios.post(
                `${this.baseUrl}/api/chat`,
                {
                    model: model,
                    messages: [{ role: 'user', content: prompt }],
                    options: {
                        temperature: temperature
                    },
                    stream: false
                },
                { timeout: 60000 } // Local inference can be slow
            );
            return response.data.message.content;
        } catch (error: any) {
            if (error.code === 'ECONNREFUSED') {
                throw { code: 'PROVIDER_ERROR', message: 'Ollama connection failed. Is it running?' };
            }
            if (error.response?.status === 404) {
                throw { code: 'MODEL_NOT_FOUND', message: `Model '${model}' not found locally.` };
            }
            throw { code: 'PROVIDER_ERROR', message: 'Ollama inference failed.' };
        }
    }
}
