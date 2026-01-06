'use client';

import { useState, useEffect } from 'react';
import { Key, Save, CheckCircle } from 'lucide-react';

export default function ApiKeysPage() {
    const [apiKey, setApiKey] = useState('');
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        const stored = localStorage.getItem('senate_openrouter_key');
        if (stored) setApiKey(stored);
    }, []);

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        localStorage.setItem('senate_openrouter_key', apiKey);
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
    };

    return (
        <div className="max-w-2xl mx-auto space-y-8">
            <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">API Keys</h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Manage your connection to OpenRouter. Keys are stored locally in your browser.
                </p>
            </div>

            <div className="bg-white dark:bg-gray-800 shadow sm:rounded-lg">
                <div className="px-4 py-5 sm:p-6">
                    <h3 className="text-base font-semibold leading-6 text-gray-900 dark:text-white">
                        OpenRouter API Key
                    </h3>
                    <div className="mt-2 max-w-xl text-sm text-gray-500 dark:text-gray-400">
                        <p>Enter your key starting with <code>sk-or-v1-</code></p>
                    </div>
                    <form className="mt-5 sm:flex sm:items-center" onSubmit={handleSave}>
                        <div className="w-full sm:max-w-xs">
                            <label htmlFor="api-key" className="sr-only">API Key</label>
                            <input
                                type="password"
                                name="api-key"
                                id="api-key"
                                className="block w-full rounded-md border-0 py-1.5 text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 sm:text-sm sm:leading-6 dark:bg-gray-900 dark:text-white dark:ring-gray-700"
                                placeholder="sk-or-v1-..."
                                value={apiKey}
                                onChange={(e) => setApiKey(e.target.value)}
                            />
                        </div>
                        <button
                            type="submit"
                            className="mt-3 inline-flex w-full items-center justify-center rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:ml-3 sm:mt-0 sm:w-auto"
                        >
                            {saved ? <CheckCircle className="mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />}
                            {saved ? 'Saved' : 'Save'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
