'use client';

import { useState } from 'react';
import { Save, CheckCircle } from 'lucide-react';

const availableModels = [
    'openai/gpt-4-turbo',
    'anthropic/claude-3-opus',
    'anthropic/claude-3-sonnet',
    'mistral/mistral-large',
    'google/gemini-pro-1.5',
];

export default function ModelsPage() {
    const [selectedModels, setSelectedModels] = useState<string[]>(['openai/gpt-4-turbo']);
    const [evaluatorModels, setEvaluatorModels] = useState<string[]>(['anthropic/claude-3-sonnet']);
    const [synthesizerModel, setSynthesizerModel] = useState<string>('openai/gpt-4-turbo');
    const [saved, setSaved] = useState(false);

    const toggleModel = (model: string, list: string[], setList: (l: string[]) => void, max: number) => {
        if (list.includes(model)) {
            setList(list.filter(m => m !== model));
        } else {
            if (list.length < max) {
                setList([...list, model]);
            }
        }
    };

    const handleSave = () => {
        // Save to local storage or backend
        console.log({ selectedModels, evaluatorModels, synthesizerModel });
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
    };

    return (
        <div className="max-w-4xl mx-auto space-y-10">
            <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Model Configuration</h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Configure which models participate in the council.
                </p>
            </div>

            {/* Answer Models */}
            <div className="space-y-4">
                <h3 className="text-lg font-medium text-gray-900 dark:text-white">1. Reasoning Models (Max 5)</h3>
                <p className="text-sm text-gray-500">Models that will independently generate an answer.</p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {availableModels.map((model) => (
                        <div
                            key={`answer-${model}`}
                            onClick={() => toggleModel(model, selectedModels, setSelectedModels, 5)}
                            className={`cursor-pointer relative flex items-center space-x-3 rounded-lg border px-6 py-5 shadow-sm focus-within:ring-2 focus-within:ring-indigo-500 focus-within:ring-offset-2 hover:border-gray-400 ${selectedModels.includes(model)
                                    ? 'border-indigo-600 ring-1 ring-indigo-600 bg-indigo-50 dark:bg-indigo-900/20'
                                    : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800'
                                }`}
                        >
                            <div className="min-w-0 flex-1">
                                <span className="absolute inset-0" aria-hidden="true" />
                                <p className="text-sm font-medium text-gray-900 dark:text-white">{model}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Evaluator Models */}
            <div className="space-y-4">
                <h3 className="text-lg font-medium text-gray-900 dark:text-white">2. Evaluator Models (Max 3)</h3>
                <p className="text-sm text-gray-500">Models that will critique and vote on the answers.</p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {availableModels.map((model) => (
                        <div
                            key={`eval-${model}`}
                            onClick={() => toggleModel(model, evaluatorModels, setEvaluatorModels, 3)}
                            className={`cursor-pointer relative flex items-center space-x-3 rounded-lg border px-6 py-5 shadow-sm focus-within:ring-2 focus-within:ring-indigo-500 focus-within:ring-offset-2 hover:border-gray-400 ${evaluatorModels.includes(model)
                                    ? 'border-purple-600 ring-1 ring-purple-600 bg-purple-50 dark:bg-purple-900/20'
                                    : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800'
                                }`}
                        >
                            <div className="min-w-0 flex-1">
                                <span className="absolute inset-0" aria-hidden="true" />
                                <p className="text-sm font-medium text-gray-900 dark:text-white">{model}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Synthesizer Model */}
            <div className="space-y-4">
                <h3 className="text-lg font-medium text-gray-900 dark:text-white">3. Synthesizer Model</h3>
                <p className="text-sm text-gray-500">The model that combines the best answers into the final output.</p>
                <select
                    value={synthesizerModel}
                    onChange={(e) => setSynthesizerModel(e.target.value)}
                    className="mt-2 block w-full rounded-md border-0 py-1.5 pl-3 pr-10 text-gray-900 ring-1 ring-inset ring-gray-300 focus:ring-2 focus:ring-indigo-600 sm:text-sm sm:leading-6 dark:bg-gray-800 dark:text-white dark:ring-gray-700"
                >
                    {availableModels.map((model) => (
                        <option key={model} value={model}>{model}</option>
                    ))}
                </select>
            </div>

            <div className="pt-6">
                <button
                    onClick={handleSave}
                    className="inline-flex items-center rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                    {saved ? <CheckCircle className="mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />}
                    {saved ? 'Configuration Saved' : 'Save Configuration'}
                </button>
            </div>
        </div>
    );
}
