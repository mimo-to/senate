'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, StopCircle, X, AlertOctagon, CheckCircle2, Loader2, Maximize2, Scale, Gavel, Trophy, ChevronDown, ChevronUp, Search } from 'lucide-react';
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

interface EvaluatorResult {
    id: string;
    status: 'valid' | 'invalid' | 'error';
    reason?: string;
    scores?: Record<string, number>; // Alias -> Score
    top2?: string[];
    winner?: string; // Alias
}

interface EvaluatorResponse {
    perEvaluator: Record<string, EvaluatorResult>;
    final: {
        scores: Record<string, number>;
        top2: string[];
        winner: string;
    };
    aliasMap: Record<string, string>;
}

export default function ChatPage() {
    const router = useRouter();
    const [input, setInput] = useState('');
    const [selectedModels, setSelectedModels] = useState<string[]>([]);
    const [results, setResults] = useState<Record<string, ModelResponse>>({});
    const [responseOrder, setResponseOrder] = useState<string[]>([]); // Defines Alias A, B...
    const [isGlobalLoading, setIsGlobalLoading] = useState(false);

    // Evaluation State
    const [showEvaluators, setShowEvaluators] = useState(false);
    const [availableEvaluators, setAvailableEvaluators] = useState<{ id: string, name: string }[]>([]);
    const [selectedEvaluators, setSelectedEvaluators] = useState<string[]>([]);
    const [evalResults, setEvalResults] = useState<EvaluatorResponse | null>(null);
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [evalError, setEvalError] = useState('');
    const [evaluatorSearchTerm, setEvaluatorSearchTerm] = useState('');

    const abortControllerRef = useRef<AbortController | null>(null);

    // Initial Load
    useEffect(() => {
        const key = sessionStorage.getItem('senate_openrouter_key');
        if (!key) { /* handle missing key */ }

        const savedModels = sessionStorage.getItem('senate_selected_models');
        if (savedModels) {
            try {
                const parsed = JSON.parse(savedModels);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    setSelectedModels(parsed);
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

        // Fetch models for Evaluator list (simplified fetch)
        if (key) {
            fetch('http://localhost:3001/api/models', {
                headers: { 'Authorization': `Bearer ${key}` }
            })
                .then(res => res.json())
                .then(data => {
                    if (data.data) {
                        setAvailableEvaluators(data.data.map((m: any) => ({ id: m.id, name: m.name })));
                    }
                })
                .catch(err => console.error("Failed to load evaluators", err));
        }

    }, [router]);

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
        setSelectedModels(prev => prev.filter(id => id !== modelId));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || isGlobalLoading) return;
        if (selectedModels.length === 0) return;

        if (abortControllerRef.current) handleStop();

        // Reset Evaluation on new prompt
        setEvalResults(null);
        setEvalError('');

        setIsGlobalLoading(true);
        setResults(prev => {
            const next = { ...prev };
            selectedModels.forEach(m => { next[m] = { status: 'loading', text: '' }; });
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
            if (!response.ok) throw new Error(data.error?.message || 'Error');

            if (data.order) setResponseOrder(data.order);
            else setResponseOrder(selectedModels);

            const newResults: Record<string, ModelResponse> = {};
            selectedModels.forEach(m => {
                newResults[m] = data.responses?.[m] || { status: 'error', error: { code: 'MISSING', message: 'No data' } };
            });
            setResults(newResults);

        } catch (error: any) {
            if (error.name !== 'AbortError') {
                setResults(prev => {
                    const next = { ...prev };
                    selectedModels.forEach(m => {
                        if (next[m]?.status === 'loading') next[m] = { status: 'error', error: { code: 'FAIL', message: error.message } };
                    });
                    return next;
                });
            }
        } finally {
            setIsGlobalLoading(false);
            abortControllerRef.current = null;
        }
    };

    const toggleEvaluator = (id: string) => {
        setSelectedEvaluators(prev => {
            if (prev.includes(id)) return prev.filter(e => e !== id);
            if (prev.length >= 2) return prev; // Max 2
            return [...prev, id];
        });
    };

    const handleEvaluate = async () => {
        if (selectedEvaluators.length === 0) return;
        if (isEvaluating) return;

        setIsEvaluating(true);
        setEvalError('');

        try {
            const key = sessionStorage.getItem('senate_openrouter_key');

            // Build payload from VISIBLE models only
            const responsesPayload: Record<string, string> = {};
            selectedModels.forEach(m => {
                if (results[m]?.status === 'success' && results[m].text) {
                    responsesPayload[m] = results[m].text!;
                }
            });

            if (Object.keys(responsesPayload).length < 2) {
                throw new Error("Need at least 2 successful responses to evaluate.");
            }

            const res = await fetch('http://localhost:3001/api/evaluate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${key}`
                },
                body: JSON.stringify({
                    responses: responsesPayload,
                    evaluators: selectedEvaluators
                })
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error?.message || 'Evaluation failed');

            setEvalResults(data);

        } catch (e: any) {
            setEvalError(e.message);
        } finally {
            setIsEvaluating(false);
        }
    };

    const modelsToRender = selectedModels;
    const isReasoningComplete = selectedModels.every(m => results[m]?.status !== 'loading' && results[m]?.status !== 'idle');
    const hasEnoughResponses = modelsToRender.filter(m => results[m]?.status === 'success').length >= 2;

    const filteredEvaluators = availableEvaluators.filter(m =>
        m.name.toLowerCase().includes(evaluatorSearchTerm.toLowerCase()) ||
        m.id.toLowerCase().includes(evaluatorSearchTerm.toLowerCase())
    );

    return (
        <div className="flex flex-col h-[calc(100vh-80px)] overflow-hidden">
            {/* Toolbar for Evaluation - Only Visible when Reasoning Complete */}
            {isReasoningComplete && (
                <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 p-2 flex items-center justify-between z-10 shadow-sm relative">
                    <div className="flex items-center space-x-4">
                        <span className="text-sm font-medium text-gray-500">Judges:</span>
                        <div className="relative">
                            <button
                                onClick={() => setShowEvaluators(!showEvaluators)}
                                className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1 rounded-md text-sm flex items-center space-x-1 border border-transparent hover:border-gray-300 transition-all"
                            >
                                <Gavel className="h-3 w-3 mr-1" />
                                <span>{selectedEvaluators.length > 0 ? `${selectedEvaluators.length} Selected` : 'Select Judges'}</span>
                                {showEvaluators ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                            </button>

                            {/* Evaluator Dropdown */}
                            {showEvaluators && (
                                <div className="absolute top-full left-0 mt-2 w-72 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-xl rounded-lg overflow-hidden z-50 flex flex-col max-h-80">
                                    <div className="p-2 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 sticky top-0">
                                        <div className="relative">
                                            <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-gray-400" />
                                            <input
                                                type="text"
                                                placeholder="Search judges..."
                                                className="w-full pl-8 pr-2 py-1 text-xs rounded border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                value={evaluatorSearchTerm}
                                                onChange={(e) => setEvaluatorSearchTerm(e.target.value)}
                                                autoFocus
                                            />
                                        </div>
                                    </div>
                                    <div className="overflow-y-auto flex-1 p-1">
                                        {availableEvaluators.length === 0 ? (
                                            <div className="p-4 text-center text-xs text-gray-400">Loading models...</div>
                                        ) : filteredEvaluators.length === 0 ? (
                                            <div className="p-4 text-center text-xs text-gray-400">No matching judges found</div>
                                        ) : (
                                            filteredEvaluators.map(m => (
                                                <div
                                                    key={m.id}
                                                    onClick={() => toggleEvaluator(m.id)}
                                                    className={`p-2 rounded text-sm cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-between group transition-colors ${selectedEvaluators.includes(m.id) ? 'bg-indigo-50 dark:bg-indigo-900/30' : ''}`}
                                                >
                                                    <div className="flex flex-col min-w-0 pr-2">
                                                        <span className="truncate font-medium text-gray-700 dark:text-gray-200" title={m.name}>{m.name}</span>
                                                        <span className="truncate text-[10px] text-gray-400 font-mono">{m.id.split('/')[0]}</span>
                                                    </div>
                                                    {selectedEvaluators.includes(m.id) && <CheckCircle2 className="h-4 w-4 text-indigo-600 shrink-0" />}
                                                </div>
                                            ))
                                        )}
                                    </div>
                                    <div className="p-2 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/30 text-[10px] text-gray-400 text-center">
                                        Select up to 2 impartial judges
                                    </div>
                                </div>
                            )}
                        </div>

                        <button
                            onClick={handleEvaluate}
                            disabled={!isReasoningComplete || !hasEnoughResponses || selectedEvaluators.length === 0 || isEvaluating || !!evalResults}
                            className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-4 py-1.5 rounded-md text-sm font-medium flex items-center transition-all shadow-sm"
                        >
                            {isEvaluating ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-2" /> : <Scale className="h-3.5 w-3.5 mr-2" />}
                            Evaluate Responses
                        </button>

                        {evalError && <span className="text-xs text-red-500 font-medium bg-red-50 px-2 py-1 rounded border border-red-100">{evalError}</span>}
                    </div>

                    {evalResults && (
                        <div className="flex items-center space-x-4 animate-in fade-in slide-in-from-right-4 duration-500">
                            <div className="text-xs font-bold text-green-700 dark:text-green-400 flex items-center bg-green-50 dark:bg-green-900/20 px-3 py-1.5 rounded-full border border-green-200 dark:border-green-800 shadow-sm">
                                <Trophy className="h-3.5 w-3.5 mr-1.5 text-yellow-500" />
                                Winner: Alias {evalResults.final.winner}
                            </div>
                        </div>
                    )}
                </div>
            )}

            <div className="flex-1 w-full overflow-hidden relative bg-gray-50 dark:bg-gray-900">
                {modelsToRender.length > 0 ? (
                    <PanelGroup direction="horizontal" className="h-full w-full">
                        {modelsToRender.map((modelId, index) => {
                            // Find Alias
                            const aliasIndex = responseOrder.indexOf(modelId);
                            const alias = evalResults ? Object.keys(evalResults.aliasMap).find(key => evalResults.aliasMap[key] === modelId) : (aliasIndex >= 0 ? String.fromCharCode(65 + aliasIndex) : '?');

                            return (
                                <div key={modelId} style={{ display: 'contents' }}>
                                    <Panel defaultSize={100 / modelsToRender.length} minSize={20} className="flex flex-col border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800 relative group">
                                        {/* Result Overlay Badge */}
                                        {evalResults && alias && (
                                            <div className="absolute top-16 right-4 z-20 flex flex-col items-end space-y-1.5 pointer-events-none">
                                                <div className="bg-gray-900/90 backdrop-blur-sm text-white text-[10px] uppercase font-bold tracking-wider px-2 py-1 rounded shadow-lg border border-gray-700/50">
                                                    Alias {alias}
                                                </div>
                                                {evalResults.final.winner === alias && (
                                                    <div className="bg-yellow-400 text-yellow-950 text-xs font-bold px-2 py-1 rounded shadow-lg flex items-center animate-pulse border border-yellow-500/50">
                                                        <Trophy className="h-3 w-3 mr-1" /> WINNER
                                                    </div>
                                                )}
                                                {evalResults.final.top2.includes(alias) && evalResults.final.winner !== alias && (
                                                    <div className="bg-blue-100 text-blue-800 text-xs font-bold px-2 py-1 rounded shadow border border-blue-200">
                                                        Top 2
                                                    </div>
                                                )}
                                                <div className="bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 text-xs font-bold px-2 py-1 rounded shadow border border-gray-200 dark:border-gray-700 font-mono">
                                                    Score: {evalResults.final.scores[alias]}
                                                </div>
                                            </div>
                                        )}

                                        <div className="flex items-center justify-between p-3 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/30">
                                            <div className="flex items-center space-x-2 min-w-0">
                                                <span className="font-semibold text-xs uppercase tracking-wider text-gray-600 dark:text-gray-400 truncate max-w-[140px]" title={modelId}>
                                                    {modelId.split('/').pop()}
                                                </span>
                                                {results[modelId]?.status === 'loading' && <Loader2 className="h-3 w-3 animate-spin text-indigo-500" />}
                                                {results[modelId]?.status === 'success' && <CheckCircle2 className="h-3 w-3 text-emerald-500" />}
                                                {results[modelId]?.status === 'error' && <AlertOctagon className="h-3 w-3 text-rose-500" />}
                                            </div>
                                            <button onClick={() => removePanel(modelId)} className="text-gray-300 hover:text-rose-500 p-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors">
                                                <X className="h-3 w-3" />
                                            </button>
                                        </div>

                                        <div className="flex-1 p-4 overflow-y-auto font-mono text-sm leading-relaxed text-gray-800 dark:text-gray-300 whitespace-pre-wrap srollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-gray-700">
                                            {results[modelId]?.status === 'loading' && (
                                                <div className="space-y-3 animate-pulse opacity-60">
                                                    <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
                                                    <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
                                                    <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded w-5/6"></div>
                                                </div>
                                            )}

                                            {results[modelId]?.text}

                                            {results[modelId]?.status === 'error' && (
                                                <div className="rounded-lg bg-rose-50 p-4 border border-rose-100 dark:bg-rose-900/10 dark:border-rose-900/20">
                                                    <div className="flex items-start">
                                                        <AlertOctagon className="h-4 w-4 text-rose-600 mt-0.5 mr-2 shrink-0" />
                                                        <div>
                                                            <p className="text-xs font-bold text-rose-700 dark:text-rose-400 mb-1 font-mono uppercase">{results[modelId]?.error?.code || 'ERROR'}</p>
                                                            <p className="text-xs text-rose-600 dark:text-rose-400/80 leading-relaxed">{results[modelId]?.error?.message}</p>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            {results[modelId]?.status === 'idle' && (
                                                <div className="flex flex-col items-center justify-center h-full text-gray-300 dark:text-gray-700 spacing-y-2">
                                                    <Maximize2 className="h-8 w-8 opacity-20" />
                                                    <p className="text-xs italic">Pending prompt...</p>
                                                </div>
                                            )}
                                        </div>
                                    </Panel>
                                    {index < modelsToRender.length - 1 && <PanelResizeHandle className="w-[1px] bg-gray-200 dark:bg-gray-800 hover:bg-indigo-500 hover:w-[2px] transition-all cursor-col-resize z-10" />}
                                </div>
                            );
                        })}
                    </PanelGroup>
                ) : (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8 text-center bg-gray-50/50 dark:bg-gray-900/50">
                        <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 max-w-md">
                            <Maximize2 className="h-12 w-12 mb-4 text-indigo-100 dark:text-indigo-900/30 mx-auto" />
                            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No Models Selected</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">Select up to 5 reasoning models to begin your consensus session.</p>
                            <button onClick={() => router.push('/dashboard/models')} className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm w-full">
                                Configure Models
                            </button>
                        </div>
                    </div>
                )}
            </div>

            <div className="border-t border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 z-30 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                <form onSubmit={handleSubmit} className="relative max-w-4xl mx-auto">
                    <textarea
                        className="block w-full resize-none rounded-xl border-0 bg-gray-50 py-3 pl-4 pr-12 text-gray-900 shadow-inner ring-1 ring-inset ring-gray-200 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:text-sm sm:leading-6 dark:bg-gray-800 dark:text-white dark:ring-gray-700 transition-shadow"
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
                        <button type="button" onClick={handleStop} className="absolute bottom-3 right-3 rounded-lg bg-rose-600 p-2 text-white shadow-sm hover:bg-rose-500 transition-colors">
                            <StopCircle className="h-4 w-4" />
                        </button>
                    ) : (
                        <button type="submit" disabled={!input.trim() || selectedModels.length === 0} className="absolute bottom-3 right-3 rounded-lg bg-indigo-600 p-2 text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all hover:scale-105 active:scale-95">
                            <Send className="h-4 w-4" />
                        </button>
                    )}
                </form>
            </div>
        </div>
    );
}
