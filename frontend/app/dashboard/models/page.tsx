'use client';

import { useState, useEffect } from 'react';
import { RefreshCw, Info, Check, Search } from 'lucide-react';
import Link from 'next/link';

interface Model {
    id: string;
    name: string;
    pricing: {
        prompt: string;
        completion: string;
    };
}

const MAX_MODELS = 5;

export default function ModelsPage() {
    const [models, setModels] = useState<Model[]>([]);
    const [filteredModels, setFilteredModels] = useState<Model[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState<'all' | 'free' | 'paid'>('all');
    const [searchQuery, setSearchQuery] = useState(''); // New Search State

    // Phase 3: Multi-select
    const [selectedModels, setSelectedModels] = useState<string[]>([]);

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
            // Effect will handle filtering/sorting

        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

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
                m.id.toLowerCase().includes(query)
            );
        }

        // 3. Sort: Selected models first
        result.sort((a, b) => {
            const aSelected = selectedModels.includes(a.id);
            const bSelected = selectedModels.includes(b.id);
            if (aSelected && !bSelected) return -1;
            if (!aSelected && bSelected) return 1;
            return 0; // Maintain original order otherwise
        });

        setFilteredModels(result);
    }, [models, filter, searchQuery, selectedModels]);

    // Load selection from storage
    useEffect(() => {
        const saved = sessionStorage.getItem('senate_selected_models');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) setSelectedModels(parsed);
            } catch (e) { }
        }
    }, []);

    const toggleSelect = (id: string) => {
        let newSelection = [...selectedModels];
        if (newSelection.includes(id)) {
            newSelection = newSelection.filter(m => m !== id);
        } else {
            if (newSelection.length >= MAX_MODELS) {
                return;
            }
            newSelection.push(id);
        }
        setSelectedModels(newSelection);
        sessionStorage.setItem('senate_selected_models', JSON.stringify(newSelection));
    };

    return (
        <div className="max-w-6xl mx-auto space-y-8">
            <div className="flex justify-between items-end">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900 dark:text-white">The Council Configuration</h2>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        Select up to 5 models to form your reasoning council.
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
                                    Check API Key Settings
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
                        placeholder="Search models by name or ID..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="block w-full rounded-md border-0 py-2 pl-10 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:text-sm sm:leading-6 dark:bg-gray-800 dark:ring-gray-700 dark:text-white"
                    />
                </div>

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
                        {loading ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                        Fetch Models
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredModels.length === 0 && !loading && (
                    <div className="col-span-full py-12 text-center text-gray-500">
                        {models.length === 0 ? "No models loaded. Click 'Fetch Models'." : "No models match filter."}
                    </div>
                )}

                {filteredModels.map((model) => {
                    const isSelected = selectedModels.includes(model.id);
                    const isFree = Number(model.pricing.prompt) === 0 && Number(model.pricing.completion) === 0;

                    return (
                        <div
                            key={model.id}
                            onClick={() => toggleSelect(model.id)}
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
                                <div className="flex items-center space-x-2">
                                    <p className="text-sm font-bold text-gray-900 dark:text-white break-all flex-1">{model.name}</p>
                                </div>
                                <p className="text-xs text-gray-500 dark:text-gray-400 break-all mt-1">{model.id}</p>
                            </div>

                            <div className="mt-4 flex items-center justify-between">
                                {isFree ? (
                                    <span className="inline-flex items-center rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">Free</span>
                                ) : (
                                    <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-600">Paid</span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
