'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, StopCircle, X, AlertOctagon, CheckCircle2, Loader2, Maximize2, Scale, Gavel, Trophy, ChevronDown, ChevronUp, Search, Play, Settings2, Users, FileText, Vote, Sparkles, RefreshCcw, Info, Columns } from 'lucide-react';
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
        votes: Record<string, number>;
        ranking: string[]; // Aliases
        top2: string[];
        winner: string;
    };
    aliasMap: Record<string, string>;
}

// Unified Model Type
interface SelectedModel {
    id: string;
    providerId: string;
}

interface EvaluatorModel extends SelectedModel {
    name: string;
}

export default function ChatPage() {
    const router = useRouter();
    const [input, setInput] = useState('');

    // State
    const [selectedModels, setSelectedModels] = useState<SelectedModel[]>([]);
    const [selectedEvaluators, setSelectedEvaluators] = useState<SelectedModel[]>([]);
    const [selectedSynthesisModel, setSelectedSynthesisModel] = useState<SelectedModel | null>(null);
    const [allModels, setAllModels] = useState<EvaluatorModel[]>([]);

    const [isSetupComplete, setIsSetupComplete] = useState(false);

    // Results
    const [results, setResults] = useState<Record<string, ModelResponse>>({});
    const [responseOrder, setResponseOrder] = useState<string[]>([]);
    const [isGlobalLoading, setIsGlobalLoading] = useState(false);
    const [keyring, setKeyring] = useState<Record<string, string>>({});

    // Evaluation State
    const [evalResults, setEvalResults] = useState<EvaluatorResponse | null>(null);
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [evalError, setEvalError] = useState('');

    // Synthesis State
    const [synthesisResult, setSynthesisResult] = useState<string | null>(null);
    const [isSynthesizing, setIsSynthesizing] = useState(false);
    const [synthError, setSynthError] = useState('');
    const [isFallback, setIsFallback] = useState(false);

    // View State
    // View State
    const [viewMode, setViewMode] = useState<'focus' | 'deliberation'>('deliberation');
    const decreeScrollRef = useRef<HTMLDivElement>(null);
    const deliberationPanelRef = useRef<HTMLDivElement>(null);
    const savedScrollPos = useRef<number>(0);

    const abortControllerRef = useRef<AbortController | null>(null);

    // Initial Load
    useEffect(() => {
        const storedKeyring = sessionStorage.getItem('senate_keyring');
        if (!storedKeyring) {
            router.push('/dashboard/settings/keys');
            return;
        }

        let parsedKeyring = {};
        try {
            parsedKeyring = JSON.parse(storedKeyring);
            setKeyring(parsedKeyring);
        } catch (e) {
            router.push('/dashboard/settings/keys');
            return;
        }

        // Fetch All Models
        const fetchModels = async () => {
            const providers = Object.keys(parsedKeyring);
            const models: EvaluatorModel[] = [];

            await Promise.all(providers.map(async (pid) => {
                const key = (parsedKeyring as Record<string, string>)[pid];
                try {
                    const res = await fetch('http://localhost:3001/api/models', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
                        body: JSON.stringify({ provider: pid })
                    });
                    const data = await res.json();
                    if (res.ok && data.data) {
                        const mapped = data.data.map((m: any) => ({
                            id: m.id,
                            name: m.name,
                            providerId: pid
                        }));
                        models.push(...mapped);
                    }
                } catch (e) {
                    console.error(`Failed to load models for ${pid}`, e);
                }
            }));
            setAllModels(models);
        };

        fetchModels();
    }, [router]);

    // Consistency Check: If final answer exists (e.g. from hydration), ensure focus
    useEffect(() => {
        if (synthesisResult && viewMode === 'deliberation') {
            setViewMode('focus');
        }
    }, [synthesisResult]); // Minimal dependency to avoid loops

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
        if (isGlobalLoading) return;
        const newModels = selectedModels.filter(m => m.id !== modelId);
        setSelectedModels(newModels);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || isGlobalLoading) return;
        if (selectedModels.length === 0) return;

        if (abortControllerRef.current) handleStop();

        setEvalResults(null);
        setEvalError('');
        setSynthesisResult(null);
        setSynthError('');
        setResponseOrder([]); // Reset Order
        setIsFallback(false);
        setViewMode('deliberation'); // Reset to deliberation

        // Reset scroll refs if possible
        if (deliberationPanelRef.current) deliberationPanelRef.current.scrollTop = 0;
        if (decreeScrollRef.current) decreeScrollRef.current.scrollTop = 0;

        setIsGlobalLoading(true);
        setResults(prev => {
            const next = { ...prev };
            selectedModels.forEach(m => { next[m.id] = { status: 'loading', text: '' }; });
            return next;
        });

        abortControllerRef.current = new AbortController();

        try {
            const payloadModels = selectedModels.map(m => ({ id: m.id, provider: m.providerId }));

            const response = await fetch('http://localhost:3001/api/chat/multi', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer senate-session'
                },
                body: JSON.stringify({
                    keyring,
                    models: payloadModels,
                    prompt: input,
                }),
                signal: abortControllerRef.current.signal
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error?.message || 'Error');

            if (data.order) setResponseOrder(data.order);
            else setResponseOrder(selectedModels.map(m => m.id));

            const newResults: Record<string, ModelResponse> = {};
            selectedModels.forEach(m => {
                newResults[m.id] = data.responses?.[m.id] || { status: 'error', error: { code: 'MISSING', message: 'No data' } };
            });
            setResults(newResults);

        } catch (error: any) {
            if (error.name !== 'AbortError') {
                setResults(prev => {
                    const next = { ...prev };
                    selectedModels.forEach(m => {
                        if (next[m.id]?.status === 'loading') next[m.id] = { status: 'error', error: { code: 'FAIL', message: error.message } };
                    });
                    return next;
                });
            }
        } finally {
            setIsGlobalLoading(false);
            abortControllerRef.current = null;
        }
    };

    const handleEvaluate = async () => {
        if (selectedEvaluators.length === 0) return;
        if (isEvaluating) return;

        setIsEvaluating(true);
        setEvalError('');

        try {
            const responsesPayload: Record<string, string> = {};
            selectedModels.forEach(m => {
                if (results[m.id]?.status === 'success' && results[m.id].text) {
                    responsesPayload[m.id] = results[m.id].text!;
                }
            });

            if (Object.keys(responsesPayload).length < 2) {
                if (selectedModels.length > 1) {
                    throw new Error("Need at least 2 successful responses to evaluate.");
                } else {
                    throw new Error("Need at least 2 models for evaluation.");
                }
            }

            const evaluatorPayload = selectedEvaluators.map(e => ({ id: e.id, provider: e.providerId }));

            const res = await fetch('http://localhost:3001/api/evaluate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer senate-session'
                },
                body: JSON.stringify({
                    keyring,
                    responses: responsesPayload,
                    evaluators: evaluatorPayload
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

    const handleSynthesize = async () => {
        if (!selectedSynthesisModel || !evalResults) return;
        if (isSynthesizing) return;

        setIsSynthesizing(true);
        // Do NOT clear synthesisResult immediately if extending focus, but for clarity let's just show loading spinner on button
        // However, user requested: "Clear finalAnswer" 
        setSynthesisResult(null);
        setSynthError('');
        setIsFallback(false);

        try {
            const top2Aliases = evalResults.final.top2;
            if (top2Aliases.length < 2) throw new Error("Need at least 2 top answers for synthesis.");

            const primaryAlias = top2Aliases[0];
            const secondaryAlias = top2Aliases[1];
            const primaryModelId = evalResults.aliasMap[primaryAlias];
            const secondaryModelId = evalResults.aliasMap[secondaryAlias];

            const primaryText = results[primaryModelId]?.text;
            const secondaryText = results[secondaryModelId]?.text;

            if (!primaryText || !secondaryText) throw new Error("Could not find text for top 2 models.");

            const res = await fetch('http://localhost:3001/api/synthesize', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer senate-session'
                },
                body: JSON.stringify({
                    keyring,
                    primary: primaryText,
                    secondary: secondaryText,
                    synthModel: {
                        id: selectedSynthesisModel.id,
                        provider: selectedSynthesisModel.providerId
                    }
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error?.message || 'Synthesis Failed');

            setSynthesisResult(data.finalAnswer);
            setViewMode('focus'); // Auto-focus final answer

            // Scroll to top of decree
            setTimeout(() => {
                if (decreeScrollRef.current) {
                    decreeScrollRef.current.scrollTop = 0;
                }
            }, 100);

            if (data.fallback) {
                setIsFallback(true);
                // Fallback Reason formatting
                let reason = data.fallbackReason || 'Unknown Fallback';
                if (data.fallbackSource && data.fallbackSource !== 'none') {
                    // The backend message is slightly messy: "REASON (Using Secondary)"
                    // We can rely on fallbackSource for the Label
                }
                setSynthError(reason);
            }

        } catch (e: any) {
            setSynthError(e.message);
        } finally {
            setIsSynthesizing(false);
        }
    };

    // Keyboard Shortcuts
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!synthesisResult) return;
            if (e.isComposing) return; // Ignore IME
            // Ignore if typing in an input
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target as HTMLElement).isContentEditable) return;

            if (e.key.toLowerCase() === 'f') setViewMode('focus');
            if (e.key.toLowerCase() === 'd') setViewMode('deliberation');
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [synthesisResult]);

    // Scroll Restoration & Logic
    useEffect(() => {
        if (viewMode === 'focus') {
            // Save Scroll
            if (deliberationPanelRef.current) {
                savedScrollPos.current = deliberationPanelRef.current.scrollTop;
            }
        } else {
            // Restore Scroll
            // Need small timeout for layout shift
            setTimeout(() => {
                if (deliberationPanelRef.current) {
                    deliberationPanelRef.current.scrollTop = savedScrollPos.current;
                }
            }, 50);
        }
    }, [viewMode]);

    const modelsToRender = selectedModels;
    const isReasoningComplete = selectedModels.length > 0 && selectedModels.every(m => results[m.id]?.status !== 'loading' && results[m.id]?.status !== 'idle');
    const hasEnoughResponses = modelsToRender.filter(m => results[m.id]?.status === 'success').length >= 2;

    // -- SETUP PANEL HELPERS --
    const toggleReasoningModel = (model: EvaluatorModel) => {
        setSelectedModels(prev => {
            const exists = prev.some(m => m.id === model.id);
            if (exists) return prev.filter(m => m.id !== model.id);
            if (prev.length >= 5) return prev;
            return [...prev, { id: model.id, providerId: model.providerId }];
        });
    };

    const toggleEvaluatorModel = (model: EvaluatorModel) => {
        setSelectedEvaluators(prev => {
            const exists = prev.some(m => m.id === model.id);
            if (exists) return prev.filter(m => m.id !== model.id);
            if (prev.length >= 2) return prev;
            return [...prev, { id: model.id, providerId: model.providerId }];
        });
    };

    const toggleSynthesisModel = (model: EvaluatorModel) => {
        setSelectedSynthesisModel(prev => (prev?.id === model.id ? null : { id: model.id, providerId: model.providerId }));
    };

    const isSetupValid =
        selectedModels.length >= 1 &&
        selectedEvaluators.length >= 1 &&
        selectedSynthesisModel !== null;

    if (!isSetupComplete) {
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex flex-col items-center justify-center p-6">
                <div className="w-full max-w-6xl bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 overflow-hidden flex flex-col max-h-[90vh]">
                    <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-900/50">
                        <div>
                            <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center">
                                <Settings2 className="mr-2 h-6 w-6 text-indigo-600" />
                                Session Setup
                            </h1>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Configure your Council for this session.</p>
                        </div>
                        <button
                            onClick={() => setIsSetupComplete(true)}
                            disabled={!isSetupValid}
                            className={`px-6 py-2.5 rounded-lg font-bold text-white shadow-lg transition-all flex items-center ${isSetupValid ? 'bg-indigo-600 hover:bg-indigo-700 hover:scale-105' : 'bg-gray-300 dark:bg-gray-700 cursor-not-allowed opacity-50'}`}
                        >
                            <Play className="h-4 w-4 mr-2" fill="currentColor" />
                            Start Session
                        </button>
                    </div>

                    <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-gray-200 dark:divide-gray-700">
                        {/* Column 1: Reasoning */}
                        <div className="flex flex-col h-full overflow-hidden">
                            <div className="p-4 bg-indigo-50/50 dark:bg-indigo-900/10 border-b border-indigo-100 dark:border-indigo-900/20">
                                <h3 className="font-semibold text-indigo-900 dark:text-indigo-200 flex items-center">
                                    <Users className="h-4 w-4 mr-2" />
                                    Reasoning Models <span className="ml-auto text-xs bg-indigo-200 dark:bg-indigo-800 px-2 py-0.5 rounded-full">{selectedModels.length}/5</span>
                                </h3>
                                <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-1">Generate initial responses</p>
                            </div>
                            <div className="flex-1 overflow-y-auto p-4 space-y-2">
                                {allModels.map(m => (
                                    <div key={`reason-${m.id}`} onClick={() => toggleReasoningModel(m)}
                                        className={`p-3 rounded-lg border cursor-pointer transition-all ${selectedModels.some(s => s.id === m.id) ? 'bg-indigo-100 border-indigo-500 ring-1 ring-indigo-500 dark:bg-indigo-900/40' : 'bg-white border-gray-200 hover:border-indigo-300 dark:bg-gray-800 dark:border-gray-700'}`}>
                                        <div className="font-medium text-sm truncate" title={m.name}>{m.name}</div>
                                        <div className="text-[10px] text-gray-400 truncate">{m.id}</div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Column 2: Evaluators */}
                        <div className="flex flex-col h-full overflow-hidden">
                            <div className="p-4 bg-rose-50/50 dark:bg-rose-900/10 border-b border-rose-100 dark:border-rose-900/20">
                                <h3 className="font-semibold text-rose-900 dark:text-rose-200 flex items-center">
                                    <Gavel className="h-4 w-4 mr-2" />
                                    Evaluator Models <span className="ml-auto text-xs bg-rose-200 dark:bg-rose-800 px-2 py-0.5 rounded-full">{selectedEvaluators.length}/2</span>
                                </h3>
                                <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">Judge and score responses</p>
                            </div>
                            <div className="flex-1 overflow-y-auto p-4 space-y-2">
                                {allModels.map(m => (
                                    <div key={`eval-${m.id}`} onClick={() => toggleEvaluatorModel(m)}
                                        className={`p-3 rounded-lg border cursor-pointer transition-all ${selectedEvaluators.some(s => s.id === m.id) ? 'bg-rose-100 border-rose-500 ring-1 ring-rose-500 dark:bg-rose-900/40' : 'bg-white border-gray-200 hover:border-rose-300 dark:bg-gray-800 dark:border-gray-700'}`}>
                                        <div className="font-medium text-sm truncate" title={m.name}>{m.name}</div>
                                        <div className="text-[10px] text-gray-400 truncate">{m.id}</div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Column 3: Synthesis */}
                        <div className="flex flex-col h-full overflow-hidden">
                            <div className="p-4 bg-emerald-50/50 dark:bg-emerald-900/10 border-b border-emerald-100 dark:border-emerald-900/20">
                                <h3 className="font-semibold text-emerald-900 dark:text-emerald-200 flex items-center">
                                    <FileText className="h-4 w-4 mr-2" />
                                    Synthesis Model <span className="ml-auto text-xs bg-emerald-200 dark:bg-emerald-800 px-2 py-0.5 rounded-full">{selectedSynthesisModel ? 1 : 0}/1</span>
                                </h3>
                                <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">Combine top responses (Phase 6)</p>
                            </div>
                            <div className="flex-1 overflow-y-auto p-4 space-y-2">
                                {allModels.map(m => (
                                    <div key={`synth-${m.id}`} onClick={() => toggleSynthesisModel(m)}
                                        className={`p-3 rounded-lg border cursor-pointer transition-all ${selectedSynthesisModel?.id === m.id ? 'bg-emerald-100 border-emerald-500 ring-1 ring-emerald-500 dark:bg-emerald-900/40' : 'bg-white border-gray-200 hover:border-emerald-300 dark:bg-gray-800 dark:border-gray-700'}`}>
                                        <div className="font-medium text-sm truncate" title={m.name}>{m.name}</div>
                                        <div className="text-[10px] text-gray-400 truncate">{m.id}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-[calc(100vh-80px)] overflow-hidden">
            {/* Toolbar - Modified for Fixed Judges */}
            {isReasoningComplete && (
                <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 p-2 flex items-center justify-between z-10 shadow-sm relative">
                    <div className="flex items-center space-x-4">
                        <div className="flex items-center space-x-2 text-sm text-gray-400">
                            <Gavel className="h-3 w-3" />
                            <span>{selectedEvaluators.length} Judges Active</span>
                        </div>

                        <button
                            onClick={handleEvaluate}
                            disabled={!isReasoningComplete || !hasEnoughResponses || isEvaluating || !!evalResults || !!synthesisResult} // Disable if synthesized
                            className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-4 py-1.5 rounded-md text-sm font-medium flex items-center transition-all shadow-sm"
                        >
                            {isEvaluating ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-2" /> : <Scale className="h-3.5 w-3.5 mr-2" />}
                            Run Council Vote
                        </button>

                        {/* Synthesis Button - Allows Re-running now */}
                        {evalResults && (
                            <button
                                onClick={handleSynthesize}
                                disabled={isSynthesizing}
                                className={`px-4 py-1.5 rounded-md text-sm font-medium flex items-center transition-all shadow-sm animate-in zoom-in duration-300 ${synthesisResult
                                    ? 'bg-white border border-emerald-500 text-emerald-600 hover:bg-emerald-50 dark:bg-gray-800 dark:hover:bg-emerald-900/20'
                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'}`}
                            >
                                {isSynthesizing ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-2" /> : (synthesisResult ? <RefreshCcw className="h-3.5 w-3.5 mr-2" /> : <Sparkles className="h-3.5 w-3.5 mr-2" />)}
                                {synthesisResult ? 'Re-Synthesize' : 'Synthesize Final Answer'}
                            </button>
                        )}


                        {evalError && <span className="text-xs text-red-500 font-medium bg-red-50 px-2 py-1 rounded border border-red-100">{evalError}</span>}
                        {synthError && <span className="text-xs text-red-500 font-medium bg-red-50 px-2 py-1 rounded border border-red-100">{synthError}</span>}
                    </div>

                    {evalResults && (
                        <div className="flex items-center space-x-4 animate-in fade-in slide-in-from-right-4 duration-500">
                            <div
                                className="text-xs font-bold text-green-700 dark:text-green-400 flex items-center bg-green-50 dark:bg-green-900/20 px-3 py-1.5 rounded-full border border-green-200 dark:border-green-800 shadow-sm cursor-help relative group"
                                title="Winner selected based on highest votes. Ties broken by average score."
                            >
                                <Trophy className="h-3.5 w-3.5 mr-1.5 text-yellow-500" />
                                Winner: Alias {evalResults.final.winner} ({evalResults.final.votes[evalResults.final.winner]} votes)

                                {/* Tie-Break Indicator */}
                                {evalResults.final.top2.length >= 2 &&
                                    evalResults.final.votes[evalResults.final.top2[0]] === evalResults.final.votes[evalResults.final.top2[1]] && (
                                        <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 w-48 bg-gray-900 text-white text-[10px] p-2 rounded shadow-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 text-center">
                                            Tie resolved by Average Score
                                        </div>
                                    )}
                            </div>
                        </div>
                    )}
                </div>
            )}

            <div className="flex-1 w-full overflow-hidden relative bg-gray-50 dark:bg-gray-900 flex flex-row">
                {/* Main Models Panel */}
                <div ref={deliberationPanelRef} className={`transition-all duration-300 overflow-y-auto overflow-x-hidden ${synthesisResult ? 'w-2/3' : 'w-full'} ${viewMode === 'focus' ? 'hidden' : ''}`}>
                    {modelsToRender.length > 0 ? (
                        <PanelGroup className="h-full w-full">
                            {modelsToRender.map((model, index) => {
                                const modelId = model.id;
                                const aliasIndex = responseOrder.indexOf(modelId);
                                const alias = evalResults ? Object.keys(evalResults.aliasMap).find(key => evalResults.aliasMap[key] === modelId) : (aliasIndex >= 0 ? String.fromCharCode(65 + aliasIndex) : '?');

                                const voteCount = evalResults?.final.votes[alias!] || 0;
                                const isWinner = evalResults?.final.winner === alias;
                                const isTop2 = evalResults?.final.top2.includes(alias!);

                                return (
                                    <div key={modelId} style={{ display: 'contents' }}>
                                        <Panel defaultSize={100 / modelsToRender.length} minSize={5} className={`flex flex-col border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800 relative group ${isTop2 && synthesisResult ? 'bg-indigo-50/30' : ''}`}>
                                            <div className="flex flex-col border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/30">
                                                <div className="flex items-center justify-between p-3">
                                                    <div className="flex items-center space-x-2 min-w-0">
                                                        <span className="font-semibold text-xs uppercase tracking-wider text-gray-600 dark:text-gray-400 truncate max-w-[140px]" title={modelId}>
                                                            {modelId}
                                                        </span>
                                                        {results[modelId]?.status === 'loading' && <Loader2 className="h-3 w-3 animate-spin text-indigo-500" />}
                                                        {results[modelId]?.status === 'success' && <CheckCircle2 className="h-3 w-3 text-emerald-500" />}
                                                        {results[modelId]?.status === 'error' && <AlertOctagon className="h-3 w-3 text-rose-500" />}
                                                    </div>
                                                    {!isGlobalLoading && (
                                                        <button onClick={() => removePanel(modelId)} className="text-gray-300 hover:text-rose-500 p-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors">
                                                            <X className="h-3 w-3" />
                                                        </button>
                                                    )}
                                                </div>

                                                {evalResults && alias && (
                                                    <div className="px-3 pb-2 flex flex-wrap gap-2 items-center text-[10px] animate-in slide-in-from-top-1">
                                                        <div className="bg-gray-800 text-white font-bold tracking-wider px-1.5 py-0.5 rounded border border-gray-600">
                                                            ALIAS {alias}
                                                        </div>
                                                        {isWinner && (
                                                            <div className="bg-yellow-400 text-yellow-950 font-bold px-1.5 py-0.5 rounded flex items-center border border-yellow-500/50">
                                                                <Trophy className="h-3 w-3 mr-1" /> WINNER
                                                            </div>
                                                        )}

                                                        {/* Vote Count Badge */}
                                                        <div className={`font-bold px-1.5 py-0.5 rounded border flex items-center ${isWinner ? 'bg-indigo-100 text-indigo-800 border-indigo-200' : 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                                                            <Vote className="h-3 w-3 mr-1" />
                                                            {voteCount} Votes
                                                        </div>

                                                        {isTop2 && (
                                                            <div className="bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded border border-blue-200">
                                                                Top 2
                                                            </div>
                                                        )}

                                                        <div className="bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-bold px-1.5 py-0.5 rounded border border-gray-200 dark:border-gray-600 font-mono">
                                                            Score: {evalResults.final.scores[alias]}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex-1 p-4 overflow-y-auto font-mono text-sm leading-relaxed text-gray-800 dark:text-gray-300 whitespace-pre-wrap scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-gray-700">
                                                {results[modelId]?.status === 'loading' && (
                                                    <div className="space-y-3 animate-pulse opacity-60">
                                                        <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
                                                        <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
                                                        <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded w-5/6"></div>
                                                    </div>
                                                )}

                                                {results[modelId]?.text}

                                                {results[modelId]?.status === 'error' && (
                                                    <div className="rounded-lg bg-rose-50 p-3 border border-rose-100 dark:bg-rose-900/10 dark:border-rose-900/20 max-w-full">
                                                        <div className="flex flex-col gap-2">
                                                            <div className="flex items-center text-rose-700 dark:text-rose-400">
                                                                <AlertOctagon className="h-4 w-4 mr-2 shrink-0" />
                                                                <span className="text-xs font-bold font-mono uppercase truncate">
                                                                    {results[modelId]?.error?.code || 'ERROR'}
                                                                </span>
                                                            </div>
                                                            <p className="text-xs text-rose-600 dark:text-rose-400/80 leading-relaxed font-mono break-all whitespace-pre-wrap">
                                                                {results[modelId]?.error?.message}
                                                            </p>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </Panel>
                                        {index < modelsToRender.length - 1 && (
                                            <PanelResizeHandle className="w-2 hover:bg-indigo-500/10 transition-colors cursor-col-resize z-50 flex justify-center items-center outline-none bg-transparent">
                                                <div className="w-[1px] h-full bg-gray-200 dark:bg-gray-700 transition-all group-hover:bg-indigo-400 group-hover:w-[2px]" />
                                            </PanelResizeHandle>
                                        )}
                                    </div>
                                );
                            })}
                        </PanelGroup>
                    ) : (
                        <div className="flex items-center justify-center h-full text-gray-400">Please complete setup</div>
                    )}
                </div>

                {/* Synthesis Result Panel */}
                {synthesisResult && (
                    <div className={`${viewMode === 'deliberation' ? 'w-1/3 border-l' : 'w-full'} border-gray-200 dark:border-gray-800 bg-emerald-50/30 dark:bg-emerald-900/10 flex flex-col animate-in slide-in-from-right duration-500 shadow-2xl z-20 transition-all`}>
                        <div className={`p-3 border-b border-emerald-100 dark:border-emerald-900/30 bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-between ${viewMode === 'focus' ? 'py-4' : ''}`}>
                            <div className="flex items-center space-x-2 text-emerald-800 dark:text-emerald-400 font-bold">
                                <FileText className="h-4 w-4" />
                                <span className={viewMode === 'focus' ? 'text-lg' : ''}>Senate Decree</span>
                            </div>
                            <div className="flex items-center space-x-3">
                                <div className="text-[10px] text-gray-400 font-mono hidden sm:block">
                                    via {selectedSynthesisModel?.id}
                                </div>
                                <button
                                    onClick={() => setViewMode(viewMode === 'focus' ? 'deliberation' : 'focus')}
                                    className="p-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-800 rounded-md text-emerald-700 dark:text-emerald-400 transition-colors"
                                    title={viewMode === 'deliberation' ? "Focus Final Answer (F)" : "Show Deliberation (D)"}
                                >
                                    {viewMode === 'deliberation' ? <Maximize2 className="h-4 w-4" /> : <Columns className="h-4 w-4" />}
                                </button>
                            </div>
                        </div>
                        {isFallback && (
                            <div className="bg-amber-100 text-amber-800 text-xs px-4 py-2 border-b border-amber-200 flex items-center justify-between">
                                <div className="flex items-center">
                                    <AlertOctagon className="h-3 w-3 mr-2" />
                                    <span>Fallback: {synthError.includes('Secondary') ? 'Secondary' : 'Primary'} Response Used.</span>
                                </div>
                                <span className="font-mono opacity-75 text-[10px]">{synthError.replace(' (Using Secondary)', '')}</span>
                            </div>
                        )}
                        <div ref={decreeScrollRef} className="flex-1 p-6 overflow-y-auto font-serif text-base leading-relaxed text-gray-800 dark:text-gray-200 whitespace-pre-wrap max-w-4xl mx-auto w-full">
                            {synthesisResult}
                        </div>
                        <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 border-t border-emerald-100 dark:border-emerald-900/30 text-center">
                            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Final Consensus</span>
                        </div>
                    </div>
                )}
            </div>

            <div className="border-t border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 z-30 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                <form onSubmit={handleSubmit} className="relative max-w-4xl mx-auto">
                    <textarea
                        className="block w-full resize-none rounded-xl border-0 bg-gray-50 py-3 pl-4 pr-12 text-gray-900 shadow-inner ring-1 ring-inset ring-gray-200 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:text-sm sm:leading-6 dark:bg-gray-800 dark:text-white dark:ring-gray-700 transition-shadow disabled:opacity-50 disabled:cursor-not-allowed"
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
