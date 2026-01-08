'use client';

import { useState, useEffect } from 'react';
import { RefreshCw, Info, Check, Search, Server } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface Model {
    id: string;
    name: string;
    providerId: string;
    pricing: {
        prompt: string;
        completion: string;
    };
}

const MAX_MODELS = 5;

export default function ModelsPage() {
    const router = useRouter();
    const [models, setModels] = useState<Model[]>([]);
    const [filteredModels, setFilteredModels] = useState<Model[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState<'all' | 'free' | 'paid'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [keyring, setKeyring] = useState<Record<string, string>>({});

    // Phase 3: Multi-select - Unified Registry Refactor
    // Now storing { id, providerId } objects to handle multi-provider chats correctly
    const [selectedModels, setSelectedModels] = useState<{ id: string, providerId: string }[]>([]);

    useEffect(() => {
        // Load Keyring
        try {
            const stored = sessionStorage.getItem('senate_keyring');
            if (stored) {
                setKeyring(JSON.parse(stored));
            } else {
                router.push('/dashboard/settings/keys');
            }
        } catch (e) {
            router.push('/dashboard/settings/keys');
        }
    }, [router]);

    const fetchModels = async () => {
        const providers = Object.keys(keyring);
        if (providers.length === 0) {
            router.push('/dashboard/settings/keys');
            return;
        }

        setLoading(true);
        setError('');
        const allFetchedModels: Model[] = [];
        const errors: string[] = [];

        try {
            // Parallel Fetch
            await Promise.all(providers.map(async (providerId) => {
                const key = keyring[providerId];

                try {
                    const res = await fetch('http://localhost:3001/api/models', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': key.startsWith('sk-') ? `Bearer ${key}` : `Bearer ${key}`
                        },
                        body: JSON.stringify({ provider: providerId })
                    });

                    const data = await res.json();

                    if (!res.ok) {
                        console.error(`Failed to fetch ${providerId}:`, data.error);
                        if (res.status === 401) {
                            errors.push(`${providerId}: Unauthorized`);
                        } else {
                            errors.push(`${providerId}: ${data.error?.message || 'Error'}`);
                        }
                        return;
                    }

                    const providerModels = (data.data as any[]).map(m => ({
                        id: m.id,
                        name: m.name,
                        providerId: providerId,
                        pricing: m.pricing
                    }));

                    allFetchedModels.push(...providerModels);

                } catch (err: any) {
                    console.error(`Network error for ${providerId}`, err);
                    errors.push(`${providerId}: Failed to connect`);
                }
            }));

            if (errors.length > 0 && allFetchedModels.length === 0) {
                setError(`Failed to fetch models: ${errors.join(', ')}`);
            } else if (errors.length > 0) {
                console.warn('Partial fetch errors:', errors);
            }

            setModels(allFetchedModels);

        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    // Auto-fetch on mount if keyring loaded
    useEffect(() => {
        if (Object.keys(keyring).length > 0 && models.length === 0 && !loading) {
            fetchModels();
        }
    }, [keyring]);


    // Consolidated Filter & Sort Logic
    useEffect(() => {
        let result = [...models];

        // 1. Filter by Type
        if (filter === 'free') {
            result = result.filter(m => Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0);
        } else if (filter === 'paid') {
            result = result.filter(m => Number(m.pricing.prompt) > 0 || Number(m.pricing.completion) > 0);
        }

        // 2. Filter by Search Query
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            result = result.filter(m =>
                m.name.toLowerCase().includes(query) ||
                m.id.toLowerCase().includes(query) ||
                m.providerId.toLowerCase().includes(query)
            );
        }

        // 3. Sort: Selected models first
        result.sort((a, b) => {
            const aSelected = selectedModels.some(s => s.id === a.id);
            const bSelected = selectedModels.some(s => s.id === b.id);
            if (aSelected && !bSelected) return -1;
            if (!aSelected && bSelected) return 1;
            // Secondary Sort by Provider
            if (a.providerId !== b.providerId) return a.providerId.localeCompare(b.providerId);
            return 0;
        });

        setFilteredModels(result);
    }, [models, filter, searchQuery, selectedModels]);

    // Load selection from storage
    useEffect(() => {
        const saved = sessionStorage.getItem('senate_selected_models');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) {
                    // Migration: Check if old format (string[])
                    if (parsed.length > 0 && typeof parsed[0] === 'string') {
                        sessionStorage.removeItem('senate_selected_models');
                        setSelectedModels([]);
                    } else {
                        setSelectedModels(parsed);
                    }
                }
            } catch (e) { }
        }
    }, []);

    const toggleSelect = (model: Model) => {
        let newSelection = [...selectedModels];
        const index = newSelection.findIndex(s => s.id === model.id);

        if (index >= 0) {
            newSelection.splice(index, 1);
        } else {
            if (newSelection.length >= MAX_MODELS) {
                return;
            }
            newSelection.push({ id: model.id, providerId: model.providerId });
        }
        setSelectedModels(newSelection);
        sessionStorage.setItem('senate_selected_models', JSON.stringify(newSelection));
    };

    const getProviderArgs = (pid: string) => {
        switch (pid) {
            case 'openai': return { color: 'bg-green-100 text-green-800', label: 'OpenAI' };
            case 'anthropic': return { color: 'bg-purple-100 text-purple-800', label: 'Anthropic' };
            case 'groq': return { color: 'bg-orange-100 text-orange-800', label: 'Groq' };
            case 'mock': return { color: 'bg-gray-100 text-gray-800', label: 'Mock' };
            case 'ollama': return { color: 'bg-blue-100 text-blue-800', label: 'Ollama' };
            default: return { color: 'bg-indigo-100 text-indigo-800', label: pid };
        }
    }

    return (
        <div className="max-w-6xl mx-auto space-y-8">
            <div className="flex justify-between items-end">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900 dark:text-white">The Council Registry</h2>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        Unified Model List • Select up to 5 models from any connected provider.
                    </p>
                </div>
                <div className="text-right">
                    <span className={`text-lg font-bold ${selectedModels.length === MAX_MODELS ? 'text-orange-600' : 'text-indigo-600'}`}>
                        {selectedModels.length} / {MAX_MODELS}
                    </span>
                    <span className="text-sm text-gray-500 ml-2">Selected</span>
                </div>
            </div>

            {error && (
                <div className="rounded-md bg-red-50 p-4 dark:bg-red-900/20">
                    <div className="flex">
                        <div className="flex-shrink-0">
                            <Info className="h-5 w-5 text-red-400" />
                        </div>
                        <div className="ml-3">
                            <h3 className="text-sm font-medium text-red-800 dark:text-red-200">Error</h3>
                            <div className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</div>
                            <div className="mt-4">
                                <Link href="/dashboard/settings/keys" className="text-sm font-medium text-red-800 underline hover:text-red-900">
                                    Manage Connections
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div className="sticky top-0 bg-gray-50 dark:bg-gray-900 z-10 py-4 border-b border-gray-200 dark:border-gray-800 space-y-4">
                {/* Search Bar */}
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                    <input
                        type="text"
                        placeholder="Search models..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="block w-full rounded-md border-0 py-2 pl-10 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:text-sm sm:leading-6 dark:bg-gray-800 dark:ring-gray-700 dark:text-white"
                    />
                </div>

                <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                        <button onClick={() => setFilter('all')} className={`px-3 py-1 rounded-full text-sm font-medium ${filter === 'all' ? 'bg-indigo-100 text-indigo-700' : 'text-gray-500 hover:bg-gray-100'}`}>All</button>
                        <button onClick={() => setFilter('free')} className={`px-3 py-1 rounded-full text-sm font-medium ${filter === 'free' ? 'bg-green-100 text-green-700' : 'text-gray-500 hover:bg-gray-100'}`}>Free</button>
                        <button onClick={() => setFilter('paid')} className={`px-3 py-1 rounded-full text-sm font-medium ${filter === 'paid' ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:bg-gray-100'}`}>Paid</button>
                    </div>
                    <button
                        onClick={fetchModels}
                        className="inline-flex items-center rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 dark:bg-gray-700 dark:text-white dark:ring-gray-600"
                    >
                        {loading ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                        Fetch Models
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredModels.length === 0 && !loading && (
                    <div className="col-span-full py-12 text-center text-gray-500">
                        {models.length === 0 ? "No models loaded. Connect providers and click 'Fetch Models'." : "No models match filter or search."}
                    </div>
                )}

                {filteredModels.map((model) => {
                    const isSelected = selectedModels.some(s => s.id === model.id);
                    const { color, label } = getProviderArgs(model.providerId);

                    return (
                        <div
                            key={model.id}
                            onClick={() => toggleSelect(model)}
                            className={`cursor-pointer relative flex flex-col justify-between rounded-lg border p-4 shadow-sm transition-all ${isSelected
                                ? 'border-indigo-600 ring-2 ring-indigo-600 bg-indigo-50 dark:bg-indigo-900/20'
                                : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-400'
                                } ${!isSelected && selectedModels.length >= MAX_MODELS ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                            {isSelected && (
                                <div className="absolute top-2 right-2 bg-indigo-600 rounded-full p-1">
                                    <Check className="h-3 w-3 text-white" />
                                </div>
                            )}

                            <div className="w-full">
                                <div className="flex items-center space-x-2 mb-2">
                                    <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium ${color}`}>
                                        {label}
                                    </span>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <p className="text-sm font-bold text-gray-900 dark:text-white break-all flex-1">{model.name}</p>
                                </div>
                                <p className="text-xs text-gray-500 dark:text-gray-400 break-all mt-1">{model.id}</p>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
