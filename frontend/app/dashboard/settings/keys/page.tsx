'use client';

import { useState, useEffect } from 'react';
import { Key, Save, CheckCircle, AlertTriangle, Server, Trash2, Power } from 'lucide-react';

interface Keyring {
    [providerId: string]: string; // apiKey or 'enabled'
}

const PROVIDERS_CONFIG = [
    { id: 'openai', label: 'OpenAI', description: 'GPT-3.5, GPT-4, etc.', requiresKey: true },
    { id: 'anthropic', label: 'Anthropic', description: 'Claude 3 Opus, Sonnet, Haiku', requiresKey: true },
    { id: 'groq', label: 'Groq', description: 'Llama 3, Mixtral (Fast)', requiresKey: true },
    { id: 'openrouter', label: 'OpenRouter', description: 'Aggregator for many models', requiresKey: true },
    { id: 'ollama', label: 'Ollama', description: 'Local LLMs (localhost:11434)', requiresKey: false },
    { id: 'mock', label: 'Mock Provider', description: 'Offline Testing & Dev', requiresKey: false },
];

export default function ApiKeysPage() {
    const [keyring, setKeyring] = useState<Keyring>({});
    const [inputs, setInputs] = useState<Record<string, string>>({});
    const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});

    useEffect(() => {
        // Migration: Clear legacy single-provider keys if they exist
        const oldProvider = sessionStorage.getItem('senate_provider');
        if (oldProvider) {
            console.log('Migrating legacy provider to keyring...');
            const oldKey = sessionStorage.getItem('senate_api_key');
            if (oldKey || ['ollama', 'mock'].includes(oldProvider)) {
                const newKeyring = { [oldProvider]: oldKey || 'enabled' };
                sessionStorage.setItem('senate_keyring', JSON.stringify(newKeyring));
                setKeyring(newKeyring);
            }
            sessionStorage.removeItem('senate_provider');
            sessionStorage.removeItem('senate_api_key');
        } else {
            // Load Keyring
            try {
                const stored = sessionStorage.getItem('senate_keyring');
                if (stored) setKeyring(JSON.parse(stored));
            } catch (e) {
                console.error('Failed to parse keyring', e);
            }
        }
    }, []);

    const saveKeyring = (newKeyring: Keyring) => {
        setKeyring(newKeyring);
        sessionStorage.setItem('senate_keyring', JSON.stringify(newKeyring));
        // Clear cached models force re-fetch
        sessionStorage.removeItem('senate_selected_models');
        sessionStorage.removeItem('senate_results');
    };

    const handleConnect = (providerId: string) => {
        const config = PROVIDERS_CONFIG.find(p => p.id === providerId);
        if (!config) return;

        let keyToSave = 'enabled'; // Default for keyless

        if (config.requiresKey) {
            const rawKey = inputs[providerId] || '';
            const trimmedKey = rawKey.trim();

            if (trimmedKey.length === 0) {
                alert(`Please enter a valid API key for ${config.label}`);
                return;
            }
            if (providerId === 'openai' && !trimmedKey.startsWith('sk-')) {
                alert('Invalid OpenAI Key. Must start with sk-');
                return;
            }
            keyToSave = trimmedKey;
        }

        const newKeyring = { ...keyring, [providerId]: keyToSave };
        saveKeyring(newKeyring);
        setInputs(prev => ({ ...prev, [providerId]: '' })); // Clear input for security
    };

    const handleDisconnect = (providerId: string) => {
        const newKeyring = { ...keyring };
        delete newKeyring[providerId];
        saveKeyring(newKeyring);
    };

    return (
        <div className="max-w-4xl mx-auto space-y-8">
            <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Provider Registry</h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Connect multiple AI providers to create a diverse council.
                </p>
            </div>

            <div className="rounded-md bg-yellow-50 p-4 dark:bg-yellow-900/20">
                <div className="flex">
                    <div className="flex-shrink-0">
                        <AlertTriangle className="h-5 w-5 text-yellow-400" aria-hidden="true" />
                    </div>
                    <div className="ml-3">
                        <h3 className="text-sm font-medium text-yellow-800 dark:text-yellow-200">Session Storage Only</h3>
                        <div className="mt-2 text-sm text-yellow-700 dark:text-yellow-300">
                            <p>Keys are stored in memory. Closing this tab will disconnect all providers.</p>
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {PROVIDERS_CONFIG.map((provider) => {
                    const isConnected = !!keyring[provider.id];

                    return (
                        <div key={provider.id} className={`
                            relative flex flex-col rounded-lg border p-6 shadow-sm transition-all
                            ${isConnected
                                ? 'border-green-200 bg-green-50 dark:bg-green-900/10 dark:border-green-800'
                                : 'border-gray-200 bg-white dark:bg-gray-800 dark:border-gray-700'}
                        `}>
                            <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center space-x-3">
                                    <div className={`p-2 rounded-md ${isConnected ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-500'}`}>
                                        <Server className="h-5 w-5" />
                                    </div>
                                    <h3 className="text-sm font-medium text-gray-900 dark:text-white">{provider.label}</h3>
                                </div>
                                {isConnected && <CheckCircle className="h-5 w-5 text-green-500" />}
                            </div>

                            <p className="text-xs text-gray-500 dark:text-gray-400 mb-6 flex-grow">
                                {provider.description}
                            </p>

                            {isConnected ? (
                                <div className="mt-auto">
                                    <div className="flex items-center justify-between">
                                        <span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800">
                                            Active
                                        </span>
                                        <button
                                            onClick={() => handleDisconnect(provider.id)}
                                            className="text-red-600 hover:text-red-800 text-sm font-medium flex items-center"
                                        >
                                            <Trash2 className="h-4 w-4 mr-1" /> Disconnect
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="mt-auto space-y-3">
                                    {provider.requiresKey && (
                                        <div className="relative rounded-md shadow-sm">
                                            <div className="absolute inset-y-0 left-0 flex items-center pl-2 pointer-events-none">
                                                <Key className="h-4 w-4 text-gray-400" />
                                            </div>
                                            <input
                                                type={showKeys[provider.id] ? "text" : "password"}
                                                className="block w-full rounded-md border-0 py-1.5 pl-8 pr-8 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:text-xs sm:leading-6 dark:bg-gray-700 dark:text-white dark:ring-gray-600"
                                                placeholder="API Key"
                                                value={inputs[provider.id] || ''}
                                                onChange={(e) => setInputs(prev => ({ ...prev, [provider.id]: e.target.value }))}
                                            />
                                        </div>
                                    )}
                                    <button
                                        onClick={() => handleConnect(provider.id)}
                                        className="w-full inline-flex justify-center items-center rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                                    >
                                        <Power className="mr-2 h-4 w-4" /> Connect
                                    </button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
