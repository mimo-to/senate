'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, StopCircle, X, AlertOctagon, CheckCircle2, Loader2, Maximize2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Panel, Group as PanelGroup, Separator as PanelResizeHandle } from 'react-resizable-panels';

interface ModelResponse {
    status: 'loading' | 'success' | 'error' | 'idle';
    text?: string;
    error?: {
        code: string;
        message: string;
    };
}

export default function ChatPage() {
    const router = useRouter();
    const [input, setInput] = useState('');
    const [selectedModels, setSelectedModels] = useState<string[]>([]); // User's active selection
    const [results, setResults] = useState<Record<string, ModelResponse>>({});
    const [responseOrder, setResponseOrder] = useState<string[]>([]); // Order returned by backend
    const [isGlobalLoading, setIsGlobalLoading] = useState(false);

    const abortControllerRef = useRef<AbortController | null>(null);

    useEffect(() => {
        // 1. Guard: Check for Key (Basic check, robust one in fetch)
        const key = sessionStorage.getItem('senate_openrouter_key');
        if (!key) {
            // We do NOT redirect immediately here to avoid flash if key is just missing from this render cycle 
            // but robustly, we should. But for testing I'll allow it to render and fail gracefully.
            // router.push('/dashboard/settings/keys');
        }

        // 2. Load Model Selection (Array)
        const savedModels = sessionStorage.getItem('senate_selected_models');
        if (savedModels) {
            try {
                const parsed = JSON.parse(savedModels);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    setSelectedModels(parsed);
                    // Initialize results state
                    const initResults: Record<string, ModelResponse> = {};
                    parsed.forEach(m => initResults[m] = { status: 'idle' });
                    setResults(initResults);
                } else {
                    router.push('/dashboard/models');
                }
            } catch (e) {
                router.push('/dashboard/models');
            }
        } else {
            router.push('/dashboard/models');
        }
    }, [router]);

    useEffect(() => {
        // Sync responseOrder with selectedModels initially if empty
        if (responseOrder.length === 0 && selectedModels.length > 0) {
            // Default to selection order until first request
        }
    }, [selectedModels]);

    const handleStop = () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
            abortControllerRef.current = null;
            setIsGlobalLoading(false);

            setResults(prev => {
                const next = { ...prev };
                Object.keys(next).forEach(key => {
                    if (next[key].status === 'loading') {
                        next[key] = { status: 'error', error: { code: 'ABORTED', message: 'Request cancelled by user.' } };
                    }
                });
                return next;
            });
        }
    };

    const removePanel = (modelId: string) => {
        // Hide from view but keep data (optional: can also clear data)
        setSelectedModels(prev => prev.filter(id => id !== modelId));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || isGlobalLoading) return;
        if (selectedModels.length === 0) return;

        if (abortControllerRef.current) handleStop();

        setIsGlobalLoading(true);

        // Set all to loading
        setResults(prev => {
            const next = { ...prev };
            selectedModels.forEach(m => {
                next[m] = { status: 'loading', text: '' };
            });
            return next;
        });

        abortControllerRef.current = new AbortController();

        try {
            const key = sessionStorage.getItem('senate_openrouter_key');

            const response = await fetch('http://localhost:3001/api/chat/multi', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${key}`
                },
                body: JSON.stringify({
                    models: selectedModels,
                    prompt: input,
                }),
                signal: abortControllerRef.current.signal
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error?.message || 'Unknown network error');
            }

            // data: { requestId, order, responses }
            if (data.order && Array.isArray(data.order)) {
                setResponseOrder(data.order);
            } else {
                // Fallback to selected order
                setResponseOrder(selectedModels);
            }

            const newResults: Record<string, ModelResponse> = {};
            selectedModels.forEach(m => {
                const res = data.responses && data.responses[m];
                if (res) {
                    newResults[m] = res;
                } else {
                    newResults[m] = { status: 'error', error: { code: 'MISSING_DATA', message: 'No response for this model.' } };
                }
            });

            setResults(newResults);

        } catch (error: any) {
            if (error.name === 'AbortError') return;

            console.error('Multi-Chat error:', error);

            setResults(prev => {
                const next = { ...prev };
                selectedModels.forEach(m => {
                    if (next[m]?.status === 'loading') {
                        next[m] = { status: 'error', error: { code: 'GLOBAL_FAIL', message: error.message } };
                    }
                });
                return next;
            });
        } finally {
            setIsGlobalLoading(false);
            abortControllerRef.current = null;
        }
    };

    // Determine what to render: intersection of selectedModels and responseOrder?
    // Actually, we want to render strictly what is in selectedModels, but ordered by responseOrder if available, or selectedModels order.
    // Ideally, use selectedModels order to respect user's manual sorting if we had drag-drop, but here we just want a consistent view.
    // Using selectedModels maps ensures we only show what User wants to see.
    const modelsToRender = selectedModels;

    return (
        <div className="flex flex-col h-[calc(100vh-80px)] overflow-hidden">
            <div className="flex-1 w-full overflow-hidden relative bg-gray-50 dark:bg-gray-900">
                {modelsToRender.length > 0 ? (
                    <PanelGroup direction="horizontal" className="h-full w-full">
                        {modelsToRender.map((modelId, index) => (
                            <div key={modelId} style={{ display: 'contents' }}>
                                <Panel defaultSize={100 / modelsToRender.length} minSize={20} className="flex flex-col border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800">
                                    <div className="flex items-center justify-between p-3 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
                                        <div className="flex items-center space-x-2 min-w-0">
                                            <span className="font-semibold text-xs uppercase tracking-wider text-gray-500 truncate max-w-[120px]" title={modelId}>
                                                {modelId.split('/').pop()}
                                            </span>

                                            {results[modelId]?.status === 'loading' && <Loader2 className="h-3 w-3 animate-spin text-blue-500" />}
                                            {results[modelId]?.status === 'success' && <CheckCircle2 className="h-3 w-3 text-green-500" />}
                                            {results[modelId]?.status === 'error' && <AlertOctagon className="h-3 w-3 text-red-500" />}
                                        </div>
                                        <button
                                            onClick={() => removePanel(modelId)}
                                            className="text-gray-400 hover:text-red-500 p-1 rounded-full hover:bg-gray-200 dark:hover:bg-gray-700"
                                            title="Remove from view"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    </div>

                                    <div className="flex-1 p-4 overflow-y-auto font-mono text-sm leading-relaxed text-gray-800 dark:text-gray-200 whitespace-pre-wrap">
                                        {results[modelId]?.status === 'loading' && (
                                            <div className="space-y-2 animate-pulse">
                                                <div className="h-2 bg-gray-200 rounded w-3/4"></div>
                                                <div className="h-2 bg-gray-200 rounded w-1/2"></div>
                                                <div className="h-2 bg-gray-200 rounded w-5/6"></div>
                                            </div>
                                        )}

                                        {results[modelId]?.text}

                                        {results[modelId]?.status === 'error' && (
                                            <div className="rounded-md bg-red-50 p-3 border border-red-100 dark:bg-red-900/10 dark:border-red-900/30">
                                                <p className="text-xs font-bold text-red-700 dark:text-red-300 mb-1">
                                                    {results[modelId]?.error?.code || 'ERROR'}
                                                </p>
                                                <p className="text-xs text-red-600 dark:text-red-400">
                                                    {results[modelId]?.error?.message}
                                                </p>
                                            </div>
                                        )}

                                        {results[modelId]?.status === 'idle' && (
                                            <p className="text-gray-400 italic text-center mt-10">Waiting for prompt...</p>
                                        )}
                                    </div>
                                </Panel>
                                {index < modelsToRender.length - 1 && <PanelResizeHandle className="w-1 bg-gray-200 dark:bg-gray-700 hover:bg-indigo-500 transition-colors cursor-col-resize" />}
                            </div>
                        ))}
                    </PanelGroup>
                ) : (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8 text-center">
                        <Maximize2 className="h-12 w-12 mb-4 opacity-50" />
                        <h3 className="text-lg font-medium">No Models Selected</h3>
                        <p className="mb-4">Select models to begin your council session.</p>
                        <button onClick={() => router.push('/dashboard/models')} className="text-indigo-600 hover:underline">Go to Configuration</button>
                    </div>
                )}
            </div>

            <div className="border-t border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 z-20">
                <form onSubmit={handleSubmit} className="relative max-w-4xl mx-auto">
                    <textarea
                        className="block w-full resize-none rounded-xl border-0 bg-gray-50 py-3 pl-4 pr-12 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:text-sm sm:leading-6 dark:bg-gray-800 dark:text-white dark:ring-gray-700"
                        placeholder={`Ask the council (${selectedModels.length} models)...`}
                        rows={3}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSubmit(e);
                            }
                        }}
                    />
                    {isGlobalLoading ? (
                        <button
                            type="button"
                            onClick={handleStop}
                            className="absolute bottom-3 right-3 rounded-lg bg-red-600 p-2 text-white shadow-sm hover:bg-red-500"
                        >
                            <StopCircle className="h-4 w-4" />
                        </button>
                    ) : (
                        <button
                            type="submit"
                            disabled={!input.trim() || selectedModels.length === 0}
                            className="absolute bottom-3 right-3 rounded-lg bg-indigo-600 p-2 text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Send className="h-4 w-4" />
                        </button>
                    )}
                </form>
            </div>
        </div>
    );
}
