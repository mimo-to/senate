'use client';

import { useState, useEffect } from 'react';
import { Key, Save, CheckCircle, AlertTriangle, ExternalLink } from 'lucide-react';

export default function ApiKeysPage() {
    const [apiKey, setApiKey] = useState('');
    const [saved, setSaved] = useState(false);
    const [showKey, setShowKey] = useState(false);

    useEffect(() => {
        // Only verify presence, don't auto-fill for security unless user wants? 
        // Actually, UX-wise it's better to show empty or masked if existing.
        const stored = sessionStorage.getItem('senate_openrouter_key');
        if (stored) setApiKey(stored);
    }, []);

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        if (!apiKey.startsWith('sk-or-')) {
            alert('Invalid key format. Should start with sk-or-');
            return;
        }
        sessionStorage.setItem('senate_openrouter_key', apiKey);
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
    };

    return (
        <div className="max-w-2xl mx-auto space-y-8">
            <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">API Keys</h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Manage your connection to OpenRouter.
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
                            <p>
                                Your API key is saved only in this browser tab's RAM. It will be wiped when you close the tab.
                                Never share your key with anyone.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <div className="bg-white dark:bg-gray-800 shadow sm:rounded-lg">
                <div className="px-4 py-5 sm:p-6">
                    <h3 className="text-base font-semibold leading-6 text-gray-900 dark:text-white">
                        OpenRouter API Key
                    </h3>
                    <div className="mt-2 max-w-xl text-sm text-gray-500 dark:text-gray-400">
                        <a
                            href="https://openrouter.ai/keys"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center font-medium text-indigo-600 hover:text-indigo-500"
                        >
                            Get your API key from OpenRouter <ExternalLink className="ml-1 h-3 w-3" />
                        </a>
                    </div>
                    <form className="mt-5 sm:flex sm:items-center" onSubmit={handleSave}>
                        <div className="relative w-full sm:max-w-xs">
                            <label htmlFor="api-key" className="sr-only">API Key</label>
                            <input
                                type={showKey ? "text" : "password"}
                                name="api-key"
                                id="api-key"
                                className="block w-full rounded-md border-0 py-1.5 pr-10 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:text-sm sm:leading-6 dark:bg-gray-900 dark:text-white dark:ring-gray-700"
                                placeholder="sk-or-v1-..."
                                value={apiKey}
                                onChange={(e) => setApiKey(e.target.value)}
                            />
                            <button
                                type="button"
                                onClick={() => setShowKey(!showKey)}
                                className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 hover:text-gray-600"
                            >
                                {showKey ? "Hide" : "Show"}
                            </button>
                        </div>
                        <button
                            type="submit"
                            className="mt-3 inline-flex w-full items-center justify-center rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:ml-3 sm:mt-0 sm:w-auto"
                        >
                            {saved ? <CheckCircle className="mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />}
                            {saved ? 'Saved' : 'Save Session Key'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
