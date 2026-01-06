export default function ProfilePage() {
    return (
        <div className="max-w-2xl mx-auto space-y-8">
            <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Your Profile</h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Manage your account information.
                </p>
            </div>

            <div className="bg-white dark:bg-gray-800 shadow sm:rounded-lg">
                <div className="px-4 py-5 sm:p-6 space-y-6">
                    <div className="flex items-center space-x-4">
                        <div className="h-20 w-20 rounded-full bg-indigo-100 flex items-center justify-center text-3xl font-bold text-indigo-600">
                            D
                        </div>
                        <div>
                            <h3 className="text-lg font-medium leading-6 text-gray-900 dark:text-white">Demo User</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400">Free Tier Account</p>
                        </div>
                    </div>

                    <div className="border-t border-gray-200 dark:border-gray-700 pt-6">
                        <dl className="divide-y divide-gray-200 dark:divide-gray-700">
                            <div className="py-4 sm:grid sm:grid-cols-3 sm:gap-4">
                                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Full name</dt>
                                <dd className="mt-1 text-sm text-gray-900 dark:text-white sm:mt-0 sm:col-span-2">Demo User</dd>
                            </div>
                            <div className="py-4 sm:grid sm:grid-cols-3 sm:gap-4">
                                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Email address</dt>
                                <dd className="mt-1 text-sm text-gray-900 dark:text-white sm:mt-0 sm:col-span-2">demo@senate.ai</dd>
                            </div>
                            <div className="py-4 sm:grid sm:grid-cols-3 sm:gap-4">
                                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Joined</dt>
                                <dd className="mt-1 text-sm text-gray-900 dark:text-white sm:mt-0 sm:col-span-2">Jan 6, 2026</dd>
                            </div>
                        </dl>
                    </div>

                    <div className="flex justify-end">
                        <button
                            type="button"
                            className="rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 dark:bg-gray-700 dark:text-white dark:ring-gray-600 dark:hover:bg-gray-600"
                        >
                            Log Out (Mock)
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
