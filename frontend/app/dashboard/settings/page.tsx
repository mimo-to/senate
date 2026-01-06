import Link from 'next/link';
import { Key, PaintBucket, Trash2, ArrowRight } from 'lucide-react';

export default function SettingsPage() {
    return (
        <div className="max-w-2xl mx-auto space-y-8">
            <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Settings</h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Application configuration and preferences.
                </p>
            </div>

            <div className="divide-y divide-gray-200 dark:divide-gray-800 rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">

                {/* API Key Shortcut */}
                <div className="flex items-center justify-between p-6">
                    <div className="flex items-center gap-4">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-900/20 dark:text-indigo-400">
                            <Key className="h-6 w-6" />
                        </div>
                        <div>
                            <h3 className="font-semibold text-gray-900 dark:text-white">API Keys</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400">Manage OpenRouter connection</p>
                        </div>
                    </div>
                    <Link
                        href="/dashboard/settings/keys"
                        className="rounded-full bg-gray-50 p-2 text-gray-400 hover:bg-gray-100 dark:bg-gray-800 dark:hover:bg-gray-700"
                    >
                        <ArrowRight className="h-5 w-5" />
                    </Link>
                </div>

                {/* Theme (Mock) */}
                <div className="flex items-center justify-between p-6">
                    <div className="flex items-center gap-4">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-50 text-purple-600 dark:bg-purple-900/20 dark:text-purple-400">
                            <PaintBucket className="h-6 w-6" />
                        </div>
                        <div>
                            <h3 className="font-semibold text-gray-900 dark:text-white">Appearance</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400">Toggle light/dark mode (System default)</p>
                        </div>
                    </div>
                    <div className="flex items-center">
                        <span className="text-xs text-gray-400 mr-2">Coming soon</span>
                    </div>
                </div>

                {/* Clear Data */}
                <div className="flex items-center justify-between p-6">
                    <div className="flex items-center gap-4">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-400">
                            <Trash2 className="h-6 w-6" />
                        </div>
                        <div>
                            <h3 className="font-semibold text-gray-900 dark:text-white">Clear Local Data</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400">Remove stored settings and keys</p>
                        </div>
                    </div>
                    <button className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700">
                        Clear
                    </button>
                </div>

            </div>
        </div>
    );
}
