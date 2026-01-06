'use client';

import { useState, useEffect } from 'react';
import { Save, RefreshCw, Filter, Loader2, Info } from 'lucide-react';
import Link from 'next/link';

interface Model {
    id: string;
    name: string;
    pricing: {
        prompt: string;
        completion: string;
    };
}

export default function ModelsPage() {
    const [models, setModels] = useState<Model[]>([]);
    const [filteredModels, setFilteredModels] = useState<Model[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState<'all' | 'free' | 'paid'>('all');

    // Phase 2: Simple selection state for now, preserved in session?
    // Let's just use local state for this page demo, as Chat page calls backend directly.
    // Actually, implementation plan says Chat page needs to know the model.
    // We'll save selection to sessionStorage too for Phase 2 simplicity.
    const [selectedModel, setSelectedModel] = useState('');

    const fetchModels = async () => {
        const key = sessionStorage.getItem('senate_openrouter_key');
        if (!key) {
            setError('No API Key found. Please set it in Settings > API Keys.');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const res = await fetch('http://localhost:3001/api/models', {
                headers: {
                    'Authorization': `Bearer ${key}`
                }
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error?.message || 'Failed to fetch models');
            }

            const allModels = data.data as Model[];
            setModels(allModels);
            applyFilter(allModels, filter);

            // Auto-select first if none selected
            if (!selectedModel && allModels.length > 0) {
                setSelectedModel(allModels[0].id);
            }

        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const applyFilter = (list: Model[], type: 'all' | 'free' | 'paid') => {
        if (type === 'all') {
            setFilteredModels(list);
        } else if (type === 'free') {
            // Logic: pricing prompt and completion == "0"
            setFilteredModels(list.filter(m =>
                Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0
            ));
        } else if (type === 'paid') {
            setFilteredModels(list.filter(m =>
                Number(m.pricing.prompt) > 0 || Number(m.pricing.completion) > 0
            ));
        }
    };

    useEffect(() => {
        applyFilter(models, filter);
    }, [filter, models]);

    // Load selection
    useEffect(() => {
        const saved = sessionStorage.getItem('senate_selected_model');
        if (saved) setSelectedModel(saved);
    }, []);

    const handleSelect = (id: string) => {
        setSelectedModel(id);
        sessionStorage.setItem('senate_selected_model', id);
    };

    return (
        <div className="max-w-4xl mx-auto space-y-8">
            <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Model Configuration</h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Select a model for the council.
                </p>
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
                                    Check API Key Settings
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                    <button
                        onClick={() => setFilter('all')}
                        className={`px-3 py-1 rounded-full text-sm font-medium ${filter === 'all' ? 'bg-indigo-100 text-indigo-700' : 'text-gray-500 hover:bg-gray-100'}`}
                    >
                        All
                    </button>
                    <button
                        onClick={() => setFilter('free')}
                        className={`px-3 py-1 rounded-full text-sm font-medium ${filter === 'free' ? 'bg-green-100 text-green-700' : 'text-gray-500 hover:bg-gray-100'}`}
                    >
                        Free
                    </button>
                    <button
                        onClick={() => setFilter('paid')}
                        className={`px-3 py-1 rounded-full text-sm font-medium ${filter === 'paid' ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:bg-gray-100'}`}
                    >
                        Paid
                    </button>
                </div>
                <button
                    onClick={fetchModels}
                    className="inline-flex items-center rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 dark:bg-gray-700 dark:text-white dark:ring-gray-600"
                >
                    {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                    Fetch Models
                </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredModels.length === 0 && !loading && (
                    <div className="col-span-full py-12 text-center text-gray-500">
                        {models.length === 0 ? "No models loaded. Click 'Fetch Models'." : "No models match filter."}
                    </div>
                )}

                {filteredModels.map((model) => (
                    <div
                        key={model.id}
                        onClick={() => handleSelect(model.id)}
                        className={`cursor-pointer relative flex flex-col items-start space-y-2 rounded-lg border p-4 shadow-sm focus-within:ring-2 focus-within:ring-indigo-500 hover:border-gray-400 ${selectedModel === model.id
                                ? 'border-indigo-600 ring-1 ring-indigo-600 bg-indigo-50 dark:bg-indigo-900/20'
                                : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800'
                            }`}
                    >
                        <div className="w-full flex justify-between items-start">
                            <p className="text-sm font-bold text-gray-900 dark:text-white break-all">{model.name}</p>
                            {(Number(model.pricing.prompt) === 0 && Number(model.pricing.completion) === 0) && (
                                <span className="inline-flex items-center rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">Free</span>
                            )}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 break-all">{model.id}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}
