import { ProviderAdapter, ChatParams } from './index';

export class MockProvider implements ProviderAdapter {
    id = 'mock';
    label = 'Mock Provider (Dev)';
    requiresKey = false;

    async getModels(apiKey?: string): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'mock-reasoner-1', label: 'Mock Reasoner Alpha' },
            { id: 'mock-reasoner-2', label: 'Mock Reasoner Beta' },
            { id: 'mock-evaluator', label: 'Mock Judge' }
        ];
    }

    async chat(params: ChatParams): Promise<string> {
        const { model, mode } = params;

        // Deterministic delay to simulate network
        await new Promise(resolve => setTimeout(resolve, 800));

        if (mode === 'evaluation') {
            return JSON.stringify({
                scores: { "A": 8, "B": 6 },
                top2: ["A", "B"],
                winner: "A"
            });
        }

        return `[MOCK RESPONSE] from ${model} in ${mode} mode.\n\nThis is a simulation of a valid response to prove the architecture works offline.`;
    }
}
