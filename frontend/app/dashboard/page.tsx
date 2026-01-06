import Link from 'next/link';
import { MessageSquare, Plus, Settings } from 'lucide-react';

export default function DashboardPage() {
    return (
        <div className="space-y-8">
            {/* Welcome Card */}
            <div className="rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 p-8 text-white shadow-lg">
                <h1 className="text-3xl font-bold">Welcome to Senate</h1>
                <p className="mt-2 text-indigo-100">
                    Orchestrate multiple LLMs to solve complex problems with consensus.
                </p>
                <div className="mt-6 flex gap-4">
                    <Link
                        href="/dashboard/chat"
                        className="flex items-center rounded-lg bg-white px-4 py-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors"
                    >
                        <Plus className="mr-2 h-4 w-4" />
                        Start New Logic
                    </Link>
                    <Link
                        href="/dashboard/settings/keys"
                        className="flex items-center rounded-lg bg-indigo-600/50 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-600/70 transition-colors backdrop-blur-sm"
                    >
                        <Settings className="mr-2 h-4 w-4" />
                        Configure API Key
                    </Link>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {/* Recent Chats Widget (Dummy) */}
                <div className="col-span-2 rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Recent Logics</h2>
                        <Link href="/dashboard/chat" className="text-sm text-indigo-600 hover:text-indigo-500">View all</Link>
                    </div>
                    <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="flex items-center justify-between rounded-lg border border-gray-100 p-3 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-800">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400">
                                        <MessageSquare className="h-4 w-4" />
                                    </div>
                                    <div>
                                        <p className="font-medium text-gray-900 dark:text-white">Complex reasoning task #{i}</p>
                                        <p className="text-xs text-gray-500">3 models • Consensus reached</p>
                                    </div>
                                </div>
                                <span className="text-xs text-gray-400">2h ago</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Status Widget */}
                <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">System Status</h2>
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-sm text-gray-600 dark:text-gray-400">OpenRouter API</span>
                            <span className="inline-flex items-center rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">Operational</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-sm text-gray-600 dark:text-gray-400">Credits Remaining</span>
                            <span className="font-medium text-gray-900 dark:text-white">$14.50</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
