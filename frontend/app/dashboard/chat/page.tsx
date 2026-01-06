'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, User, Bot, Loader2, StopCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
}

export default function ChatPage() {
    const router = useRouter();
    const [input, setInput] = useState('');
    const [messages, setMessages] = useState<Message[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [modelName, setModelName] = useState('');
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const abortControllerRef = useRef<AbortController | null>(null);

    useEffect(() => {
        // 1. Guard: Check for Key
        const key = sessionStorage.getItem('senate_openrouter_key');
        if (!key) {
            // Use a more gracious redirect in real app, but this forces the constraint
            router.push('/dashboard/settings/keys');
            return;
        }

        // 2. Load Model Selection
        const savedModel = sessionStorage.getItem('senate_selected_model');
        setModelName(savedModel || 'openai/gpt-3.5-turbo'); // Default fallback or prompt user?

        // Cleanup: Abort on unmount
        return () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [router]);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const handleStop = () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
            abortControllerRef.current = null;
            setIsLoading(false);
            setMessages(prev => [...prev, {
                id: Date.now().toString(),
                role: 'assistant',
                content: "[Request Aborted by User]",
                timestamp: new Date().toISOString()
            }]);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || isLoading) return;

        // Phase 2 Constraint: Clear previous history? 
        // Plan says "Single-turn only". We will DISPLAY history but only SEND the latest prompt.
        // Ideally we should visually clear or separate, but appending to UI log is fine 
        // as long as BACKEND only receives one prompt.

        const userMessage: Message = {
            id: Date.now().toString(),
            role: 'user',
            content: input,
            timestamp: new Date().toISOString(),
        };

        setMessages(prev => [...prev, userMessage]);
        setInput('');
        setIsLoading(true);

        // Create AbortController
        abortControllerRef.current = new AbortController();

        try {
            const key = sessionStorage.getItem('senate_openrouter_key');

            const response = await fetch('http://localhost:3001/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${key}`
                },
                body: JSON.stringify({
                    model: modelName,
                    prompt: userMessage.content,
                    // NO HISTORY SENT
                }),
                signal: abortControllerRef.current.signal
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error?.message || 'Unknown backend error');
            }

            // Parse OpenRouter/OpenAI format
            const replyText = data.choices?.[0]?.message?.content || JSON.stringify(data);

            const botMessage: Message = {
                id: (Date.now() + 1).toString(),
                role: 'assistant',
                content: replyText,
                timestamp: new Date().toISOString(),
            };

            setMessages(prev => [...prev, botMessage]);
        } catch (error: any) {
            if (error.name === 'AbortError') return; // Handled by stop button logic usually

            console.error('Chat error:', error);
            const errorMessage: Message = {
                id: (Date.now() + 1).toString(),
                role: 'assistant',
                content: `Error: ${error.message}`,
                timestamp: new Date().toISOString(),
            };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsLoading(false);
            abortControllerRef.current = null;
        }
    };

    return (
        <div className="flex h-[calc(100vh-140px)] gap-6">
            {/* Sidebar Info */}
            <div className="hidden w-64 flex-col rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 lg:flex">
                <h3 className="mb-4 font-semibold text-gray-900 dark:text-white">Active Configuration</h3>
                <div className="space-y-4">
                    <div>
                        <p className="text-xs text-gray-500">Selected Model</p>
                        <p className="text-sm font-medium text-indigo-600 break-words">{modelName || "None selected"}</p>
                    </div>

                    <div className="rounded-md bg-blue-50 p-2 text-xs text-blue-700 dark:bg-blue-900/20 dark:text-blue-300">
                        <span className="font-bold">Phase 2 Mode:</span> Single-turn chat. History is not remembered by the AI.
                    </div>
                </div>
            </div>

            {/* Main Chat Area */}
            <div className="flex flex-1 flex-col rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {messages.length === 0 && (
                        <div className="flex h-full flex-col items-center justify-center text-center text-gray-500">
                            <Bot className="h-12 w-12 mb-4 text-indigo-300" />
                            <p>Start a single-turn conversation.</p>
                        </div>
                    )}

                    {messages.map((msg) => (
                        <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`flex max-w-[80%] gap-3 rounded-2xl p-4 ${msg.role === 'user'
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white'
                                }`}>
                                <div className={`mt-1 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full ${msg.role === 'user' ? 'bg-indigo-500' : 'bg-gray-200 dark:bg-gray-700'
                                    }`}>
                                    {msg.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                                </div>
                                <div>
                                    <p className="whitespace-pre-wrap">{msg.content}</p>
                                    <p className={`mt-1 text-xs ${msg.role === 'user' ? 'text-indigo-200' : 'text-gray-500'}`}>
                                        {new Date(msg.timestamp).toLocaleTimeString()}
                                    </p>
                                </div>
                            </div>
                        </div>
                    ))}
                    <div ref={messagesEndRef} />
                </div>

                {/* Input Area */}
                <div className="border-t border-gray-200 p-4 dark:border-gray-800">
                    <form onSubmit={handleSubmit} className="relative">
                        <textarea
                            className="block w-full resize-none rounded-xl border-0 bg-gray-50 py-3 pl-4 pr-12 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:text-sm sm:leading-6 dark:bg-gray-800 dark:text-white dark:ring-gray-700"
                            placeholder="Ask a question (Context resets every message)..."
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
                        {isLoading ? (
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
                                disabled={!input.trim()}
                                className="absolute bottom-3 right-3 rounded-lg bg-indigo-600 p-2 text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Send className="h-4 w-4" />
                            </button>
                        )}
                    </form>
                    <p className="mt-2 text-right text-xs text-gray-400">
                        {input.length} characters
                    </p>
                </div>
            </div>
        </div>
    );
}
